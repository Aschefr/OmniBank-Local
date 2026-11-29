"""Le Journal a les mêmes périodes que le Cockpit et les Budgets : du jour de paie à la veille de la paie suivante.
Avant, il partait du lendemain de la paie et allait jusqu'à la paie suivante incluse. Dates et montants inventés."""
from datetime import date, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, Transaction
from app.services.budget_service import budget_period, pay_periods

TODAY = date(2026, 6, 12)


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    s = sessionmaker(bind=engine)()
    s.add(Account(id=1, name="Courant Test", type="Compte courant", initial_balance=500.0))
    for d in (date(2026, 2, 6), date(2026, 3, 6), date(2026, 4, 3), date(2026, 5, 6), date(2026, 6, 5)):
        s.add(Transaction(date_saisie=d, date_operation=d, description="Salaire Test", amount=2100.0, type="income",
                          category="Salaire", to_account_id=1, reconciliation_date=d, is_salary=True))
    s.commit()
    yield s
    s.close()


def test_the_journal_periods_are_the_cockpit_periods(db):
    periods = pay_periods(db, TODAY)
    assert periods, "aucune période de paie"
    for k, p in enumerate(periods):
        b = budget_period(db, -k, TODAY)
        assert (p["start"], p["end"]) == (b["start"], b["end"]), k


def test_a_period_starts_on_pay_day_and_ends_the_day_before_the_next(db):
    periods = pay_periods(db, TODAY)
    for newer, older in zip(periods, periods[1:]):
        assert date.fromisoformat(older["end"]) + timedelta(days=1) == date.fromisoformat(newer["start"])
    assert periods[0]["start"] == "2026-06-05"
