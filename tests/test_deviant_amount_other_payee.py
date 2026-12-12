"""
Deux créanciers sous un même libellé bancaire, prélevés le même jour (deux impôts du même service public) : un débit
au montant déjà payé ailleurs sous ce libellé, hors de la récurrence, n'est pas une échéance de cette récurrence au
montant changé. Il reste une opération à part, que la règle de libellé nomme et que la promotion des récurrences
reconnaît au troisième mois.
"""
from datetime import date

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.models import Account, Base, GlobalConfig, RecurrenceTemplate, Transaction
from app.services import stats_cache
from app.services.reconciliation_engine import check_reconciliation

LABEL = "SERVICE DES IMPOTS EXEMPLE"
BANK_DAY = date(2026, 12, 15)


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    stats_cache.invalidate()
    session.add_all([
        Account(id=1, name="Courant", type="Compte courant", initial_balance=1000.0),
        GlobalConfig(key="auto_pilot_enabled", value="true"),
        GlobalConfig(key="auto_link_deviant_recurrences", value="true"),
    ])
    session.commit()
    yield session
    session.close()


@pytest.fixture
def tax(db):
    """« Taxe locale » à 72 € le 15, déjà débitée sous le libellé ; sa prévision de décembre attend."""
    tpl = RecurrenceTemplate(description="Taxe locale", amount=72.0, type="expense_fixed", category="Impots",
                             frequency="Monthly", day_of_month=15, from_account_id=1)
    db.add(tpl)
    db.flush()
    for month, amount in ((10, 72.0), (11, 14.0)):
        db.add(Transaction(description="Taxe locale", amount=amount, type="expense_fixed", category="Impots",
                           date_operation=date(2026, month, 15), from_account_id=1, recurrence_id=tpl.id,
                           reconciliation_date=date(2026, month, 15), raw_description=LABEL,
                           csv_id=f"woob_bank_0001_tax{month}"))
    forecast = Transaction(description="Taxe locale", amount=72.0, type="expense_fixed", category="Impots",
                           date_operation=BANK_DAY, from_account_id=1, recurrence_id=tpl.id)
    db.add(forecast)
    db.commit()
    return forecast


def _one_off(db, day, amount, label=LABEL):
    """Impôt d'une autre activité, pointé sous le même libellé, sans récurrence."""
    db.add(Transaction(description="Impot activite", amount=amount, type="expense_fixed", category="Impots",
                       date_operation=day, from_account_id=1, reconciliation_date=day, raw_description=label,
                       csv_id=f"woob_bank_0001_other{day.isoformat()}"))
    db.commit()


def _bank_line(db, amount):
    return check_reconciliation(db, BANK_DAY, -amount, account_id=1, is_coming=True, bank_label=LABEL,
                                csv_id="woob_coming_bank_0001_dec")


def test_amount_already_paid_to_another_payee_is_not_linked(db, tax):
    _one_off(db, date(2026, 10, 15), 10.0)
    _one_off(db, date(2026, 11, 16), 10.0)
    assert _bank_line(db, 10.0) is None


def test_changed_amount_with_no_other_payee_still_links(db, tax):
    _one_off(db, date(2026, 10, 15), 10.0)
    rec = _bank_line(db, 14.0)
    assert rec and rec["id"] == tax.id and rec["is_amount_deviant"]


def test_same_amount_under_another_bank_label_does_not_block(db, tax):
    _one_off(db, date(2026, 11, 16), 10.0, label="PHARMACIE DU CENTRE")
    rec = _bank_line(db, 10.0)
    assert rec and rec["id"] == tax.id


def test_old_payment_outside_the_window_does_not_block(db, tax):
    _one_off(db, date(2026, 6, 15), 10.0)
    rec = _bank_line(db, 10.0)
    assert rec and rec["id"] == tax.id
