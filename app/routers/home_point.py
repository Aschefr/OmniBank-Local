"""Le point du Cockpit : faits, phrases et paragraphe de l'IA (mode personnel)."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.profile_manager import get_active_profile
from app.services import home_point, home_point_ai, home_point_text as T, stats_cache

router = APIRouter(prefix="/api/point", tags=["point"])


def build(db: Session, lang: str) -> dict:
    """Le point tel que l'affichent le Cockpit et le bilan périodique, sans le paragraphe de l'IA."""
    lang = "en" if lang == "en" else "fr"
    pid = get_active_profile()["id"]
    f = stats_cache.get(pid, "home_point_facts")
    if f is None:
        f = home_point.facts(db)
        stats_cache.set(pid, "home_point_facts", f)
    return {"facts": f, "health": f["health"], "period": f["period"], "summary": T.summary(f, lang),
            "details": T.details(f, lang), "freshness": T.freshness(f, lang), "lang": lang}


def markdown(point: dict, ai_text: str = "") -> str:
    """Le point en texte, pour la conversation « Approfondir avec l'IA » et le bilan en notification."""
    lines = [ai_text or point["summary"], ""]
    for d in point["details"]:
        line = f"- **{d['text']}**" + (f" : {d['value']}" if d["value"] else "")
        lines.append(line + (f" ({d['sub']})" if d["sub"] else ""))
    if point.get("freshness"):
        lines += ["", f"_{point['freshness']}_"]
    return "\n".join(lines)


@router.get("")
def get_point(lang: str = Query("fr"), db: Session = Depends(get_db)):
    point = build(db, lang)
    if point["facts"]["org_mode"]:
        return {"available": False}
    ai = home_point_ai.stored(db, point["facts"], point["lang"])
    if ai["enabled"] and home_point_ai.refresh_in_background(point["facts"], point["lang"], ai["state"]):
        ai["writing"] = True
    point.update({"available": True, "ai": ai, "markdown": markdown(point, ai["text"] if ai["state"] == "ok" else "")})
    return point
