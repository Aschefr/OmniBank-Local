"""Le raisonnement du modèle (<think>…</think>) : un seul motif pour le retirer partout (affichage, rejeu,
gardes, titres, résumés)."""
import re

THINK_RE = re.compile(r'<think>[\s\S]*?</think>\s*', re.IGNORECASE)
_UNCLOSED_RE = re.compile(r'<think>[\s\S]*$', re.IGNORECASE)


def without_thinking(text: str, unclosed: bool = False) -> str:
    """Le texte sans raisonnement ; avec unclosed, un <think> jamais refermé est retiré jusqu'à la fin."""
    text = THINK_RE.sub('', text or '')
    return _UNCLOSED_RE.sub('', text) if unclosed else text
