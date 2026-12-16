"""
Image Docker : Nginx ne doit servir aucun fichier du dossier de données.
Les justificatifs (/uploads/, /data/uploads/) passent par l'application, qui exige la session PIN du profil
et sert le dossier du bon profil ; servis par Nginx, ils contournaient le code PIN.
"""
import re
from pathlib import Path

NGINX_CONF = Path(__file__).resolve().parent.parent / "docker" / "nginx.conf"


def _directives(text: str):
    return [line.split("#", 1)[0].strip() for line in text.splitlines() if line.split("#", 1)[0].strip()]


def test_nginx_serves_nothing_from_the_data_folder():
    lines = _directives(NGINX_CONF.read_text(encoding="utf-8"))
    files = [line for line in lines if re.match(r"^(alias|root)\s", line)]
    assert files, "la configuration doit garder le dossier /static"
    for line in files:
        assert "/app/data" not in line, line


def test_uploads_go_to_the_application():
    lines = _directives(NGINX_CONF.read_text(encoding="utf-8"))
    locations = [line for line in lines if line.startswith("location")]
    assert not any("/uploads" in line for line in locations), locations
    assert "location / {" in locations
