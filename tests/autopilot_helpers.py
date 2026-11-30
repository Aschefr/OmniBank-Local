"""Aide des tests : l'Auto-Pilote est l'interrupteur général des automatismes (un automatisme ne tourne que si
l'Auto-Pilote est actif et sa case cochée). Un test qui veut un automatisme doit donc allumer les deux."""
from app.models import GlobalConfig

ACTING = (
    "auto_reconcile_transactions", "auto_commit_incoming_transactions", "auto_close_empty_import_sas",
    "auto_create_missing_categories", "auto_assign_chameleon_fallback", "auto_promote_recurrences",
    "auto_link_deviant_recurrences", "auto_propagate_recurrence_hikes", "auto_skip_unreconciled_recurrences",
    "auto_close_unreconciled_recurrences", "auto_create_budget_envelopes", "auto_apply_budget_suggestions",
)


def set_config(db, key, value):
    row = db.query(GlobalConfig).filter(GlobalConfig.key == key).first()
    if row:
        row.value = value
    else:
        db.add(GlobalConfig(key=key, value=value))


# Ce que faisait un Auto-Pilote actif aux cases jamais enregistrées, avant l'interrupteur général : tout sauf la
# création des récurrences (que les tests allument eux-mêmes quand ils la testent)
DEFAULT_ON = tuple(k for k in ACTING if k != "auto_promote_recurrences")


def autopilot_on(db, *keys, commit=True):
    """Auto-Pilote actif avec ces automatismes cochés (ceux de DEFAULT_ON si aucun n'est donné). Les cases déjà
    enregistrées par le test gardent leur valeur quand on n'en nomme aucune."""
    set_config(db, "auto_pilot_enabled", "true")
    if keys:
        for k in keys:
            set_config(db, k, "true")
    else:
        for k in DEFAULT_ON:
            if db.query(GlobalConfig).filter(GlobalConfig.key == k).first() is None:
                set_config(db, k, "true")
    if commit:
        db.commit()
