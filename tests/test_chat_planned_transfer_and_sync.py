"""
tests/test_chat_planned_transfer_and_sync.py — Tests for create_planned_transfer_tool,
trigger_bank_sync_tool, and their orchestration in chat actions.
"""
from datetime import date
from unittest.mock import patch, MagicMock
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.database import Base
from app.models import Account, Transaction, BankConnection, GlobalConfig
from app.services.chat.tools.write_tools import (
    create_planned_transfer_tool,
    trigger_bank_sync_tool,
)
from app.services.chat.chat_orchestrator import execute_chat_action, WRITE_TOOLS

test_engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


def test_write_tools_includes_planned_transfer_and_sync():
    assert "create_planned_transfer" in WRITE_TOOLS
    assert "trigger_bank_sync" in WRITE_TOOLS


@pytest.fixture
def db_session():
    Base.metadata.create_all(bind=test_engine)
    db = TestingSessionLocal()

    acc_main = Account(id=1, name="Compte Courant", type="Compte courant", initial_balance=2000.0, is_closed=False)
    acc_savings = Account(id=2, name="Livret A", type="Livret", initial_balance=5000.0, is_closed=False)
    db.add_all([
        acc_main,
        acc_savings,
        GlobalConfig(key="base_currency", value="EUR"),
        GlobalConfig(key="main_account_id", value="1"),
        GlobalConfig(key="base_pay_day", value="28")
    ])
    db.commit()

    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=test_engine)


def test_create_planned_transfer_dry_run(db_session):
    res = create_planned_transfer_tool(
        db_session,
        from_account="Livret A",
        to_account="Compte Courant",
        amount=280.0,
        force_write=False
    )
    assert res.get("success") is True
    assert res.get("pending_validation") is True


def test_create_planned_transfer_execution(db_session):
    acc1 = db_session.query(Account).filter(Account.name == "Livret A").first()
    acc2 = db_session.query(Account).filter(Account.name == "Compte Courant").first()

    res = create_planned_transfer_tool(
        db_session,
        from_account=acc1.name,
        to_account=acc2.name,
        amount=280.0,
        description="Virement de précaution test",
        date_operation=date.today().isoformat(),
        force_write=True
    )

    assert res.get("success") is True
    tx_id = res.get("transaction_id")
    assert tx_id is not None

    tx = db_session.query(Transaction).filter(Transaction.id == tx_id).first()
    assert tx is not None
    assert tx.amount == 280.0
    assert tx.type == "transfer"
    assert tx.category == "Virement interne"
    assert tx.from_account_id == acc1.id
    assert tx.to_account_id == acc2.id
    assert tx.reconciliation_date is None


def test_create_planned_transfer_nonexistent_account(db_session):
    res = create_planned_transfer_tool(
        db_session,
        from_account="NonExistentSource999",
        to_account="NonExistentTarget999",
        amount=150.0,
        force_write=True
    )
    assert res.get("success") is False
    assert "introuvables" in res.get("error", "").lower()


def test_trigger_bank_sync_dry_run(db_session):
    res = trigger_bank_sync_tool(db_session, force_write=False)
    assert res.get("success") is True
    assert res.get("pending_validation") is True


def test_trigger_bank_sync_no_connections(db_session):
    with patch("app.models.BankConnection") as mock_conn:
        # If query for active connections returns empty list
        with patch.object(db_session, "query") as mock_query:
            mock_query.return_value.filter.return_value.all.return_value = []
            res = trigger_bank_sync_tool(db_session, force_write=True)
            assert res.get("success") is False
            assert "aucune connexion bancaire" in res.get("error", "").lower()


