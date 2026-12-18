"""Accès depuis le téléphone (appli Windows) : seul le PC et les téléphones associés par code passent."""
import base64
import socket
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import phone_access

_REAL_START = phone_access._start_listener
_REAL_CHECK = phone_access.check_firewall

PC = ("127.0.0.1", 50000)
PHONE = ("192.168.1.30", 50001)
PIXEL_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"


HOME_WIFI = {"ip": "192.168.1.20", "category": "private", "interface": "Wi-Fi"}


def _fake_entry():
    return {"server": SimpleNamespace(should_exit=False), "thread": SimpleNamespace(join=lambda timeout=None: None)}


@pytest.fixture
def engine(tmp_path, monkeypatch):
    """Moteur de l'appli Windows, réglage dans un fichier jetable, écoutes simulées (pas de vrai serveur)."""
    monkeypatch.setattr(phone_access, "SETTINGS_FILE", str(tmp_path / "phone_access.json"))
    monkeypatch.setattr(phone_access, "_file_cache", {"mtime": None, "data": None})
    monkeypatch.setattr(phone_access, "_code", None)
    monkeypatch.setattr(phone_access, "_managed", True)
    monkeypatch.setattr(phone_access, "_listeners", {})
    monkeypatch.setattr(phone_access, "_listen_error", None)
    monkeypatch.setattr(phone_access, "_firewall", {"state": "unknown", "at": 0.0})
    nets = [dict(HOME_WIFI)]
    monkeypatch.setattr(phone_access, "networks", lambda: [dict(n) for n in nets])
    monkeypatch.setattr(phone_access, "_network_cache", {"at": 0.0, "value": None})
    started = []

    def fake_start(ip):
        started.append(ip)
        phone_access._listeners[ip] = _fake_entry()
        return True

    monkeypatch.setattr(phone_access, "_start_listener", fake_start)
    monkeypatch.setattr(phone_access, "check_firewall", lambda: phone_access._firewall["state"])
    yield SimpleNamespace(nets=nets, started=started)


@pytest.fixture
def active(engine):
    """Accès allumé sur un Wi-Fi « Privé » : le moteur écoute sur 192.168.1.20."""
    phone_access.set_enabled(True)
    phone_access.sync_listeners()
    assert phone_access.listening() == ["192.168.1.20"]
    yield engine


def _pc():
    return TestClient(app, client=PC)


def _phone(host=PHONE):
    return TestClient(app, client=host, headers={"User-Agent": PIXEL_UA})


def _pair(phone, pc):
    code = pc.post("/api/phone-access/pairing-code").json()["code"]
    res = phone.post("/api/phone-access/pair", json={"code": code})
    assert res.status_code == 200, res.text
    return res


def test_guard_does_nothing_outside_the_windows_engine(monkeypatch):
    """Image Docker et développement : l'accès réseau est normal, aucune garde."""
    monkeypatch.setattr(phone_access, "_managed", False)
    assert _phone().get("/api/health").status_code == 200


def test_listens_only_on_private_networks_while_on(engine):
    assert phone_access.wanted_hosts() == []
    phone_access.set_enabled(True)
    engine.nets.append({"ip": "10.0.0.7", "category": "public", "interface": "Ethernet"})
    assert phone_access.wanted_hosts() == ["192.168.1.20"]
    engine.nets[0]["category"] = "public"
    assert phone_access.wanted_hosts() == []


def test_listener_follows_the_network(engine):
    """Wi-Fi « Privé » : écoute ouverte ; il devient « Public » ou change d'adresse : l'écoute suit."""
    phone_access.set_enabled(True)
    phone_access.sync_listeners()
    assert phone_access.is_active() and phone_access.listening() == ["192.168.1.20"]
    engine.nets[0]["category"] = "public"
    phone_access.sync_listeners()
    assert not phone_access.is_active()
    engine.nets[0].update(category="private", ip="192.168.1.21")
    phone_access.sync_listeners()
    assert phone_access.listening() == ["192.168.1.21"]
    phone_access.set_enabled(False)
    phone_access.sync_listeners()
    assert not phone_access.is_active()
    assert engine.started == ["192.168.1.20", "192.168.1.21"]


def test_busy_port_is_reported(engine, monkeypatch):
    monkeypatch.setattr(phone_access, "_start_listener", lambda ip: False)
    phone_access.set_enabled(True)
    status = _pc().post("/api/phone-access/refresh").json()
    assert status["active"] is False and status["listen_error"] == "port_busy"


