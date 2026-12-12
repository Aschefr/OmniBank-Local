"""
Étape 4 de la mise à plat du rapprochement : la règle « montant changé » applique les garde-fous des autres règles, et
une annonce liée à vérifier ne réécrit pas encore le montant de la prévision (le débit est évalué à son tour).
Données inventées.
"""
from datetime import date

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.models import Account, Base, RecurrenceTemplate, Transaction
from app.services import stats_cache
from app.services.autopilot_service import process_incoming_batch
from app.services.reconciliation_engine import check_reconciliation, generic_merchant_only
from tests.autopilot_helpers import autopilot_on

DAY = date(2026, 11, 15)


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    stats_cache.invalidate()
    session.add(Account(id=1, name="Courant", type="Compte courant", initial_balance=1000.0))
    autopilot_on(session, commit=False)
    session.commit()
    yield session
    session.close()


def _recurrence(db, name, amount):
    tpl = RecurrenceTemplate(description=name, amount=amount, type="expense_fixed", category="Loisirs",
                             frequency="Monthly", day_of_month=15, from_account_id=1)
    db.add(tpl)
    db.flush()
    forecast = Transaction(description=name, amount=amount, type="expense_fixed", category="Loisirs",
                           date_operation=DAY, from_account_id=1, recurrence_id=tpl.id)
    db.add(forecast)
    db.commit()
    return tpl, forecast


def test_generic_merchant_only():
    assert generic_merchant_only("Livres Amazon", "CB AMAZON PAYMENTS EUROPE")
    assert not generic_merchant_only("Amazon Prime", "AMAZON PRIME FR")
    assert not generic_merchant_only("Téléphone Mobile Ondo", "PRLV TELEPHONE MOBILE ONDO")
    assert not generic_merchant_only("Forfait Ondo", "PRLV VENTA TELECOM")  # aucun mot en commun


def test_changed_amount_ignores_a_shared_generic_merchant(db):
    _recurrence(db, "Livres Amazon", 12.00)
    assert check_reconciliation(db, DAY, -34.90, account_id=1, bank_label="CB AMAZON PAYMENTS EUROPE",
                                csv_id="woob_bank_0001_a") is None


def test_changed_amount_keeps_a_generic_label_already_paid_by_the_recurrence(db):
    tpl, forecast = _recurrence(db, "Livres Amazon", 12.00)
    db.add(Transaction(description="Livres Amazon", amount=12.00, type="expense_fixed", category="Loisirs",
                       date_operation=date(2026, 10, 15), from_account_id=1, recurrence_id=tpl.id,
                       reconciliation_date=date(2026, 10, 15), raw_description="CB AMAZON PAYMENTS EUROPE",
                       csv_id="woob_bank_0001_oct"))
    db.commit()
    rec = check_reconciliation(db, DAY, -34.90, account_id=1, bank_label="CB AMAZON PAYMENTS EUROPE",
                               csv_id="woob_bank_0001_a")
    assert rec is not None and rec["id"] == forecast.id and rec["is_amount_deviant"]


def _announce(db, amount):
    process_incoming_batch(db=db, conn_id=1, preview_data={"accounts": [{"account_id": 1, "transactions": [{
        "csv_id": "woob_coming_bank_0001_ondo", "date_operation": "2026-11-16", "raw_amount": -amount,
        "amount": amount, "raw_description": "PRLV TELEPHONE MOBILE ONDO",
        "description": "PRLV TELEPHONE MOBILE ONDO", "is_coming": True}]}]})


def test_announcement_to_review_keeps_the_forecast_amount(db):
    _, forecast = _recurrence(db, "Téléphone Mobile Ondo", 20.00)
    _announce(db, 40.00)   # × 2 : liée, mais sous le seuil par défaut (85)
    db.refresh(forecast)
    assert forecast.csv_id == "woob_coming_bank_0001_ondo"
    assert forecast.needs_review is True
    assert forecast.amount == 20.00 and not forecast.comment


def test_sure_announcement_rewrites_the_forecast_amount(db):
    _, forecast = _recurrence(db, "Téléphone Mobile Ondo", 20.00)
    _announce(db, 20.60)   # + 3 %
    db.refresh(forecast)
    assert forecast.needs_review is not True
    assert forecast.amount == 20.60


