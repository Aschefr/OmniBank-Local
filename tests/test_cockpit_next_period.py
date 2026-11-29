"""« Cap sur la prochaine période » : en mode personnel, le mois projeté est celui qui couvre le plus de jours de la
prochaine période de paie, pas le mois calendaire suivant. Données inventées."""
from datetime import date

from app.services import budget_service
from app.services.simulator_engine import _next_pay_period

MONTHS = [{"month": "2026-11"}, {"month": "2026-12"}, {"month": "2027-01"}]


def _cycle(monkeypatch, start, end, kind="cycle", org=False):
    monkeypatch.setattr(budget_service, "is_org_mode", lambda db: org)
    monkeypatch.setattr(budget_service, "budget_period", lambda db, offset, today: {"kind": kind, "start": start, "end": end})


def test_pay_on_the_25th_projects_january(monkeypatch):
    _cycle(monkeypatch, "2026-11-25", "2026-12-24")
    assert _next_pay_period(None, date(2026, 11, 29), MONTHS) == {"index": 2, "start": "2026-12-25", "end": "2027-01-24"}


def test_pay_on_the_first_keeps_next_month(monkeypatch):
    _cycle(monkeypatch, "2026-11-01", "2026-11-30")
    assert _next_pay_period(None, date(2026, 11, 29), MONTHS)["index"] == 1


def test_org_mode_and_calendar_periods_keep_next_month(monkeypatch):
    _cycle(monkeypatch, "2026-11-25", "2026-12-24", org=True)
    assert _next_pay_period(None, date(2026, 11, 29), MONTHS) is None
    _cycle(monkeypatch, "2026-11-01", "2026-11-30", kind="month")
    assert _next_pay_period(None, date(2026, 11, 29), MONTHS) is None


def test_month_beyond_the_projection_keeps_next_month(monkeypatch):
    _cycle(monkeypatch, "2026-11-25", "2026-12-24")
    assert _next_pay_period(None, date(2026, 11, 29), MONTHS[:2]) is None
