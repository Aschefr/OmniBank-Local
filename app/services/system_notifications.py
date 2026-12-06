"""
app/services/system_notifications.py — Catalogue neutre des notifications système
et gestion des jetons de relevé silencieux pour l'application mobile.

Règle stricte des stores : aucune notification système ne contient de solde,
montant, nom de compte ou texte libre issu de la base. Seuls des libellés fixes
et génériques traduits en français ou en anglais sont émis.
"""
import hashlib
import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Iterable, List, Optional, Tuple

from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.models import NotificationPollToken

logger = logging.getLogger(__name__)

POLL_TOKEN_HEADER = "X-OmniBank-Notif-Token"
POLL_TOKEN_MAX_IDLE = timedelta(days=30)

NOTIFICATION_KINDS: Tuple[str, ...] = (
    "bank_sync",
    "bank_sync_2fa",
    "bank_sync_error",
    "budget",
    "report",
    "other",
)

DEFAULT_NOTIFICATION_KINDS: Tuple[str, ...] = (
    "bank_sync",
    "bank_sync_2fa",
    "bank_sync_error",
    "budget",
    "report",
)

KIND_PRIORITY: Tuple[str, ...] = (
    "bank_sync_2fa",
    "bank_sync_error",
    "bank_sync",
    "budget",
    "report",
    "other",
)

_RAW_TYPE_TO_KIND = {
    "bank_sync": "bank_sync",
    "autopilot": "bank_sync",
    "bank_sync_2fa": "bank_sync_2fa",
    "bank_sync_error": "bank_sync_error",
    "budget_alert": "budget",
    "autopilot_budget": "budget",
    "ai_report": "report",
    "file_import": "other",
    "system": "other",
    "chat_variant": "other",
}

_NEUTRAL_BODIES = {
    "fr": {
        "bank_sync": "Nouveau relevé bancaire disponible.",
        "bank_sync_2fa": "Validation demandée sur l'application bancaire.",
        "bank_sync_error": "Un relevé bancaire n'a pas pu aboutir.",
        "budget": "Nouvelle alerte budgétaire disponible.",
        "report": "Nouveau bilan disponible.",
        "other": "Nouvelle notification disponible.",
    },
    "en": {
        "bank_sync": "New bank statement available.",
        "bank_sync_2fa": "Approval required in the banking app.",
        "bank_sync_error": "A bank statement sync could not complete.",
        "budget": "New budget alert available.",
        "report": "New financial summary available.",
        "other": "New notification available.",
    },
}

_TEST_BODIES = {
    "fr": "Les notifications système fonctionnent.",
    "en": "System notifications are working.",
}


def normalize_lang(lang: Optional[str]) -> str:
    code = (lang or "fr").strip().lower()[:2]
    return "en" if code == "en" else "fr"


def map_notification_kind(raw_type: Optional[str]) -> str:
    return _RAW_TYPE_TO_KIND.get((raw_type or "").strip(), "other")


def normalize_kinds(kinds: Optional[Iterable[str]], default_on_empty: bool = False) -> List[str]:
    if kinds is None:
        return list(DEFAULT_NOTIFICATION_KINDS)
    seen = set()
    normalized: List[str] = []
    for item in kinds:
        k = (item or "").strip()
        if k in NOTIFICATION_KINDS and k not in seen:
            seen.add(k)
            normalized.append(k)
    if not normalized and default_on_empty:
        return list(DEFAULT_NOTIFICATION_KINDS)
    return normalized


def neutral_notification_payload(kind: str, lang: Optional[str] = "fr") -> dict:
    canonical = kind if kind in NOTIFICATION_KINDS else "other"
    lang_code = normalize_lang(lang)
    return {
        "title": "Sesterix",
        "body": _NEUTRAL_BODIES[lang_code][canonical],
        "kind": canonical,
        "tag": f"sesterix-{canonical}",
    }


def neutral_test_payload(lang: Optional[str] = "fr") -> dict:
    lang_code = normalize_lang(lang)
    return {
        "title": "Sesterix",
        "body": _TEST_BODIES[lang_code],
        "kind": "test",
        "tag": "sesterix-test",
    }


def hash_poll_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_poll_token(db: Session, device_label: Optional[str] = None) -> Tuple[str, NotificationPollToken]:
    raw = secrets.token_urlsafe(32)
    clean_label = (device_label or "").strip()[:120] or None
    row = NotificationPollToken(
        token_hash=hash_poll_token(raw),
        device_label=clean_label,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return raw, row


def verify_poll_token(db: Session, raw_token: Optional[str]) -> bool:
    if not raw_token or not isinstance(raw_token, str):
        return False
    digest = hash_poll_token(raw_token.strip())
    try:
        row = db.query(NotificationPollToken).filter(NotificationPollToken.token_hash == digest).first()
    except OperationalError:
        return False
    if not row:
        return False
    now = datetime.now(timezone.utc)
    last_used = row.last_used_at
    if last_used is not None and last_used.tzinfo is None:
        last_used = last_used.replace(tzinfo=timezone.utc)
    # Un téléphone actif interroge toutes les 15 min : un jeton muet depuis 30 jours vient
    # d'un appareil perdu ou abandonné, on le supprime.
    reference = last_used or row.created_at
    if reference is not None and reference.tzinfo is None:
        reference = reference.replace(tzinfo=timezone.utc)
    if reference is not None and (now - reference) > POLL_TOKEN_MAX_IDLE:
        try:
            db.delete(row)
            db.commit()
        except Exception:
            db.rollback()
        return False
    if last_used is None or (now - last_used) > timedelta(hours=1):
        try:
            row.last_used_at = now
            db.commit()
        except Exception:
            db.rollback()
    return True


def revoke_poll_token(db: Session, raw_token: Optional[str] = None, revoke_all: bool = False) -> int:
    try:
        if revoke_all:
            deleted = db.query(NotificationPollToken).delete(synchronize_session=False)
            db.commit()
            return int(deleted or 0)
        if not raw_token:
            return 0
        digest = hash_poll_token(raw_token.strip())
        deleted = (
            db.query(NotificationPollToken)
            .filter(NotificationPollToken.token_hash == digest)
            .delete(synchronize_session=False)
        )
        db.commit()
        return int(deleted or 0)
    except OperationalError:
        db.rollback()
        return 0


def revoke_all_poll_tokens_for_profile(profile_id: str) -> int:
    """Révoque tous les jetons de notification mobile d'un profil (changement/suppression/récupération du PIN)."""
    try:
        from app.database import get_engine
        from sqlalchemy.orm import sessionmaker

        eng = get_engine(profile_id)
        LocalSession = sessionmaker(autocommit=False, autoflush=False, bind=eng)
        db = LocalSession()
        try:
            return revoke_poll_token(db, revoke_all=True)
        finally:
            db.close()
    except Exception as exc:
        logger.debug(f"[SystemNotifications] Révocation des jetons ignorée pour {profile_id}: {exc}")
        return 0
