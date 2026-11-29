"""Le Cockpit prêt d'avance : le cycle de fond (toutes les minutes) recalcule ce que la page demande quand le cache
ne l'a plus. Sans cela, le cache expirant au bout de 5 minutes ou à chaque écriture, presque chaque ouverture du
Cockpit refaisait les simulations à la demande, et les tuiles arrivaient l'une après l'autre.

Un cache encore frais n'est pas recalculé (un cycle ne coûte alors que quelques lectures) ; il l'est un peu avant
d'expirer, soit un calcul de moins d'une seconde toutes les trois à quatre minutes par profil."""
from sqlalchemy.orm import Session

from app.models import GlobalConfig

# Le cycle passe toutes les minutes environ : au-delà de TTL - marge, l'entrée expirerait avant le suivant
REFRESH_MARGIN_SECONDS = 90


def _selected_account(db: Session):
    """Le compte choisi en haut du Cockpit (préférence enregistrée), sinon tous les comptes."""
    row = db.query(GlobalConfig).filter(GlobalConfig.key == "overview_account_id").first()
    try:
        return int(row.value) if row and row.value not in (None, "", "null", "None") else None
    except (TypeError, ValueError):
        return None


def warm_cockpit(db: Session) -> None:
    """Calcule les données du Cockpit absentes du cache du profil courant : soldes, statistiques, prévision et
    suivi du compte choisi, et le point (mode personnel). Chaque appel passe par sa route, qui lit puis remplit
    le même cache que la page."""
    from app.routers.home_point import build as build_point
    from app.routers.simulator import get_forecast_summary, get_forecast_tracking_route
    from app.routers.stats import get_accounts, get_dashboard_stats
    from app.profile_manager import get_active_profile
    from app.services import stats_cache
    from app.services.budget_service import is_org_mode

    # Rafraîchi un peu avant l'expiration : le cycle suivant arriverait sinon jusqu'à une minute après, cache vide
    pid = get_active_profile()["id"]
    dashboard_age = stats_cache.age(pid, "dashboard")
    if dashboard_age is not None and dashboard_age > stats_cache.MAX_TTL_SECONDS - REFRESH_MARGIN_SECONDS:
        stats_cache.invalidate(pid)

    account_id = _selected_account(db)
    get_dashboard_stats(db=db)
    get_accounts(db=db)
    get_forecast_summary(account_id=account_id, db=db)
    get_forecast_tracking_route(account_id=account_id, db=db)
    if not is_org_mode(db):
        build_point(db, "fr")  # les faits du point sont communs aux deux langues
