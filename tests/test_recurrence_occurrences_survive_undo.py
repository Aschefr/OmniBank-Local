"""
Récurrences (données inventées) : ce que le parcours « hésitations » a trouvé le 11-12.
- « Toutes les suivantes » depuis un mois ancien réécrivait le montant des mois suivants déjà rapprochés avec la banque
  (libellé et catégorie, eux, les suivent toujours).
- Annuler une modification de série remettait la série mais laissait les échéances au nouveau montant.
- Annuler une clôture ou une suppression régénérait les échéances au montant de la série : un montant
  « cette fois seulement » était perdu.
"""
from datetime import date

import pytest
from dateutil.relativedelta import relativedelta
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, ActionHistory, RecurrenceTemplate, Transaction
from app.routers.recurrences import close_template, delete_template, generate_recurrences, update_template
from app.routers.transactions import update_transaction
from app.schemas.api_schemas import RecurrenceCloseRequest, RecurrenceTemplateCreate, TransactionUpdate
from app.services import history_service

DESC = "Abonnement Test"
MONTH = date.today().replace(day=1)


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    s = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    s.add(Account(id=1, name="Courant Test", currency="EUR", is_closed=False, type="Compte courant", initial_balance=1000))
    s.commit()
    yield s
    s.close()
    Base.metadata.drop_all(bind=engine)


def _series(db, amount=30.0):
    """Série mensuelle le 5 : le mois en cours puis les suivants, générés comme dans l'app."""
    tpl = RecurrenceTemplate(description=DESC, amount=amount, type="expense_fixed", category="Abonnements",
                             frequency="Monthly", day_of_month=5, from_account_id=1)
    db.add(tpl)
    db.flush()
    db.add(Transaction(description=DESC, amount=amount, type="expense_fixed", category="Abonnements",
                       date_operation=MONTH.replace(day=5), from_account_id=1, recurrence_id=tpl.id, is_monthly=True))
    db.commit()
    generate_recurrences(template_id=tpl.id, db=db)
    return tpl


def _amounts(db, tpl_id):
    txs = db.query(Transaction).filter(Transaction.recurrence_id == tpl_id).order_by(Transaction.date_operation).all()
    return {t.date_operation.strftime("%Y-%m"): t.amount for t in txs}


def _month(n):
    return (MONTH + relativedelta(months=n)).strftime("%Y-%m")


def _occurrence(db, tpl_id, n):
    return next(t for t in db.query(Transaction).filter(Transaction.recurrence_id == tpl_id)
                if t.date_operation.strftime("%Y-%m") == _month(n))


def _last_action(db):
    return db.query(ActionHistory).order_by(ActionHistory.id.desc()).first()


def _payload(tpl, **change):
    fields = dict(description=tpl.description, amount=tpl.amount, type=tpl.type, category=tpl.category,
                  frequency=tpl.frequency, day_of_month=tpl.day_of_month, from_account_id=tpl.from_account_id)
    fields.update(change)
    return RecurrenceTemplateCreate(**fields)


def test_all_following_spares_reconciled_months(db):
    tpl = _series(db)
    first, second = _occurrence(db, tpl.id, 0), _occurrence(db, tpl.id, 1)
    first.reconciliation_date = second.reconciliation_date = date.today()
    db.commit()
    update_transaction(first.id, TransactionUpdate(amount=32.0), propagate=True, db=db)
    amounts = _amounts(db, tpl.id)
    assert amounts[_month(1)] == 30.0  # rapproché avec la banque : intact
    assert amounts[_month(2)] == 32.0 and amounts[_month(6)] == 32.0


def test_all_following_still_renames_reconciled_months(db):
    """Libellé et catégorie relèvent du classement : un renommage suit aussi les mois rapprochés."""
    tpl = _series(db)
    first, second = _occurrence(db, tpl.id, 0), _occurrence(db, tpl.id, 1)
    first.reconciliation_date = second.reconciliation_date = date.today()
    db.commit()
    update_transaction(first.id, TransactionUpdate(amount=32.0, category="Prêt Test", description="Abonnement Renommé"),
                       propagate=True, db=db)
    db.expire_all()
    second = _occurrence(db, tpl.id, 1)
    assert (second.amount, second.category, second.description) == (30.0, "Prêt Test", "Abonnement Renommé")
    third = _occurrence(db, tpl.id, 2)
    assert (third.amount, third.category) == (32.0, "Prêt Test")


def _with_one_off(db):
    tpl = _series(db)
    _occurrence(db, tpl.id, 2).amount = 35.0  # « cette fois seulement »
    db.commit()
    return tpl, _amounts(db, tpl.id)


def test_undo_series_edit_brings_back_every_amount(db):
    tpl, before = _with_one_off(db)
    update_template(tpl.id, _payload(tpl, amount=45.0), db=db)
    generate_recurrences(db=db)  # l'écran Récurrences relance la génération juste après
    action = _last_action(db)
    assert set(_amounts(db, tpl.id).values()) == {45.0}
    history_service.undo_entry(db, action)
    db.commit()
    assert db.get(RecurrenceTemplate, tpl.id).amount == 30.0
    assert _amounts(db, tpl.id) == before
    history_service.redo_entry(db, action)
    db.commit()
    assert set(_amounts(db, tpl.id).values()) == {45.0}
    assert set(_amounts(db, tpl.id)) == set(before)


def test_undo_close_keeps_one_off_amount(db):
    tpl, before = _with_one_off(db)
    close_template(tpl.id, RecurrenceCloseRequest(closure_date=MONTH + relativedelta(months=1, days=-1)), db=db)
    action = _last_action(db)
    assert _month(2) not in _amounts(db, tpl.id)
    history_service.undo_entry(db, action)
    db.commit()
    assert _amounts(db, tpl.id) == before


def test_undo_delete_keeps_one_off_amount(db):
    tpl, before = _with_one_off(db)
    delete_template(tpl.id, db=db)
    action = _last_action(db)
    assert _amounts(db, tpl.id) == {}
    history_service.undo_entry(db, action)
    db.commit()
    assert _amounts(db, tpl.id) == before