def test_public_wifi_keeps_the_phone_out(engine):
    engine.nets[0]["category"] = "public"
    status = _pc().put("/api/phone-access/enabled", json={"enabled": True}).json()
    assert status["enabled"] is True and status["active"] is False and status["private_network"] is False
    assert _pc().post("/api/phone-access/pairing-code").status_code == 409


def test_pc_always_passes(active):
    assert _pc().get("/api/health").status_code == 200


def test_unpaired_phone_is_sent_to_the_pairing_page(active):
    phone = _phone()
    res = phone.get("/api/health")
    assert res.status_code == 401 and res.json()["code"] == "device_not_paired"
    res = phone.get("/", follow_redirects=False)
    assert res.status_code == 303 and res.headers["location"] == "/pair"
    page = phone.get("/pair")
    assert page.status_code == 200 and "/api/phone-access/pair" in page.text
    assert phone.get("/static/js/react/sesterix.js", follow_redirects=False).status_code == 303


@pytest.mark.parametrize("host", ["8.8.8.8", "100.101.102.103"])
def test_outside_the_home_network_is_refused(active, host):
    assert _phone((host, 50002)).get("/pair").status_code == 403


def test_pairing_with_the_code_from_the_pc(active):
    pc, phone = _pc(), _phone()
    _pair(phone, pc)
    assert phone.cookies.get(phone_access.DEVICE_COOKIE)
    assert phone.get("/api/health").status_code == 200
    devices = pc.get("/api/phone-access/status").json()["devices"]
    assert [d["name"] for d in devices] == ["Pixel 7 · Chrome"]
    assert "token_hash" not in devices[0]


def test_code_works_once_and_five_wrong_codes_cancel_it(active):
    pc, phone, other = _pc(), _phone(), _phone(("192.168.1.31", 50003))
    code = pc.post("/api/phone-access/pairing-code").json()["code"]
    wrong = "000000" if code != "000000" else "111111"
    for _ in range(phone_access.CODE_MAX_ATTEMPTS):
        assert other.post("/api/phone-access/pair", json={"code": wrong}).status_code == 401
    assert phone.post("/api/phone-access/pair", json={"code": code}).status_code == 401

    code = pc.post("/api/phone-access/pairing-code").json()["code"]
    assert phone.post("/api/phone-access/pair", json={"code": code}).status_code == 200
    assert other.post("/api/phone-access/pair", json={"code": code}).status_code == 401


def test_expired_code_is_refused(active, monkeypatch):
    pc, phone = _pc(), _phone()
    code = pc.post("/api/phone-access/pairing-code").json()["code"]
    phone_access._code["expires_at"] = 0
    assert phone.post("/api/phone-access/pair", json={"code": code}).status_code == 401


def test_settings_stay_on_the_pc(active):
    pc, phone = _pc(), _phone()
    _pair(phone, pc)
    assert phone.get("/api/phone-access/status").status_code == 403
    assert phone.put("/api/phone-access/enabled", json={"enabled": True}).status_code == 403
    assert phone.post("/api/phone-access/pairing-code").status_code == 403


def test_removed_phone_must_pair_again(active):
    pc, phone = _pc(), _phone()
    _pair(phone, pc)
    device_id = pc.get("/api/phone-access/status").json()["devices"][0]["id"]
    assert pc.delete(f"/api/phone-access/devices/{device_id}").json()["devices"] == []
    assert phone.get("/api/health").status_code == 401


def test_pairing_code_carries_address_and_qr(active):
    body = _pc().post("/api/phone-access/pairing-code").json()
    assert body["url"] == f"http://192.168.1.20:8434/pair?code={body['code']}"
    assert body["address"] == "http://192.168.1.20:8434"
    assert body["qr_svg"].lstrip().startswith("<?xml") or "<svg" in body["qr_svg"]


def test_turning_off_closes_the_wifi_listener_at_once(active):
    status = _pc().put("/api/phone-access/enabled", json={"enabled": False}).json()
    assert status["enabled"] is False and status["active"] is False and status["listening"] == []


def test_real_listener_opens_and_closes(engine, monkeypatch):
    """Vraie écoute uvicorn dans un fil (adresse de bouclage 127.0.0.2, port libre) ; port pris : échec propre."""
    from app.main import app as real_app
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    monkeypatch.setattr(phone_access, "PORT", port)
    monkeypatch.setattr(phone_access, "_app", real_app)
    assert _REAL_START("127.0.0.2")
    try:
        assert httpx.get(f"http://127.0.0.2:{port}/api/health", timeout=5).status_code == 200
    finally:
        phone_access._stop_listener("127.0.0.2")
    with pytest.raises((httpx.ConnectError, httpx.ConnectTimeout)):
        httpx.get(f"http://127.0.0.2:{port}/api/health", timeout=2)
    with socket.socket() as busy:
        busy.bind(("127.0.0.2", port))
        busy.listen()
        assert not _REAL_START("127.0.0.2")
    assert phone_access.listening() == []