def test_trigger_bank_sync_locked_vault(db_session):
    # Mock active connections exist but vault is locked
    with patch.object(db_session, "query") as mock_query:
        mock_conn = MagicMock()
        mock_conn.is_active = True
        mock_query.return_value.filter.return_value.all.return_value = [mock_conn]

        with patch("app.services.credential_vault.VaultSessionManager.is_unlocked", return_value=False):
            res = trigger_bank_sync_tool(db_session, force_write=True)
            assert res.get("success") is False
            assert "coffre-fort" in res.get("error", "").lower()


def test_trigger_bank_sync_success_when_unlocked(db_session):
    with patch.object(db_session, "query") as mock_query:
        mock_conn = MagicMock()
        mock_conn.is_active = True
        mock_query.return_value.filter.return_value.all.return_value = [mock_conn]

        with patch("app.services.credential_vault.VaultSessionManager.is_unlocked", return_value=True):
            with patch("app.services.bank_sync.auto_sync.is_background_sync_running", return_value=False):
                with patch("app.services.bank_sync.auto_sync.trigger_manual_auto_sync") as mock_launch:
                    mock_launch.return_value = {"ok": True, "message": "Synchronisation lancée"}
                    res = trigger_bank_sync_tool(db_session, force_write=True, vault_token="jeton-appareil")
                    assert res.get("success") is True
                    assert "Synchronisation lancée" in res.get("message")
                    assert res.get("connections_count") == 1
                    mock_launch.assert_called_once()
                    assert mock_launch.call_args.kwargs["vault_token"] == "jeton-appareil"
                    assert mock_launch.call_args.kwargs["device_only"] is True


def test_trigger_bank_sync_refused_when_only_another_device_is_unlocked(db_session):
    """Coffre ouvert depuis un autre appareil : le relevé demandé au chat sans jeton de cet appareil est refusé."""
    from app.profile_manager import get_active_profile
    from app.services.credential_vault import VaultSessionManager
    pid = get_active_profile().get("id", "default")
    with patch.object(db_session, "query") as mock_query:
        mock_conn = MagicMock()
        mock_conn.is_active = True
        mock_query.return_value.filter.return_value.all.return_value = [mock_conn]
        other = VaultSessionManager.create_session("mot-de-passe-invente", 1, profile_id=pid)
        try:
            with patch("app.services.bank_sync.auto_sync.trigger_manual_auto_sync") as mock_launch:
                for token in (None, "jeton-inconnu"):
                    res = trigger_bank_sync_tool(db_session, force_write=True, vault_token=token)
                    assert res.get("success") is False
                    assert res.get("device_locked") is True
                    assert "cet appareil" in res.get("error", "")
                mock_launch.assert_not_called()
                mock_launch.return_value = {"ok": True}
                res = trigger_bank_sync_tool(db_session, force_write=True, vault_token=other)
                assert res.get("success") is True
        finally:
            VaultSessionManager.lock_session(other)


def test_execute_chat_action_routing(db_session):
    # Test routing to create_planned_transfer
    acc1 = db_session.query(Account).filter(Account.name == "Livret A").first()
    acc2 = db_session.query(Account).filter(Account.name == "Compte Courant").first()
    assert acc1 is not None and acc2 is not None

    res = execute_chat_action(
        db_session,
        action="create_planned_transfer",
        params={
            "from_account": acc1.name,
            "to_account": acc2.name,
            "amount": 50.0,
            "description": "Test action routing"
        }
    )
    assert res.get("success") is True
    tx_id = res.get("transaction_id")
    tx = db_session.query(Transaction).filter(Transaction.id == tx_id).first()
    assert tx is not None
    assert tx.amount == 50.0


