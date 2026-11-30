"""
L'Auto-Pilote, interrupteur général des automatismes : en veille rien ne tourne, actif seulement les cases cochées.
Et la migration v36, qui garde ce qui tournait vraiment sur les profils existants.
"""
from datetime import date

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.migrations.versions import v36_autopilot_master_switch as v36
from app.models import Account, GlobalConfig, Transaction
from app.services import autopilot_service as AP
from app.services.automation_switch import automation_active
from app.services.recurrence_detector import auto_skip_enabled
from tests.autopilot_helpers import set_config


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    s = sessionmaker(bind=engine)()
    s.add(Account(id=1, name="Courant Test", type="Compte courant", initial_balance=500.0))
    s.commit()
    yield s
    s.close()


def _line(csv="woob_test_1", amount=4.2):
    return {"date_operation": date.today().isoformat(), "description": "Boulangerie Test",
            "raw_description": "CB BOULANGERIE TEST", "amount": amount, "raw_amount": -amount, "is_reconciled": False,
            "already_reconciled": False, "matched_db_id": None, "category": "Boulangerie", "csv_id": csv,
            "account_id": 1, "is_coming": False, "smart_suggested": True, "smart_source": "rule",
            "smart_confidence": 0.95}


def _batch(db, *lines):
    return AP.process_incoming_batch(db, 1, {"accounts": [{"account_id": 1, "account_name": "Courant Test",
                                                            "transactions": list(lines)}]}, restore_point=False)


def test_standby_runs_nothing_even_with_every_box_checked(db):
    AP.set_autopilot_preset(db, "full")
    AP.set_autopilot_enabled(db, False)
    res = _batch(db, _line())
    assert res["status"] == "delegated_to_sas"
    assert db.query(Transaction).count() == 0
    assert not auto_skip_enabled(db)
    assert not automation_active(db, "auto_create_budget_envelopes")
    # Les cases sont gardées pour la prochaine activation
    assert AP._get_cfg_bool(db, "auto_commit_incoming_transactions")


def test_active_runs_only_the_checked_boxes(db):
    AP.set_autopilot_preset(db, "full")
    AP.set_autopilot_enabled(db, True)
    AP.set_autopilot_subtoggle(db, "auto_commit_incoming_transactions", False)
    AP.set_autopilot_subtoggle(db, "auto_reconcile_transactions", False)
    # Avant, l'Auto-Pilote actif forçait ces deux cases décochées
    assert _batch(db, _line())["status"] == "delegated_to_sas"
    assert db.query(Transaction).count() == 0

    AP.set_autopilot_subtoggle(db, "auto_commit_incoming_transactions", True)
    assert _batch(db, _line("woob_test_2"))["auto_committed"] == 1


def test_unsaved_box_counts_as_unchecked(db):
    set_config(db, "auto_pilot_enabled", "true")
    db.commit()
    assert not automation_active(db, "auto_skip_unreconciled_recurrences")
    assert not auto_skip_enabled(db)


# ── Migration v36 ──

def _migrate(db, **values):
    for k, v in values.items():
        set_config(db, k, v)
    db.commit()
    with db.get_bind().begin() as conn:
        v36.upgrade(conn)
    db.expire_all()
    return {r.key: r.value for r in db.query(GlobalConfig)}


def test_migration_standby_with_hand_checked_boxes_becomes_active_custom(db):
    cfg = _migrate(db, auto_pilot_enabled="false", auto_reconcile_transactions="true")
    assert cfg["auto_pilot_enabled"] == "true" and cfg["autopilot_preset"] == "custom"
    assert cfg["auto_reconcile_transactions"] == "true"
    assert cfg["auto_commit_incoming_transactions"] == "false"
    # Les « oui » implicites des récurrences tournaient aussi : ils sont écrits
    assert cfg["auto_skip_unreconciled_recurrences"] == "true"
    assert cfg["auto_create_budget_envelopes"] == "false"


def test_migration_keeps_a_deliberate_standby(db):
    AP.set_autopilot_preset(db, "full")
    AP.set_autopilot_enabled(db, False)
    cfg = _migrate(db)
    assert cfg["auto_pilot_enabled"] == "false" and cfg["autopilot_preset"] == "full"


def test_migration_standby_without_any_checked_box_stays_standby(db):
    cfg = _migrate(db, auto_pilot_enabled="false", auto_reconcile_transactions="false")
    assert cfg["auto_pilot_enabled"] == "false"
    assert "auto_skip_unreconciled_recurrences" not in cfg


def test_migration_active_fills_unsaved_boxes_and_keeps_unchecked_ones(db):
    cfg = _migrate(db, auto_pilot_enabled="true", auto_reconcile_transactions="false")
    assert cfg["auto_reconcile_transactions"] == "false"          # décochée à la main : respectée
    assert cfg["auto_commit_incoming_transactions"] == "true"     # forcée avant, jamais enregistrée : gardée
    assert cfg["auto_create_budget_envelopes"] == "true"          # suivait l'Auto-Pilote
    assert cfg["auto_promote_recurrences"] == "false"
    assert cfg["autopilot_preset"] == "custom"


def test_migration_runs_twice_without_change(db):
    first = _migrate(db, auto_pilot_enabled="false", auto_commit_incoming_transactions="true")
    with db.get_bind().begin() as conn:
        v36.upgrade(conn)
    db.expire_all()
    assert {r.key: r.value for r in db.query(GlobalConfig)} == first


def test_a_box_changed_from_a_page_window_updates_the_saved_mode(db):
    from app.routers.config import set_config as save_config
    AP.set_autopilot_preset(db, "full")
    save_config({"auto_promote_recurrences": "false"}, db=db)
    assert AP._get_cfg_bool(db, "auto_promote_recurrences") is False
    assert db.query(GlobalConfig).filter(GlobalConfig.key == "autopilot_preset").one().value == "custom"
