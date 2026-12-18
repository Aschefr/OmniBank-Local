"""Accès depuis le téléphone (appli Windows) : le moteur écoute aussi sur le Wi-Fi de la maison.

Éteint par défaut. Le moteur écoute toujours sur 127.0.0.1 (le PC). Quand le réglage est allumé, une veille ajoute
une écoute sur l'adresse de chaque réseau classé « Privé » par Windows, et la retire quand le réseau change ou
devient « Public » : sur un réseau public, Sesterix ne s'ouvre jamais au téléphone (Windows n'a donc pas à poser
sa question de pare-feu, dont la réponse ouvrirait l'accès au café ou le bloquerait chez soi). La garde ci-dessous
filtre les appareils : le PC passe toujours ; un autre appareil doit venir d'une adresse privée et avoir été
associé avec un code à 6 chiffres affiché sur le PC ; il garde ensuite un jeton dans un cookie.

Ne concerne pas l'image Docker : là, l'accès réseau est le fonctionnement normal et rien ici n'est lancé.
"""
from __future__ import annotations

import hashlib
import ipaddress
import json
import logging
import os
import re
import secrets
import socket
import subprocess
import sys
import threading
import time
import uuid
from typing import Optional

from app.database import DATA_DIR

logger = logging.getLogger(__name__)

SETTINGS_FILE = os.path.join(DATA_DIR, "phone_access.json")
PORT = 8434
DEVICE_COOKIE = "sx_device"
DEVICE_COOKIE_MAX_AGE = 90 * 24 * 3600    # renouvelé à chaque visite ; 90 jours sans visite = association perdue
CODE_TTL_SECONDS = 10 * 60
CODE_MAX_ATTEMPTS = 5
NETWORK_CACHE_SECONDS = 20
WATCH_SECONDS = 30                        # la veille revoit les réseaux et le pare-feu à ce rythme
FIREWALL_RULE_NAME = "Sesterix (acces depuis le telephone)"   # même nom que la règle posée par l'installateur

_lock = threading.Lock()
_code: Optional[dict] = None              # {"code": str, "expires_at": float, "attempts": int}
_network_cache: dict = {"at": 0.0, "value": None}

# Écoute sur le Wi-Fi, gérée seulement dans le moteur de l'appli Windows (start_network_access).
_managed = False
_app = None
_listen_lock = threading.Lock()
_listeners: dict = {}                     # adresse IP -> {"server": uvicorn.Server, "thread": Thread}
_listen_error: Optional[str] = None       # "port_busy" quand une adresse n'a pas pu être prise
_firewall: dict = {"state": "unknown", "at": 0.0}    # "ok" | "blocked" | "unknown", et l'heure de la lecture


# ── Réglage et appareils (un seul fichier pour tout le PC, à côté de profiles.json) ──

_file_cache: dict = {"mtime": None, "data": None}


def _read() -> dict:
    """Copie du fichier, relu seulement s'il a changé (la garde le consulte à chaque requête du téléphone)."""
    try:
        mtime = os.stat(SETTINGS_FILE).st_mtime_ns
        if _file_cache["mtime"] != mtime:
            with open(SETTINGS_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
            if not isinstance(data, dict):
                raise ValueError("format inattendu")
            data.setdefault("enabled", False)
            data.setdefault("devices", [])
            _file_cache.update(mtime=mtime, data=data)
        return json.loads(json.dumps(_file_cache["data"]))
    except FileNotFoundError:
        pass
    except Exception as e:
        logger.warning(f"[PhoneAccess] Réglage illisible, accès téléphone considéré éteint : {e}")
    return {"enabled": False, "devices": []}


def _write(data: dict) -> None:
    tmp = SETTINGS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, SETTINGS_FILE)
    # Deux écritures dans le même tic d'horloge du disque gardent la même date : sans cela, la lecture
    # suivante rendrait l'ancienne copie (accès éteint qui resterait ouvert).
    _file_cache.update(mtime=os.stat(SETTINGS_FILE).st_mtime_ns, data=json.loads(json.dumps(data)))


def is_enabled() -> bool:
    return bool(_read().get("enabled"))


def set_enabled(enabled: bool) -> None:
    with _lock:
        data = _read()
        data["enabled"] = bool(enabled)
        _write(data)


def guard_active() -> bool:
    """Vrai dans le moteur de l'appli Windows : tout appareil autre que le PC passe par la garde."""
    return _managed


def is_active() -> bool:
    """Vrai quand le moteur écoute réellement sur le Wi-Fi."""
    return bool(_listeners)


def listening() -> list[str]:
    return sorted(_listeners)


def listen_error() -> Optional[str]:
    return _listen_error


def wanted_hosts() -> list[str]:
    """Adresses où écouter : celles des réseaux « Privé », seulement quand le réglage est allumé."""
    if not _managed or not is_enabled():
        return []
    return [n["ip"] for n in networks() if n["category"] == "private"]


