"""
Données inventées, cas réel du 11-12 : une règle « BOUTIQUE PAYMENTS » → « Boutique - Divers », catégorie « Boutique »,
faisait rapprocher tout achat de 8,40 € de la prévision « Boutique - Abonnement Annuel » de 64 € : la catégorie de la
règle lue dans le nom de la prévision valait un nom identique, et un écart ×7,7 passait sous la tolérance ×10.
"""
from datetime import date

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, BankLabelMapping, RecurrenceTemplate, Transaction
from app.services.reconciliation_engine import check_reconciliation, compute_text_score

LABEL = "BOUTIQUE PAYMENTS EUROPE S C A"


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    s = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    s.add(Account(id=1, name="Courant Test", currency="EUR", is_closed=False, type="Compte courant"))
    s.add(BankLabelMapping(raw_pattern=LABEL, clean_description="Boutique - Divers", category="Boutique", is_manual=True))
    tpl = RecurrenceTemplate(id=5, description="Boutique - Abonnement Annuel", amount=64.0, type="expense_fixed",
                             category="Abonnement loisir", frequency="Yearly", day_of_month=19, from_account_id=1)
    s.add(tpl)
    s.add(Transaction(id=50, description="Boutique - Abonnement Annuel", amount=64.0, type="expense_fixed",
                      category="Abonnement loisir", date_operation=date(2026, 12, 19), from_account_id=1, recurrence_id=5,
                      is_yearly=True))
    s.commit()
    yield s
    s.close()
    Base.metadata.drop_all(bind=engine)


def test_rule_category_in_a_forecast_name_is_not_a_name_match(db):
    assert compute_text_score("Boutique - Abonnement Annuel", LABEL, candidate_cat="Abonnement loisir", db=db) < 20


def test_rule_still_matches_the_forecast_it_names(db):
    assert compute_text_score("Boutique - Divers", LABEL, candidate_cat="Abonnement loisir", db=db) == 25
    assert compute_text_score("Achats en ligne", LABEL, candidate_cat="Boutique", db=db) == 25


def test_small_purchase_is_not_linked_to_the_annual_forecast(db):
    match = check_reconciliation(db, date(2026, 12, 14), -8.4, matched_ids=set(), account_id=1, is_coming=True,
                                 bank_label=LABEL, csv_id="woob_coming_test_0")
    assert match is None or match["match_score"] < 60


def test_extreme_gap_is_only_a_suggestion_even_with_the_same_name(db):
    """Même nom exact, mais 8,40 € contre 64 € : l'Auto-Pilote (seuil 60) ne doit pas rattacher de lui-même."""
    match = check_reconciliation(db, date(2026, 12, 18), -8.4, matched_ids=set(), account_id=1,
                                 bank_label="BOUTIQUE - ABONNEMENT ANNUEL", csv_id="woob_test_1")
    assert match is None or (match["match_score"] < 60 and not match.get("auto_committed"))
