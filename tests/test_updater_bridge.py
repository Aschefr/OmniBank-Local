"""Pont vers la nouvelle clé de mise à jour (appli Windows).

Toutes les versions jusqu'à la 1.21.1 lisent latest.json ; à partir de la 1.21.2, l'appli lit latest-v2.json
seulement. Après la bascule (scripts/updater_bridge_freeze.ps1), latest.json reste figé : il propose aux
anciennes versions une version signée avec l'ancienne clé. Ces tests protègent les deux règles.
"""

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _read_json(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8-sig"))


def test_app_reads_latest_v2_only():
    """L'appli ne doit plus jamais lire latest.json, même en secours : après la bascule, il porte la signature
    de l'ancienne clé, qu'elle refuserait à chaque lancement."""
    for conf in ("src-tauri/tauri.conf.json", "src-tauri/tauri.conf.onefile.json"):
        endpoints = _read_json(conf)["plugins"]["updater"]["endpoints"]
        assert endpoints, conf
        for url in endpoints:
            assert url.startswith("https://raw.githubusercontent.com/Aschefr/"), (conf, url)
            assert url.endswith("/main/latest-v2.json"), (conf, url)


def test_frozen_latest_json_is_untouched():
    """Une fois figé, latest.json doit rester exactement celui écrit par la bascule."""
    marker = ROOT / "latest.json.frozen"
    if not marker.exists():
        return  # transition : latest.json suit encore les sorties
    frozen = _read_json("latest.json.frozen")
    latest = _read_json("latest.json")
    platform = latest["platforms"]["windows-x86_64"]
    assert latest["version"] == frozen["frozen_version"]
    assert platform["url"] == frozen["url"]
    assert hashlib.sha256(platform["signature"].encode("utf-8")).hexdigest() == frozen["signature_sha256"]
