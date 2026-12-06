from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
from app.database import get_db, SessionLocal
from app.models import Notification, NotificationPollToken, PushSubscription
from app.services import pin_session
from app.services.system_notifications import (
    DEFAULT_NOTIFICATION_KINDS,
    NOTIFICATION_KINDS,
    POLL_TOKEN_HEADER,
    create_poll_token,
    map_notification_kind,
    neutral_test_payload,
    normalize_kinds,
    normalize_lang,
    revoke_poll_token,
    verify_poll_token,
)
from app.services.web_push import (
    _parse_sub_categories,
    get_vapid_public_key,
    send_web_push,
    validate_push_subscription,
)
from datetime import datetime, timezone
import json
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


class MobileTokenRequest(BaseModel):
    device_label: Optional[str] = None


class MobileTokenDeleteRequest(BaseModel):
    token: Optional[str] = None
    all: bool = False


class PushKeysModel(BaseModel):
    p256dh: str
    auth: str


class PushSubscribeRequest(BaseModel):
    endpoint: str
    keys: PushKeysModel
    categories: Optional[List[str]] = None
    lang: Optional[str] = "fr"


class PushPreferencesRequest(BaseModel):
    endpoint: str
    categories: List[str]
    lang: Optional[str] = "fr"


class PushUnsubscribeRequest(BaseModel):
    endpoint: Optional[str] = None
    all: bool = False


class PushTestRequest(BaseModel):
    endpoint: str
    lang: Optional[str] = None

@router.get("")
def list_notifications(archived: bool = False, db: Session = Depends(get_db)):
    """List notifications (active by default, or archived) sorted by newest first."""
    query = db.query(Notification).filter(Notification.is_archived == archived)
    if archived:
        notifs = query.order_by(Notification.archived_at.desc(), Notification.created_at.desc()).all()
    else:
        notifs = query.order_by(Notification.created_at.desc()).all()

    def _fmt_dt(dt):
        if not dt:
            return None
        s = dt.isoformat()
        if not s.endswith("Z") and "+" not in s and "-" not in s[-6:]:
            return s + "Z"
        return s

    return [
        {
            "id": n.id,
            "type": n.type,
            "title": n.title,
            "content": n.content,
            "detailed_content": n.detailed_content,
            "link_data": n.link_data,
            "is_read": n.is_read,
            "is_archived": n.is_archived,
            "archived_at": _fmt_dt(n.archived_at),
            "created_at": _fmt_dt(n.created_at)
        }
        for n in notifs
    ]

@router.get("/counts")
def get_notification_counts(db: Session = Depends(get_db)):
    """Return count summary for active unread, active total, and archived total."""
    active_unread = db.query(Notification).filter(Notification.is_archived == False, Notification.is_read == False).count()
    active_total = db.query(Notification).filter(Notification.is_archived == False).count()
    archived_total = db.query(Notification).filter(Notification.is_archived == True).count()
    return {
        "active_unread": active_unread,
        "active_total": active_total,
        "archived_total": archived_total
    }


@router.get("/since")
def get_notifications_since(
    request: Request,
    after_id: int = 0,
    kinds: Optional[str] = None,
    init: bool = False,
    db: Session = Depends(get_db),
):
    """
    Endpoint léger pour le relevé mobile en arrière-plan.
    Ne renvoie jamais ni titre, ni contenu, ni détail sensible : uniquement
    {latest_id, new_count, kinds}. Ne prolonge jamais la session PIN.
    """
    from app.profile_manager import get_active_profile, has_pin

    active = get_active_profile()
    if has_pin(active):
        poll_tok = request.headers.get(POLL_TOKEN_HEADER)
        sess_tok = pin_session.get_request_token(request)
        if not verify_poll_token(db, poll_tok) and not pin_session.is_valid_no_touch(sess_tok, active["id"]):
            return JSONResponse(
                status_code=401,
                content={"detail": "Profil verrouillé : code PIN requis.", "code": "pin_required", "profile_id": active["id"]},
            )

    latest_id = int(db.query(func.max(Notification.id)).scalar() or 0)
    if init:
        return {"latest_id": latest_id, "new_count": 0, "kinds": []}

    allowed_kinds: Optional[set] = None
    if kinds is not None and kinds.strip():
        allowed_kinds = set(normalize_kinds(kinds.split(","), default_on_empty=False))

    rows = (
        db.query(Notification.id, Notification.type)
        .filter(
            Notification.id > after_id,
            Notification.is_archived == False,
            Notification.is_read == False,
        )
        .order_by(Notification.id.asc())
        .all()
    )

    matched_count = 0
    seen_kinds = set()
    ordered_kinds: List[str] = []
    for _nid, raw_type in rows:
        kind = map_notification_kind(raw_type)
        if allowed_kinds is not None and kind not in allowed_kinds:
            continue
        matched_count += 1
        if kind not in seen_kinds:
            seen_kinds.add(kind)
            ordered_kinds.append(kind)

    return {
        "latest_id": latest_id,
        "new_count": matched_count,
        "kinds": ordered_kinds,
    }


