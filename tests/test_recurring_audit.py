"""L'outil « abonnements et anomalies » de l'assistant ne compte que les prélèvements réels, ne prend pas les
achats courants pour des abonnements, et repère un changement de formule : une charge qui s'arrête, une autre qui
démarre dans la même catégorie. Avant, la question « quel est le nouveau prélèvement de mes frais de compte ? »
restait sans réponse. Libellés, montants et dates inventés."""
from datetime import date, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, RecurrenceTemplate, Transaction
from app.services.chat.chat_orchestrator import _visible_answer, detect_mentioned_month_year
from app.services.chat.tools.recurring_audit import recurring_charges

TODAY = date(2026, 6, 20)


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    session.add(Account(id=1, name="Courant Test", type="Compte courant", initial_balance=1000.0))
    session.commit()
    try:
        yield session
    finally:
        session.close()


def _tpl(db, name, amount, category):
    t = RecurrenceTemplate(description=name, amount=amount, type="expense_fixed", category=category, frequency="Monthly",
                           day_of_month=4, from_account_id=1, is_closed=False)
    db.add(t)
    db.flush()
    return t


def _op(db, name, amount, day, category, tpl=None, paid=True, raw=None):
    db.add(Transaction(description=name, raw_description=raw or (name.upper() if paid else None), amount=amount,
                       type="expense_fixed" if tpl else "expense_var", category=category, date_operation=day,
                       date_saisie=day, from_account_id=1, recurrence_id=tpl.id if tpl else None,
                       reconciliation_date=day if paid else None))


def test_a_plan_change_is_found(db):
    old = _tpl(db, "Cotisation Banque Test", 12.0, "Frais de compte")
    for d in (date(2026, 1, 4), date(2026, 2, 4), date(2026, 3, 4)):
        _op(db, old.description, 12.0, d, "Frais de compte", old)
    for d in (date(2026, 4, 4), date(2026, 5, 4), date(2026, 6, 4), date(2026, 7, 4)):  # plus prélevée
        _op(db, old.description, 12.0, d, "Frais de compte", old, paid=False)
    for d in (date(2026, 4, 16), date(2026, 5, 16)):
        _op(db, "Formule Essentielle", 8.0, d, "Frais de compte", raw="FORMULE ESSENTIELLE")
    db.commit()
    r = recurring_charges(db, TODAY)
    stopped = r["stopped_or_late_recurring_charges"]
    assert [s["description"] for s in stopped] == ["Cotisation Banque Test"]
    assert stopped[0]["last_paid"] == "2026-03-04" and stopped[0]["still_planned_ahead"] == 1
    assert [u["description"] for u in r["unregistered_subscriptions"]] == ["Formule Essentielle"]
    rep = r["possible_replacements"]
    assert len(rep) == 1 and rep[0]["replaced_by"] == "Formule Essentielle" and rep[0]["new_amount_euros"] == 8.0
    # La cotisation arrêtée n'est pas présentée comme un abonnement en cours
    assert "Cotisation Banque Test" not in [s["description"] for s in r["detected_subscriptions"]]


def test_everyday_purchases_are_not_subscriptions(db):
    for d, amount in ((date(2026, 3, 3), 41.0), (date(2026, 4, 2), 61.5), (date(2026, 5, 3), 73.4), (date(2026, 6, 2), 58.0)):
        _op(db, "Carburant", amount, d, "Carburant", raw="X1234 STATION TEST")
    db.commit()
    r = recurring_charges(db, TODAY)
    assert r["detected_subscriptions"] == [] and r["price_increases_detected"] == []


def test_two_debits_need_the_same_amount(db):
    _op(db, "Péage Test", 34.6, date(2026, 5, 15), "Péages", raw="PEAGE TEST")
    _op(db, "Péage Test", 9.8, date(2026, 6, 15), "Péages", raw="PEAGE TEST")
    db.commit()
    assert recurring_charges(db, TODAY)["unregistered_subscriptions"] == []


def test_a_price_change_needs_a_stable_price_first(db):
    tpl = _tpl(db, "Musique Test", 9.99, "Abonnements")
    for d, amount in ((date(2026, 3, 12), 9.99), (date(2026, 4, 12), 9.99), (date(2026, 5, 12), 9.99), (date(2026, 6, 12), 11.99)):
        _op(db, tpl.description, amount, d, "Abonnements", tpl)
    db.commit()
    r = recurring_charges(db, TODAY)
    ch = r["price_increases_detected"]
    assert len(ch) == 1 and ch[0]["old_amount_euros"] == 9.99 and ch[0]["new_amount_euros"] == 11.99
    assert [s["amount_euros"] for s in r["detected_subscriptions"]] == [11.99]


def test_the_answer_period_ignores_a_bare_year_and_the_reasoning():
    answer = "<think>Impôts - Complément 2025, en mars 2025</think>Rien d'anormal sur Impôts - Complément 2025."
    assert _visible_answer(answer).startswith("Rien")
    assert detect_mentioned_month_year(_visible_answer(answer), 2026, 11, require_month=True) == (2026, 11)
    assert detect_mentioned_month_year("Vos dépenses d'octobre 2025", 2026, 11, require_month=True) == (2025, 10)
