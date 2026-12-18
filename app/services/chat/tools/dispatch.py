"""
app/services/chat/tools/dispatch.py — Un seul aiguillage pour exécuter les outils de l'assistant.

Pendant la conversation, un outil d'écriture n'écrit rien : il renvoie « à valider » et l'appli affiche une carte.
À la validation de la carte, la même fonction est rappelée avec force_write=True. Les deux passages lisent les
arguments de la même façon, alias compris (noms que les petits modèles inventent souvent).
"""
from datetime import date, timedelta
from typing import Any, Callable, Dict, Optional

from sqlalchemy.orm import Session

from app.services.chat.tools import MERGED_TOOLS, to_card_action
from app.services.chat.tools.read_tools import (
    forecast_balances_history_tool,
    get_account_balances_tool,
    get_application_knowledge_tool,
    get_budgets_status_tool,
    get_financial_summary_tool,
    get_monthly_overview_tool,
    get_net_worth_history_tool,
    get_recurrence_templates_tool,
    get_spending_trends_tool,
    get_upcoming_expenses_tool,
    search_transactions_tool,
    suggest_transaction_category_tool,
)
from app.services.chat.tools.write_tools import (
    allocate_savings_funds_tool,
    apply_transaction_correction_tool,
    close_recurrence_template_tool,
    create_budget_envelope_tool,
    create_category_tool,
    create_planned_transfer_tool,
    create_recurrence_template_tool,
    delete_budget_envelope_tool,
    delete_category_tool,
    delete_recurrence_template_tool,
    delete_transaction_tool,
    forget_financial_fact_tool,
    generate_csv_export_link_tool,
    set_predicted_paycheck_tool,
    store_financial_fact_tool,
    trigger_bank_sync_tool,
    update_budget_envelope_tool,
    update_recurrence_template_tool,
)
from app.services.chat.tools.analysis_tools import (
    audit_transactions_integrity_tool,
    detect_anomalies_and_subscriptions_tool,
)
from app.services.chat.tools.simulation_tools import (
    simulate_financial_scenario_tool,
    simulate_loan_amortization_tool,
)


class UnknownTool(Exception):
    pass


def _clean(value):
    return value.strip() if isinstance(value, str) else value


def _account_id(db: Session, a: Dict[str, Any]) -> Optional[int]:
    """Compte désigné par son nom (« account ») ou par son numéro (« account_id ») ; None si introuvable."""
    from app.models import Account
    value = a.get("account") if a.get("account") not in (None, "") else a.get("account_id")
    if value in (None, ""):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        pass
    name = str(value).strip().lower()
    accounts = db.query(Account).all()
    exact = [acc for acc in accounts if (acc.name or "").strip().lower() == name]
    close = exact or [acc for acc in accounts if name in (acc.name or "").lower()]
    return close[0].id if len(close) == 1 else None


def _correction_args(a: Dict[str, Any]) -> Dict[str, Any]:
    """Une correction peut arriver à plat ou sous « updates » (ancienne forme des cartes)."""
    updates = a.get("updates") if isinstance(a.get("updates"), dict) else {}

    def pick(key):
        return a.get(key) if a.get(key) is not None else updates.get(key)

    return {
        "transaction_id": a.get("transaction_id") or a.get("id"),
        "category": _clean(pick("category")),
        "description": _clean(pick("description")),
        "amount": pick("amount"),
        "type": a.get("type") or updates.get("type"),
        "date_operation": a.get("date_operation") or updates.get("date_operation"),
    }


