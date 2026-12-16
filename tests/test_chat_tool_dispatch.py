"""
tests/test_chat_tool_dispatch.py — L'aiguillage unique des outils de l'assistant et les bugs corrigés à l'étape 5.
"""
from datetime import date

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, GlobalConfig, RecurrenceTemplate, Transaction
from app.services.chat.tools.dispatch import UnknownTool, run_tool

engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
Session = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture
def db():
    Base.metadata.create_all(bind=engine)
    s = Session()
    s.add_all([
        GlobalConfig(key="base_currency", value="EUR"),
        GlobalConfig(key="main_account_id", value="2"),
        Account(id=1, name="Livret A", type="Livret", initial_balance=1000.0, is_closed=False),
        Account(id=2, name="Compte Courant", type="Compte courant", initial_balance=500.0, is_closed=False),
    ])
    s.add_all([
        Transaction(date_operation=date(2026, 11, 3), description="Boulangerie du coin", amount=12.0,
                    type="expense_var", from_account_id=2),
        Transaction(date_operation=date(2026, 11, 4), description="Boulangerie du coin", amount=8.0,
                    type="expense_var", from_account_id=1),
    ])
    s.commit()
    try:
        yield s
    finally:
        s.close()
        Base.metadata.drop_all(bind=engine)


def test_unknown_tool_is_refused(db):
    with pytest.raises(UnknownTool):
        run_tool(db, "no_such_tool", {})


def test_search_can_be_limited_to_an_account_by_name(db):
    everything = run_tool(db, "search_transactions", {"description_query": "Boulangerie"})
    one_account = run_tool(db, "search_transactions", {"description_query": "Boulangerie", "account": "compte courant"})
    by_id = run_tool(db, "search_transactions", {"description_query": "Boulangerie", "account_id": 1})
    assert len(everything["transactions"]) == 2
    assert [t["amount"] for t in one_account["transactions"]] == [12.0]
    assert [t["amount"] for t in by_id["transactions"]] == [8.0]


def test_search_gives_count_and_totals_beyond_the_limit(db):
    """Cumul d'une catégorie sur l'année (prod 15/12) : le modèle additionnait la liste tronquée à la main."""
    result = run_tool(db, "search_transactions", {"description_query": "Boulangerie", "limit": 1})
    assert result["transactions_shown"] == 1 and len(result["transactions"]) == 1
    assert result["matching_count"] == 2
    assert result["totals_by_type_euros"] == {"expense_var": 20.0}


def test_envelope_switched_to_yearly_keeps_its_ceiling_and_annual_base(db):
    """Le modèle passe le plafond en « amount » (champ du dépôt) : la carte le range en monthly_amount, et la borne
    annuelle de l'Auto-Pilote suit le nouveau plafond annuel."""
    from app.models import Budget, BudgetCategory
    from app.services.chat.tools import to_card_action
    db.add(Budget(id=7, name="Alimentation", monthly_amount=380.0, period="monthly", base_annual_amount=4560.0))
    db.add(BudgetCategory(budget_id=7, category_name="Alimentation"))
    db.commit()
    action, params = to_card_action("manage_envelope", {"operation": "update", "name": "Alimentation",
                                                        "amount": 2345.72, "period": "yearly"})
    assert action == "update_budget_envelope" and params["monthly_amount"] == 2345.72 and "amount" not in params
    assert run_tool(db, action, params, force_write=True)["success"]
    b = db.get(Budget, 7)
    assert (b.monthly_amount, b.period, b.base_annual_amount) == (2345.72, "yearly", 2345.72)


def test_write_tool_only_writes_once_validated(db):
    args = {"amount": 120, "description": "Assurance habitation", "frequency": "Yearly", "category": "Assurances",
            "type": "expense_fixed", "day_of_month": 12, "start_date": "2027-03-12"}
    pending = run_tool(db, "create_recurrence_template", args)
    assert pending.get("pending_validation") and db.query(RecurrenceTemplate).count() == 0
    assert run_tool(db, "create_recurrence_template", args, force_write=True)["success"]
    assert db.query(RecurrenceTemplate).count() == 1


def test_new_recurrence_follows_its_start_date_and_the_main_account(db):
    run_tool(db, "create_recurrence_template",
             {"amount": -120, "description": "Assurance habitation", "frequency": "Yearly", "category": "Assurances",
              "type": "expense_fixed", "start_date": "2027-03-12"}, force_write=True)
    run_tool(db, "create_recurrence_template",
             {"amount": 150, "description": "Aide familiale", "frequency": "Monthly", "category": "Revenus",
              "type": "income", "day_of_month": 5}, force_write=True)
    charge = db.query(RecurrenceTemplate).filter_by(description="Assurance habitation").one()
    income = db.query(RecurrenceTemplate).filter_by(description="Aide familiale").one()
    # Une charge annuelle de mars tombe en mars, le 12, et son montant reste positif comme à l'écran
    assert (charge.month_of_year, charge.day_of_month, charge.amount) == (3, 12, 120.0)
    assert (charge.from_account_id, charge.to_account_id) == (2, None)
    # Un revenu arrive sur le compte principal
    assert (income.from_account_id, income.to_account_id, income.day_of_month) == (None, 2, 5)


def test_loans_taxes_and_variable_health_costs_are_not_subscriptions():
    from app.services.chat.tools.recurring_audit import charge_kind
    assert charge_kind("Prêt 25 ans", "Maison des Lilas") == "loan_or_housing"
    assert charge_kind("Logement", "Loyer Appartement") == "loan_or_housing"
    assert charge_kind("Impots", "Taxe Foncière") == "tax"
    assert charge_kind("Santé", "Kiné", [25.0, 48.0, 31.5]) == "variable_health"
    # Contracts that can be cancelled or renegotiated stay subscriptions
    assert charge_kind("Mutuelle", "Mutuelle Santé", [42.0, 42.0]) == "subscription"
    assert charge_kind("Assurance", "Assurance du prêt habitat") == "subscription"
    assert charge_kind("Abonnements", "Netflix") == "subscription"
