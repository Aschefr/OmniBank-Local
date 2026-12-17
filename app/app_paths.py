"""
Noms sur le disque et variables d'environnement : Sesterix pour toute nouvelle installation.

L'application s'appelait OmniBank. Une installation qui a déjà des données sous l'ancien nom les
garde là où elles sont (rien n'est déplacé) ; une installation neuve ne crée que des noms Sesterix.
La même règle est appliquée côté appli Windows (src-tauri/src/app_dirs.rs) : les deux doivent
rester d'accord, sinon les journaux ou Windows Hello partiraient dans un autre dossier que les données.
"""
import os
from typing import Optional

APP_DIR_NAME = "Sesterix"
LEGACY_DIR_NAME = "OmniBank"

DB_FILE = "sesterix.db"
LEGACY_DB_FILE = "omnibank.db"


def app_dir(parent: str) -> str:
    """Dossier de l'application sous `parent` (%APPDATA%, %PROGRAMDATA%) : l'ancien s'il existe déjà, sinon Sesterix."""
    legacy = os.path.join(parent, LEGACY_DIR_NAME)
    if os.path.isdir(legacy):
        return legacy
    return os.path.join(parent, APP_DIR_NAME)


def default_db_file(data_dir: str) -> str:
    """Nom de la base du profil par défaut : celui qui existe déjà, sinon le nouveau nom."""
    for name in (DB_FILE, LEGACY_DB_FILE):
        if os.path.isfile(os.path.join(data_dir, name)):
            return name
    return DB_FILE


def db_member(names) -> Optional[str]:
    """Base contenue dans une sauvegarde d'un profil (nouveau ou ancien nom), ou None."""
    for name in (DB_FILE, LEGACY_DB_FILE):
        if name in names:
            return name
    return None


def env(name: str, default: Optional[str] = None) -> Optional[str]:
    """Variable SESTERIX_<name>, ou l'ancienne OMNIBANK_<name> pour les installations existantes."""
    value = os.environ.get(f"SESTERIX_{name}")
    if value is None:
        value = os.environ.get(f"OMNIBANK_{name}")
    return default if value is None else value
