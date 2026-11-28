"""
Tendances fusionnée dans la Synthèse : solde jour par jour de plusieurs comptes, moyennes sur la période et les comptes
choisis en haut de la page, période « tout l'historique ». Données inventées.
"""
import pytest
from datetime import date, timedelta
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, Transaction
from app.routers import stats

COURANT, LIVRET, LDD = 1, 2, 3
TODAY = date.today()


@pytest.fixture
def db(monkeypatch):
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    session.add(Account(id=COURANT, name="Compte Courant", initial_balance=1000.0))
    session.add(Account(id=LIVRET, name="Livret Test", initial_balance=500.0))
    session.add(Account(id=LDD, name="LDD Test", initial_balance=200.0))

    def tx(days_ago, amount, typ, src, dst, cat):
        session.add(Transaction(date_operation=TODAY - timedelta(days=days_ago), description=cat, amount=amount,
                                type=typ, category=cat, from_account_id=src, to_account_id=dst))

    tx(40, 2000.0, "income", None, COURANT, "Salaire")
    tx(30, 300.0, "transfer", COURANT, LIVRET, "Virement interne")
    tx(20, 100.0, "transfer", LIVRET, LDD, "Virement interne")
    tx(10, 60.0, "expense_var", COURANT, None, "Courses")
    tx(400, 50.0, "expense_var", COURANT, None, "Ancienne dépense")
    session.commit()

    monkeypatch.setattr(stats, "get_active_profile", lambda: {"id": "test_synthese_trends"})
    monkeypatch.setattr(stats.stats_cache, "get", lambda *a, **k: None)
    monkeypatch.setattr(stats.stats_cache, "set", lambda *a, **k: None)
    yield session
    session.close()


def test_balance_of_two_savings_accounts_ignores_transfers_between_them(db):
    res = stats.get_trends(f"{LIVRET},{LDD}", db=db)
    hist = {h["date"]: h["balance"] for h in res["history"]}
    assert res["current_balance"] == 500.0 + 200.0 + 300.0
    # Le virement Livret → LDD ne change pas le total des deux
    day = (TODAY - timedelta(days=20)).isoformat()
    assert hist[day] == 1000.0


def test_single_account_balance_unchanged(db):
    assert stats.get_trends(str(LIVRET), db=db)["current_balance"] == 500.0 + 300.0 - 100.0
    assert stats.get_trends("total", db=db)["current_balance"] == 1700.0 + 2000.0 - 60.0 - 50.0


def test_unknown_accounts(db):
    assert "error" in stats.get_trends("98,99", db=db)


def test_rhythm_on_chosen_period_and_accounts(db):
    start = TODAY - timedelta(days=59)
    res = stats.get_rhythm(lookback="6m", account_id=None, sensitivity=5, account_ids=str(COURANT),
                           date_start=start.isoformat(), date_end=TODAY.isoformat(), db=db)
    assert res["nbDays"] == 60
    days_in_month = 365.25 / 12
    assert res["income"] == round(2000.0 / 60 * days_in_month, 2)
    # Le virement vers le livret sort du compte courant ; la dépense d'il y a 400 jours est hors période
    assert res["variable"] == round((300.0 + 60.0) / 60 * days_in_month, 2)


def test_rhythm_between_two_followed_accounts_counts_nothing(db):
    start = TODAY - timedelta(days=59)
    res = stats.get_rhythm(lookback="6m", account_id=None, sensitivity=5, account_ids=f"{LIVRET},{LDD}",
                           date_start=start.isoformat(), date_end=TODAY.isoformat(), db=db)
    days_in_month = 365.25 / 12
    # Les deux livrets n'ont d'opérations que depuis 30 jours : la moyenne se fait sur ces 31 jours, pas sur 60
    assert res["nbDays"] == 31
    assert res["income"] == round(300.0 / 31 * days_in_month, 2)
    assert res["variable"] == 0.0


def test_all_history_period_starts_at_first_operation(db):
    res = stats.get_categories_by_month(months=0, db=db)
    first = TODAY - timedelta(days=400)
    assert res["months"][0] == f"{first.year:04d}-{first.month:02d}"
    assert res["months"][-1] == f"{TODAY.year:04d}-{TODAY.month:02d}"


def test_reconciled_balance_matches_sidebar_rule(db):
    # Une opération pas encore rapprochée compte dans « Tous les montants », pas dans « Rapprochés seulement »
    db.add(Transaction(date_operation=TODAY - timedelta(days=1), description="Achat", amount=24.0, type="expense_var",
                       category="Courses", from_account_id=COURANT, reconciliation_date=None))
    for t in db.query(Transaction).filter(Transaction.description != "Achat").all():
        t.reconciliation_date = t.date_operation
    db.commit()
    assert stats.get_trends(str(COURANT), db=db)["current_balance"] == 1000.0 + 2000.0 - 300.0 - 60.0 - 50.0 - 24.0
    assert stats.get_trends(str(COURANT), reconciled="reconciled", db=db)["current_balance"] == 1000.0 + 2000.0 - 300.0 - 60.0 - 50.0