def test_firewall_block_rules_are_spotted(engine, monkeypatch):
    monkeypatch.setattr(phone_access, "check_firewall", _REAL_CHECK)
    assert phone_access.check_firewall() == "unknown"          # hors appli Windows : rien à lire
    monkeypatch.setattr(phone_access, "_engine_exe", lambda: r"C:\Program Files\Sesterix\resources\sesterix-moteur\sesterix-moteur.exe")
    answers = iter(["2\n", "0\n"])
    monkeypatch.setattr(phone_access, "_powershell",
                        lambda script, timeout: SimpleNamespace(stdout=next(answers), returncode=0))
    assert phone_access.check_firewall() == "blocked"
    assert phone_access.check_firewall() == "ok"


def test_status_rereads_a_stale_firewall_state(active, monkeypatch):
    """Ouverture de la carte : un « Annuler » récent se voit sans attendre la veille."""
    calls = []

    def check():
        calls.append(1)
        phone_access._firewall.update(state="blocked", at=phone_access.time.time())
        return "blocked"

    monkeypatch.setattr(phone_access, "check_firewall", check)
    assert _pc().get("/api/phone-access/status").json()["firewall"] == "blocked"
    assert _pc().get("/api/phone-access/status").json()["firewall"] == "blocked"
    assert len(calls) == 1


def test_repair_replaces_block_rules_with_the_installer_rule(engine, monkeypatch):
    monkeypatch.setattr(phone_access, "check_firewall", _REAL_CHECK)
    exe = r"C:\Program Files\Sesterix\resources\sesterix-moteur\sesterix-moteur.exe"
    monkeypatch.setattr(phone_access, "_engine_exe", lambda: exe)
    scripts = []

    def fake_powershell(script, timeout):
        scripts.append(script)
        if "Start-Process" in script:
            return SimpleNamespace(stdout="", returncode=0)
        return SimpleNamespace(stdout="0", returncode=0)

    monkeypatch.setattr(phone_access, "_powershell", fake_powershell)
    assert phone_access.repair_firewall() is True
    encoded = scripts[0].split("'-EncodedCommand','")[1].split("'")[0]
    inner = base64.b64decode(encoded).decode("utf-16-le")
    assert "-Verb RunAs" in scripts[0]
    assert f"$exe = '{exe}'" in inner and "Remove-NetFirewallRule" in inner
    assert "-Action Block" not in inner and "$_.Action -eq 'Block'" in inner
    assert "-Profile Private -RemoteAddress LocalSubnet" in inner and f"-LocalPort {phone_access.PORT}" in inner
    assert phone_access.FIREWALL_RULE_NAME in inner


def test_repair_refused_by_windows_is_reported(engine, monkeypatch):
    monkeypatch.setattr(phone_access, "check_firewall", _REAL_CHECK)
    monkeypatch.setattr(phone_access, "_engine_exe", lambda: r"C:\x\sesterix-moteur.exe")
    monkeypatch.setattr(phone_access, "_powershell", lambda script, timeout: SimpleNamespace(
        stdout="1", returncode=2 if "Start-Process" in script else 0))
    status = _pc().post("/api/phone-access/repair-firewall").json()
    assert status["repaired"] is False and status["firewall"] == "blocked"


@pytest.mark.parametrize("ua, name", [
    (PIXEL_UA, "Pixel 7 · Chrome"),
    ("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36", "Android · Chrome"),
    ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1", "iPhone · Safari"),
    ("", "Appareil"),
])
def test_device_names(ua, name):
    assert phone_access.device_name(ua) == name


@pytest.mark.parametrize("host, home", [
    ("192.168.1.30", True), ("10.0.0.5", True), ("172.20.1.2", True), ("fd12::1", True),
    ("127.0.0.1", False), ("8.8.8.8", False), ("100.64.0.1", False), ("", False), ("testclient", False),
])
def test_home_network_addresses(host, home):
    assert phone_access.is_home_network_address(host) is home


def test_two_writes_in_the_same_clock_tick_are_both_seen(engine, monkeypatch):
    """Le disque peut donner la même date à deux écritures rapprochées : la seconde doit compter."""
    real_stat = phone_access.os.stat
    monkeypatch.setattr(phone_access.os, "stat", lambda path, *a, **k: SimpleNamespace(st_mtime_ns=1)
                        if path == phone_access.SETTINGS_FILE and real_stat(path) else real_stat(path, *a, **k))
    phone_access.set_enabled(True)
    assert phone_access.is_enabled()
    phone_access.set_enabled(False)
    assert not phone_access.is_enabled()


