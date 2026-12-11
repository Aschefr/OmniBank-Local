"""
Refus de liaison faits à la main dans le sas (« Délier » une ligne de sa prévision).

Le sas les envoie à chaque recalcul ; ils sont gardés ici pour que le relevé suivant, l'affichage du sas et
l'Auto-Pilote ne reproposent pas la prévision refusée. Un refus vaut aussi pour l'annonce ou le débit de la même
ligne (même empreinte). Il disparaît quand la ligne est pointée en base : il n'a alors plus d'objet.
"""
import json
import logging
from typing import Any, Dict, Iterable, Optional, Set

from sqlalchemy.orm import Session

from app.models import GlobalConfig, Transaction
from app.services.reconciliation_engine import bank_line_variants

logger = logging.getLogger(__name__)

CONFIG_KEY = "bank_match_refusals"


def _read(db: Session) -> Dict[str, Set[int]]:
    row = db.query(GlobalConfig).filter(GlobalConfig.key == CONFIG_KEY).first()
    if not row or not row.value:
        return {}
    try:
        raw = json.loads(row.value)
    except (ValueError, TypeError):
        return {}
    return {str(csv): {int(i) for i in ids} for csv, ids in (raw or {}).items() if ids}


def load_refusals(db: Session) -> Dict[str, Set[int]]:
    """Prévisions refusées par empreinte de ligne, sous ses deux formes (annonce et débit)."""
    out: Dict[str, Set[int]] = {}
    for csv_id, ids in _read(db).items():
        for variant in bank_line_variants(csv_id):
            out.setdefault(variant, set()).update(ids)
    return out


def merge_refusals(stored: Dict[str, Set[int]], rejected_matches: Optional[Iterable[Dict[str, Any]]]) -> Dict[str, Set[int]]:
    """Ajoute à `stored` les refus envoyés par le sas ({csv_id, db_id})."""
    merged = {csv: set(ids) for csv, ids in stored.items()}
    for rm in rejected_matches or []:
        csv_id, db_id = rm.get("csv_id"), rm.get("db_id")
        if not csv_id or not db_id:
            continue
        try:
            merged.setdefault(str(csv_id), set()).add(int(db_id))
        except (ValueError, TypeError):
            continue
    return merged


def remember_refusals(db: Session, rejected_matches: Optional[Iterable[Dict[str, Any]]]) -> None:
    """Garde les refus envoyés par le sas, et oublie ceux des lignes déjà pointées en base."""
    stored = _read(db)
    merged = merge_refusals(stored, rejected_matches)
    if not merged and not stored:
        return
    all_ids = set().union(*(bank_line_variants(csv) for csv in merged)) if merged else set()
    done = {
        row[0] for row in db.query(Transaction.csv_id).filter(
            Transaction.csv_id.in_(all_ids), Transaction.reconciliation_date.isnot(None)
        ).all()
    } if all_ids else set()
    kept = {csv: sorted(ids) for csv, ids in merged.items() if not (bank_line_variants(csv) & done)}
    if kept == {csv: sorted(ids) for csv, ids in stored.items()}:
        return
    row = db.query(GlobalConfig).filter(GlobalConfig.key == CONFIG_KEY).first()
    value = json.dumps(kept, sort_keys=True) if kept else ""
    if row:
        row.value = value
    else:
        db.add(GlobalConfig(key=CONFIG_KEY, value=value))
    db.commit()