def test_register_notify_on_complete_lifecycle(db_session):
    import json
    from app.models import Notification
    from app.services.chat.chat_orchestrator import (
        register_notify_on_complete,
        _generating_sessions,
        _notify_on_complete,
        _resolve_profile_id,
    )

    pid = _resolve_profile_id()
    test_session_id = 99999
    key = (pid, test_session_id)

    # 1. When session is actively generating: adds to _notify_on_complete set
    _generating_sessions.add(key)
    try:
        res = register_notify_on_complete(test_session_id, db_session)
        assert res.get("ok") is True
        assert key in _notify_on_complete
    finally:
        _generating_sessions.discard(key)
        _notify_on_complete.discard(key)

    # 2. When session is not generating: creates an immediate Notification
    res2 = register_notify_on_complete(test_session_id, db_session)
    assert res2.get("ok") is True
    notif = db_session.query(Notification).filter(
        Notification.type == "system",
        Notification.link_data == json.dumps({"session_id": test_session_id}),
    ).order_by(Notification.id.desc()).first()
    assert notif is not None
    assert "Réponse IA disponible" in notif.title
    assert notif.created_at is not None

    # Clean up test notification
    db_session.delete(notif)
    db_session.commit()


def test_update_budget_envelope_name_fallback(db_session):
    from app.models import Budget
    from app.services.chat.tools.write_tools import update_budget_envelope_tool, delete_budget_envelope_tool

    # Create a test budget
    b = Budget(name="Impots Test Fallback", monthly_amount=79.0, period="monthly", is_closed=False)
    db_session.add(b)
    db_session.commit()
    real_id = b.id

    try:
        # LLM passed a hallucinated ID (e.g. 1 or 99999), but with accented or exact name
        res = update_budget_envelope_tool(
            db_session,
            budget_id=999999,
            name="Impôts Test Fallback",
            monthly_amount=410.0,
            force_write=True
        )
        assert res.get("success") is True
        assert res.get("budget_id") == real_id

        # Verify DB was updated
        db_session.refresh(b)
        assert b.monthly_amount == 410.0

        # Test delete with name fallback
        res_del = delete_budget_envelope_tool(
            db_session,
            budget_id=888888,
            name="Impots Test Fallback",
            force_write=True
        )
        assert res_del.get("success") is True
        assert res_del.get("budget_id") == real_id
    finally:
        # Cleanup if still exists
        remaining = db_session.query(Budget).filter(Budget.id == real_id).first()
        if remaining:
            db_session.delete(remaining)
            db_session.commit()


def test_update_recurrence_template_description_fallback(db_session):
    from app.models import RecurrenceTemplate
    from app.services.chat.tools.write_tools import update_recurrence_template_tool, delete_recurrence_template_tool

    # Create a test recurrence
    tpl = RecurrenceTemplate(
        description="Abonnement Unique Streaming Test 999",
        amount=-15.99,
        frequency="Monthly",
        category="Loisirs",
        type="expense_fixed",
        day_of_month=5,
        is_closed=False,
        from_account_id=1
    )
    db_session.add(tpl)
    db_session.commit()
    real_id = tpl.id

    try:
        # Update with wrong ID but matching description
        res = update_recurrence_template_tool(
            db_session,
            template_id=777777,
            description="Abonnement Unique Streaming Test 999",
            amount=-19.99,
            force_write=True
        )
        assert res.get("success") is True
        assert res.get("template_id") == real_id

        db_session.refresh(tpl)
        assert tpl.amount == 19.99  # Montants positifs comme à l'écran : le type dit charge

        # Delete with wrong ID but matching description
        res_del = delete_recurrence_template_tool(
            db_session,
            template_id=666666,
            description="Abonnement Unique Streaming Test 999",
            force_write=True
        )
        assert res_del.get("success") is True
        assert res_del.get("template_id") == real_id
    finally:
        rem = db_session.query(RecurrenceTemplate).filter(RecurrenceTemplate.id == real_id).first()
        if rem:
            db_session.delete(rem)
            db_session.commit()


