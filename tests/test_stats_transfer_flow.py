"""
Synthèse filtrée sur un compte : les transferts gardent leur sens (reçus / envoyés) dans « transfer_flow », pour que
les graphiques montrent ce qui entre et sort d'un livret qui n'a que des virements. Données inventées.
"""
import pytest
from datetime import date
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, Transaction
from app.routers import stats

COURANT, LIVRET, LDD = 1, 2, 3


@pytest.fixture
def db(monkeypatch):
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    for aid, name in ((COURANT, "Compte Courant"), (LIVRET, "Livret Test"), (LDD, "LDD Test")):
        session.add(Account(id=aid, name=name, initial_balance=0.0))

    def tx(day, amount, typ, src, dst, cat="Virement interne"):
        session.add(Transaction(date_operation=day, description=cat, amount=amount, type=typ, category=cat,
                                from_account_id=src, to_account_id=dst))

    tx(date(2026, 10, 3), 500.0, "transfer", COURANT, LIVRET)     # reçu par le livret
    tx(date(2026, 11, 4), 400.0, "transfer", COURANT, LIVRET)     # reçu par le livret
    tx(date(2026, 11, 20), 150.0, "transfer", LIVRET, COURANT)    # envoyé par le livret
    tx(date(2026, 11, 21), 80.0, "transfer", LIVRET, LDD)         # entre deux livrets
    tx(date(2026, 11, 22), 30.0, "transfer", LIVRET, None)        # sortie vers un compte non suivi
    tx(date(2026, 10, 9), 42.0, "expense_var", COURANT, None, "Courses")
    session.commit()

    monkeypatch.setattr(stats, "get_active_profile", lambda: {"id": "test_transfer_flow"})
    monkeypatch.setattr(stats.stats_cache, "get", lambda *a, **k: None)
    monkeypatch.setattr(stats.stats_cache, "set", lambda *a, **k: None)
    yield session
    session.close()


def _flow(db, account_ids):
    res = stats.get_categories_by_month(year=2026, account_ids=account_ids, db=db)
    return res, res.get("transfer_flow")


def test_savings_account_sees_money_in_and_out(db):
    res, flow = _flow(db, str(LIVRET))
    assert flow["in"]["2026-10"] == 500.0
    assert flow["in"]["2026-11"] == 400.0
    assert flow["out"]["2026-11"] == 150.0 + 80.0 + 30.0
    assert flow["out"]["2026-10"] == 0.0
    # Le tableau montre le sens : reçu en plus, envoyé en moins
    tr = res["by_type"]["transfer"]
    assert tr["signed"] is True
    assert tr["totals_per_month"]["2026-10"] == 500.0
    assert tr["totals_per_month"]["2026-11"] == 400.0 - 150.0 - 80.0 - 30.0
    assert tr["grand_total"] == 500.0 + 400.0 - 150.0 - 80.0 - 30.0
    assert tr["annual_by_cat"]["Virement interne"]["2026"] == tr["grand_total"]


def test_transfer_between_two_filtered_accounts_is_neither_in_nor_out(db):
    res, flow = _flow(db, f"{LIVRET},{LDD}")
    assert flow["out"]["2026-11"] == 150.0 + 30.0
    assert flow["in"]["2026-11"] == 400.0
    # Le virement Livret → LDD n'apparaît pas dans le tableau des deux livrets
    assert res["by_type"]["transfer"]["totals_per_month"]["2026-11"] == 400.0 - 150.0 - 30.0


def test_current_account_sends_what_the_savings_receive(db):
    _, flow = _flow(db, str(COURANT))
    assert flow["out"]["2026-10"] == 500.0
    assert flow["in"]["2026-11"] == 150.0


def test_no_account_filter_has_no_flow(db):
    res, flow = _flow(db, None)
    assert flow is None
    # Tous les comptes : montants sans signe, comme avant
    assert "signed" not in res["by_type"]["transfer"]
    assert res["by_type"]["transfer"]["grand_total"] == 500.0 + 400.0 + 150.0 + 80.0 + 30.0
