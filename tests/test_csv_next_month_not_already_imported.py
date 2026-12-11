"""
Relevés importés mois après mois (données inventées) : le salaire, le loyer ou un abonnement d'octobre, mêmes
libellé et montant qu'en septembre, étaient pris pour l'opération de septembre déjà importée (« déjà traitée »,
tolérance de 30 jours) et n'étaient jamais enregistrés. Une opération déjà liée à une ligne d'un relevé importé
ne l'est, comme pour la synchronisation en ligne, qu'à quelques jours près.
"""
from datetime import date

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, Transaction
from app.services.reconciliation_engine import check_reconciliation

SALARY = "VIR SALAIRE ACME CORP"
RENT = "PRLV LOYER RESIDENCE - FONCIA"


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    s = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    s.add(Account(id=1, name="Courant Test", currency="EUR", is_closed=False, type="Compte courant"))
    s.commit()
    yield s
    s.close()
    Base.metadata.drop_all(bind=engine)


def _imported(db, label, amount, day, csv_id, income=False):
    tx = Transaction(description=label, raw_description=label, amount=amount, date_operation=day,
                     type="income" if income else "expense_var", category="Divers",
                     to_account_id=1 if income else None, from_account_id=None if income else 1,
                     csv_id=csv_id, reconciliation_date=date(2026, 10, 3))
    db.add(tx)
    db.commit()
    return tx


@pytest.mark.parametrize("label,amount,sept,octo,income", [
    (SALARY, 2400.0, date(2026, 9, 1), date(2026, 10, 1), True),
    (RENT, 750.0, date(2026, 9, 2), date(2026, 10, 2), False),
])
def test_next_month_line_from_a_statement_is_new(db, label, amount, sept, octo, income):
    _imported(db, label, amount, sept, "csv_septembre_0", income)
    match = check_reconciliation(db, octo, amount if income else -amount, matched_ids=set(), account_id=1,
                                 bank_label=label, csv_id="csv_octobre_0")
    assert match is None


def test_same_line_in_an_overlapping_statement_is_still_recognised(db):
    first = _imported(db, RENT, 750.0, date(2026, 9, 2), "csv_septembre_0")
    match = check_reconciliation(db, date(2026, 9, 2), -750.0, matched_ids=set(), account_id=1,
                                 bank_label=RENT, csv_id="csv_chevauchant_0")
    assert match and match["id"] == first.id and match["already_reconciled"]