def test_transaction_fallback_correction_and_deletion(db_session):
    from app.models import Transaction, Account
    from app.services.chat.tools.write_tools import apply_transaction_correction_tool, delete_transaction_tool

    acc = db_session.query(Account).first()
    created_acc = None
    if not acc:
        acc = Account(name="Test Account Isolation", type="Compte courant", initial_balance=500.0)
        db_session.add(acc)
        db_session.flush()
        created_acc = acc
        db_session.commit()

    # Create a test transaction
    tx = Transaction(
        description="Acompte Provisionnel DGFIP Test Fallback",
        amount=331.0,
        category="Inconnu",
        type="expense_var",
        date_operation=date(2026, 10, 15),
        from_account_id=acc.id
    )
    db_session.add(tx)
    db_session.commit()
    real_tx_id = tx.id

    try:
        # 1. Update with hallucinated transaction_id but matching description & amount
        res_update = apply_transaction_correction_tool(
            db_session,
            transaction_id=999999,
            description="Acompte DGFIP Test Fallback",
            amount=331.0,
            category="Impôts",
            force_write=True
        )
        assert res_update.get("success") is True
        assert res_update.get("transaction_id") == real_tx_id

        db_session.refresh(tx)
        assert tx.category == "Impôts"

        # 2. Delete with hallucinated transaction_id but matching description & amount
        res_del = delete_transaction_tool(
            db_session,
            transaction_id=888888,
            description="DGFIP Test Fallback",
            amount=331.0,
            force_write=True
        )
        assert res_del.get("success") is True
        assert res_del.get("transaction_id") == real_tx_id

        # Verify deletion from DB
        deleted_tx = db_session.query(Transaction).filter(Transaction.id == real_tx_id).first()
        assert deleted_tx is None
    finally:
        remaining = db_session.query(Transaction).filter(Transaction.id == real_tx_id).first()
        if remaining:
            db_session.delete(remaining)
        if created_acc:
            db_session.delete(created_acc)
        db_session.commit()


def test_store_and_forget_financial_facts(db_session):
    from app.models import AIFact
    from app.services.chat.tools.write_tools import store_financial_fact_tool, forget_financial_fact_tool
    from app.services.chat.chat_briefing import generate_financial_briefing

    test_key = "test_acompte_impots_2026"
    test_val = "Acompte impôts de +331 €/mois jusqu'en décembre 2026"

    try:
        # 1. Store fact
        res_store = store_financial_fact_tool(db_session, key=test_key, value=test_val)
        assert res_store.get("success") is True
        assert res_store.get("ok") is True

        fact_row = db_session.query(AIFact).filter(AIFact.fact_key == test_key).first()
        assert fact_row is not None
        assert fact_row.fact_value == test_val

        # 2. Verify fact appears in the system prompt memory block (filtered per user/session there)
        from app.services.chat.chat_prompt import load_system_prompt
        prompt = load_system_prompt(db=db_session)
        assert "PERSISTENT USER FACTS" in prompt
        assert test_val in prompt

        # 3. Forget fact
        res_forget = forget_financial_fact_tool(db_session, key=test_key)
        assert res_forget.get("success") is True
        assert res_forget.get("ok") is True

        fact_row_after = db_session.query(AIFact).filter(AIFact.fact_key == test_key).first()
        assert fact_row_after is None
    finally:
        cleanup_fact = db_session.query(AIFact).filter(AIFact.fact_key == test_key).first()
        if cleanup_fact:
            db_session.delete(cleanup_fact)
            db_session.commit()


