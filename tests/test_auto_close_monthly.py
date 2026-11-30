"""
Clôture automatique d'une récurrence mensuelle qui ne passe plus, vécue jour après jour.

Une échéance non prélevée n'est sautée qu'un mois et trois jours après sa date : à ce moment, l'échéance suivante
est déjà passée sans être sautable. La règle « les trois dernières échéances passées sont sautées » ne se
déclenchait donc jamais sur une série mensuelle. Seules comptent désormais les échéances dont le délai est écoulé.
"""
from datetime import date, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, AutopilotDecisionLog, GlobalConfig, RecurrenceTemplate, Transaction
from app.services import stats_cache
from app.services.bank_sync.pending_store import clear_all_pending_sync
from app.services.recurrence_detector import process_auto_skipping

AMOUNT = 12.5


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    s = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    stats_cache.invalidate()
    s.add_all([GlobalConfig(key="auto_pilot_enabled", value="true"), GlobalConfig(key="auto_link_deviant_recurrences", value="true"),
               GlobalConfig(key="auto_skip_unreconciled_recurrences", value="true"),
               GlobalConfig(key="auto_close_unreconciled_recurrences", value="true")])
    s.commit()
    clear_all_pending_sync(s)
    yield s
    clear_all_pending_sync(s)
    s.close()


def _series(db, paid_months):
    """Abonnement à 12,50 € le 6 : de juillet 2026 à mars 2027, pointé les mois donnés, prévu les autres."""
    acc = Account(name="Courant Test", initial_balance=0.0)
    db.add(acc)
    db.commit()
    db.add(Transaction(to_account_id=acc.id, date_operation=date(2026, 6, 30), amount=1000.0, type="income",
                       category="Salaire", description="Salaire", reconciliation_date=date(2026, 6, 30)))
    tpl = RecurrenceTemplate(description="Abonnement Test", amount=AMOUNT, type="expense_fixed", category="Frais",
                             frequency="Monthly", day_of_month=6, from_account_id=acc.id)
    db.add(tpl)
    db.commit()
    for y, m in [(2026, k) for k in range(7, 13)] + [(2027, k) for k in range(1, 4)]:
        d = date(y, m, 6)
        db.add(Transaction(from_account_id=acc.id, date_operation=d, amount=AMOUNT, type="expense_fixed",
                           category="Frais", description=tpl.description, recurrence_id=tpl.id, is_skipped=False,
                           reconciliation_date=d if (y, m) in paid_months else None))
    db.commit()
    balance = 1000.0 - AMOUNT * len(paid_months)
    return acc, tpl, balance


def _live(db, acc, tpl, balance, start, end):
    """Un passage de l'Auto-Pilote par jour ; renvoie le jour de la clôture, ou None."""
    d = start
    while d <= end:
        process_auto_skipping(db, acc.id, bank_balance=balance, current_date=d)
        db.refresh(tpl)
        if tpl.is_closed:
            return d
        d += timedelta(days=1)
    return None


def test_monthly_series_that_stopped_is_closed_after_three_skips(db):
    acc, tpl, balance = _series(db, {(2026, 7), (2026, 8), (2026, 9)})
    closed_on = _live(db, acc, tpl, balance, date(2026, 10, 1), date(2027, 3, 31))
    # Octobre sauté le 09/11, novembre le 09/12, décembre le 09/01 : trois d'affilée, clôture le même jour
    assert closed_on == date(2027, 1, 9)
    left = db.query(Transaction).filter(Transaction.recurrence_id == tpl.id).order_by(Transaction.date_operation).all()
    assert [t.date_operation for t in left][-1] == date(2026, 12, 6)  # les prévisions suivantes sont retirées
    assert [t.is_skipped for t in left if t.reconciliation_date is None] == [True, True, True]
    log = db.query(AutopilotDecisionLog).filter(AutopilotDecisionLog.decision_type == "recurrence_close").one()
    assert log.entity_id == tpl.id


def test_a_paid_month_in_between_keeps_the_series_open(db):
    acc, tpl, balance = _series(db, {(2026, 7), (2026, 8), (2026, 9), (2026, 11)})
    assert _live(db, acc, tpl, balance, date(2026, 10, 1), date(2027, 2, 10)) is None
