"""
tests/test_android_no_license.py — L'application Android (Google Play) ne parle ni d'activer une clé
de licence ni d'acheter : les fiches de l'assistant IA qu'elle reçoit laissent ces lignes de côté.
Le masquage dans l'interface est vérifié par e2e/17_android_no_license.spec.js.
"""
import re
from pathlib import Path

from fastapi.testclient import TestClient

from app import client_platform
from app.services.chat.knowledge_service import (
    get_application_knowledge,
    load_knowledge_doc,
    resolve_relevant_knowledge,
)

ROOT = Path(__file__).resolve().parent.parent
LICENSE_WORDS = re.compile(r"licen|\bcl[ée]s?\b|vente|achat|acheter|devis|prix|€", re.IGNORECASE)


def _as_platform(header_value):
    return client_platform.set_from_header(header_value)


def test_modes_doc_for_android_has_no_license_activation():
    token = _as_platform("android")
    try:
        doc = load_knowledge_doc("confidentialite_modes")
    finally:
        client_platform.reset(token)
    org_section = doc.split("## 2.")[1].split("## 3.")[0]
    assert not LICENSE_WORDS.search(org_section), org_section
    assert "L'application Android ne permet pas d'activer le mode Organisation." in org_section
    assert "<!--" not in doc


def test_modes_doc_elsewhere_keeps_license_line():
    for header in ("", "ios", "windows", "ANDROID-x"):
        token = _as_platform(header)
        try:
            doc = load_knowledge_doc("confidentialite_modes")
        finally:
            client_platform.reset(token)
        assert "peut saisir sa clé dans la Configuration" in doc
        assert "Android" not in doc
        assert "<!--" not in doc


def test_resolved_knowledge_and_tool_follow_platform():
    question = "Quelle différence entre mode personnel et organisation, et comment avoir la licence ?"
    token = _as_platform("Android")
    try:
        injected = resolve_relevant_knowledge(question)
        tool = get_application_knowledge("confidentialite_modes")["content"]
    finally:
        client_platform.reset(token)
    for text in (injected, tool):
        assert "saisir sa clé" not in text
        assert "hors de la vente" not in text
    # Le cache garde le texte complet pour les autres clients
    assert "saisir sa clé" in resolve_relevant_knowledge(question)


def test_platform_header_sets_scope_for_request():
    from app.main import app

    seen = {}

    def probe():
        seen["android"] = client_platform.is_android()
        return {}

    app.add_api_route("/__test_client_platform", probe, methods=["GET"])
    try:
        client = TestClient(app)
        client.get("/__test_client_platform", headers={"X-OmniBank-Platform": "android"})
        assert seen["android"] is True
        client.get("/__test_client_platform")
        assert seen["android"] is False
    finally:
        app.router.routes[:] = [r for r in app.router.routes if getattr(r, "path", "") != "/__test_client_platform"]
    assert client_platform.is_android() is False


def test_frontend_android_guards_present():
    """Garde-fous du code de l'interface : une modification qui les retirerait doit se voir ici."""
    js = lambda rel: (ROOT / "static" / "js" / rel).read_text(encoding="utf-8")
    common = js("common.js")
    assert "getPlatform() === 'android'" in common
    assert "headers.set('X-OmniBank-Platform', 'android')" in common

    manager = js("views/license_manager.js")
    for method in ("open()", "async showContract()", "async notifyIfBlocked()"):
        body = manager.split(method, 1)[1][:300]
        assert "API.isAndroidApp()" in body, method

    assert 'id="configOrgLicenseCard" ${API.isAndroidApp() ? \'style="display:none;"\'' in js("views/config_manager.js")
    assert "if (API.isAndroidApp()) {" in js("views/config/config_license.js")
    assert 'class="wizard-org-toggle" ${API.isAndroidApp() ?' in js("views/setup_wizard.js")