def _calls(db: Session, a: Dict[str, Any], w: bool, user: Optional[str], session_id: Optional[int],
           vault_token: Optional[str], server_vault: bool = False) -> Dict[str, Callable[[], dict]]:
    """Chaque outil, avec la lecture de ses arguments. w = écrire vraiment (carte validée)."""
    return {
        # ── Lecture ──
        "get_financial_summary": lambda: get_financial_summary_tool(db),
        "get_account_balances": lambda: get_account_balances_tool(db),
        "search_transactions": lambda: search_transactions_tool(
            db,
            description_query=a.get("description_query") or a.get("query"),
            category=a.get("category"),
            account_id=_account_id(db, a),
            start_date=a.get("start_date") or a.get("date_min"),
            end_date=a.get("end_date") or a.get("date_max"),
            min_amount=a.get("min_amount"),
            max_amount=a.get("max_amount"),
            type=a.get("type"),
            limit=a.get("limit", 20)),
        "get_budgets_status": lambda: get_budgets_status_tool(
            db, year=a.get("year"), month=a.get("month"), purchase_amount=a.get("purchase_amount") or a.get("amount"),
            budget_id=a.get("budget_id")),
        "get_monthly_overview": lambda: get_monthly_overview_tool(
            db, a.get("year"), a.get("month"), start_date=a.get("start_date"), end_date=a.get("end_date")),
        "get_spending_trends": lambda: get_spending_trends_tool(db, months=a.get("months", 3)),
        "audit_transactions_integrity": lambda: audit_transactions_integrity_tool(db),
        "simulate_financial_scenario": lambda: simulate_financial_scenario_tool(
            db,
            horizon_months=a.get("horizon_months", 12),
            project_name=a.get("project_name") or a.get("description") or a.get("scenario_type") or "Simulation",
            one_off_amount=float(a.get("one_off_amount") or a.get("amount") or 0.0),
            recurring_monthly_amount=float(a.get("recurring_monthly_amount") or a.get("monthly_impact") or 0.0),
            recurring_duration_months=int(a.get("recurring_duration_months") or a.get("horizon_months", 12))),
        "get_application_knowledge": lambda: get_application_knowledge_tool(a.get("topic")),
        "get_recurrence_templates": lambda: get_recurrence_templates_tool(
            db, include_closed=a.get("include_closed", not a.get("is_active", False) if "is_active" in a else True)),
        "get_upcoming_expenses": lambda: get_upcoming_expenses_tool(
            db, days=a.get("days", 30), min_amount=a.get("min_amount"), sort_by=a.get("sort_by", "date"),
            account_id=_account_id(db, a)),
        "generate_csv_export_link": lambda: generate_csv_export_link_tool(
            db,
            account_id=_account_id(db, a),
            category=a.get("category"),
            start_date=a.get("start_date") or a.get("date_min"),
            end_date=a.get("end_date") or a.get("date_max"),
            type=a.get("type")),
        "simulate_loan_amortization": lambda: simulate_loan_amortization_tool(
            db,
            principal=float(a.get("principal") or a.get("amount") or 0.0),
            rate_percent=float(a.get("rate_percent") or a.get("annual_rate") or 0.0),
            years=int(a.get("years") or (round(int(a.get("duration_months", 12)) / 12) if a.get("duration_months") else 1))),
        "get_net_worth_history": lambda: get_net_worth_history_tool(db, a.get("months", 12)),
        "suggest_transaction_category": lambda: suggest_transaction_category_tool(db, a.get("description")),
        "forecast_balances_history": lambda: forecast_balances_history_tool(db, a.get("days", 30)),
        "detect_anomalies_and_subscriptions": lambda: detect_anomalies_and_subscriptions_tool(db),
        # ── Mémoire ──
        "store_financial_fact": lambda: store_financial_fact_tool(
            db, a.get("key"), a.get("value"), a.get("private_to_session", False),
            session_id=session_id, user_name=user, valid_until=a.get("valid_until")),
        "forget_financial_fact": lambda: forget_financial_fact_tool(
            db, a.get("key"), a.get("private_to_session", False), session_id=session_id, user_name=user),
        # ── Écriture (carte à valider, puis force_write=True) ──
        "create_budget_envelope": lambda: create_budget_envelope_tool(
            db, name=a.get("name"), monthly_amount=a.get("monthly_amount"), period=a.get("period", "monthly"),
            categories=a.get("categories"), is_project=a.get("is_project", False), force_write=w, user_name=user),
        "update_budget_envelope": lambda: update_budget_envelope_tool(
            db, budget_id=a.get("budget_id"), name=a.get("name"), monthly_amount=a.get("monthly_amount"),
            period=a.get("period"), categories=a.get("categories"), is_closed=a.get("is_closed"),
            force_write=w, user_name=user),
        "delete_budget_envelope": lambda: delete_budget_envelope_tool(
            db, budget_id=a.get("budget_id"), name=a.get("name"), force_write=w, user_name=user),
        "allocate_savings_funds": lambda: allocate_savings_funds_tool(
            db, budget_id=a.get("budget_id"), amount=a.get("amount"), note=a.get("note"), name=a.get("name"),
            force_write=w, user_name=user),
        "create_recurrence_template": lambda: create_recurrence_template_tool(
            db, amount=a.get("amount"), description=a.get("description"), frequency=a.get("frequency"),
            category=a.get("category"), type=a.get("type"), day_of_month=a.get("day_of_month"),
            start_date=a.get("start_date"), force_write=w, user_name=user),
        "update_recurrence_template": lambda: update_recurrence_template_tool(
            db, template_id=a.get("template_id"), amount=a.get("amount"), description=a.get("description"),
            frequency=a.get("frequency"), category=a.get("category"), type=a.get("type"),
            day_of_month=a.get("day_of_month"), is_active=a.get("is_active"), force_write=w, user_name=user),
        "close_recurrence_template": lambda: close_recurrence_template_tool(
            db, template_id=a.get("template_id"), description=a.get("description"),
            closure_date=a.get("closure_date"), force_write=w, user_name=user),
        "delete_recurrence_template": lambda: delete_recurrence_template_tool(
            db, template_id=a.get("template_id"), description=a.get("description"), force_write=w, user_name=user),
        "create_category": lambda: create_category_tool(
            db, name=a.get("name"), type=a.get("type"), force_write=w, user_name=user),
        "delete_category": lambda: delete_category_tool(db, name=a.get("name"), force_write=w, user_name=user),
        "set_predicted_paycheck": lambda: set_predicted_paycheck_tool(
            db, amount=a.get("amount"), day_of_month=a.get("day_of_month"), date_override=a.get("date_override"),
            force_write=w, user_name=user),
        "delete_transaction": lambda: delete_transaction_tool(
            db, transaction_id=a.get("transaction_id") or a.get("id"), description=a.get("description"),
            amount=a.get("amount"), date_operation=a.get("date_operation"), force_write=w, user_name=user),
        "apply_transaction_correction": lambda: apply_transaction_correction_tool(
            db, **_correction_args(a), force_write=w, user_name=user),
        "create_planned_transfer": lambda: create_planned_transfer_tool(
            db, from_account=a.get("from_account"), to_account=a.get("to_account"), amount=a.get("amount"),
            date_operation=a.get("date_operation"), description=a.get("description"), category=a.get("category"),
            force_write=w, user_name=user),
        "trigger_bank_sync": lambda: trigger_bank_sync_tool(db, force_write=w, vault_token=vault_token,
                                                            server_vault=server_vault),
    }


