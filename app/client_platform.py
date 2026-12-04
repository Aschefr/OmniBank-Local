"""
app/client_platform.py — Plateforme de l'application qui envoie la requête.

L'application Android (Capacitor) envoie l'en-tête X-OmniBank-Platform: android. Distribuée
gratuitement sur Google Play, elle ne propose ni activation de licence ni achat : les textes que le
serveur lui destine (fiches de l'assistant IA) laissent de côté ce qui en parle.
Les tâches lancées par asyncio.create_task pendant la requête (génération du chat) héritent de ce contexte.
"""
import contextvars

PLATFORM_HEADER = "X-OmniBank-Platform"

_current: contextvars.ContextVar = contextvars.ContextVar("omnibank_client_platform", default="")


def set_from_header(value: str):
    """Retient la plateforme annoncée ; seule « android » change quelque chose."""
    return _current.set("android" if (value or "").strip().lower() == "android" else "")


def reset(token) -> None:
    _current.reset(token)


def is_android() -> bool:
    return _current.get() == "android"
