"""
tests/test_chat_role_tools.py — Validation du filtrage des outils par rôle et allègement du prompt (Point #5 de l'audit).
"""
import json
import pytest
from datetime import date
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models import Category, GlobalConfig, Account, Transaction
from app.services.chat.tools import TOOLS, TOOL_MAP, ROLE_TOOL_NAMES, get_tools_for_role
from app.services.chat.chat_prompt import load_system_prompt
from app.services.chat.chat_briefing import generate_financial_briefing
from app.services.chat.chat_compression import estimate_tokens


SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(scope="function")
def db_session():
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    db.add(GlobalConfig(key="base_currency", value="EUR"))
    db.add(GlobalConfig(key="base_pay_day", value="28"))
    acc = Account(id=1, name="Compte Courant", initial_balance=2500.0, is_closed=False, type="Courant")
    db.add(acc)
    db.add(Category(name="Alimentation"))
    db.add(Category(name="Loisirs"))
    db.add(Category(name="Transport"))
    db.commit()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)


def test_tools_deduplication():
    """Vérifie que la liste globale TOOLS ne contient aucun doublon de nom."""
    names = [t["function"]["name"] for t in TOOLS]
    assert len(names) == len(set(names)), f"Des doublons existent dans TOOLS: {names}"
    assert len(TOOLS) == 26
    assert "store_financial_fact" in TOOL_MAP
    assert "forget_financial_fact" in TOOL_MAP
    assert "trigger_bank_sync" in TOOL_MAP
    assert "create_planned_transfer" in TOOL_MAP
    assert "get_upcoming_expenses" in TOOL_MAP


def test_get_tools_for_role_known_and_fallback():
    """Tous les rôles lisent les mêmes données ; seul le jeu d'actions (outils d'écriture) change."""
    from app.services.chat.tools import READ_TOOL_NAMES, WRITE_TOOL_NAMES
    assert len(READ_TOOL_NAMES) == 19 and len(WRITE_TOOL_NAMES) == 7
    # No role means the default advisor role; an unknown role falls back to all tools
    assert len(get_tools_for_role(None)) == len(get_tools_for_role("advisor")) == 24
    assert len(get_tools_for_role("unknown_role_xyz")) == 26

    def names(role):
        return {t["function"]["name"] for t in get_tools_for_role(role)}

    # Same read tools everywhere: a forecast question asked to the optimizer finds its figures
    for role in ROLE_TOOL_NAMES:
        assert set(READ_TOOL_NAMES) <= names(role), role
    assert {"forecast_balances_history", "simulate_financial_scenario", "audit_transactions_integrity"} <= names("optimizer")

    def actions(role):
        """Card actions the role can prepare: direct tools, and the operations offered by the grouped tools."""
        from app.services.chat.tools import ACTION_NAMES, MERGED_TOOLS
        out = set()
        for t in get_tools_for_role(role):
            name = t["function"]["name"]
            if name in MERGED_TOOLS:
                ops = MERGED_TOOLS[name][1]
                out |= {ops[op][0] for op in t["function"]["parameters"]["properties"]["operation"]["enum"]}
            elif name in ACTION_NAMES:
                out.add(name)
        return out

    assert actions("simulator") == set()
    assert actions("alerts") == {"delete_transaction"}
    assert actions("forecaster") == {"set_predicted_paycheck", "create_planned_transfer"}
    assert actions("auditor") == {"apply_transaction_correction", "delete_transaction", "create_category"}
    assert {"close_recurrence_template", "update_recurrence_template", "create_planned_transfer",
            "update_budget_envelope"} <= actions("optimizer")
    assert {"create_budget_envelope", "update_budget_envelope", "delete_category"} <= actions("budget_planner")
    # The advisor deletes no category, envelope or recurrence and does not change the expected pay
    assert {"create_planned_transfer", "apply_transaction_correction", "close_recurrence_template"} <= actions("advisor")
    assert not {"delete_category", "delete_budget_envelope", "delete_recurrence_template", "set_predicted_paycheck"} & actions("advisor")


def test_every_tool_is_reachable_from_a_role():
    """Retirer un outil du conseiller ne doit jamais le rendre inaccessible."""
    from app.services.chat.tools import ROLE_TOOL_NAMES
    reachable = {name for names in ROLE_TOOL_NAMES.values() for name in names}
    assert {t["function"]["name"] for t in TOOLS} <= reachable