def _start_listener(ip: str) -> bool:
    import uvicorn
    # lifespan off : les tâches de fond tournent déjà dans le moteur principal ; log_config None : ne pas
    # reconfigurer les journaux de tout le moteur.
    config = uvicorn.Config(_app, host=ip, port=PORT, lifespan="off", log_config=None, access_log=False)
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, name=f"phone-access-{ip}", daemon=True)
    thread.start()
    deadline = time.time() + 5
    while time.time() < deadline and thread.is_alive() and not server.started:
        time.sleep(0.05)
    if server.started:
        _listeners[ip] = {"server": server, "thread": thread}
        logger.info(f"[PhoneAccess] Écoute ouverte sur {ip}:{PORT}")
        return True
    server.should_exit = True
    logger.warning(f"[PhoneAccess] Impossible d'écouter sur {ip}:{PORT} (port déjà pris ?)")
    return False


def _stop_listener(ip: str) -> None:
    entry = _listeners.pop(ip, None)
    if entry:
        entry["server"].should_exit = True
        entry["thread"].join(timeout=5)
        logger.info(f"[PhoneAccess] Écoute fermée sur {ip}:{PORT}")


def sync_listeners() -> None:
    """Ouvre ou ferme les écoutes pour suivre le réglage et le type des réseaux."""
    global _listen_error
    with _listen_lock:
        wanted = set(wanted_hosts())
        for ip in list(_listeners):
            if ip not in wanted:
                _stop_listener(ip)
        failed = [ip for ip in sorted(wanted - set(_listeners)) if not _start_listener(ip)]
        _listen_error = "port_busy" if failed else None


def _watch() -> None:
    while True:
        try:
            sync_listeners()
            if is_enabled():
                check_firewall()
        except Exception as e:
            logger.warning(f"[PhoneAccess] Veille du réseau en échec : {e}")
        time.sleep(WATCH_SECONDS)


def start_network_access(app) -> None:
    """Moteur de l'appli Windows (run_server.py) : active la garde et lance la veille du Wi-Fi."""
    global _managed, _app
    _managed, _app = True, app
    threading.Thread(target=_watch, name="phone-access-watch", daemon=True).start()


def refresh() -> None:
    """« Vérifier à nouveau » : relit tout de suite les réseaux et le pare-feu."""
    _network_cache.update(at=0.0, value=None)
    sync_listeners()
    if is_enabled():
        check_firewall()


def list_devices() -> list[dict]:
    return [
        {k: d.get(k) for k in ("id", "name", "created_at", "last_seen")}
        for d in _read().get("devices", [])
    ]


def remove_device(device_id: str) -> bool:
    with _lock:
        data = _read()
        kept = [d for d in data["devices"] if d.get("id") != device_id]
        if len(kept) == len(data["devices"]):
            return False
        data["devices"] = kept
        _write(data)
        return True


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def device_for_token(token: Optional[str]) -> Optional[dict]:
    """Appareil associé à ce jeton, s'il a servi dans les 90 derniers jours."""
    if not token:
        return None
    wanted = _hash(token)
    oldest = time.time() - DEVICE_COOKIE_MAX_AGE
    for device in _read().get("devices", []):
        if secrets.compare_digest(device.get("token_hash", ""), wanted):
            return device if int(device.get("last_seen") or 0) >= oldest else None
    return None


def touch_device(device_id: str) -> bool:
    """Dernière visite, enregistrée au plus une fois par heure pour ne pas réécrire le fichier à chaque requête.
    Renvoie True quand elle a été enregistrée : c'est le moment de renouveler le cookie du téléphone."""
    now = int(time.time())
    with _lock:
        data = _read()
        for device in data["devices"]:
            if device.get("id") == device_id and now - int(device.get("last_seen") or 0) > 3600:
                device["last_seen"] = now
                _write(data)
                return True
    return False


def device_cookie(token: str) -> str:
    """En-tête Set-Cookie du jeton d'appareil (même forme que celui posé à l'association)."""
    return f"{DEVICE_COOKIE}={token}; HttpOnly; Max-Age={DEVICE_COOKIE_MAX_AGE}; Path=/; SameSite=lax"


_PHONE_BROWSER = re.compile(r"Android|iPhone|iPad|iPod|Mobile")


def secrets_over_http_warning(client_host: Optional[str], scheme: str, user_agent: Optional[str]) -> bool:
    """Serveur sans accès Wi-Fi géré (Docker…) : un téléphone en HTTP est prévenu avant de taper le mot de passe
    maître ou des identifiants. Pas de refus : un VPN (Tailscale…) chiffre le trajet sans que le serveur le voie.
    Derrière un proxy HTTPS, nginx transmet « https » et rien ne s'affiche."""
    if guard_active() or is_loopback(client_host) or scheme == "https":
        return False
    return bool(_PHONE_BROWSER.search(user_agent or ""))


