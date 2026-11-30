"""
Migration v36 : l'Auto-Pilote devient l'interrupteur général des automatismes. Un automatisme ne tourne que si
l'Auto-Pilote est actif et que sa case est cochée telle que l'interface l'affiche (une case jamais enregistrée
s'affiche décochée).

Avant, le code et les cases ne disaient pas la même chose :
- en veille, les automatismes cochés tournaient quand même, ainsi que ceux jamais enregistrés qui valaient « oui »
  en silence (hausses de prix, échéances sautées, clôture) ;
- actif, les cinq automatismes des opérations tournaient même décochés, et les enveloppes jamais enregistrées
  suivaient l'Auto-Pilote.

La migration écrit noir sur blanc ce qui tournait vraiment, pour que rien ne change sans raison, avec trois
exceptions voulues :
- une case que l'utilisateur avait décochée est respectée (elle était ignorée) ;
- un profil mis en veille depuis un préréglage (Équilibré, Autonomie totale) l'a été volontairement : il reste en
  veille, et ses automatismes s'arrêtent, comme l'interface l'annonçait ;
- un profil en veille sans aucune case cochée reste en veille : ses « oui » implicites s'arrêtent.
Un profil en veille avec des cases cochées à la main passe en « Actif, Personnalisé ».
"""
from sqlalchemy import text
from sqlalchemy.engine import Connection

VERSION = 36
DESCRIPTION = "Auto-Pilote : interrupteur général des automatismes"

TRUE_VALUES = ("true", "1", "yes", "on")
OPERATIONS = ("auto_reconcile_transactions", "auto_commit_incoming_transactions", "auto_close_empty_import_sas",
              "auto_create_missing_categories", "auto_assign_chameleon_fallback")
BUDGETS = ("auto_create_budget_envelopes", "auto_apply_budget_suggestions")
FULL = OPERATIONS + BUDGETS + (
    "enable_budget_creation_suggestions", "enable_budget_recalibration_suggestions", "bank_auto_sync_enabled",
    "auto_promote_recurrences", "auto_link_deviant_recurrences", "auto_propagate_recurrence_hikes",
    "auto_skip_unreconciled_recurrences", "auto_close_unreconciled_recurrences")
BALANCED = OPERATIONS + ("enable_budget_creation_suggestions", "enable_budget_recalibration_suggestions")


def _value(conn: Connection, key: str):
    row = conn.execute(text("SELECT value FROM global_config WHERE key = :k"), {"k": key}).fetchone()
    return (row[0] or "").strip().lower() if row and row[0] is not None else None


def _on(conn: Connection, key: str, default: bool) -> bool:
    v = _value(conn, key)
    return default if not v else v in TRUE_VALUES


def _set(conn: Connection, key: str, value: str) -> None:
    conn.execute(text("INSERT OR IGNORE INTO global_config (key, value) VALUES (:k, :v)"), {"k": key, "v": value})
    conn.execute(text("UPDATE global_config SET value = :v WHERE key = :k"), {"k": key, "v": value})


def effective_state(conn: Connection, autopilot: bool) -> dict:
    """Ce que chaque automatisme faisait réellement avant cette version (valeurs par défaut du code d'alors)."""
    link = _on(conn, "auto_link_deviant_recurrences", True)
    skip = link and _on(conn, "auto_skip_unreconciled_recurrences", True)
    state = {k: autopilot or _on(conn, k, False) for k in OPERATIONS}
    state.update({k: _on(conn, k, autopilot) for k in BUDGETS})
    state.update({
        "auto_promote_recurrences": _on(conn, "auto_promote_recurrences", False),
        "auto_link_deviant_recurrences": link,
        "auto_propagate_recurrence_hikes": link and _on(conn, "auto_propagate_recurrence_hikes", True),
        "auto_skip_unreconciled_recurrences": skip,
        "auto_close_unreconciled_recurrences": skip and _on(conn, "auto_close_unreconciled_recurrences", True),
    })
    return state


def _preset(conn: Connection) -> str:
    on = {k for k in FULL if _on(conn, k, False)}
    return "full" if on == set(FULL) else ("balanced" if on == set(BALANCED) else "custom")


def upgrade(conn: Connection) -> None:
    autopilot = _on(conn, "auto_pilot_enabled", False)
    if not autopilot and _value(conn, "autopilot_preset") in ("balanced", "full"):
        return
    state = effective_state(conn, autopilot)
    if autopilot:
        # Les cases enregistrées gardent leur valeur (une case décochée est enfin respectée) ; les autres prennent
        # ce qui tournait
        for key, on in state.items():
            if _value(conn, key) is None or _value(conn, key) == "":
                _set(conn, key, "true" if on else "false")
        _set(conn, "autopilot_preset", _preset(conn))
        return
    # En veille, seule une case cochée à la main (fenêtres du Journal ou des Récurrences) dit une intention ; les
    # valeurs « oui » jamais enregistrées tournaient sans qu'on le sache, et rarement (le saut demande un relevé) :
    # elles s'arrêtent, comme le reste en veille. L'auto-liaison seule ne décide rien.
    chosen = [k for k in state if k != "auto_link_deviant_recurrences" and _value(conn, k) in TRUE_VALUES]
    if not chosen:
        return
    for key, on in state.items():
        _set(conn, key, "true" if on else "false")
    _set(conn, "auto_pilot_enabled", "true")
    _set(conn, "autopilot_preset", _preset(conn))
