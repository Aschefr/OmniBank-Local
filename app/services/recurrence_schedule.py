"""
Calendrier des récurrences : noms de fréquence et mois sans prélèvement.

Les mois sans prélèvement couvrent les charges payées sur une partie de l'année seulement : une taxe mensualisée sur
dix mois, une cantine fermée en juillet et août. Aucune prévision n'est générée ces mois-là, et l'Auto-Pilote n'y
attend donc aucun débit.
"""
from datetime import date
from typing import Iterable, List, Optional

from sqlalchemy.types import String, TypeDecorator

FREQUENCIES = ("Weekly", "Bi-Weekly", "Bi-Monthly", "Monthly", "Quarterly", "Semi-Annually", "Yearly")

# Noms donnés par l'assistant ou d'anciennes versions, ramenés aux noms que la génération des prévisions connaît
_FREQUENCY_ALIASES = {
    "bi-weekly": "Bi-Weekly", "biweekly": "Bi-Weekly",
    "semi-monthly": "Bi-Monthly", "semimonthly": "Bi-Monthly", "bi-monthly": "Bi-Monthly", "bimonthly": "Bi-Monthly",
    "semiannual": "Semi-Annually", "semi-annual": "Semi-Annually", "semiannually": "Semi-Annually",
    "semi-annually": "Semi-Annually", "biannual": "Semi-Annually",
}

# Fréquences qui reviennent chaque mois ou plus souvent : sauter un mois a un sens. Une échéance trimestrielle ou
# annuelle se règle par son mois d'échéance.
EXCLUSION_FREQUENCIES = frozenset({"Weekly", "Bi-Weekly", "Bi-Monthly", "Monthly"})


def normalize_frequency(value: Optional[str]) -> Optional[str]:
    """Nom de fréquence reconnu par la génération des prévisions (« Semiannual » devient « Semi-Annually »)."""
    if not value:
        return value
    text = str(value).strip()
    for name in FREQUENCIES:
        if text.lower() == name.lower():
            return name
    return _FREQUENCY_ALIASES.get(text.lower(), text)


def clean_months(months: Optional[Iterable]) -> List[int]:
    """Mois de 1 à 12, triés et sans doublon. Les douze à la fois ne laisseraient aucune échéance : refusé."""
    if months is None:
        return []
    if isinstance(months, str):
        months = [m for m in months.replace(";", ",").split(",") if m.strip()]
    cleaned = sorted({int(m) for m in months})
    if any(m < 1 or m > 12 for m in cleaned):
        raise ValueError("months must be between 1 and 12")
    if len(cleaned) == 12:
        raise ValueError("at least one month must stay")
    return cleaned


class MonthList(TypeDecorator):
    """Liste de mois rangée en texte (« 11,12 ») ; NULL quand aucun mois n'est exclu."""
    impl = String
    cache_ok = True

    def process_bind_param(self, value, dialect):
        months = clean_months(value)
        return ",".join(str(m) for m in months) or None

    def process_result_value(self, value, dialect):
        if not value:
            return []
        try:
            return clean_months(value)
        except ValueError:
            return []


def month_excluded(tpl, day: date) -> bool:
    """La récurrence ne prélève rien le mois de cette date."""
    months = getattr(tpl, "excluded_months", None) or []
    return bool(months) and tpl.frequency in EXCLUSION_FREQUENCIES and day.month in months


def apply_excluded_months_change(db, tpl, old_months) -> bool:
    """Accorde les prévisions non pointées, à partir du mois en cours, aux mois sans prélèvement de la récurrence.
    Un mois coché retire seulement ses prévisions : les autres gardent leur montant. Un mois décoché demande de les
    régénérer (la génération repart de la dernière échéance et ne comble pas un trou) : elles sont toutes retirées,
    comme après un changement de fréquence. Renvoie True quand la génération doit les recréer."""
    from app.models import Transaction
    first_of_month = date.today().replace(day=1)
    upcoming = db.query(Transaction).filter(
        Transaction.recurrence_id == tpl.id,
        Transaction.reconciliation_date.is_(None),
        Transaction.date_operation >= first_of_month,
    ).all()
    regenerate = bool(set(old_months or []) - set(tpl.excluded_months or []))
    for tx in upcoming:
        if regenerate or month_excluded(tpl, tx.date_operation):
            db.delete(tx)
    return regenerate