def paired_phone(client_host: Optional[str], device_token: Optional[str]) -> bool:
    """Téléphone associé de l'accès Wi-Fi (appli Windows) : jamais le PC, toujours avec un cookie d'association valide."""
    return guard_active() and not is_loopback(client_host) and device_for_token(device_token) is not None


def secrets_refused(client_host: Optional[str]) -> bool:
    """Mot de passe maître et identifiants bancaires refusés : la requête vient d'un téléphone de l'accès
    Wi-Fi, en HTTP simple, où ils passeraient en clair. Le PC lui-même (127.0.0.1) n'est jamais concerné."""
    return guard_active() and not is_loopback(client_host)


# ── Code d'appairage (affiché sur le PC, tapé ou scanné sur le téléphone) ──

def new_pairing_code() -> dict:
    global _code
    with _lock:
        _code = {
            "code": f"{secrets.randbelow(1_000_000):06d}",
            "expires_at": time.time() + CODE_TTL_SECONDS,
            "attempts": 0,
        }
        return dict(_code)


def device_name(user_agent: str) -> str:
    ua = user_agent or ""
    if "iPhone" in ua:
        system = "iPhone"
    elif "iPad" in ua:
        system = "iPad"
    elif "Android" in ua:
        match = re.search(r"Android [\d.]+; ([^;)]+?)(?: Build|\))", ua)
        model = match.group(1).strip() if match else ""
        system = model if model and model.upper() != "K" else "Android"
    elif "Windows" in ua:
        system = "Windows"
    elif "Mac OS X" in ua:
        system = "Mac"
    else:
        system = "Appareil"
    for marker, browser in (("Edg/", "Edge"), ("Firefox/", "Firefox"), ("FxiOS/", "Firefox"),
                            ("CriOS/", "Chrome"), ("SamsungBrowser/", "Samsung Internet"),
                            ("Chrome/", "Chrome"), ("Safari/", "Safari")):
        if marker in ua:
            return f"{system} · {browser}"
    return system


def claim(code: str, user_agent: str) -> Optional[str]:
    """Vérifie le code ; renvoie un jeton d'appareil, ou None. Cinq erreurs annulent le code (à refaire sur le PC)."""
    global _code
    with _lock:
        current = _code
        if not current or time.time() > current["expires_at"]:
            _code = None
            return None
        if not secrets.compare_digest(str(code or "").strip(), current["code"]):
            current["attempts"] += 1
            if current["attempts"] >= CODE_MAX_ATTEMPTS:
                _code = None
            return None
        _code = None
        token = secrets.token_urlsafe(32)
        now = int(time.time())
        data = _read()
        data["devices"].append({
            "id": uuid.uuid4().hex[:12],
            "name": device_name(user_agent),
            "token_hash": _hash(token),
            "created_at": now,
            "last_seen": now,
        })
        _write(data)
        return token


def code_state() -> Optional[dict]:
    with _lock:
        if _code and time.time() <= _code["expires_at"]:
            return {"expires_at": _code["expires_at"]}
        return None


# ── Adresses du PC et type de réseau Windows ──

def is_loopback(host: Optional[str]) -> bool:
    try:
        return ipaddress.ip_address(host or "").is_loopback
    except ValueError:
        return False


def is_home_network_address(host: Optional[str]) -> bool:
    """Adresse privée de la maison (192.168.x.x, 10.x.x.x, 172.16-31.x.x, IPv6 locale). Pas Tailscale."""
    try:
        ip = ipaddress.ip_address(host or "")
    except ValueError:
        return False
    if ip.version == 6 and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    if ip.is_loopback or ip.is_unspecified or ip.is_multicast:
        return False
    if ip.version == 4 and ip in ipaddress.ip_network("100.64.0.0/10"):
        return False
    return ip.is_private


_PS_NETWORKS = (
    "Get-NetConnectionProfile | ForEach-Object { $p = $_; "
    "Get-NetIPAddress -InterfaceIndex $p.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | "
    "ForEach-Object { \"$($_.IPAddress)|$($p.NetworkCategory)|$($p.InterfaceAlias)\" } }"
)


def _windows_networks() -> Optional[list[dict]]:
    try:
        out = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", _PS_NETWORKS],
            capture_output=True, text=True, timeout=8,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        ).stdout
    except Exception as e:
        logger.warning(f"[PhoneAccess] Type de réseau Windows illisible : {e}")
        return None
    networks = []
    for line in out.splitlines():
        parts = line.strip().split("|")
        if len(parts) >= 2 and is_home_network_address(parts[0]):
            category = parts[1].strip().lower()
            networks.append({
                "ip": parts[0].strip(),
                "category": "private" if category in ("private", "domainauthenticated") else "public",
                "interface": parts[2].strip() if len(parts) > 2 else "",
            })
    return networks


