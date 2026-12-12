"""Livre de chiffres de l'assistant : chaque chiffre est calculé ici une seule fois, à partir des services de l'appli,
puis repris tel quel par le résumé de départ (chat_briefing) et par les outils.
"""
from datetime import date
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from app.models import Account, Budget, BudgetAllocation, Transaction

_LOAN_WORDS = ("prêt", "pret", "emprunt", "loan", "crédit", "credit")
_SAVINGS_TYPE_WORDS = ("livret", "épargne", "epargne", "savings")
_SAVINGS_NAME_WORDS = ("livret", "épargne", "epargne", "csl", "ldd", "lep", "pel", "cel")
VITAL_DAILY_ALLOWANCE = 15.0  # plancher réaliste pour l'alimentation et les trajets, par jour jusqu'à la paie


def _not_pending_cross_profile():
    return (Transaction.cross_profile_status == None) | (Transaction.cross_profile_status != "pending")  # noqa: E711


def pay_period(db: Session, today: Optional[date] = None) -> dict:
    """Prochaine paie, reste à vivre jusqu'à elle, jours restants et plafond par jour (moteur de l'appli)."""
    from app.services.finance_engine import calculate_rest_to_live, predict_next_paycheck
    today = today or date.today()
    paycheck = predict_next_paycheck(db)
    next_pay_date = paycheck.get("date")
    rtl = calculate_rest_to_live(db, today, next_pay_date)
    days = max(1, (next_pay_date - today).days) if isinstance(next_pay_date, date) else 30
    return {"paycheck": paycheck, "next_pay_date": next_pay_date, "pay_amount": paycheck.get("amount", 0.0),
            "rest_to_live": rtl, "days_until_paycheck": days,
            "daily_budget": round(rtl / days, 2) if rtl > 0 else 0.0}


def split_accounts(db: Session, balances: Dict[int, float], main_acc=None) -> dict:
    """Comptes ouverts hors compte principal et hors crédits : livrets d'épargne d'un côté, autres comptes de l'autre.
    L'épargne disponible ne compte que les livrets (soldes pointés positifs)."""
    savings, secondary = [], []
    for acc in db.query(Account).filter(Account.is_closed == False).all():  # noqa: E712
        if main_acc and acc.id == main_acc.id:
            continue
        acc_type = (acc.type or "").lower()
        acc_name = (acc.name or "").lower()
        if any(k in acc_type for k in _LOAN_WORDS):
            continue
        if any(k in acc_type for k in _SAVINGS_TYPE_WORDS) or any(k in acc_name for k in _SAVINGS_NAME_WORDS):
            savings.append(acc)
        else:
            secondary.append(acc)
    return {"savings": savings, "secondary": secondary,
            "available_savings": sum(max(balances.get(a.id, 0.0), 0.0) for a in savings)}


def piggy_banks(db: Session, account_id: Optional[int] = None) -> dict:
    """Tirelires (enveloppes d'épargne ouvertes) : montant mis de côté dans chacune et total positif.
    account_id : ne compter que ce qui est posé sur ce compte (ou sans compte), pour la prévision du compte principal."""
    goals: List[dict] = []
    total = 0.0
    signed_total = 0.0
    for sb in db.query(Budget).filter(Budget.envelope_type == "savings", Budget.is_closed == False).all():  # noqa: E712
        allocs = db.query(BudgetAllocation).filter(BudgetAllocation.budget_id == sb.id)
        txs = db.query(Transaction).filter(Transaction.budget_id == sb.id, _not_pending_cross_profile())
        if account_id is not None:
            allocs = allocs.filter((BudgetAllocation.account_id == account_id) | (BudgetAllocation.account_id == None))  # noqa: E711
            txs = txs.filter((Transaction.from_account_id == account_id) | (Transaction.to_account_id == account_id))
        allocs, txs = allocs.all(), txs.all()
        raw = (sum(abs(t.amount) for t in txs if t.type == "income")
               - sum(abs(t.amount) for t in txs if t.type != "income")
               + sum(a.amount for a in allocs))
        saved = round(raw, 2)
        total += max(raw, 0.0)
        signed_total += raw
        if saved > 0 or (sb.monthly_amount and sb.monthly_amount > 0):
            goals.append({"name": sb.name, "saved": saved, "target": sb.monthly_amount,
                          "pct": round(saved / sb.monthly_amount * 100, 1) if sb.monthly_amount and sb.monthly_amount > 0 else 0.0})
    return {"total": total, "signed_total": signed_total, "goals": goals}