# Outils fusionnés à l'étape 5 : un ancien nom (conversation passée, modèle qui s'en souvient) mène au nouvel outil
_RENAMED = {
    "get_net_worth": ("get_account_balances", lambda a: {}),
    "get_dashboard_synthesis": ("get_monthly_overview", lambda a: a),
    "get_spending_analytics": ("get_monthly_overview", lambda a: a),
    "get_saving_recommendations": ("get_spending_trends", lambda a: {}),
    "get_envelopes_impact": ("get_budgets_status", lambda a: {"purchase_amount": a.get("amount"), "budget_id": a.get("budget_id")}),
    "search_similar_past_spends": ("search_transactions", lambda a: {
        "description_query": a.get("keyword") or a.get("description") or a.get("category") or "",
        "start_date": (date.today() - timedelta(days=400)).isoformat(),
        "end_date": (date.today() - timedelta(days=330)).isoformat()}),
}


def run_tool(db: Session, name: str, args: Optional[Dict[str, Any]], *, force_write: bool = False,
             user_name: Optional[str] = None, session_id: Optional[int] = None,
             vault_token: Optional[str] = None, server_vault: bool = False) -> dict:
    """Exécute l'outil `name`. Lève UnknownTool si l'outil n'existe pas."""
    args = args or {}
    if name in MERGED_TOOLS:
        # Outil regroupé : exécuté comme l'action de la carte (lève InvalidWriteCall si l'opération ne va pas)
        name, args = to_card_action(name, args)
    if name in _RENAMED:
        name, convert = _RENAMED[name]
        args = convert(args)
    call = _calls(db, args, force_write, user_name, session_id, vault_token, server_vault).get(name)
    if call is None:
        raise UnknownTool(name)
    return call()
