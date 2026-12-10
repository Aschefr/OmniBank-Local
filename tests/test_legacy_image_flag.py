"""The old Docker image (aschefr/omnibank-local) sets SESTERIX_LEGACY_IMAGE so the app can show how to switch."""
from app.main import get_version


def test_version_reports_new_image_by_default(monkeypatch):
    monkeypatch.delenv("SESTERIX_LEGACY_IMAGE", raising=False)
    assert get_version()["legacy_image"] is False


def test_version_reports_legacy_image_when_marked(monkeypatch):
    monkeypatch.setenv("SESTERIX_LEGACY_IMAGE", "1")
    data = get_version()
    assert data["legacy_image"] is True
    assert data["version"] != "?"