@router.post("/mobile-token")
def issue_mobile_notification_token(
    body: Optional[MobileTokenRequest] = None,
    db: Session = Depends(get_db),
):
    """Crée un jeton révocable strictement limité à GET /api/notifications/since."""
    raw, row = create_poll_token(db, body.device_label if body else None)
    latest_id = int(db.query(func.max(Notification.id)).scalar() or 0)
    return {"token": raw, "id": row.id, "latest_id": latest_id}


@router.delete("/mobile-token")
def delete_mobile_notification_token(
    request: Request,
    all: bool = False,
    body: Optional[MobileTokenDeleteRequest] = None,
    db: Session = Depends(get_db),
):
    """Révoque le jeton mobile courant (ou tous les jetons du profil si all=true)."""
    revoke_all = bool(all or (body and body.all))
    raw_token = request.headers.get(POLL_TOKEN_HEADER) or (body.token if body else None)
    revoked = revoke_poll_token(db, raw_token=raw_token, revoke_all=revoke_all)
    return {"ok": True, "revoked": revoked}


@router.get("/push/vapid-public-key")
def get_push_vapid_public_key():
    """Retourne la clé publique VAPID du serveur et le catalogue des catégories neutres."""
    return {
        "public_key": get_vapid_public_key(),
        "available_kinds": list(NOTIFICATION_KINDS),
        "default_kinds": list(DEFAULT_NOTIFICATION_KINDS),
    }


@router.get("/push/status")
def get_push_status(endpoint: Optional[str] = None, db: Session = Depends(get_db)):
    """Retourne l'état d'abonnement Web Push (et le nombre de jetons mobiles) du profil actif."""
    subscription_count = db.query(PushSubscription).count()
    mobile_token_count = db.query(NotificationPollToken).count()
    sub = None
    if endpoint:
        sub = db.query(PushSubscription).filter(PushSubscription.endpoint == endpoint.strip()).first()
    if not sub:
        return {
            "subscribed": False,
            "categories": list(DEFAULT_NOTIFICATION_KINDS),
            "lang": "fr",
            "subscription_count": subscription_count,
            "mobile_token_count": mobile_token_count,
        }
    return {
        "subscribed": True,
        "categories": _parse_sub_categories(sub.categories_json),
        "lang": normalize_lang(sub.lang),
        "subscription_count": subscription_count,
        "mobile_token_count": mobile_token_count,
    }