def test_bridge_restitution_briefing_prompt(db_session):
    from datetime import timedelta
    from app.models import Account, Transaction
    from app.services.chat.chat_briefing import generate_financial_briefing
    from app.services.chat.tools.write_tools import create_planned_transfer_tool

    savings = db_session.query(Account).filter(Account.name == "Livret A").first()
    checking = db_session.query(Account).filter(Account.name == "Compte Courant").first()
    assert savings is not None and checking is not None

    today = date.today()

    # Create bridge transfer from savings to checking (e.g. 250 EUR)
    bridge_tx = Transaction(
        amount=250.0,
        type="transfer",
        category="Virement interne",
        description="Virement pont Livret A -> Courant Isolation Test",
        date_operation=today,
        from_account_id=savings.id,
        to_account_id=checking.id
    )
    db_session.add(bridge_tx)
    db_session.commit()

    # 1. Briefing should detect pending restitution
    briefing_before = generate_financial_briefing(db_session)
    assert "Pending Savings Restitution" in briefing_before
    assert "250.00" in briefing_before
    assert "Return transfer to offer (record it only if the user agrees)" in briefing_before
    assert "ACTION REQUIRED" not in briefing_before
    from app.services.finance_engine import predict_next_paycheck
    pay = predict_next_paycheck(db_session)["date"]
    pay = pay if isinstance(pay, date) else date.fromisoformat(str(pay))
    assert f"on {(pay + timedelta(days=1)).isoformat()} (day after the next paycheck)" in briefing_before

    # 2. Schedule the return transfer
    res_return = create_planned_transfer_tool(
        db_session,
        from_account=checking.name,
        to_account=savings.name,
        amount=250.0,
        description="Reconstitution épargne de précaution Livret A Test",
        date_operation=(today + timedelta(days=5)).isoformat(),
        force_write=True
    )
    assert res_return.get("success") is True
    return_tx_id = res_return.get("transaction_id")
    assert return_tx_id is not None

    # 3. Briefing should now show scheduled restitution instead of pending
    briefing_after = generate_financial_briefing(db_session)
    assert "Scheduled Savings Restitution" in briefing_after
    assert "Pending Savings Restitution" not in briefing_after





def test_trigger_bank_sync_paired_phone_uses_the_vault_opened_on_the_pc(db_session):
    """Téléphone associé de l'accès Wi-Fi : le coffre ouvert sur le PC suffit, sans jeton ; fermé, rien ne part."""
    from app.profile_manager import get_active_profile
    from app.services.credential_vault import VaultSessionManager
    pid = get_active_profile().get("id", "default")
    with patch.object(db_session, "query") as mock_query:
        mock_conn = MagicMock()
        mock_conn.is_active = True
        mock_query.return_value.filter.return_value.all.return_value = [mock_conn]
        with patch("app.services.bank_sync.auto_sync.is_background_sync_running", return_value=False), \
                patch("app.services.bank_sync.auto_sync.trigger_manual_auto_sync") as mock_launch:
            mock_launch.return_value = {"ok": True}
            VaultSessionManager.lock_all()
            res = trigger_bank_sync_tool(db_session, force_write=True, server_vault=True)
            assert res.get("success") is False and "coffre-fort" in res.get("error", "").lower()
            mock_launch.assert_not_called()
            pc = VaultSessionManager.create_session("mot-de-passe-invente", 1, profile_id=pid)
            try:
                res = trigger_bank_sync_tool(db_session, force_write=True, server_vault=True)
                assert res.get("success") is True
                assert mock_launch.call_args.kwargs["device_only"] is False
                assert mock_launch.call_args.kwargs["vault_token"] is None
                assert pc not in str(res) and "mot-de-passe-invente" not in str(res)
            finally:
                VaultSessionManager.lock_session(pc)


def test_apply_action_passes_server_vault_only_for_a_paired_phone():
    """La route ne laisse le coffre du PC qu'à un téléphone associé (garde de l'appli Windows et cookie valide)."""
    from fastapi.testclient import TestClient
    from app.main import app
    from app.services import phone_access
    seen = []
    with patch("app.routers.chat.execute_chat_action", side_effect=lambda *a, **kw: seen.append(kw) or {"success": True}):
        for paired in (False, True):
            with patch.object(phone_access, "paired_phone", return_value=paired):
                res = TestClient(app).post("/api/chat/apply-action", json={"action": "trigger_bank_sync", "params": {}})
                assert res.status_code == 200
    assert [kw["server_vault"] for kw in seen] == [False, True]
