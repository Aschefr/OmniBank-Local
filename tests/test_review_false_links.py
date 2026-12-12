"""
Débits annoncés pris pour autre chose (relevé de fin novembre 2026, données inventées ici) :
1. un achat Amazon de 12,49 € lié à la cotisation de la banque à 12,50 € sur le seul montant, alors que la récurrence
   n'a aucun libellé bancaire connu et que le libellé AMAZON n'a jamais payé que des achats Amazon ;
2. deux achats Amazon du même jour : le second marqué « doublon possible » du premier, une autre ligne de la banque ;
3. des prévisions suggérées sans rapport : « Livres Amazon » 8,99 € pour un achat Amazon de 27 €, un abonnement
   iCloud à 2,99 € payé par PayPal pour un paiement PayPal de 118,40 €.
"""
import json
from datetime import date, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Account, AutopilotDecisionLog, GlobalConfig, RecurrenceTemplate, Transaction
from app.services.autopilot_service import find_candidate_forecasts_for_tx, process_incoming_batch
from app.services.reconciliation_engine import check_reconciliation
from tests.autopilot_helpers import autopilot_on

DAY = date(2026, 12, 1)
AMAZON = "AMAZON PAYMENTS EUROPE S C A"
PAYPAL = "PayPal Europe S.a.r.l. et Cie S.C.A"


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    s = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    s.add_all([GlobalConfig(key="auto_pilot_enabled", value="true"),
               GlobalConfig(key="auto_pilot_confidence_threshold", value="80"),
               Account(id=1, name="Courant Test", currency="EUR", is_closed=False, type="Compte courant")])
    s.commit()
    autopilot_on(s)
    yield s
    s.close()
    Base.metadata.drop_all(bind=engine)


def _tpl(db, label, amount, category):
    t = RecurrenceTemplate(description=label, amount=amount, type="expense_fixed", category=category,
                           frequency="Monthly", from_account_id=1)
    db.add(t)
    db.flush()
    return t


def _op(db, label, amount, category, day, raw=None, tpl=None, reconciled=True, csv=None, typ="expense_var"):
    t = Transaction(description=label, raw_description=raw, amount=amount, type=typ, category=category,
                    date_operation=day, date_saisie=day, from_account_id=1, recurrence_id=tpl.id if tpl else None,
                    reconciliation_date=day if reconciled else None, csv_id=csv, needs_review=False)
    db.add(t)
    db.flush()
    return t


def _amazon_history(db):
    for k in range(3):
        d = DAY - timedelta(days=20 + 9 * k)
        _op(db, "Amazon", 20.0 + k, "Amazon", d, raw=AMAZON, csv=f"woob_test_amz_{k}")


def _fee_forecast(db):
    fee = _tpl(db, "Cotisation Compte Banque Test", 12.5, "Frais de compte")
    return _op(db, fee.description, 12.5, "Frais de compte", DAY + timedelta(days=3), tpl=fee, reconciled=False,
               typ="expense_fixed")


def _coming(db, amount, csv):
    return check_reconciliation(db, DAY, -amount, matched_ids=set(), account_id=1, is_coming=True, bank_label=AMAZON,
                                csv_id=csv, exact_only=False)


def test_amazon_purchase_not_linked_to_bank_fee_on_amount_alone(db):
    _amazon_history(db)
    _fee_forecast(db)
    db.commit()
    assert _coming(db, 12.49, "woob_coming_test_amz_new") is None


def test_amount_alone_still_links_without_contrary_history(db):
    # Libellé jamais vu : le montant reste le meilleur indice, comme avant
    forecast = _fee_forecast(db)
    db.commit()
    assert (_coming(db, 12.49, "woob_coming_test_amz_new") or {}).get("id") == forecast.id


def test_manual_entry_still_waits_for_its_debit(db):
    # Une opération saisie à la main (un cadeau payé chez Amazon) attend son débit, quel que soit le libellé
    _amazon_history(db)
    gift = _op(db, "Cadeau anniversaire", 12.49, "Cadeaux", DAY + timedelta(days=1), reconciled=False)
    db.commit()
    assert (_coming(db, 12.49, "woob_coming_test_amz_new") or {}).get("id") == gift.id


def _line(amount, raw, csv, category):
    return {"date_operation": DAY.isoformat(), "description": raw.title(), "raw_description": raw, "amount": amount,
            "raw_amount": -amount, "is_reconciled": False, "already_reconciled": False, "matched_db_id": None,
            "category": category, "csv_id": csv, "account_id": 1, "is_coming": True, "smart_suggested": True,
            "smart_source": "category_match", "smart_confidence": 0.95}