# ── Secrets bancaires et cookie d'association (bilan de sécurité, H2 option C) ──

_SECRETS_CODE = "secrets_need_the_pc"


def _refused(res):
    return res.status_code == 403 and res.json()["detail"]["code"] == _SECRETS_CODE


def _lenient(host, **headers):
    """Ces tests ne regardent que le refus : la suite de la route (base sans tables) peut échouer en 500."""
    return TestClient(app, client=host, headers=headers, raise_server_exceptions=False)


def test_phone_never_sends_the_master_password_or_bank_logins(active):
    pc, phone = _lenient(PC), _lenient(PHONE, **{"User-Agent": PIXEL_UA})
    _pair(phone, pc)
    assert _refused(phone.post("/api/bank-sync/vault/unlock", json={"master_password": "pw-test", "remember_days": 7}))
    assert _refused(phone.post("/api/bank-sync/connections", json={
        "backend": "fakebank", "label": "Test", "master_password": "pw-test", "credentials": {"login": "x"}}))
    assert _refused(phone.post("/api/bank-sync/test-credentials", json={"backend": "fakebank", "credentials": {"login": "x"}}))
    assert _refused(phone.post("/api/bank-sync/connections/1/test", json={"master_password": "pw-test"}))
    assert _refused(phone.post("/api/bank-sync/connections/1/preview", json={"master_password": "pw-test"}))
    assert _refused(phone.post("/api/bank-sync/trigger-auto-sync", json={"master_password": "pw-test", "force": True}))
    # Sans secret, le téléphone garde ses usages : relevé planifié, test avec le jeton du coffre…
    assert not _refused(phone.post("/api/bank-sync/trigger-auto-sync", json={"force": False, "trigger_source": "scheduled"}))
    assert not _refused(phone.post("/api/bank-sync/connections/999/test", json={"vault_token": "jeton"}))
    # Le front le sait avant toute saisie
    assert phone.get("/api/bank-sync/vault/status").json()["secrets_on_pc_only"] is True
    assert pc.get("/api/bank-sync/vault/status").json()["secrets_on_pc_only"] is False


def test_the_pc_keeps_typing_its_master_password(active):
    pc = _lenient(PC)
    assert not _refused(pc.post("/api/bank-sync/vault/unlock", json={"master_password": "pw-test", "remember_days": 1}))
    assert not _refused(pc.post("/api/bank-sync/test-credentials", json={"backend": "fakebank", "credentials": {}}))


def test_without_phone_access_nothing_is_refused(engine, monkeypatch):
    """Serveur Docker ou accès éteint : la règle ne joue pas (le choix pour Docker est à part)."""
    monkeypatch.setattr(phone_access, "_managed", False)
    other = _lenient(PHONE, **{"User-Agent": PIXEL_UA})
    assert not _refused(other.post("/api/bank-sync/vault/unlock", json={"master_password": "pw-test"}))
    assert other.get("/api/bank-sync/vault/status").json()["secrets_on_pc_only"] is False


def _device(pc):
    return pc.get("/api/phone-access/status").json()["devices"][0]


def _set_last_seen(seconds_ago):
    import time
    data = phone_access._read()
    data["devices"][0]["last_seen"] = int(time.time()) - seconds_ago
    phone_access._write(data)


def test_pairing_cookie_lasts_90_days(active):
    pc, phone = _pc(), _phone()
    res = _pair(phone, pc)
    assert f"Max-Age={90 * 24 * 3600}" in res.headers["set-cookie"]


def test_cookie_is_renewed_on_use(active):
    pc, phone = _pc(), _phone()
    _pair(phone, pc)
    assert "set-cookie" not in phone.get("/api/health").headers   # visite de moins d'une heure : rien à réécrire
    _set_last_seen(2 * 3600)
    res = phone.get("/api/health")
    assert res.status_code == 200
    cookie = res.headers["set-cookie"]
    assert cookie.startswith(f"{phone_access.DEVICE_COOKIE}={phone.cookies.get(phone_access.DEVICE_COOKIE)};")
    assert f"Max-Age={90 * 24 * 3600}" in cookie and "HttpOnly" in cookie


