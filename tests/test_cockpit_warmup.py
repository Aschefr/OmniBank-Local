"""Le Cockpit prêt d'avance : le cycle de fond remplit le cache que la page lit, ne refait rien tant qu'il est frais,
et le renouvelle un peu avant son expiration. Données inventées."""
from datetime import date, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, GlobalConfig, Transaction
from app.profile_manager import get_active_profile
from app.services import cockpit_warmup, stats_cache

TODAY = date.today()


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    session.add(Account(id=1, name="Courant Test", type="Compte courant", initial_balance=1200.0))
    session.add(Account(id=2, name="Livret Test", type="Livret", initial_balance=3000.0))
    session.add(GlobalConfig(key="overview_account_id", value="1"))
    for i in range(40):
        d = TODAY - timedelta(days=i * 3)
        session.add(Transaction(date_saisie=d, date_operation=d, description="Courses Test", amount=42.0,
                                type="expense_var", category="Courses", from_account_id=1, reconciliation_date=d))
    session.commit()
    stats_cache.invalidate()
    try:
        yield session
    finally:
        stats_cache.invalidate()
        session.close()


def _pid():
    return get_active_profile()["id"]


def test_the_cycle_fills_what_the_cockpit_reads(db):
    cockpit_warmup.warm_cockpit(db)
    pid = _pid()
    for key in ("dashboard", "accounts", "cockpit_forecast_summary_1", "cockpit_forecast_tracking_1", "home_point_facts"):
        assert stats_cache.get(pid, key) is not None, key


def test_a_fresh_cache_is_not_computed_again(db, monkeypatch):
    cockpit_warmup.warm_cockpit(db)
    calls = []
    import app.routers.simulator as sim
    monkeypatch.setattr(sim, "get_cockpit_forecast_summary", lambda **kw: calls.append(kw) or {})
    cockpit_warmup.warm_cockpit(db)
    assert calls == []


def test_the_cache_is_renewed_shortly_before_it_expires(db, monkeypatch):
    cockpit_warmup.warm_cockpit(db)
    pid = _pid()
    old = stats_cache._cache[f"{pid}:dashboard"]["ts"]
    for entry in stats_cache._cache.values():
        entry["ts"] -= stats_cache.MAX_TTL_SECONDS - 30  # expire dans 30 s, avant le prochain cycle
    cockpit_warmup.warm_cockpit(db)
    assert stats_cache._cache[f"{pid}:dashboard"]["ts"] > old
    assert stats_cache.age(pid, "cockpit_forecast_summary_1") < 5


def test_no_point_in_organisation_mode(db):
    db.add(GlobalConfig(key="enable_org_mode", value="true"))
    db.commit()
    cockpit_warmup.warm_cockpit(db)
    assert stats_cache.get(_pid(), "home_point_facts") is None
    assert stats_cache.get(_pid(), "cockpit_forecast_summary_1") is not None
