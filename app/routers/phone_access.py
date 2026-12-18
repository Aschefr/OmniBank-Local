"""Accès depuis le téléphone (appli Windows) : réglage, code d'appairage, appareils associés, page /pair.

Tout se règle depuis le PC lui-même (127.0.0.1). Un téléphone ne peut qu'envoyer le code affiché sur le PC.
"""
import time

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from pydantic import BaseModel
from starlette.requests import Request as StarletteRequest

from app.services import phone_access

router = APIRouter(prefix="/api/phone-access", tags=["Phone access"])
page_router = APIRouter(include_in_schema=False)


class EnabledRequest(BaseModel):
    enabled: bool


class PairRequest(BaseModel):
    code: str


def _client(request: Request) -> str:
    return request.client.host if request.client else ""


def _pc_only(request: Request) -> None:
    if not phone_access.is_loopback(_client(request)):
        raise HTTPException(status_code=403, detail="Réglage réservé au PC où Sesterix est installé.")


def _status() -> dict:
    nets = phone_access.networks()
    return {
        "enabled": phone_access.is_enabled(),
        "active": phone_access.is_active(),
        "listening": phone_access.listening(),
        "listen_error": phone_access.listen_error(),
        "port": phone_access.PORT,
        "networks": nets,
        "private_network": any(n["category"] == "private" for n in nets),
        "firewall": phone_access.firewall_state(max_age=15),
        "devices": phone_access.list_devices(),
        "pairing": phone_access.code_state(),
    }


@router.get("/status")
def get_status(request: Request):
    _pc_only(request)
    return _status()


@router.put("/enabled")
def put_enabled(body: EnabledRequest, request: Request):
    """Enregistre le réglage ; l'écoute sur le Wi-Fi s'ouvre ou se ferme aussitôt, sans relancer le moteur."""
    _pc_only(request)
    phone_access.set_enabled(body.enabled)
    phone_access.refresh()
    return _status()


@router.post("/refresh")
def post_refresh(request: Request):
    """« Vérifier à nouveau » : type du réseau, écoute et pare-feu relus tout de suite."""
    _pc_only(request)
    phone_access.refresh()
    return _status()


@router.post("/repair-firewall")
def post_repair_firewall(request: Request):
    """Remplace les règles qui bloquent le moteur par celle de l'installateur ; Windows demande confirmation."""
    _pc_only(request)
    repaired = phone_access.repair_firewall()
    phone_access.refresh()
    return {**_status(), "repaired": repaired}


@router.post("/pairing-code")
def post_pairing_code(request: Request):
    _pc_only(request)
    if not phone_access.is_active():
        raise HTTPException(status_code=409, detail="L'accès téléphone n'est pas actif.")
    code = phone_access.new_pairing_code()
    ip = phone_access.listening()[0]
    url = phone_access.pairing_url(ip, code["code"])
    return {
        "code": code["code"],
        "expires_at": code["expires_at"],
        "ttl_seconds": max(0, int(code["expires_at"] - time.time())),
        "url": url,
        "address": f"http://{ip}:{phone_access.PORT}",
        "qr_svg": phone_access.qr_svg(url),
    }


@router.delete("/devices/{device_id}")
def delete_device(device_id: str, request: Request):
    _pc_only(request)
    if not phone_access.remove_device(device_id):
        raise HTTPException(status_code=404, detail="Appareil inconnu.")
    return {"devices": phone_access.list_devices()}


@router.post("/pair")
def post_pair(body: PairRequest, request: Request, response: Response):
    """Le téléphone envoie le code affiché sur le PC ; en échange, il garde un jeton dans un cookie."""
    token = phone_access.claim(body.code, request.headers.get("user-agent", ""))
    if not token:
        return JSONResponse(
            status_code=401,
            content={"detail": "Code incorrect ou expiré.", "code": "pair_failed"},
        )
    response.set_cookie(
        phone_access.DEVICE_COOKIE, token,
        max_age=phone_access.DEVICE_COOKIE_MAX_AGE, httponly=True, samesite="lax", path="/",
    )
    return {"ok": True}


