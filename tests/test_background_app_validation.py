"""
Relevé en arrière-plan (au déverrouillage du coffre) et banque qui demande une validation sur le téléphone :
la demande est déjà envoyée quand woob le signale. Le relevé l'attend au lieu de l'abandonner, sinon le relevé
interactif qui suit en envoie une seconde. Valeurs inventées.
"""
from unittest.mock import patch

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from woob.exceptions import AppValidation, AppValidationExpired

from app.database import Base
from app.models import BankConnection


class _Value:
    def __init__(self):
        self.value = None

    def set(self, value):
        self.value = value


class _Woob:
    """La banque répond « validation sur l'application » à la première connexion, puis suit `after`."""
    def __init__(self, after=None):
        self.after, self.calls, self.resumed = after, 0, []
        self.repositories = type("R", (), {"install": staticmethod(lambda name: None)})()

    def load_backend(self, module, name, params=None, storage=None):
        fake = self

        class _Backend:
            config = {"resume": _Value()}
            def iter_accounts(self):
                fake.calls += 1
                fake.resumed.append(self.config["resume"].value)
                if fake.calls == 1:
                    raise AppValidation("Validez la connexion sur votre application")
                if fake.after:
                    raise fake.after
                return iter([])
        return _Backend()

    def unload_backends(self, names):
        pass


@pytest.fixture
def db():
    eng = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=eng)
    session = sessionmaker(bind=eng)()
    session.add(BankConnection(id=1, backend="creditmutuel", label="Banque", account_mapping='{"0001": 1}'))
    session.commit()
    yield session
    session.close()


def _fetch(monkeypatch, db, woob, **kwargs):
    from app.services.bank_sync import sync_service
    monkeypatch.setattr(sync_service, "_get_woob", lambda: woob)
    monkeypatch.setattr(sync_service, "_get_woob_storage", lambda: None)
    monkeypatch.setattr(sync_service, "_apply_hotfixes", lambda *a, **k: None)
    monkeypatch.setattr(sync_service, "_connection_instance_name", lambda db, conn: "p_aaaa1111_conn_1_creditmutuel")
    monkeypatch.setattr(sync_service.CredentialVault, "has_credentials", staticmethod(lambda db, cid: True))
    monkeypatch.setattr(sync_service.CredentialVault, "retrieve_credentials",
                        staticmethod(lambda db, cid, pw: {"login": "0000000", "password": "invented"}))
    events = []
    preview = sync_service.BankSyncService.fetch_preview_transactions(
        db=db, connection=db.query(BankConnection).one(), master_password="invented",
        event_callback=lambda event, data: events.append((event, data.get("step"))), **kwargs)
    return preview, events


def test_background_statement_waits_for_the_request_already_sent(monkeypatch, db):
    woob = _Woob()
    preview, events = _fetch(monkeypatch, db, woob, wait_in_background=True)
    assert woob.calls == 2
    assert woob.resumed == [None, True]  # la reprise interroge la demande en cours, sans en envoyer une autre
    assert ("progress", "approval") in events
    assert preview["accounts"] == []


def test_request_not_approved_in_time_leaves_the_connection_waiting_for_approval(monkeypatch, db):
    from app.services.bank_sync.auto_sync import execute_auto_sync_for_connection
    woob = _Woob(after=AppValidationExpired())
    with pytest.raises(Exception, match="Authentification mobile"):
        _fetch(monkeypatch, db, woob, wait_in_background=True)
    assert woob.calls == 2

    conn = db.query(BankConnection).one()
    with patch("app.services.bank_sync_service.BankSyncService.fetch_preview_transactions",
               side_effect=Exception("Authentification mobile requise sur votre application bancaire (SCA) : la demande n'a pas été validée.")) as fetch:
        execute_auto_sync_for_connection(db, conn, "invented", "default", trigger_source="vault_unlock")
    assert fetch.call_args.kwargs["wait_in_background"] is True
    assert conn.last_sync_status == "2fa_required"


def test_without_waiting_the_statement_stops_at_the_first_request(monkeypatch, db):
    woob = _Woob()
    with pytest.raises(Exception, match="Authentification mobile"):
        _fetch(monkeypatch, db, woob)
    assert woob.calls == 1
