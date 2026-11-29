"""
Bilan périodique en notification, mode organisation : les faits du point (home_point), envoyés à la fréquence réglée.

En mode personnel, le point est en haut du Cockpit et remplace ce bilan : rien n'est envoyé. En mode organisation, le
bilan part avec ou sans IA : sans IA, ce sont les phrases du point ; avec, un paragraphe de l'IA écrit d'après les
mêmes faits. Le détail de la notification reprend les lignes du point.
"""
import json
import logging
import threading
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.models import GlobalConfig, Notification

logger = logging.getLogger(__name__)

# Arrêt de l'application : la tâche de démarrage s'interrompt proprement
shutdown_event = threading.Event()
FREQUENCIES = {"daily": timedelta(days=1), "weekly": timedelta(days=7), "monthly": timedelta(days=30)}
TITLES = {"ok": "Bilan : trésorerie saine", "watch": "Bilan : points d'attention", "alert": "Bilan : alerte trésorerie"}


def _conf(db: Session, key: str, default: str) -> str:
    row = db.query(GlobalConfig).filter(GlobalConfig.key == key).first()
    return row.value if row and row.value is not None else default


def _due(db: Session, now: datetime) -> bool:
    if _conf(db, "ai_reports_enabled", "false").lower() != "true":
        return False
    last = db.query(Notification).filter(Notification.type == "ai_report").order_by(Notification.created_at.desc()).first()
    if not last or not last.created_at:
        return True
    at = last.created_at if last.created_at.tzinfo else last.created_at.replace(tzinfo=timezone.utc)
    return now - at >= FREQUENCIES.get(_conf(db, "ai_reports_frequency", "weekly"), FREQUENCIES["weekly"])


def _ai_text(db: Session, point: dict) -> str:
    """Le paragraphe de l'IA si elle est réglée et répond, sinon rien (les phrases du point servent alors)."""
    from app.services import home_point_ai
    cfg = home_point_ai.ai_config(db)
    if not cfg:
        return ""
    try:
        from app.services.chat.ollama_client import call_ollama_sync
        prompt = home_point_ai.SYSTEM["fr"] + "\n\n" + home_point_ai.facts_text(point["facts"], "fr")
        raw = call_ollama_sync(prompt, cfg, {"format": home_point_ai.SCHEMA, "think": False, "num_predict": 400})
        try:
            return home_point_ai.clean(json.loads(raw).get("text", ""))
        except ValueError:
            return home_point_ai.clean(raw)
    except Exception as e:
        logger.warning(f"[Bilan] L'IA n'a pas rédigé le bilan, phrases du point utilisées : {e}")
        return ""


def generate(db: Session, force: bool = False, now: Optional[datetime] = None) -> Optional[Notification]:
    """Crée le bilan s'il est dû (ou demandé). Mode organisation seulement."""
    from app.routers.home_point import build, markdown
    from app.services.budget_service import is_org_mode
    if not is_org_mode(db):
        return None
    now = now or datetime.now(timezone.utc)
    if not force and not _due(db, now):
        return None
    point = build(db, "fr")
    text = _ai_text(db, point) or point["summary"]
    notif = Notification(type="ai_report", title=TITLES.get(point["health"], TITLES["ok"]), content=text,
                         detailed_content=markdown(point, text), is_read=False)
    if shutdown_event.is_set():
        return None
    db.add(notif)
    db.commit()
    logger.info(f"[Bilan] Bilan périodique créé : {notif.title}")
    return notif


def generate_task(session_factory, force: bool = False) -> None:
    """Pour une tâche de fond : sa propre session, aucune erreur ne remonte."""
    if shutdown_event.is_set():
        return
    db = session_factory()
    try:
        generate(db, force=force)
    except Exception as e:
        logger.error(f"[Bilan] Échec du bilan périodique : {e}", exc_info=True)
    finally:
        db.close()
