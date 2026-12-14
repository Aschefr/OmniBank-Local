"""Paie attendue : une seule règle (simulateur, « Prochaine paie » affichée, assistant)."""
from app.services.finance_engine import expected_pay, pays_from_history


def _year(start_amount=2500.0):
    pays = {(2025, m): start_amount for m in range(12, 13)}
    pays.update({(2026, m): start_amount for m in range(1, 12)})
    pays[(2026, 6)] = 3700.0          # demi-13e mois
    pays[(2026, 11)] = 3770.0
    pays[(2025, 12)] = 2466.27
    return pays


def test_same_month_last_year_once_a_year_is_known():
    assert expected_pay(_year(), {}, 2026, 12, 2864.55) == 2466.27
    assert expected_pay(_year(), {}, 2027, 6, 2864.55) == 3700.0


def test_median_before_a_full_year_and_fallback_without_pays():
    short = {(2026, 9): 2500.0, (2026, 10): 2600.0, (2026, 11): 3770.0}
    assert expected_pay(short, {}, 2026, 12, 2956.67) == 2600.0
    assert expected_pay({}, {}, 2026, 12, 1800.0) == 1800.0


def test_amount_typed_by_hand_wins():
    assert expected_pay(_year(), {(2026, 12): 2700.0}, 2026, 12, 2864.55) == 2700.0


def test_history_reading_skips_placeholders():
    pays, overrides = pays_from_history([
        {"date": "2026-12-28", "amount": None, "is_placeholder": True, "logical_period": "2026-12"},
        {"date": "2026-11-27", "amount": 3768.91, "logical_period": "2026-11"},
        {"date": "2026-12-20", "amount": 2700.0, "is_override": True, "logical_period": "2026-12"},
    ])
    assert pays == {(2026, 11): 3768.91, (2026, 12): 2700.0} and overrides == {(2026, 12): 2700.0}


def test_end_of_cycle_is_the_day_before_pay():
    from datetime import date
    from app.services.simulator_engine import end_of_cycle_balance
    months = [{"month": "2026-12", "baseline_end_balance": 2431.84, "income_pay": 2466.27},
              {"month": "2027-01", "baseline_end_balance": 2600.0, "income_pay": 2500.0}]
    assert end_of_cycle_balance(months, date(2026, 12, 29)) == -34.43
    assert end_of_cycle_balance(months, date(2027, 1, 2)) == 2431.84      # paie de début de mois : fin du mois d'avant
    assert end_of_cycle_balance(months, None) == 2431.84                  # sans paie : fin du mois
    # paie de début du mois en cours (à venir ou en retard) : fin de ce mois sans sa paie, jamais vide
    assert end_of_cycle_balance(months, date(2026, 12, 6)) == -34.43