def test_phone_paired_before_the_update_stays_paired(active):
    """Les téléphones associés avec l'ancien cookie de 400 jours passent toujours, et reçoivent le nouveau."""
    pc, phone = _pc(), _phone()
    _pair(phone, pc)
    _set_last_seen(30 * 24 * 3600)
    res = phone.get("/api/health")
    assert res.status_code == 200
    assert f"Max-Age={90 * 24 * 3600}" in res.headers["set-cookie"]


def test_phone_unused_for_90_days_must_pair_again(active):
    pc, phone = _pc(), _phone()
    _pair(phone, pc)
    _set_last_seen(91 * 24 * 3600)
    assert phone.get("/api/health").status_code == 401


# ── Serveur Docker : avertissement, jamais de refus (un VPN chiffre parfois le trajet sans que le serveur le voie) ──

DESKTOP_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"


def _server(monkeypatch, host=PHONE, ua=PIXEL_UA, base_url="http://testserver"):
    monkeypatch.setattr(phone_access, "_managed", False)
    return TestClient(app, client=host, headers={"User-Agent": ua}, base_url=base_url, raise_server_exceptions=False)


def test_docker_phone_over_http_is_warned_not_refused(engine, monkeypatch):
    phone = _server(monkeypatch)
    status = phone.get("/api/bank-sync/vault/status").json()
    assert status["secrets_over_http"] is True and status["secrets_on_pc_only"] is False
    assert not _refused(phone.post("/api/bank-sync/vault/unlock", json={"master_password": "pw-test"}))
    assert not _refused(phone.post("/api/bank-sync/test-credentials", json={"backend": "fakebank", "credentials": {}}))


def test_docker_no_warning_over_https_on_a_computer_or_on_the_server_itself(engine, monkeypatch):
    def warned(**kw):
        return _server(monkeypatch, **kw).get("/api/bank-sync/vault/status").json()["secrets_over_http"]
    assert warned(base_url="https://testserver") is False          # proxy HTTPS : nginx transmet « https »
    assert warned(ua=DESKTOP_UA) is False                          # ordinateur
    assert warned(host=PC) is False                                # le serveur lui-même


def test_windows_phone_is_refused_not_warned(active):
    pc, phone = _pc(), _phone()
    _pair(phone, pc)
    status = phone.get("/api/bank-sync/vault/status").json()
    assert status["secrets_on_pc_only"] is True and status["secrets_over_http"] is False


# ── Relevé lancé depuis le téléphone associé, coffre ouvert sur le PC (choix de l'utilisateur, option 2) ──

from app.services.credential_vault import VaultSessionManager  # noqa: E402

_MANUAL = {"force": True, "trigger_source": "manual"}


@pytest.fixture
def pc_vault():
    """Coffre ouvert sur le PC (session du serveur), refermé après le test."""
    VaultSessionManager.lock_all()
    yield lambda: VaultSessionManager.create_session("pw-test", duration_days=1)
    VaultSessionManager.lock_all()


def test_paired_phone_starts_a_statement_once_the_pc_opened_the_vault(active, pc_vault):
    pc, phone = _lenient(PC), _lenient(PHONE, **{"User-Agent": PIXEL_UA})
    _pair(phone, pc)
    locked = phone.post("/api/bank-sync/trigger-auto-sync", json=_MANUAL)
    assert locked.status_code == 401                                   # coffre fermé : rien ne part
    pc_vault()
    res = phone.post("/api/bank-sync/trigger-auto-sync", json=_MANUAL)
    assert res.status_code == 200 and res.json()["ok"] is True, res.text
    assert "vault_token" not in res.text and "pw-test" not in res.text  # ni jeton ni secret vers le téléphone


def test_phone_cut_by_pair_again_cannot_start_a_statement(active, pc_vault):
    pc, phone = _lenient(PC), _lenient(PHONE, **{"User-Agent": PIXEL_UA})
    _pair(phone, pc)
    pc_vault()
    device = pc.get("/api/phone-access/status").json()["devices"][0]
    pc.delete(f"/api/phone-access/devices/{device['id']}")
    res = phone.post("/api/bank-sync/trigger-auto-sync", json=_MANUAL)
    assert res.status_code != 200 and not res.text.count('"ok":true')


def test_pc_without_its_token_still_needs_the_password(active, pc_vault):
    pc_vault()
    res = _lenient(PC).post("/api/bank-sync/trigger-auto-sync", json=_MANUAL)
    assert res.status_code == 401 and "cet appareil" in res.json()["detail"]


def test_docker_phone_still_needs_its_own_unlock(engine, monkeypatch, pc_vault):
    pc_vault()
    res = _server(monkeypatch).post("/api/bank-sync/trigger-auto-sync", json=_MANUAL)
    assert res.status_code == 401 and "cet appareil" in res.json()["detail"]