def test_tool_schemas_stay_compact():
    """Les schémas d'outils sont renvoyés à chaque échange : budget en caractères JSON (~4,7 car./token mesurés)."""
    # Tous les rôles reçoivent les 19 outils de lecture (8 003 car. le 13/12/2026) ; le conseiller a le plus d'actions
    assert len(json.dumps(get_tools_for_role("advisor"), ensure_ascii=False)) < 14000
    for role in ["simulator", "alerts", "optimizer", "budget_planner", "forecaster", "auditor"]:
        size = len(json.dumps(get_tools_for_role(role), ensure_ascii=False))
        assert size < 11500, f"Role {role} tool schemas {size} chars"


def test_prompt_category_pruning(db_session):
    """Vérifie que la liste des catégories n'est injectée que pour les rôles qui en ont besoin."""
    cats = ["Alimentation", "Loisirs", "Transport"]

    # Simulator does not need category list
    sim_prompt = load_system_prompt("simulator", cats, "fr", db=db_session)
    assert "EXISTING CATEGORIES" not in sim_prompt
    assert "WRITE ACTIONS RULE" not in sim_prompt

    # Forecaster does not need category list
    fc_prompt = load_system_prompt("forecaster", cats, "fr", db=db_session)
    assert "EXISTING CATEGORIES" not in fc_prompt

    # Auditor and Advisor MUST have category list for correction
    aud_prompt = load_system_prompt("auditor", cats, "fr", db=db_session)
    assert "EXISTING CATEGORIES" in aud_prompt
    assert '"Alimentation"' in aud_prompt

    adv_prompt = load_system_prompt("advisor", cats, "fr", db=db_session)
    assert "EXISTING CATEGORIES" in adv_prompt
    assert "WRITE ACTIONS RULE" in adv_prompt


def test_briefing_facts_behavior(db_session):
    """Les ai_facts ne sont plus dans le briefing (non filtré) : le prompt les ajoute, filtrés par utilisateur."""
    from app.models import AIFact, OrgUser
    alice = OrgUser(name="Alice")
    db_session.add(alice)
    db_session.commit()
    db_session.add(AIFact(fact_key="shared_fact", fact_value="shared_value"))
    db_session.add(AIFact(fact_key="alice_fact", fact_value="alice_private", user_id=alice.id))
    db_session.commit()

    briefing = generate_financial_briefing(db_session, role="simulator")
    assert "alice_private" not in briefing and "shared_value" not in briefing

    prompt_other = load_system_prompt("simulator", [], "fr", db=db_session)
    assert "shared_value" in prompt_other
    assert "alice_private" not in prompt_other
    assert "alice_private" in load_system_prompt("simulator", [], "fr", db=db_session, user_name="Alice")


def test_grouped_tool_calls_become_the_usual_cards():
    """Le modèle prépare par quatre outils regroupés ; la carte garde l'action d'avant (écran, exécution, historique)."""
    from app.services.chat.tools import InvalidWriteCall, to_card_action
    assert to_card_action("manage_recurrence", {"operation": "close", "template_id": 15}) == (
        "close_recurrence_template", {"template_id": 15})
    assert to_card_action("manage_envelope", {"operation": "deposit", "budget_id": 2, "amount": 50})[0] == "allocate_savings_funds"
    assert to_card_action("fix_transaction", {"operation": "delete", "transaction_id": 9})[0] == "delete_transaction"
    assert to_card_action("create_planned_transfer", {"amount": 5}) == ("create_planned_transfer", {"amount": 5})
    with pytest.raises(InvalidWriteCall, match="needs: amount"):
        to_card_action("manage_recurrence", {"operation": "create", "description": "Netflix", "frequency": "Monthly",
                                             "category": "Abonnements", "type": "expense_fixed", "day_of_month": 5})
    with pytest.raises(InvalidWriteCall, match="one of"):
        to_card_action("manage_category", {"operation": "rename", "name": "X"})
    # An operation the role cannot prepare is refused, not turned into a card
    with pytest.raises(InvalidWriteCall):
        to_card_action("manage_envelope", {"operation": "delete", "budget_id": 2},
                       allowed_actions=["create_budget_envelope", "update_budget_envelope"])