@pytest.mark.parametrize("config", [{"auto_pilot_enabled": "false"}, {"auto_link_deviant_recurrences": None}])
def test_changed_amount_needs_autopilot_and_its_box(db, config):
    """Décision D : Auto-Pilote en veille, ou case « montant changé » jamais enregistrée → montants exacts seulement."""
    from app.models import GlobalConfig
    _recurrence(db, "Téléphone Mobile Ondo", 20.00)
    for key, value in config.items():
        row = db.query(GlobalConfig).filter(GlobalConfig.key == key).first()
        if value is None:
            db.delete(row)
        else:
            row.value = value
    db.commit()
    assert check_reconciliation(db, DAY, -20.60, account_id=1, bank_label="PRLV TELEPHONE MOBILE ONDO",
                                csv_id="woob_bank_0001_b") is None


def test_journal_records_which_rule_found_the_link_and_why(db):
    """Étape 5 : la décision du journal garde la règle qui a trouvé la correspondance et le détail de son score."""
    import json
    from app.models import AutopilotDecisionLog
    _recurrence(db, "Téléphone Mobile Ondo", 20.00)
    _announce(db, 40.00)
    log = db.query(AutopilotDecisionLog).filter(AutopilotDecisionLog.decision_type == "reconciliation").one()
    snap = json.loads(log.raw_snapshot)
    assert snap["match_rule"] == "changed_amount"
    detail = snap["score_detail"]
    assert set(detail) == {"text", "date", "amount"}
    assert sum(detail.values()) == log.confidence_score


def test_validating_a_changed_amount_link_marks_its_decision_validated(db):
    """Une liaison « montant changé » à vérifier, validée dans la revue, n'apparaît plus à vérifier dans le journal."""
    from app.models import AutopilotDecisionLog
    from app.services.autopilot_service import validate_review_transaction
    _, forecast = _recurrence(db, "Téléphone Mobile Ondo", 20.00)
    process_incoming_batch(db=db, conn_id=1, preview_data={"accounts": [{"account_id": 1, "transactions": [{
        "csv_id": "woob_bank_0001_ondo", "date_operation": "2026-11-15", "raw_amount": -40.00, "amount": 40.00,
        "raw_description": "PRLV TELEPHONE MOBILE ONDO", "description": "PRLV TELEPHONE MOBILE ONDO"}]}]})
    log = db.query(AutopilotDecisionLog).filter(AutopilotDecisionLog.decision_type == "reconciliation").one()
    assert log.action == "AUTO_RECONCILED_DEVIANT_PENDING_REVIEW"
    validate_review_transaction(db, forecast.id)
    db.refresh(log)
    assert log.action == "AUTO_RECONCILED_DEVIANT"


def test_exact_amount_without_a_shared_word_yields_to_the_line_that_names_the_forecast(db):
    """Une ligne à 40 € qui ne partage aucun mot avec « Assurance Habitation » (40 €) ne lui prend plus sa prévision
    quand une ligne du même relevé la nomme (montant changé) ; chacune retrouve la sienne."""
    from app.services.reconciliation_engine import match_statement_lines
    _, assurance = _recurrence(db, "Assurance Habitation Logis", 40.00)
    _, ondo = _recurrence(db, "Téléphone Mobile Ondo", 20.00)
    lines = [
        {"csv_id": "woob_bank_0001_ondo", "date_operation": "2026-11-14", "raw_amount": -40.00,
         "raw_description": "PRLV TELEPHONE MOBILE ONDO"},
        {"csv_id": "woob_bank_0001_logis", "date_operation": "2026-11-15", "raw_amount": -41.20,
         "raw_description": "PRLV ASSURANCE HABITATION LOGIS"},
    ]
    ondo_res, logis_res = match_statement_lines(db, lines, 1, set())
    assert logis_res["id"] == assurance.id and logis_res["match_rule"] == "changed_amount"
    assert ondo_res["id"] == ondo.id and ondo_res["match_rule"] == "changed_amount"


def test_exact_amount_without_a_shared_word_keeps_the_forecast_nobody_names(db):
    """Personne ne nomme la prévision : le montant exact sans mot commun la garde (libellé bancaire sans nom)."""
    from app.services.reconciliation_engine import match_statement_lines
    _, assurance = _recurrence(db, "Assurance Habitation Logis", 40.00)
    lines = [{"csv_id": "woob_bank_0001_pp", "date_operation": "2026-11-15", "raw_amount": -40.00,
              "raw_description": "PRLV SEPA REF 88412"}]
    (res,) = match_statement_lines(db, lines, 1, set())
    assert res["id"] == assurance.id and res["match_rule"] == "exact_amount"