def overdraft(db: Session, next_pay_date) -> dict:
    """Alerte de découvert du moteur, classée : réelle avant la paie, après la paie, ou couverte par des recettes prévues."""
    from app.services.finance_engine import get_overdraft_warning
    warning = get_overdraft_warning(db)
    after_pay = covered = real = False
    if warning:
        after_pay = bool(warning.get("is_after_next_paycheck")
                         or (isinstance(next_pay_date, date) and warning["date"] > next_pay_date))
        covered = bool(warning.get("covered_by_income"))
        real = not after_pay and not covered
    return {"warning": warning, "real": real, "after_pay": after_pay, "covered": covered}


def bridge_transfer(rest_to_live: float, od: dict, available_savings: float, days_until_paycheck: int) -> Optional[dict]:
    """Virement de précaution depuis l'épargne : seulement s'il manque de l'argent sur le compte courant avant la paie
    (reste à vivre négatif ou découvert réel). Couvre le manque plus un minimum vital par jour, arrondi à la dizaine."""
    cashflow_deficit = max(0.0, -rest_to_live) if rest_to_live < 0 else 0.0
    od_deficit = 0.0
    if od["real"]:
        w = od["warning"]
        od_deficit = max(0.0, -w.get("with_income_risk_amount", w.get("projected_balance", 0.0)))
    deficit = max(cashflow_deficit, od_deficit)
    if deficit <= 0 or available_savings <= 0:
        return None
    vital_buffer = round(VITAL_DAILY_ALLOWANCE * days_until_paycheck, 2)
    needed = round(deficit + vital_buffer, 0)
    return {"amount": int(((needed + 9) // 10) * 10), "deficit_covered": round(deficit, 2),
            "vital_buffer": vital_buffer, "vital_daily": VITAL_DAILY_ALLOWANCE, "days": days_until_paycheck}


# ── Revenu et dépenses moyens : la moyenne du Cockpit ───────────────────────────────────────────────────────────────
_LOOKBACK_MONTHS = {"1w": 0.25, "1m": 1, "3m": 3, "6m": 6, "12m": 12, "all": None}
_LOOKBACK_LABELS = {"1w": "1-Week", "1m": "1-Month", "3m": "3-Month", "6m": "6-Month", "12m": "12-Month", "all": "All-Time"}
DEBT_RATIO_CEILING = 0.33  # taux d'endettement maximal conseillé (mensualités / revenu)


def cockpit_lookback(db: Session) -> str:
    """Fenêtre de moyenne réglée pour le Cockpit (6 mois par défaut)."""
    from app.models import GlobalConfig
    row = db.query(GlobalConfig).filter(GlobalConfig.key == "overview_stats_lookback").first()
    value = (row.value or "").strip() if row else ""
    return value if value in _LOOKBACK_MONTHS else "6m"


def averages(db: Session, lookback: str = "6m") -> dict:
    """Moyennes mensuelles du Cockpit (calculate_rhythm_averages, sur la durée réellement couverte par l'historique) :
    revenu, charges fixes, dépenses variables, total, épargne nette et taux d'épargne."""
    from app.services.finance_engine import calculate_rhythm_averages
    r = calculate_rhythm_averages(db, lookback=lookback)
    income, fixed, variable = r["income"], r["fixed"], r["variable"]
    expenses = round(fixed + variable, 2)
    net = round(income - expenses, 2)
    return {"lookback": lookback, "label": _LOOKBACK_LABELS.get(lookback, lookback), "months": _LOOKBACK_MONTHS.get(lookback), "income": income, "fixed": fixed,
            "variable": variable, "expenses": expenses, "net": net,
            "savings_rate": round(net / income * 100, 1) if income > 0 else 0.0}


def borrowing_ceiling(monthly_income: float) -> float:
    """Mensualité maximale conseillée : 33 % du revenu mensuel moyen."""
    return round(monthly_income * DEBT_RATIO_CEILING, 2) if monthly_income > 0 else 0.0
