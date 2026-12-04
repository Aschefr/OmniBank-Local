"""Liens entre opérations et récurrences.

- Quand le montant d'une récurrence change, ses prévisions encore à l'ancien montant suivent. Avant, une récurrence
  passée de 72,50 à 31,90 € pouvait garder des mois de prévisions à 72,50 €.
- Le rattachement automatique d'une opération pointée à une récurrence de même montant laisse une trace dans le
  journal de l'Auto-Pilote, s'annule, et la détection ne la remet plus dedans.
- « Retirer de la série » sort une opération pointée de sa récurrence.
Montants, libellés et dates inventés."""
from datetime import date, timedelta

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, ActionHistory, AutopilotDecisionLog, GlobalConfig, RecurrenceTemplate, Transaction
from app.services import stats_cache

TODAY = date.today()


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    stats_cache.invalidate()
    try:
        yield session
    finally:
        stats_cache.invalidate()
        session.close()


def _setup(db, amount=72.50):
    acc = Account(name="Compte courant", type="Compte courant", initial_balance=1000.0)
    db.add(acc)
    db.add(GlobalConfig(key="auto_promote_recurrences", value="true"))
    db.add(GlobalConfig(key="auto_pilot_enabled", value="true"))  # interrupteur général
    db.flush()
    tpl = RecurrenceTemplate(description="Box Fibrenet", amount=amount, type="expense_fixed", category="Télécoms",
                             frequency="Monthly", day_of_month=8, from_account_id=acc.id, is_closed=False)
    db.add(tpl)
    db.commit()
    return acc, tpl


def _forecast(db, acc, tpl, months_ahead, amount=None, **kw):
    d = TODAY + timedelta(days=30 * months_ahead)
    tx = Transaction(date_saisie=TODAY, date_operation=d, description=tpl.description, amount=amount or tpl.amount,
                     type="expense_fixed", category=tpl.category, from_account_id=acc.id, recurrence_id=tpl.id, **kw)
    db.add(tx)
    db.commit()
    return tx


def _bank_line(db, acc, days_ago, amount, raw, name, recurrence_id=None, tx_type="expense_var", n=[0]):
    n[0] += 1
    d = TODAY - timedelta(days=days_ago)
    tx = Transaction(date_saisie=d, date_operation=d, description=name, raw_description=raw, amount=amount,
                     type=tx_type, category="Télécoms", from_account_id=acc.id, reconciliation_date=d,
                     csv_id=f"woob_rl_{n[0]}", recurrence_id=recurrence_id)
    db.add(tx)
    db.commit()
    return tx


def _amounts(db, txs):
    for t in txs:
        db.refresh(t)
    return [t.amount for t in txs]


# ── Les prévisions suivent le montant de la récurrence ──

def test_a_new_payment_recorded_by_hand_brings_the_forecasts_to_its_price(db):
    from app.routers.transactions import create_transaction
    from app.schemas.api_schemas import TransactionCreate
    acc, tpl = _setup(db)
    plain = [_forecast(db, acc, tpl, m) for m in (1, 2, 3)]
    edited = _forecast(db, acc, tpl, 4, amount=80.00)  # modifiée à la main : elle garde son montant
    announced = _forecast(db, acc, tpl, 5, raw_description="FIBRENET PRLV 9911")  # liée à une annonce de la banque
    create_transaction(TransactionCreate(date_operation=TODAY, description="Box Fibrenet", amount=31.90,
                                         type="expense_fixed", from_account_id=acc.id, recurrence_id=tpl.id,
                                         reconciliation_date=TODAY), db)
    db.refresh(tpl)
    assert tpl.amount == 31.90
    assert _amounts(db, plain) == [31.90, 31.90, 31.90]
    assert _amounts(db, [edited, announced]) == [80.00, 72.50]


def test_the_new_year_wizard_brings_the_existing_forecasts_to_the_new_amount(db):
    from app.routers.recurrences import wizard_generate
    from app.schemas.api_schemas import WizardGenerateRequest, WizardTemplateUpdate
    acc, tpl = _setup(db)
    plain = [_forecast(db, acc, tpl, m) for m in (1, 2)]
    wizard_generate(WizardGenerateRequest(target_year=TODAY.year, updates=[WizardTemplateUpdate(id=tpl.id, renew=True, amount=31.90)],
                                          new_templates=[], generate_instances=False), db)
    assert _amounts(db, plain) == [31.90, 31.90]


def test_the_chat_tool_brings_the_forecasts_to_the_new_amount(db):
    from app.services.chat.tools.write_tools import update_recurrence_template_tool
    acc, tpl = _setup(db)
    plain = [_forecast(db, acc, tpl, m) for m in (1, 2)]
    res = update_recurrence_template_tool(db, template_id=tpl.id, amount=31.90, force_write=True)
    assert res["success"]
    assert _amounts(db, plain) == [31.90, 31.90]


