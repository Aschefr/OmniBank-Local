"""Applis mobiles des stores : pas de texte de licence, mode démo hors ligne présent et anonyme."""
import importlib.util
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / "resources" / "mobile-demo" / "snapshot.json"


def _prepare_module():
    spec = importlib.util.spec_from_file_location("prepare_capacitor_www", ROOT / "scripts" / "prepare_capacitor_www.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_license_keys_cover_org_mode_texts():
    keys, values = _prepare_module().license_keys(str(ROOT / "static" / "i18n"))
    assert {"license_title", "license_off_sale", "config_org_card_title"} <= keys
    assert any("hors de la vente" in v for v in values)


def test_strip_bundle_blanks_translations_and_fallbacks(tmp_path):
    bundle = tmp_path / "omnibank.js"
    bundle.write_text(
        'const fr={license_title:"Licence Mode Organisation",other:"Garde"};'
        'me("license_desc","Le mode organisation nécessite une licence.");'
        "x={license_off_sale:`Hors\nde la vente`};",
        encoding="utf-8",
    )
    count = _prepare_module().strip_bundle(str(bundle), {"license_title", "license_desc", "license_off_sale"})
    text = bundle.read_text(encoding="utf-8")
    assert count == 3
    assert "Licence" not in text and "licence" not in text and "vente" not in text
    assert 'other:"Garde"' in text


def test_demo_snapshot_is_rich_and_anonymous():
    raw = SNAPSHOT.read_text(encoding="utf-8")
    responses = json.loads(raw)["responses"]
    for key in ("GET /api/stats/dashboard", "GET /api/accounts/", "GET /api/budgets/", "GET /api/recurrences/"):
        assert key in responses, key
    assert len(responses["GET /api/transactions/?limit=100"]) >= 50
    # Rien qui identifie la machine d'enregistrement, ni texte de licence
    assert not re.search(r"[A-Za-z]:\\\\|/Users/|/home/|\b192\.168\.\d+\.\d+|@[a-z0-9-]+\.[a-z]{2,}", raw)
    assert not re.search(r"licen[cs]e", raw, re.IGNORECASE)
    profiles = responses["GET /api/profiles/"]["profiles"]
    assert [p["name"] for p in profiles] == ["Démo"]
