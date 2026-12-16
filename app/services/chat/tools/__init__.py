"""
app/services/chat/tools/__init__.py — Registry central des outils IA et re-exports.
"""
from typing import Any, Dict, List, Optional

from app.services.chat.tools.read_tools import (  # noqa: F401
    _compute_recurrence_schedule,
    forecast_balances_history_tool,
    get_active_recurrence_templates,
    get_account_balances_tool,
    get_balances_tool,
    get_budgets_status_tool,
    get_financial_summary_tool,
    get_monthly_overview_tool,
    get_net_worth_history_tool,
    get_recurrence_templates_tool,
    get_spending_trends_tool,
    get_upcoming_expenses_tool,
    get_application_knowledge_tool,
    search_transactions_tool,
    suggest_transaction_category_tool,
)

from app.services.chat.tools.write_tools import (  # noqa: F401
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

from app.services.chat.tools.analysis_tools import (  # noqa: F401
    audit_transactions_integrity_tool,
    detect_anomalies_and_subscriptions_tool,
)

from app.services.chat.tools.simulation_tools import (  # noqa: F401
    simulate_financial_scenario_tool,
    simulate_loan_amortization_tool,
)

def _tool(name: str, description: str, properties: Optional[Dict[str, Any]] = None,
          required: Optional[List[str]] = None) -> dict:
    """Schéma d'outil au format Ollama. Descriptions courtes : elles sont envoyées à chaque échange."""
    parameters: Dict[str, Any] = {"type": "object", "properties": properties or {}}
    if required:
        parameters["required"] = required
    return {"type": "function", "function": {"name": name, "description": description, "parameters": parameters}}


def _p(type_: str, description: str = "", enum: Optional[list] = None, **extra) -> dict:
    prop: Dict[str, Any] = {"type": type_}
    if description:
        prop["description"] = description
    if enum:
        prop["enum"] = enum
    prop.update(extra)
    return prop


_DATE = "YYYY-MM-DD"
_ACCOUNT = "Account name, only to limit to one account"
_TX_TYPES = ["expense_var", "expense_fixed", "income", "transfer", "neutral"]
_FREQUENCIES = ["Weekly", "Bi-Weekly", "Bi-Monthly", "Monthly", "Quarterly", "Semi-Annually", "Yearly"]
_PERIODS = ["monthly", "yearly", "custom", "indefinite"]
_YEAR_MONTH = {"year": _p("integer"), "month": _p("integer", "1-12")}

TOOLS = [
    _tool("audit_transactions_integrity",
          "Data integrity audit: past operations unreconciled for 30+ days, uncategorized ones, suspicious or inverted entries, missing recurring debits."),
    _tool("simulate_financial_scenario",
          "What-if simulation of a future project (car, home, works…) over 3-36 months: balance trajectory, net worth impact, debt ratio, overdraft risk.",
          {"horizon_months": _p("integer", "Default 12"),
           "project_name": _p("string"),
           "one_off_amount": _p("number", "One-off cost or down payment"),
           "recurring_monthly_amount": _p("number", "Monthly cost or loan payment"),
           "recurring_duration_months": _p("integer")}),
    _tool("get_upcoming_expenses",
          "All upcoming debits over the next days: scheduled operations and projected recurrences (loans, rent, subscriptions). Use it for any question about next bills or outflows before payday.",
          {"days": _p("integer", "Default 30"),
           "sort_by": _p("string", "amount = largest first", ["date", "amount"]),
           "min_amount": _p("number"),
           "account": _p("string", _ACCOUNT)}),
    _tool("get_financial_summary",
          "Current left-to-live (reste à vivre), daily spending ceiling, days to next paycheck, safety buffer and predicted paycheck."),
    _tool("get_spending_trends",
          "3/6/12-month income and spending averages, savings rate, categories rising or falling, and the 50/30/20 split."),
    _tool("get_account_balances",
          "Balance of each account, reconciled and projected, and total net worth."),
    _tool("search_transactions",
          "Search transactions by text, category, type, dates or amount range. Gives the count and the total by type "
          "of all matching transactions (use them for sums: the list stops at the limit).",
          {"description_query": _p("string", "Text in the description"),
           "category": _p("string"),
           "type": _p("string", enum=_TX_TYPES),
           "start_date": _p("string", _DATE),
           "end_date": _p("string", _DATE),
           "min_amount": _p("number"),
           "max_amount": _p("number"),
           "account": _p("string", _ACCOUNT),
           "limit": _p("integer", "Default 50")}),
    _tool("get_budgets_status",
          "Every budget envelope and piggy bank for a pay period, as on the Budgets screen: limit, spent so far, remaining, planned (still to come). "
          "For another month, pass year and month. With purchase_amount: effect of that purchase on the left to live "
          "and on the envelope budget_id.",
          {**_YEAR_MONTH, "purchase_amount": _p("number"), "budget_id": _p("integer", "Envelope for purchase_amount")}),
    _tool("get_recurrence_templates",
          "Recurring templates (bills, subscriptions, salaries): status, next dates, occurrence counts.",
          {"include_closed": _p("boolean", "Default true")}),
    _tool("get_net_worth_history",
          "Monthly net worth history.",
          {"months": _p("integer", "Default 12")}),
    _tool("suggest_transaction_category",
          "Most likely category for a transaction description, based on history.",
          {"description": _p("string")},
          ["description"]),
    _tool("forecast_balances_history",
          "The Cockpit forecast, month by month (all accounts): income detail, charges, end balance, next pay period.",
          {"days": _p("integer", "Default 30")}),
    _tool("get_monthly_overview",
          "One month: income, fixed and variable spending, spending by category and change from the previous month; "
          "for a future month, the Cockpit forecast of that pay period. For another month, pass year and month. "
          "With start_date and end_date instead: totals and spending by category over that period.",
          {**_YEAR_MONTH, "start_date": _p("string", _DATE), "end_date": _p("string", _DATE)}),
    _tool("detect_anomalies_and_subscriptions",
          "Recurring charges really debited (subscriptions, bank fees, insurance, loans), price changes, new recurring "
          "debits, recurring charges that stopped being debited and what replaced them (e.g. a new bank fee plan), "
          "duplicate charges and unusual spending spikes."),
    _tool("apply_transaction_correction",
          "Change a transaction's category, date, description, amount or type. Identify it by transaction_id, or by description/amount/date.",
          {"transaction_id": _p("integer"),
           "category": _p("string", "New category"),
           "description": _p("string", "New description, or text to find the transaction"),
           "amount": _p("number", "New amount, or amount to find the transaction"),
           "type": _p("string", "New type", ["expense_var", "expense_fixed", "income"]),
           "date_operation": _p("string", "New date, or date to find the transaction (YYYY-MM-DD)")}),
    _tool("generate_csv_export_link",
          "CSV export of filtered transactions; returns a download link.",
          {"category": _p("string"),
           "account": _p("string", _ACCOUNT),
           "start_date": _p("string", _DATE),
           "end_date": _p("string", _DATE),
           "type": _p("string", enum=_TX_TYPES)}),
    _tool("simulate_loan_amortization",
          "Loan monthly payment, total interest and impact on left-to-live.",
          {"principal": _p("number"),
           "rate_percent": _p("number", "Annual rate, e.g. 3.5"),
           "years": _p("integer")},
          ["principal", "rate_percent", "years"]),
    _tool("create_budget_envelope",
          "Create a budget envelope.",
          {"name": _p("string"),
           "monthly_amount": _p("number"),
           "period": _p("string", enum=_PERIODS),
           "categories": _p("array", "Linked category names", items={"type": "string"}),
           "is_project": _p("boolean", "Project budget, tracked by its linked transactions")},
          ["name", "monthly_amount"]),
    _tool("update_budget_envelope",
          "Update a budget envelope, identified by budget_id or name.",
          {"budget_id": _p("integer"),
           "name": _p("string", "Name, to find or rename the envelope"),
           "monthly_amount": _p("number"),
           "period": _p("string", enum=_PERIODS),
           "categories": _p("array", items={"type": "string"}),
           "is_closed": _p("boolean", "true to archive")}),
    _tool("delete_budget_envelope",
          "Delete a budget envelope, identified by budget_id or name.",
          {"budget_id": _p("integer"), "name": _p("string")}),
    _tool("delete_transaction",
          "Delete a transaction (e.g. a duplicate), identified by transaction_id or by description/amount/date.",
          {"transaction_id": _p("integer"),
           "description": _p("string"),
           "amount": _p("number"),
           "date_operation": _p("string", _DATE)}),
    _tool("allocate_savings_funds",
          "Deposit into (positive amount) or withdraw from (negative amount) a savings envelope.",
          {"budget_id": _p("integer"), "amount": _p("number"), "note": _p("string")},
          ["budget_id", "amount"]),
    _tool("create_recurrence_template",
          "Create a recurring template (bill, salary, regular transfer).",
          {"amount": _p("number", "Positive; type says income or expense"),
           "description": _p("string"),
           "frequency": _p("string", enum=_FREQUENCIES),
           "category": _p("string"),
           "type": _p("string", enum=_TX_TYPES),
           "day_of_month": _p("integer", "1-31"),
           "start_date": _p("string", _DATE)},
          ["amount", "description", "frequency", "category", "type", "day_of_month"]),
    _tool("update_recurrence_template",
          "Update a recurring template.",
          {"template_id": _p("integer"),
           "amount": _p("number"),
           "description": _p("string"),
           "frequency": _p("string", enum=_FREQUENCIES),
           "category": _p("string"),
           "type": _p("string", enum=_TX_TYPES),
           "day_of_month": _p("integer"),
           "is_active": _p("boolean", "false to pause")},
          ["template_id"]),
    _tool("close_recurrence_template",
          "End a recurring template: stops future occurrences and removes upcoming unreconciled ones; history is kept.",
          {"template_id": _p("integer"),
           "description": _p("string", "If the ID is unknown"),
           "closure_date": _p("string", "YYYY-MM-DD, default today")},
          ["template_id"]),
    _tool("delete_recurrence_template",
          "Permanently delete a recurring template.",
          {"template_id": _p("integer")},
          ["template_id"]),
    _tool("create_category",
          "Create a transaction category.",
          {"name": _p("string"), "type": _p("string", enum=["expense_var", "expense_fixed", "income", "neutral"])},
          ["name", "type"]),
    _tool("delete_category",
          "Delete a category.",
          {"name": _p("string")},
          ["name"]),
    _tool("set_predicted_paycheck",
          "Override the predicted paycheck: amount, day of month, or an exact date.",
          {"amount": _p("number"), "day_of_month": _p("integer"), "date_override": _p("string", _DATE)},
          ["amount", "day_of_month"]),
    _tool("store_financial_fact",
          "Remember a fact about the user (rent, goal, recurring event). private_to_session=true: this conversation only.",
          {"key": _p("string", "Technical key, e.g. monthly_rent_euros"),
           "value": _p("string"),
           "private_to_session": _p("boolean", "Default false"),
           "valid_until": _p("string", "YYYY-MM-DD, temporary facts only")},
          ["key", "value"]),
    _tool("forget_financial_fact",
          "Forget a remembered fact (same key and private_to_session as when it was stored).",
          {"key": _p("string"), "private_to_session": _p("boolean", "Default false")},
          ["key"]),
    _tool("get_application_knowledge",
          "Sesterix documentation: formulas and rules (left-to-live, Auto-Pilot, envelopes, simulator, imports and bank sync, privacy).",
          {"topic": _p("string", "Topic or question, e.g. reste_a_vivre, autopilot, budgets, simulateur, comptes_imports, confidentialite_modes")}),
    _tool("create_planned_transfer",
          "Record a planned internal transfer between two accounts in Sesterix (category 'Virement interne'), updating projected balances. The user makes the real transfer in their bank.",
          {"from_account": _p("string", "Source account name or ID"),
           "to_account": _p("string", "Destination account name or ID"),
           "amount": _p("number"),
           "description": _p("string", "Label"),
           "date_operation": _p("string", "YYYY-MM-DD, default today")},
          ["from_account", "to_account", "amount"]),
    _tool("trigger_bank_sync",
          "Start an online bank refresh in the background; Auto-Pilot then matches the new operations."),
]

# Les actions qu'une carte de validation peut porter. Le modèle ne les voit plus une par une : il les prépare par
# quatre outils regroupés (une enveloppe, une récurrence, une catégorie, une opération), retraduits en ces actions
# avant de créer la carte. Les cartes à l'écran, leur exécution et les anciennes conversations restent les mêmes.
ACTION_NAMES = {
    "create_budget_envelope", "update_budget_envelope", "delete_budget_envelope",
    "allocate_savings_funds", "create_recurrence_template", "update_recurrence_template",
    "close_recurrence_template", "delete_recurrence_template", "create_category", "delete_category",
    "set_predicted_paycheck", "delete_transaction", "apply_transaction_correction",
    "create_planned_transfer", "trigger_bank_sync",
}
ACTION_TOOLS = [t for t in TOOLS if t["function"]["name"] in ACTION_NAMES]
ACTION_MAP: Dict[str, dict] = {t["function"]["name"]: t for t in ACTION_TOOLS}

# Outil regroupé -> (présentation, {opération: (action, ce qu'elle fait)}, paramètres)
MERGED_TOOLS: Dict[str, tuple] = {
    "manage_envelope": (
        "Prepare a change to a budget envelope or savings piggy bank.",
        {"create": ("create_budget_envelope", "new envelope (name and monthly_amount needed)"),
         "update": ("update_budget_envelope", "change an envelope found by budget_id or name"),
         "delete": ("delete_budget_envelope", "delete an envelope found by budget_id or name"),
         "deposit": ("allocate_savings_funds", "put money into a savings envelope (positive amount) or take it out "
                                               "(negative amount); budget_id and amount needed")},
        {"budget_id": _p("integer"),
         "name": _p("string", "Name, to find, create or rename the envelope"),
         "monthly_amount": _p("number"),
         "period": _p("string", enum=_PERIODS),
         "categories": _p("array", "Linked category names", items={"type": "string"}),
         "is_project": _p("boolean", "Project budget, tracked by its linked transactions"),
         "is_closed": _p("boolean", "true to archive"),
         "amount": _p("number", "deposit: positive to put in, negative to take out"),
         "note": _p("string")}),
    "manage_recurrence": (
        "Prepare a change to a recurring bill, income or transfer.",
        {"create": ("create_recurrence_template", "new recurrence (amount, description, frequency, category, type and "
                                                  "day_of_month needed)"),
         "update": ("update_recurrence_template", "change a recurrence found by template_id (is_active false pauses it, "
                                                  "true reopens it)"),
         "close": ("close_recurrence_template", "end it: future occurrences stop, history is kept (template_id)"),
         "delete": ("delete_recurrence_template", "delete it permanently (template_id)")},
        {"template_id": _p("integer"),
         "amount": _p("number", "Positive; type says income or expense"),
         "description": _p("string", "Label; to close, also used if template_id is unknown"),
         "frequency": _p("string", enum=_FREQUENCIES),
         "category": _p("string"),
         "type": _p("string", enum=_TX_TYPES),
         "day_of_month": _p("integer", "1-31"),
         "start_date": _p("string", _DATE),
         "is_active": _p("boolean"),
         "closure_date": _p("string", "close: YYYY-MM-DD, default today")}),
    "manage_category": (
        "Prepare a change to a transaction category.",
        {"create": ("create_category", "new category (name and type needed)"),
         "delete": ("delete_category", "delete the category named name")},
        {"name": _p("string"),
         "type": _p("string", enum=["expense_var", "expense_fixed", "income", "neutral"])}),
    "fix_transaction": (
        "Prepare a change to an existing transaction, found by transaction_id or by description/amount/date.",
        {"correct": ("apply_transaction_correction", "change its category, date, description, amount or type"),
         "delete": ("delete_transaction", "delete it (e.g. a duplicate)")},
        {"transaction_id": _p("integer"),
         "category": _p("string", "New category"),
         "description": _p("string", "New description, or text to find the transaction"),
         "amount": _p("number", "New amount, or amount to find the transaction"),
         "type": _p("string", "New type", ["expense_var", "expense_fixed", "income"]),
         "date_operation": _p("string", "New date, or date to find the transaction (YYYY-MM-DD)")}),
}


def merged_tool(name: str, allowed_actions=None) -> dict:
    """Schéma de l'outil regroupé, limité aux opérations que le rôle peut préparer."""
    intro, ops, props = MERGED_TOOLS[name]
    ops = {op: v for op, v in ops.items() if allowed_actions is None or v[0] in allowed_actions}
    operation = _p("string", "; ".join(f"{op}: {what}" for op, (_a, what) in ops.items()), list(ops))
    return _tool(name, intro, {"operation": operation, **props}, ["operation"])


class InvalidWriteCall(ValueError):
    """Appel d'un outil regroupé impossible à traduire en carte (opération inconnue ou paramètre manquant)."""


def to_card_action(name: str, args: Dict[str, Any], allowed_actions=None) -> tuple:
    """(action de la carte, paramètres) pour un appel du modèle ; les autres outils passent tels quels."""
    if name not in MERGED_TOOLS:
        return name, dict(args or {})
    params = dict(args or {})
    op = str(params.pop("operation", "") or "").strip().lower()
    ops = MERGED_TOOLS[name][1]
    usable = {o: v for o, v in ops.items() if allowed_actions is None or v[0] in allowed_actions}
    if op not in usable:
        raise InvalidWriteCall(f"operation must be one of: {', '.join(usable)}")
    action = usable[op][0]
    if action in ("create_budget_envelope", "update_budget_envelope") and params.get("monthly_amount") in (None, "") \
            and params.get("amount") not in (None, ""):
        # « amount » sert au dépôt : pour un plafond, le modèle l'emploie parfois, et la carte ignorait alors le montant
        params["monthly_amount"] = params.pop("amount")
    missing = [k for k in ACTION_MAP[action]["function"]["parameters"].get("required", []) if params.get(k) in (None, "")]
    if missing:
        raise InvalidWriteCall(f"{op} needs: {', '.join(missing)}")
    return action, params


TOOLS = [t for t in TOOLS if t["function"]["name"] not in ACTION_NAMES or t["function"]["name"] not in
         {a for _i, ops, _p2 in MERGED_TOOLS.values() for a, _w in ops.values()}]
TOOLS += [merged_tool(name) for name in MERGED_TOOLS]

# Tous les schémas connus : ceux envoyés au modèle et ceux des cartes (remplissage JSON d'une action annoncée)
TOOL_MAP: Dict[str, dict] = {**ACTION_MAP, **{t["function"]["name"]: t for t in TOOLS}}

# Outils du modèle qui préparent une carte que l'utilisateur valide
WRITE_TOOL_NAMES = set(MERGED_TOOLS) | {t["function"]["name"] for t in TOOLS if t["function"]["name"] in ACTION_NAMES}

# Tous les rôles lisent les mêmes données (mêmes outils de lecture, même résumé) : un rôle ne change que sa mission
# et les actions qu'il peut préparer. Une question de prévision posée à l'optimiseur trouve donc ses chiffres.
READ_TOOL_NAMES: List[str] = [t["function"]["name"] for t in TOOLS if t["function"]["name"] not in WRITE_TOOL_NAMES]

ROLE_ACTION_NAMES: Dict[str, List[str]] = {
    # Le conseiller ne supprime ni catégorie, ni enveloppe, ni récurrence, et ne change pas la paie prévue :
    # sa mission l'oriente vers le rôle adapté
    "advisor": [
        "create_budget_envelope", "update_budget_envelope", "allocate_savings_funds",
        "create_recurrence_template", "update_recurrence_template", "close_recurrence_template",
        "delete_transaction", "apply_transaction_correction", "create_planned_transfer", "trigger_bank_sync",
    ],
    "simulator": [],
    "alerts": ["delete_transaction"],
    "optimizer": [
        "close_recurrence_template", "update_recurrence_template", "delete_recurrence_template",
        "create_recurrence_template",
        # Mettre de côté ce que les économies libèrent : sans cet outil, le modèle annonçait un virement
        # préparé qu'il ne pouvait pas créer
        "create_planned_transfer",
        # Ajuster le plafond ou la période d'une enveloppe : sans cet outil, le modèle annonçait une enveloppe
        # préparée et la récupération en créait une nouvelle
        "update_budget_envelope",
    ],
    "budget_planner": [
        "create_budget_envelope", "update_budget_envelope", "delete_budget_envelope", "allocate_savings_funds",
        "create_category", "delete_category",
    ],
    "forecaster": ["set_predicted_paycheck", "create_planned_transfer"],
    "auditor": ["apply_transaction_correction", "delete_transaction", "create_category"],
}



def _role_can_use(name: str, actions: List[str]) -> bool:
    if name in MERGED_TOOLS:
        return any(a in actions for a, _w in MERGED_TOOLS[name][1].values())
    return name not in WRITE_TOOL_NAMES or name in actions


ROLE_TOOL_NAMES: Dict[str, List[str]] = {
    role: [t["function"]["name"] for t in TOOLS if _role_can_use(t["function"]["name"], actions)]
    for role, actions in ROLE_ACTION_NAMES.items()
}


def get_tools_for_role(role: Optional[str] = None) -> List[dict]:
    """
    Retourne la liste d'outils filtrée pour le rôle actif d'une session de chat.
    Réduit drastiquement l'empreinte de prompt (~1 500 à 2 500 tokens au lieu de 7 200+ tokens)
    et la latence de pré-remplissage sur les gros modèles Ollama (31B+).
    """
    normalized = (role or "advisor").strip().lower()
    tool_names = ROLE_TOOL_NAMES.get(normalized)
    if not tool_names:
        return list(TOOLS)
    actions = ROLE_ACTION_NAMES[normalized]
    return [merged_tool(name, actions) if name in MERGED_TOOLS else TOOL_MAP[name]
            for name in tool_names if name in TOOL_MAP]