def test_reconciled_and_skipped_payments_keep_their_amount(db):
    from app.services.recurrence_links import follow_amount
    acc, tpl = _setup(db)
    paid = _bank_line(db, acc, 20, 72.50, "FIBRENET PRLV 9911", "Box Fibrenet", tpl.id, "expense_fixed")
    skipped = _forecast(db, acc, tpl, 1, is_skipped=True)
    tpl.amount = 31.90
    assert follow_amount(db, tpl, 72.50) == 0
    assert _amounts(db, [paid, skipped]) == [72.50, 72.50]


# ── Rattachement automatique : tracé, annulable, pas refait ──

def _attach_case(db):
    from app.services.recurrence_detector import process_recurrence_promotions
    acc, tpl = _setup(db, 31.90)
    _bank_line(db, acc, 40, 31.90, "FIBRENET PRLV 9911", "Box Fibrenet", tpl.id, "expense_fixed")
    stray = _bank_line(db, acc, 10, 31.90, "FIBRENET PRLV 9912", "Fibrenet option")
    process_recurrence_promotions(db, acc.id)
    db.commit()
    db.refresh(stray)
    return acc, tpl, stray


def test_an_automatic_attach_is_logged_in_the_journal_and_history(db):
    acc, tpl, stray = _attach_case(db)
    assert stray.recurrence_id == tpl.id and stray.type == "expense_fixed"
    dec = db.query(AutopilotDecisionLog).filter(AutopilotDecisionLog.decision_type == "recurrence_attach").one()
    assert dec.entity_id == stray.id and dec.entity_type == "transaction"
    assert db.query(ActionHistory).filter(ActionHistory.entity_id == stray.id,
                                          ActionHistory.user_name == "Automatisme (Rattachement récurrence)").count() == 1


def test_undoing_the_attach_takes_the_operation_out_for_good(db):
    from app.services.autopilot_service import rollback_autopilot_decision
    from app.services.recurrence_detector import process_recurrence_promotions
    acc, tpl, stray = _attach_case(db)
    dec = db.query(AutopilotDecisionLog).filter(AutopilotDecisionLog.decision_type == "recurrence_attach").one()
    rollback_autopilot_decision(db, dec.id)
    db.refresh(stray)
    assert stray.recurrence_id is None and stray.type == "expense_var"
    process_recurrence_promotions(db, acc.id)
    db.commit()
    db.refresh(stray)
    assert stray.recurrence_id is None
    assert db.query(AutopilotDecisionLog).filter(AutopilotDecisionLog.decision_type == "recurrence_attach").count() == 1


def test_the_journal_shows_the_attach_as_a_fixed_cost(db):
    from app.services.autopilot_service import get_autopilot_decisions_feed
    acc, tpl, stray = _attach_case(db)
    item = next(d for d in get_autopilot_decisions_feed(db)["items"] if d["decision_type"] == "recurrence_attach")
    assert item["label"] == "Fibrenet option" and item["amount"] == -31.90
    assert item["details"]["template_description"] == "Box Fibrenet"


# ── Retirer de la série ──

def test_remove_from_series_frees_a_reconciled_operation(db):
    from app.routers.recurrences import detach_transaction_from_recurrence
    from app.services.recurrence_detector import process_recurrence_promotions
    acc, tpl = _setup(db, 31.90)
    _bank_line(db, acc, 40, 31.90, "FIBRENET PRLV 9911", "Box Fibrenet", tpl.id, "expense_fixed")
    stray = _bank_line(db, acc, 10, 31.90, "FIBRENET PRLV 9912", "Fibrenet option", tpl.id, "expense_fixed")
    res = detach_transaction_from_recurrence(stray.id, db)
    assert res["template_description"] == "Box Fibrenet" and res["action_id"]
    db.refresh(stray)
    assert stray.recurrence_id is None and stray.type == "expense_var"
    process_recurrence_promotions(db, acc.id)
    db.commit()
    db.refresh(stray)
    assert stray.recurrence_id is None


def test_undoing_remove_from_series_puts_it_back(db):
    from app.routers.recurrences import detach_transaction_from_recurrence
    from app.services.history_service import undo_action
    from app.services.recurrence_links import detached_tx_ids
    acc, tpl = _setup(db, 31.90)
    stray = _bank_line(db, acc, 10, 31.90, "FIBRENET PRLV 9912", "Fibrenet option", tpl.id, "expense_fixed")
    res = detach_transaction_from_recurrence(stray.id, db)
    undo_action(db, db.get(ActionHistory, res["action_id"]))
    db.commit()
    db.refresh(stray)
    assert stray.recurrence_id == tpl.id and stray.type == "expense_fixed"
    assert stray.id not in detached_tx_ids(db)


def test_a_forecast_cannot_leave_its_series(db):
    from app.routers.recurrences import detach_transaction_from_recurrence
    acc, tpl = _setup(db)
    fc = _forecast(db, acc, tpl, 1)
    with pytest.raises(HTTPException):
        detach_transaction_from_recurrence(fc.id, db)