_PAIR_PAGE = """<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sesterix</title>
<style>
  :root { color-scheme: light dark; --bg:#14171c; --card:#1d2128; --text:#eef0f3; --muted:#9aa3ae; --accent:#c9a227; --err:#e5736a; }
  @media (prefers-color-scheme: light) { :root { --bg:#f4f2ee; --card:#ffffff; --text:#1b1e23; --muted:#5d6670; --err:#b3372c; } }
  * { box-sizing: border-box; }
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:24px;
         background:var(--bg); color:var(--text); font:15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { width:100%; max-width:380px; background:var(--card); border-radius:16px; padding:28px 24px; }
  h1 { font-size:20px; margin:0 0 8px; }
  p { color:var(--muted); margin:0 0 20px; }
  input { width:100%; font-size:28px; letter-spacing:.35em; text-align:center; padding:12px; border-radius:10px;
          border:1px solid color-mix(in srgb, var(--muted) 45%, transparent); background:transparent; color:var(--text); }
  button { width:100%; margin-top:16px; padding:13px; border:0; border-radius:10px; font-size:16px; font-weight:600;
           background:var(--accent); color:#1b1e23; }
  button:disabled { opacity:.6; }
  #msg { min-height:1.5em; margin:14px 0 0; color:var(--err); }
</style></head>
<body><main>
  <h1 id="title"></h1>
  <p id="lead"></p>
  <form id="form">
    <input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required>
    <button id="go" type="submit"></button>
  </form>
  <p id="msg" role="status"></p>
</main>
<script>
  var en = (navigator.language || '').toLowerCase().indexOf('fr') !== 0;
  var t = en ? {
    title: 'Connect this phone to Sesterix',
    lead: 'Enter the 6-digit code shown on the PC, in Configuration > General > Phone access.',
    go: 'Connect', bad: 'Wrong or expired code. Ask the PC for a new code.', net: 'The PC cannot be reached.'
  } : {
    title: 'Associer ce téléphone à Sesterix',
    lead: 'Saisir le code à 6 chiffres affiché sur le PC, dans Configuration > Général > Accès depuis le téléphone.',
    go: 'Associer', bad: 'Code incorrect ou expiré. Demander un nouveau code sur le PC.', net: 'Le PC ne répond pas.'
  };
  document.documentElement.lang = en ? 'en' : 'fr';
  document.getElementById('title').textContent = t.title;
  document.getElementById('lead').textContent = t.lead;
  document.getElementById('go').textContent = t.go;
  var input = document.getElementById('code');
  var fromLink = new URLSearchParams(location.search).get('code');
  if (fromLink && /^[0-9]{6}$/.test(fromLink)) input.value = fromLink;
  document.getElementById('form').addEventListener('submit', function (e) {
    e.preventDefault();
    var button = document.getElementById('go'), msg = document.getElementById('msg');
    button.disabled = true; msg.textContent = '';
    fetch('/api/phone-access/pair', {method: 'POST', headers: {'Content-Type': 'application/json'},
      credentials: 'same-origin', body: JSON.stringify({code: input.value})})
      .then(function (r) { if (r.ok) { location.replace('/'); } else { msg.textContent = t.bad; button.disabled = false; } })
      .catch(function () { msg.textContent = t.net; button.disabled = false; });
  });
</script>
</body></html>
"""


@page_router.get("/pair")
def pair_page():
    return HTMLResponse(_PAIR_PAGE, headers={"Cache-Control": "no-store"})


class PhoneAccessGuard:
    """Moteur de l'appli Windows : le PC passe, un appareil associé passe, le reste va vers /pair."""

    _OPEN = {("GET", "/pair"), ("POST", "/api/phone-access/pair")}

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket") or not phone_access.guard_active():
            await self.app(scope, receive, send)
            return
        client = (scope.get("client") or ("", 0))[0]
        if phone_access.is_loopback(client):
            await self.app(scope, receive, send)
            return
        if not phone_access.is_home_network_address(client):
            await JSONResponse(status_code=403, content={"detail": "Accès réservé au réseau de la maison."})(scope, receive, send)
            return
        request = StarletteRequest(scope)
        token = request.cookies.get(phone_access.DEVICE_COOKIE)
        device = phone_access.device_for_token(token)
        if device:
            if not phone_access.touch_device(device["id"]):
                await self.app(scope, receive, send)
                return
            # Visite enregistrée : le cookie repart pour 90 jours (les anciens cookies de 400 jours aussi).
            cookie = phone_access.device_cookie(token).encode("latin-1")

            async def send_with_cookie(message):
                if message["type"] == "http.response.start":
                    message = {**message, "headers": [*message.get("headers", []), (b"set-cookie", cookie)]}
                await send(message)

            await self.app(scope, receive, send_with_cookie)
            return
        method = scope.get("method", "GET")
        path = scope.get("path", "")
        if (method, path.rstrip("/") or "/") in self._OPEN:
            await self.app(scope, receive, send)
            return
        if path.startswith("/api/") or method != "GET":
            response = JSONResponse(
                status_code=401,
                content={"detail": "Ce téléphone n'est pas encore associé.", "code": "device_not_paired"},
            )
        else:
            response = RedirectResponse("/pair", status_code=303)
        await response(scope, receive, send)
