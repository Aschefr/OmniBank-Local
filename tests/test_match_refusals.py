"""Refus de liaison faits dans le sas : gardés côté serveur et respectés partout (décision A), et catégorie d'une ligne
rapprochée dans le sas (décision B). Données inventées."""
from datetime import date, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.models import Account, Base, Transaction
from app.services.bank_sync.import_engine import re_evaluate_preview_data
from app.services.bank_sync.match_refusals import load_refusals, remember_refusals
from app.services.reconciliation_engine import match_statement_lines, matched_line_category


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()


def _setup(db):
    acc = Account(name="Courant", initial_balance=0.0)
    db.add(acc)
    db.commit()
    day = date.today() - timedelta(days=2)
    forecast = Transaction(description="Club Sport Vitaform", amount=29.90, type="expense_fixed", category="Loisirs",
                           date_operation=day, from_account_id=acc.id)
    db.add(forecast)
    db.commit()
    line = {"csv_id": "woob_bk_R1_aaaaaaaaaaaa", "date_operation": day.isoformat(), "raw_amount": -29.90,
            "raw_description": "PRLV VITAFORM", "description": "PRLV VITAFORM"}
    return acc, forecast, line


def test_refusal_is_kept_and_applies_to_the_announcement_too(db):
    _acc, forecast, line = _setup(db)
    remember_refusals(db, [{"csv_id": "woob_coming_bk_R1_aaaaaaaaaaaa", "db_id": forecast.id}])
    refusals = load_refusals(db)
    assert refusals["woob_coming_bk_R1_aaaaaaaaaaaa"] == {forecast.id}
    assert refusals["woob_bk_R1_aaaaaaaaaaaa"] == {forecast.id}


def test_statement_does_not_offer_a_refused_forecast_again(db):
    acc, forecast, line = _setup(db)
    assert match_statement_lines(db, [line], acc.id, set())[0]["id"] == forecast.id
    remember_refusals(db, [{"csv_id": line["csv_id"], "db_id": forecast.id}])
    assert match_statement_lines(db, [line], acc.id, set(), excluded_by_csv=load_refusals(db))[0] is None


def test_review_recalculation_uses_stored_refusals_without_the_browser_list(db):
    acc, forecast, line = _setup(db)
    remember_refusals(db, [{"csv_id": line["csv_id"], "db_id": forecast.id}])
    preview = {"accounts": [{"account_id": acc.id, "transactions": [dict(line, amount=29.90, is_coming=False)]}]}
    out = re_evaluate_preview_data(db, preview)
    assert out["accounts"][0]["transactions"][0]["matched_db_id"] is None


def test_refusal_is_forgotten_once_the_line_is_reconciled(db):
    acc, forecast, line = _setup(db)
    remember_refusals(db, [{"csv_id": line["csv_id"], "db_id": forecast.id}])
    db.add(Transaction(description="Vitaform", amount=29.90, type="expense_var", date_operation=date.today(),
                       from_account_id=acc.id, csv_id=line["csv_id"], reconciliation_date=date.today()))
    db.commit()
    remember_refusals(db, [])
    assert load_refusals(db) == {}


def test_review_shows_the_category_of_the_matched_operation_unless_chosen_by_hand():
    match = {"id": 1, "category": "Loisirs"}
    assert matched_line_category({"category": "Dépenses diverses"}, match) == "Loisirs"
    assert matched_line_category({"category": "Sport", "smart_is_manual": True}, match) == "Sport"
    assert matched_line_category({"category": "Sport"}, {"id": 1, "category": None}) == "Sport"
