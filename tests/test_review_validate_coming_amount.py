"""
Prélèvement annoncé par la banque, relié à une prévision d'un autre montant et laissé « à vérifier » :
l'Auto-Pilote garde le montant prévu en attendant le débit ; le valider applique tout de suite celui de la banque.
"""
from datetime import date, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.models import Account, Base, GlobalConfig, RecurrenceTemplate, Transaction
from app.services import stats_cache
from app.services.autopilot_service import get_review_queue, process_incoming_batch, validate_review_transaction
from tests.autopilot_helpers import autopilot_on

DAY = date.today() + timedelta(days=3)


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    stats_cache.invalidate()
    session.add(Account(id=1, name="Courant", type="Compte courant", initial_balance=1000.0))
    autopilot_on(session, commit=False)
    # Seuil au-dessus du score de la liaison : elle reste « à vérifier », comme le forfait Sosh
    session.add(GlobalConfig(key="auto_reconcile_threshold", value="95"))
    session.commit()
    yield session
    session.close()


def _forecast(db, name, amount):
    tpl = RecurrenceTemplate(description=name, amount=amount, type="expense_fixed", category="Telecoms",
                             frequency="Monthly", day_of_month=DAY.day, from_account_id=1)
    db.add(tpl)
    db.flush()
    forecast = Transaction(description=name, amount=amount, type="expense_fixed", category="Telecoms",
                           date_operation=DAY, from_account_id=1, recurrence_id=tpl.id)
    db.add(forecast)
    db.commit()
    return forecast


def _announce(db, amount, label="PRLV FORFAIT MOBILE ONDO"):
    process_incoming_batch(db=db, conn_id=1, preview_data={"accounts": [{"account_id": 1, "transactions": [{
        "csv_id": "woob_coming_bank_0001_ondo", "date_operation": DAY.isoformat(), "raw_amount": -amount,
        "amount": amount, "raw_description": label, "description": label, "is_coming": True}]}]})


def test_validating_an_announced_debit_takes_the_bank_amount(db):
    forecast = _forecast(db, "Forfait Mobile Ondo", 14.99)
    _announce(db, 20.99)
    db.refresh(forecast)
    (item,) = [i for i in get_review_queue(db) if i["id"] == forecast.id]
    assert (forecast.amount, item["bank_amount"], item["forecast_amount"]) == (14.99, 20.99, 14.99)

    validate_review_transaction(db, forecast.id)
    db.refresh(forecast)

    assert forecast.amount == 20.99
    assert forecast.comment == "Auto-ajusté : 14.99 € → 20.99 €"
    assert forecast.needs_review is False
    # Toujours une annonce : pointée seulement au débit
    assert forecast.reconciliation_date is None


def test_validating_an_ordinary_line_keeps_its_amount(db):
    """Une ligne déjà débitée porte déjà le montant de la banque : rien à changer."""
    forecast = _forecast(db, "Forfait Mobile Ondo", 14.99)
    process_incoming_batch(db=db, conn_id=1, preview_data={"accounts": [{"account_id": 1, "transactions": [{
        "csv_id": "woob_bank_0001_ondo", "date_operation": DAY.isoformat(), "raw_amount": -20.99, "amount": 20.99,
        "raw_description": "PRLV FORFAIT MOBILE ONDO", "description": "PRLV FORFAIT MOBILE ONDO"}]}]})
    db.refresh(forecast)
    amount_before = forecast.amount

    validate_review_transaction(db, forecast.id)
    db.refresh(forecast)

    assert forecast.amount == amount_before
