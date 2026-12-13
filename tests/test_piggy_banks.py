"""Tirelires : un seul calcul de leur solde (écran Budgets, reste à vivre, soldes disponibles des comptes,
débordement sur l'épargne, assistant)."""
from datetime import date, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.models import Account, Base, Budget, BudgetAllocation, GlobalConfig, Transaction
from app.services import budget_service as bs
from app.services import finance_engine as fe
from app.services.chat import figures

TODAY = date.today()


@pytest.fixture
def db(monkeypatch):
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    s = sessionmaker(bind=engine)()
    s.add_all([Account(id=1, name="Courant", type="checking", initial_balance=500.0),
               Account(id=2, name="Livret", type="savings", initial_balance=3000.0),
               GlobalConfig(key="main_account_id", value="1")])
    s.commit()
    monkeypatch.setattr(fe, "predict_next_paycheck", lambda db: {"date": TODAY + timedelta(days=10), "amount": 2000.0,
                                                                  "history": []})
    yield s
    s.close()


def _bank(db, name, goal=1000.0, **kw):
    b = Budget(name=name, monthly_amount=goal, period="indefinite", envelope_type="savings", **kw)
    db.add(b)
    db.commit()
    return b


def _tx(db, budget, amount, typ, frm=None, to=None, **kw):
    db.add(Transaction(date_operation=TODAY - timedelta(days=3), description="t", amount=amount, type=typ,
                       from_account_id=frm, to_account_id=to, budget_id=budget.id,
                       reconciliation_date=TODAY - timedelta(days=2), **kw))
    db.commit()


def test_one_balance_for_every_screen(db):
    voyage = _bank(db, "Voyage")
    db.add_all([BudgetAllocation(budget_id=voyage.id, amount=400.0, date=TODAY, account_id=2),
                BudgetAllocation(budget_id=voyage.id, amount=150.0, date=TODAY),        # sans compte -> principal
                BudgetAllocation(budget_id=voyage.id, amount=-50.0, date=TODAY, account_id=2)])
    db.commit()
    _tx(db, voyage, 200.0, "income", to=1)                    # versement sur le compte principal
    _tx(db, voyage, -80.0, "expense_var", frm=1)              # retrait payé depuis le compte principal
    _tx(db, voyage, 999.0, "income", to=1, cross_profile_status="pending")   # partagée, pas encore acceptée

    banks = fe.piggy_banks(db)
    assert banks[voyage.id]["balance"] == 620.0               # 400 + 150 - 50 + 200 - 80
    assert fe.piggy_banks_on_account(banks, 1) == 270.0        # 150 + 200 - 80
    assert fe.piggy_banks_on_account(banks, 2) == 350.0        # 400 - 50

    screen = next(b for b in bs.get_budget_status_data(db=db, period_filter="all", cycle_offset=0)["budgets"]
                  if b["id"] == voyage.id)
    assert (screen["funded"], screen["withdrawn"], screen["balance"]) == (750.0, 130.0, 620.0)
    accounts = fe.get_accounts_available_balances(db)
    assert accounts[1]["savings_allocated"] == 270.0 and accounts[2]["savings_allocated"] == 350.0
    assert figures.piggy_banks(db)["total"] == 620.0


def test_envelope_limited_to_accounts_ignores_other_accounts(db):
    livret = _bank(db, "Livret seul", account_ids="[2]")
    _tx(db, livret, 300.0, "income", to=2)
    _tx(db, livret, 120.0, "income", to=1)                    # hors des comptes de l'enveloppe
    assert fe.piggy_banks(db)[livret.id]["balance"] == 300.0


def test_overflow_is_the_same_on_sidebar_and_budgets(db):
    a, b = _bank(db, "A"), _bank(db, "B")
    db.add_all([BudgetAllocation(budget_id=a.id, amount=300.0, date=TODAY, account_id=2),
                BudgetAllocation(budget_id=b.id, amount=-100.0, date=TODAY, account_id=2)])   # tirelire à découvert
    db.commit()
    banks = fe.piggy_banks(db)
    assert fe.savings_overflow(50.0, banks) is None
    over = fe.savings_overflow(-120.0, banks)
    assert over == {"overflow_amount": 120.0, "total_savings": 300.0, "fully_consumed": False}
    assert fe.savings_overflow(-300.0, banks)["fully_consumed"] is True


def test_closed_piggy_banks_are_left_out(db):
    old = _bank(db, "Vieille", is_closed=True)
    db.add(BudgetAllocation(budget_id=old.id, amount=500.0, date=TODAY, account_id=1))
    db.commit()
    assert fe.piggy_banks(db) == {}
    assert fe.get_accounts_available_balances(db)[1]["savings_allocated"] == 0.0
