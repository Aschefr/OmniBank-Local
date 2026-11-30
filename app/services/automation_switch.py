"""
OmniBank-Local — L'Auto-Pilote, interrupteur général des automatismes.

Les cases (Centre de contrôle, fenêtres « Automatismes » du Journal et des Récurrences) disent quoi automatiser ;
l'Auto-Pilote dit si l'on automatise. En veille, rien n'est décidé seul : les lignes de la banque attendent dans le
sas, aucune récurrence n'est créée, sautée ni clôturée, aucune enveloppe n'est créée ni ajustée. Les cases restent
mémorisées d'une bascule à l'autre.

Restent hors de l'interrupteur, parce qu'ils ne décident rien : le relevé automatique (il va chercher les lignes,
qui attendent dans le sas en veille) et les suggestions d'enveloppes (de simples propositions dans les Budgets).
"""
from sqlalchemy.orm import Session

from app.models import GlobalConfig

TRUE_VALUES = ("true", "1", "yes", "on")


def _flag(db: Session, key: str, default: bool) -> bool:
    try:
        cfg = db.query(GlobalConfig).filter(GlobalConfig.key == key).first()
    except Exception:
        return default
    if not cfg or not cfg.value:
        return default
    return cfg.value.strip().lower() in TRUE_VALUES


def autopilot_on(db: Session) -> bool:
    """L'Auto-Pilote est actif (pas en veille)."""
    return _flag(db, "auto_pilot_enabled", False)


def automation_active(db: Session, key: str) -> bool:
    """Un automatisme ne tourne que si l'Auto-Pilote est actif et que sa case est cochée. Une case jamais
    enregistrée s'affiche décochée : elle ne tourne pas non plus."""
    return autopilot_on(db) and _flag(db, key, False)
