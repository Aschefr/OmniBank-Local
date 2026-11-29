"""
Annuler une liaison de l'Auto-Pilote : la ligne de la banque libérée part dans « Opérations à vérifier » (elle
attendait le relevé suivant sans être montrée), la prévision défaite n'y est plus proposée, et le journal raconte
ce qui a suivi. Données inventées.
"""
import json
from datetime import date, datetime, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.models import Account, AutopilotDecisionLog, Base, RecurrenceTemplate, Transaction
from app.services import stats_cache
from app.services.autopilot_followup import decision_history
from app.services.autopilot_service import get_autopilot_decisions_feed, get_review_queue, rollback_autopilot_decision
from app.services.history_service import record_action, snapshot_entity

BANK_CSV = "woob_coming_bank_0001_z"
GATEWAY = "PAYPAL EUROPE TEST"


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    stats_cache.invalidate()
    session.add(Account(id=1, name="Courant Test", type="Compte courant", initial_balance=1000.0))
    session.commit()
    yield session
    session.close()


def _link(db, coming=True, bank_date=None):
    """L'Auto-Pilote lie une ligne PayPal de 32,50 € à la prévision « Box Test » du même montant."""
    day = date.today() + timedelta(days=6)
    tpl = RecurrenceTemplate(description="Box Test", amount=32.5, type="expense_fixed", category="Telecoms",
                             frequency="Monthly", day_of_month=day.day, from_account_id=1)
    db.add(tpl)
    db.flush()
    forecast = Transaction(description="Box Test", amount=32.5, type="expense_fixed", category="Telecoms",
                           date_operation=day, from_account_id=1, recurrence_id=tpl.id, csv_id="9001")
    db.add(forecast)
    db.commit()
    before = snapshot_entity(forecast)
    forecast.csv_id, forecast.raw_description = BANK_CSV if coming else "woob_bank_0001_z", GATEWAY
    if not coming:
        forecast.reconciliation_date = date.today()
    db.flush()
    record_action(db, "transaction", forecast.id, "UPDATE", before, snapshot_entity(forecast), user_name="test")
    bank = {"date_operation": (bank_date or date.today() + timedelta(days=1)).isoformat(), "description": GATEWAY,
            "raw_description": GATEWAY, "amount": 32.5, "raw_amount": -32.5, "csv_id": forecast.csv_id,
            "account_id": 1, "is_coming": coming, "matched_db_id": forecast.id}
    decision = AutopilotDecisionLog(
        batch_id="b1", decision_type="reconciliation", action="LINKED_COMING" if coming else "AUTO_COMMIT",
        entity_type="transaction", entity_id=forecast.id, conn_id=1, account_id=1, confidence_score=90.0,
        raw_snapshot=json.dumps({"bank_tx": bank, "before": before, "after": snapshot_entity(forecast),
                                 "matched_db_id": forecast.id, "is_coming": coming}, default=str),
    )
    db.add(decision)
    db.commit()
    return forecast, decision


def _review_tx(db):
    return db.query(Transaction).filter(Transaction.csv_id.like("woob_%"), Transaction.recurrence_id.is_(None)).one()


def test_undoing_a_coming_link_sends_the_bank_line_to_review(db):
    forecast, decision = _link(db)
    res = rollback_autopilot_decision(db, decision.id)
    db.refresh(forecast)
    assert (forecast.csv_id, forecast.reconciliation_date, forecast.raw_description) == ("9001", None, None)
    line = _review_tx(db)
    assert (line.csv_id, line.description, line.amount, line.type) == (BANK_CSV, GATEWAY, 32.5, "expense_var")
    assert line.needs_review is True and line.reconciliation_date is None  # à venir : pas pointée
    assert (line.from_account_id, line.to_account_id) == (1, None)
    assert res["line_to_review"]["tx_id"] == line.id
    assert [r["id"] for r in get_review_queue(db)] == [line.id]


def test_a_booked_line_comes_back_pointed(db):
    _, decision = _link(db, coming=False, bank_date=date.today() - timedelta(days=2))
    rollback_autopilot_decision(db, decision.id)
    assert _review_tx(db).reconciliation_date == date.today()


def test_line_already_carried_by_another_operation_is_not_duplicated(db):
    forecast, decision = _link(db)
    snap = json.loads(decision.raw_snapshot)
    snap["bank_tx"]["csv_id"] = "woob_coming_bank_0001_other"
    decision.raw_snapshot = json.dumps(snap)
    db.add(Transaction(description="Déjà là", amount=32.5, type="expense_var", date_operation=date.today(),
                       from_account_id=1, csv_id="woob_coming_bank_0001_other"))
    db.commit()
    res = rollback_autopilot_decision(db, decision.id)
    assert "line_to_review" not in res
    assert db.query(Transaction).count() == 2


def test_the_refused_forecast_is_not_proposed_again(db):
    forecast, decision = _link(db)
    rollback_autopilot_decision(db, decision.id)
    item = get_review_queue(db)[0]
    assert forecast.id not in [c.get("id") for c in item["candidate_forecasts"]]


def test_history_tells_what_followed(db):
    forecast, decision = _link(db)
    rollback_autopilot_decision(db, decision.id)
    db.refresh(decision)
    events = decision_history(db, decision, json.loads(decision.raw_snapshot))
    assert [e["kind"] for e in events] == ["undone", "line_in_review"]
    assert events[0]["forecast"]["description"] == "Box Test"
    assert events[1]["via"] == "review"
    # Nommée et validée depuis « Opérations à vérifier »
    line = _review_tx(db)
    before = snapshot_entity(line)
    line.description, line.category, line.needs_review = "Plugin Test", "Musique", False
    db.flush()
    record_action(db, "transaction", line.id, "UPDATE", before, snapshot_entity(line), user_name="Auto-Pilote (Revue validée)")
    db.commit()
    events = decision_history(db, decision, json.loads(decision.raw_snapshot))
    assert events[-1] == {"kind": "line_saved", "at": events[-1]["at"], "tx_id": line.id, "description": "Plugin Test",
                          "category": "Musique", "via": "review"}
    feed = get_autopilot_decisions_feed(db)["items"][0]
    assert [e["kind"] for e in feed["history"]] == ["undone", "line_saved"]


def test_active_decision_has_no_history(db):
    _, decision = _link(db)
    assert get_autopilot_decisions_feed(db)["items"][0]["history"] == []


def test_api_keeps_the_history(db):
    from app.schemas.api_schemas import AutopilotDecisionFeedOut
    _, decision = _link(db)
    rollback_autopilot_decision(db, decision.id)
    out = AutopilotDecisionFeedOut(**get_autopilot_decisions_feed(db)).model_dump()
    assert [e["kind"] for e in out["items"][0]["history"]] == ["undone", "line_in_review"]
