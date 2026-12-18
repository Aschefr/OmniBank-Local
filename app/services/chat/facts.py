"""Souvenirs de l'assistant (table ai_facts) : une seule façon de les lire, de les enregistrer et de les montrer au modèle.

Portée : un fait est général (user_id et session_id vides), propre à un utilisateur (mode organisation) ou propre à une
discussion. Un fait temporaire porte une date de fin (valid_until) : passé ce jour, il n'est plus montré au modèle mais
reste visible et supprimable dans Configuration › Assistant IA.
"""
import logging
from datetime import date, datetime
from typing import List, Optional

from sqlalchemy.orm import Session

from app.models import AIFact, OrgUser

logger = logging.getLogger(__name__)

KEEP = object()  # valid_until non fourni : garder la date de fin existante

# Un souvenir est montré au modèle à chaque discussion : clé et valeur courtes
MAX_FACT_KEY = 80
MAX_FACT_VALUE = 400


def _user_id(db: Session, user_name: Optional[str]) -> Optional[int]:
    if not user_name:
        return None
    user = db.query(OrgUser).filter(OrgUser.name == user_name).first()
    return user.id if user else None


def parse_valid_until(value) -> Optional[date]:
    """« AAAA-MM-JJ » (ou une date) -> date ; vide ou illisible -> None."""
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value).strip()[:10])
    except ValueError:
        logger.info(f"[facts] date de fin illisible ignorée : {value!r}")
        return None


def _exact(db: Session, key: str, user_name: Optional[str], session_id: Optional[int], private_to_session: bool):
    """Le fait de cette clé dans cette portée exacte (pour l'enregistrer ou l'oublier)."""
    query = db.query(AIFact).filter(AIFact.fact_key == key)
    user_id = _user_id(db, user_name)
    query = query.filter(AIFact.user_id == user_id) if user_id else query.filter(AIFact.user_id.is_(None))
    if private_to_session and session_id:
        query = query.filter(AIFact.session_id == session_id)
    else:
        query = query.filter(AIFact.session_id.is_(None))
    return query.first()


def upsert_fact(db: Session, key: str, value: str, user_name: Optional[str] = None, session_id: Optional[int] = None,
                private_to_session: bool = False, valid_until=KEEP) -> AIFact:
    """Crée ou met à jour un fait. valid_until : date, texte AAAA-MM-JJ, None (fait durable) ou KEEP (inchangée)."""
    fact = _exact(db, key, user_name, session_id, private_to_session)
    if fact:
        fact.fact_value = str(value)
    else:
        fact = AIFact(user_id=_user_id(db, user_name), session_id=session_id if private_to_session else None,
                      fact_key=key, fact_value=str(value))
        db.add(fact)
    if valid_until is not KEEP:
        fact.valid_until = parse_valid_until(valid_until)
    db.commit()
    return fact


def forget_fact(db: Session, key: str, user_name: Optional[str] = None, session_id: Optional[int] = None,
                private_to_session: bool = False) -> bool:
    fact = _exact(db, key, user_name, session_id, private_to_session)
    if not fact:
        return False
    db.delete(fact)
    db.commit()
    return True


def visible_facts(db: Session, user_name: Optional[str] = None, session_id: Optional[int] = None) -> List[AIFact]:
    """Faits visibles depuis cette portée : généraux + ceux de l'utilisateur + ceux de la discussion."""
    query = db.query(AIFact)
    user_id = _user_id(db, user_name)
    if user_id:
        query = query.filter((AIFact.user_id == user_id) | (AIFact.user_id.is_(None)))
    else:
        query = query.filter(AIFact.user_id.is_(None))
    if session_id:
        query = query.filter((AIFact.session_id == session_id) | (AIFact.session_id.is_(None)))
    else:
        query = query.filter(AIFact.session_id.is_(None))
    return query.order_by(AIFact.id).all()


def is_expired(fact: AIFact, today: Optional[date] = None) -> bool:
    return bool(fact.valid_until) and fact.valid_until < (today or date.today())


def noted_on(fact: AIFact) -> Optional[date]:
    stamp = fact.updated_at or fact.created_at
    return stamp.date() if stamp else None


def active_facts(db: Session, user_name: Optional[str] = None, session_id: Optional[int] = None,
                 today: Optional[date] = None) -> List[AIFact]:
    """Faits montrés au modèle : visibles et pas encore passés."""
    return [f for f in visible_facts(db, user_name, session_id) if not is_expired(f, today)]


def facts_prompt_block(facts: List[AIFact]) -> str:
    """Bloc du prompt : chaque fait avec la date où il a été noté (et sa date de fin), puis la règle de priorité."""
    head = "PERSISTENT USER FACTS (what the user told you in earlier conversations, with the date each one was noted):"
    if not facts:
        return head + "\n(none)"
    lines = []
    for f in facts:
        when = [f"noted {noted_on(f).isoformat()}"] if noted_on(f) else []
        if f.valid_until:
            when.append(f"true until {f.valid_until.isoformat()}")
        lines.append(f"- {f.fact_key} ({', '.join(when)}): {f.fact_value}" if when else f"- {f.fact_key}: {f.fact_value}")
    return "\n".join([head, *lines,
                      "How to use them: the live figures of the dossier above always win over a remembered fact. Never add a "
                      "remembered amount to a dossier figure (a remembered salary or pay structure is not an extra income on top "
                      "of the next paycheck). Read relative words in a fact (\"next Monday\", \"this month\", \"this pay\") from "
                      "the date it was noted: once that moment has passed, the fact is history, not news."])