@router.post("/push/subscribe")
def subscribe_web_push(
    req: PushSubscribeRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Enregistre ou met à jour un abonnement Web Push pour le profil actif."""
    try:
        validate_push_subscription(req.endpoint, req.keys.p256dh, req.keys.auth)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    clean_endpoint = req.endpoint.strip()
    categories = normalize_kinds(req.categories, default_on_empty=False) if req.categories is not None else list(DEFAULT_NOTIFICATION_KINDS)
    lang = normalize_lang(req.lang or request.headers.get("Accept-Language"))
    user_agent = (request.headers.get("User-Agent") or "")[:240] or None

    sub = db.query(PushSubscription).filter(PushSubscription.endpoint == clean_endpoint).first()
    if sub:
        sub.p256dh = req.keys.p256dh.strip()
        sub.auth = req.keys.auth.strip()
        sub.categories_json = json.dumps(categories)
        sub.lang = lang
        sub.user_agent = user_agent
        sub.failure_count = 0
    else:
        sub = PushSubscription(
            endpoint=clean_endpoint,
            p256dh=req.keys.p256dh.strip(),
            auth=req.keys.auth.strip(),
            categories_json=json.dumps(categories),
            lang=lang,
            user_agent=user_agent,
        )
        db.add(sub)
    db.commit()
    return {"ok": True, "categories": categories, "lang": lang}


@router.put("/push/preferences")
def update_web_push_preferences(req: PushPreferencesRequest, db: Session = Depends(get_db)):
    """Met à jour les catégories et la langue d'un abonnement Web Push existant."""
    sub = db.query(PushSubscription).filter(PushSubscription.endpoint == req.endpoint.strip()).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Abonnement Web Push introuvable.")
    categories = normalize_kinds(req.categories, default_on_empty=False)
    sub.categories_json = json.dumps(categories)
    if req.lang:
        sub.lang = normalize_lang(req.lang)
    db.commit()
    return {"ok": True, "categories": categories, "lang": sub.lang}


@router.post("/push/unsubscribe")
def unsubscribe_web_push(req: Optional[PushUnsubscribeRequest] = None, db: Session = Depends(get_db)):
    """Supprime un abonnement Web Push (ou tous ceux du profil si all=true)."""
    if req and req.all:
        deleted = db.query(PushSubscription).delete(synchronize_session=False)
        db.commit()
        return {"ok": True, "deleted": int(deleted or 0)}
    if not req or not req.endpoint:
        return {"ok": True, "deleted": 0}
    deleted = (
        db.query(PushSubscription)
        .filter(PushSubscription.endpoint == req.endpoint.strip())
        .delete(synchronize_session=False)
    )
    db.commit()
    return {"ok": True, "deleted": int(deleted or 0)}


@router.post("/push/test")
def test_web_push(req: PushTestRequest, request: Request, db: Session = Depends(get_db)):
    """Envoie immédiatement une notification Web Push neutre de test vers cet appareil."""
    sub = db.query(PushSubscription).filter(PushSubscription.endpoint == req.endpoint.strip()).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Abonnement Web Push introuvable.")
    lang = normalize_lang(req.lang or sub.lang or request.headers.get("Accept-Language"))
    payload = neutral_test_payload(lang)
    try:
        status = send_web_push(sub.endpoint, sub.p256dh, sub.auth, payload, urgency="high")
    except Exception as exc:
        logger.warning(f"[WebPush] Test échoué pour #{sub.id}: {exc}")
        raise HTTPException(status_code=502, detail="Le service push du navigateur n'a pas répondu.")

    if status in (404, 410):
        db.delete(sub)
        db.commit()
        raise HTTPException(status_code=410, detail="Abonnement Web Push expiré.")
    if not (200 <= status < 300):
        raise HTTPException(status_code=502, detail=f"Le service push a renvoyé le code {status}.")

    sub.last_success_at = datetime.now(timezone.utc)
    sub.failure_count = 0
    db.commit()
    return {"ok": True, "status": status}

@router.put("/{notification_id}/read")
def mark_notification_as_read(notification_id: int, db: Session = Depends(get_db)):
    """Mark a specific notification as read."""
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification non trouvée")
    notif.is_read = True
    db.commit()
    return {"ok": True}

@router.put("/read-all")
def mark_all_notifications_as_read(db: Session = Depends(get_db)):
    """Mark all active notifications as read."""
    db.query(Notification).filter(Notification.is_archived == False, Notification.is_read == False).update({"is_read": True})
    db.commit()
    return {"ok": True}

@router.put("/{notification_id}/archive")
def archive_notification(notification_id: int, db: Session = Depends(get_db)):
    """Archive a specific notification."""
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification non trouvée")
    notif.is_archived = True
    notif.archived_at = datetime.now(timezone.utc)
    notif.is_read = True
    db.commit()
    return {"ok": True}

@router.put("/{notification_id}/unarchive")
def unarchive_notification(notification_id: int, db: Session = Depends(get_db)):
    """Unarchive a specific notification, moving it back to active."""
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification non trouvée")
    notif.is_archived = False
    notif.archived_at = None
    db.commit()
    return {"ok": True}

@router.put("/archive-all")
def archive_all_notifications(db: Session = Depends(get_db)):
    """Archive all active notifications."""
    now = datetime.now(timezone.utc)
    count = db.query(Notification).filter(Notification.is_archived == False).update({
        "is_archived": True,
        "archived_at": now,
        "is_read": True
    })
    db.commit()
    return {"ok": True, "archived_count": count}

@router.delete("/archives/clear")
def clear_archived_notifications(db: Session = Depends(get_db)):
    """Permanently delete all archived notifications."""
    deleted_count = db.query(Notification).filter(Notification.is_archived == True).delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "deleted_count": deleted_count}

@router.delete("")
@router.delete("/")
@router.delete("/clear-all")
def delete_all_notifications(db: Session = Depends(get_db)):
    """Delete all active notifications for the active profile."""
    deleted_count = db.query(Notification).filter(Notification.is_archived == False).delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "deleted_count": deleted_count}

@router.delete("/{notification_id}")
def delete_notification(notification_id: int, db: Session = Depends(get_db)):
    """Permanently delete a specific notification."""
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification non trouvée")
    db.delete(notif)
    db.commit()
    return {"ok": True}

@router.post("/")
def create_notification(data: dict, db: Session = Depends(get_db)):
    """Create a notification (used by frontend when user leaves during AI generation)."""
    notif = Notification(
        type=data.get("type", "system"),
        title=data.get("title", "Notification"),
        content=data.get("content", ""),
        link_data=data.get("link_data"),
        is_read=False,
        is_archived=False
    )
    db.add(notif)
    db.commit()
    return {"ok": True, "id": notif.id}


@router.post("/generate-ai-report")
def trigger_ai_report_generation(background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """Bilan périodique tout de suite (mode organisation) : les faits du point, rédigés par l'IA si elle est réglée."""
    from app.request_profile import bind_profile
    from app.services.home_point_report import generate_task
    background_tasks.add_task(bind_profile(generate_task), SessionLocal, True)
    return {"message": "Génération du bilan lancée en arrière-plan."}
