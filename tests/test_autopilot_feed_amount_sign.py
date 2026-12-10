"""
Journal d'audit Auto-Pilote : quand le relevé bancaire n'a pas laissé de montant brut dans la décision,
le montant est repris de l'opération (stockée sans signe). Une dépense doit alors s'afficher en négatif,
une recette en positif.
"""

from datetime import datetime, date, timezone

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, Transaction, AutopilotDecisionLog
from app.services.autopilot_service import get_autopilot_decisions_feed


@pytest.fixture
def db_session():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    db = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    db.add(Account(name="Compte Courant", initial_balance=1000.0))
    db.commit()
    yield db
    db.close()


def test_amount_taken_from_operation_keeps_expense_sign(db_session):
    account = db_session.query(Account).first()
    expense = Transaction(from_account_id=account.id, date_saisie=date(2026, 10, 1), date_operation=date(2026, 10, 2),
                          description="Boulangerie Exemple", amount=6.80, type="expense_var")
    income = Transaction(to_account_id=account.id, date_saisie=date(2026, 10, 1), date_operation=date(2026, 10, 3),
                         description="Remboursement Exemple", amount=25.00, type="income")
    db_session.add_all([expense, income])
    db_session.commit()
    when = datetime(2026, 10, 3, 8, 0, tzinfo=timezone.utc)
    db_session.add_all([
        AutopilotDecisionLog(batch_id="b1", decision_type="categorization", action="AUTO_COMMIT", entity_type="transaction",
                             entity_id=expense.id, account_id=account.id, confidence_score=90.0, created_at=when),
        AutopilotDecisionLog(batch_id="b1", decision_type="categorization", action="AUTO_COMMIT", entity_type="transaction",
                             entity_id=income.id, account_id=account.id, confidence_score=90.0, created_at=when),
    ])
    db_session.commit()

    amounts = {item["entity_id"]: item["amount"] for item in get_autopilot_decisions_feed(db_session, limit=10)["items"]}
    assert amounts[expense.id] == pytest.approx(-6.80)
    assert amounts[income.id] == pytest.approx(25.00)