def _fallback_networks() -> list[dict]:
    """Hors Windows (développement) : l'adresse utilisée pour sortir vers Internet, type inconnu."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))
            ip = s.getsockname()[0]
    except OSError:
        return []
    return [{"ip": ip, "category": "unknown", "interface": ""}] if is_home_network_address(ip) else []


def networks() -> list[dict]:
    now = time.time()
    cached = _network_cache["value"]
    if cached is not None and now - _network_cache["at"] < NETWORK_CACHE_SECONDS:
        return cached
    found = _windows_networks() if sys.platform == "win32" else None
    if found is None:
        found = _fallback_networks()
    # Réseaux privés d'abord : c'est leur adresse que montre le QR code.
    found.sort(key=lambda n: n["category"] != "private")
    _network_cache.update(at=now, value=found)
    return found


def pairing_url(ip: str, code: Optional[str] = None) -> str:
    url = f"http://{ip}:{PORT}/pair"
    return f"{url}?code={code}" if code else url


def qr_svg(text: str) -> str:
    import io
    import segno
    buffer = io.BytesIO()
    segno.make(text, error="m").save(buffer, kind="svg", scale=6, border=2, dark="#111111", light="#ffffff")
    return buffer.getvalue().decode("utf-8")


# ── Pare-feu Windows ──
# Une réponse « Annuler » à la fenêtre du pare-feu crée des règles de blocage pour le moteur ; elles l'emportent sur
# la règle de l'installateur, même sur un réseau privé. On les repère (lecture sans droits administrateur) et
# « Réparer » les remplace par la règle prévue, après confirmation de Windows.

def _engine_exe() -> Optional[str]:
    if sys.platform != "win32" or not getattr(sys, "frozen", False):
        return None
    return sys.executable


def _ps_quote(text: str) -> str:
    return "'" + text.replace("'", "''") + "'"


def _rules_for(exe: str) -> str:
    return (f"$exe = {_ps_quote(exe)}; Get-NetFirewallApplicationFilter | Where-Object "
            "{ [Environment]::ExpandEnvironmentVariables($_.Program) -eq $exe } | Get-NetFirewallRule | "
            "Where-Object { $_.Direction -eq 'Inbound' -and $_.Action -eq 'Block' }")


def _powershell(script: str, timeout: int) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
        capture_output=True, text=True, timeout=timeout,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )


def check_firewall() -> str:
    exe = _engine_exe()
    if not exe:
        state = "unknown"
    else:
        try:
            out = _powershell(f"@({_rules_for(exe)} | Where-Object {{ $_.Enabled -eq 'True' }}).Count", 20).stdout
            state = "blocked" if int(out.strip() or 0) > 0 else "ok"
        except Exception as e:
            logger.warning(f"[PhoneAccess] Règles du pare-feu illisibles : {e}")
            state = "unknown"
    _firewall.update(state=state, at=time.time())
    return state


def firewall_state(max_age: Optional[float] = None) -> str:
    """État lu par la veille ; relu tout de suite s'il date de plus de max_age secondes (ouverture de la carte)."""
    if max_age is not None and _managed and is_enabled() and time.time() - _firewall.get("at", 0.0) > max_age:
        check_firewall()
    return _firewall["state"]


def repair_firewall() -> bool:
    """Retire les règles qui bloquent le moteur et remet celle de l'installateur ; Windows demande confirmation."""
    import base64
    exe = _engine_exe()
    if not exe:
        return False
    name = _ps_quote(FIREWALL_RULE_NAME)
    inner = (
        "$ErrorActionPreference = 'Stop'; try { "
        f"{_rules_for(exe)} | Remove-NetFirewallRule; "
        f"Get-NetFirewallRule -DisplayName {name} -ErrorAction SilentlyContinue | Remove-NetFirewallRule; "
        f"New-NetFirewallRule -DisplayName {name} -Direction Inbound -Action Allow -Program $exe "
        f"-Protocol TCP -LocalPort {PORT} -Profile Private -RemoteAddress LocalSubnet | Out-Null; exit 0 "
        "} catch { exit 1 }"
    )
    encoded = base64.b64encode(inner.encode("utf-16-le")).decode("ascii")
    outer = (
        "try { $p = Start-Process powershell -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList "
        f"'-NoProfile','-NonInteractive','-EncodedCommand','{encoded}'; exit $p.ExitCode }} catch {{ exit 2 }}"
    )
    try:
        done = _powershell(outer, 180).returncode == 0
    except Exception as e:
        logger.warning(f"[PhoneAccess] Réparation du pare-feu en échec : {e}")
        done = False
    check_firewall()
    return done and firewall_state() == "ok"