def test_two_amazon_purchases_same_day_are_not_duplicates(db):
    _amazon_history(db)
    db.commit()
    preview = {"accounts": [{"account_id": 1, "account_name": "Courant Test", "transactions": [
        _line(47.9, AMAZON, "woob_coming_test_a1", "Amazon"),
        _line(27.0, AMAZON, "woob_coming_test_a2", "Amazon")]}]}
    process_incoming_batch(db, 1, preview, restore_point=False)
    second = db.query(Transaction).filter(Transaction.csv_id == "woob_coming_test_a2").one()
    log = db.query(AutopilotDecisionLog).filter(AutopilotDecisionLog.entity_id == second.id).one()
    snap = json.loads(log.raw_snapshot)
    assert snap["suspected_duplicate_forecast_id"] is None and snap["decision_reason"] != "suspected_duplicate"
    assert second.amount == 27.0 and not second.needs_review


def _review_line(db, amount, raw, csv):
    return _op(db, raw.title(), amount, "Dépenses diverses", DAY, raw=raw, reconciled=False, csv=csv)


def test_no_books_suggestion_for_a_bigger_amazon_purchase(db):
    books = _tpl(db, "Livres Amazon", 8.99, "Abonnements")
    _op(db, "Livres Amazon", 8.99, "Abonnements", DAY + timedelta(days=10), tpl=books, reconciled=False)
    big = _review_line(db, 27.0, AMAZON, "woob_coming_test_b1")
    close = _review_line(db, 9.6, AMAZON, "woob_coming_test_b2")
    db.commit()
    assert find_candidate_forecasts_for_tx(db, big) == []
    # Montant proche : la suggestion reste utile
    assert [c["description"] for c in find_candidate_forecasts_for_tx(db, close)] == ["Livres Amazon"]


def test_no_small_paypal_subscription_suggested_for_a_big_paypal_payment(db):
    icloud = _tpl(db, "Apple - iCloud Test", 2.99, "Abonnements")
    for k in range(1, 4):
        _op(db, "Apple - iCloud Test", 2.99, "Abonnements", DAY - timedelta(days=30 * k), raw=PAYPAL, tpl=icloud,
            csv=f"woob_test_icloud_{k}")
    _op(db, "Apple - iCloud Test", 2.99, "Abonnements", DAY + timedelta(days=8), tpl=icloud, reconciled=False)
    big = _review_line(db, 118.4, PAYPAL, "woob_coming_test_p1")
    same = _review_line(db, 2.99, PAYPAL, "woob_coming_test_p2")
    db.commit()
    assert find_candidate_forecasts_for_tx(db, big) == []
    assert [c["description"] for c in find_candidate_forecasts_for_tx(db, same)] == ["Apple - iCloud Test"]


def test_no_generic_store_suggestion_beyond_a_close_proportion(db):
    """Un achat Amazon de 15,99 € ne propose plus « Audible » à 9,95 € : 6 € d'écart restent sous 15 €, mais c'est
    38 % de plus, et seul le nom de l'enseigne les relie (même garde-fou que le moteur)."""
    audible = _tpl(db, "Audible Amazon", 9.95, "Abonnements")
    _op(db, "Audible Amazon", 9.95, "Abonnements", DAY + timedelta(days=15), tpl=audible, reconciled=False)
    line = _review_line(db, 15.99, AMAZON, "woob_coming_test_g1")
    db.commit()
    assert find_candidate_forecasts_for_tx(db, line) == []


def test_one_suggestion_per_recurrence(db):
    """Les échéances de deux mois voisins d'une même récurrence ne prennent plus deux des trois places proposées."""
    tpl = _tpl(db, "Cotisation Banque Valmont", 16.00, "Banque")
    _op(db, "Cotisation Banque Valmont", 16.00, "Banque", DAY + timedelta(days=3), tpl=tpl, reconciled=False)
    _op(db, "Cotisation Banque Valmont", 16.00, "Banque", DAY - timedelta(days=27), tpl=tpl, reconciled=False)
    line = _review_line(db, 16.00, "PRLV BANQUE VALMONT COTISATION", "woob_coming_test_c1")
    db.commit()
    found = find_candidate_forecasts_for_tx(db, line)
    assert len(found) == 1 and found[0]["date_operation"] == str(DAY + timedelta(days=3))
