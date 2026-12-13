"""Garde-fou des réponses : deux affirmations fausses relevées dans les conversations (banc de décembre 2026) :
« j'ai vérifié votre enveloppe » sans aucune consultation (les chiffres étaient alors inventés), et « je viens de
le clôturer » alors que rien n'est modifié tant que la carte de validation n'est pas validée. Même mécanique que la
garde mémoire : une relance, puis un avertissement visible si l'affirmation reste fausse."""
import re

from app.services.chat.thinking import THINK_RE as _THINK_RE

# « J'ai vérifié… », « après vérification », « je vais consulter… » : une consultation dite faite ou annoncée
_LOOKUP_RE = re.compile(
    r"\b(?:j['’]ai|nous avons) (?:bien |d['’]abord |donc |rapidement )?"
    r"(?:analys[ée]|regard[ée]|consult[ée]|v[ée]rifi[ée]|examin[ée]|pass[ée] en revue|parcouru)"
    r"|\bapr[èe]s (?:v[ée]rification|analyse|consultation)\b"
    r"|\bje vais (?:d['’]abord )?(?:v[ée]rifier|regarder|consulter|analyser|examiner)"
    r"|\blaissez-moi (?:v[ée]rifier|regarder|consulter)"
    r"|\bi(?: have|['’]ve)? (?:just )?(?:checked|looked (?:at|into)|reviewed|analy[sz]ed|examined|went through)\b"
    r"|\blet me (?:check|look)",
    re.IGNORECASE,
)

# « Je viens de le clôturer », « j'ai supprimé… », « j'ai ajouté… », « c'est désormais arrêté » : une modification dite faite
_DONE_RE = re.compile(
    r"\bje viens d[e']\s?(?:le |la |les |l['’])?"
    r"(?:cl[ôo]turer|supprimer|cr[ée]er|modifier|programmer|mettre à jour|suspendre|arr[êe]ter|ajuster|annuler|ajouter)"
    r"|\bj['’]ai (?:bien |donc |également )?(?:cl[ôo]tur[ée]|supprim[ée]|cr[ée][ée]|modifi[ée]|mis à jour|"
    r"programm[ée]|ajust[ée]|suspendu|arr[êe]t[ée]|annul[ée]|ajout[ée]|proc[ée]d[ée] [àa])"
    r"|\best d[ée]sormais (?:arr[êe]t[ée]|cl[ôo]tur[ée]|supprim[ée]|suspendu|pris en compte|prise en compte)"
    r"|\bi(?: have|['’]ve)? (?:just )?(?:closed|deleted|updated|changed|created|scheduled|cancell?ed|stopped|removed|added)\b",
    re.IGNORECASE,
)
# « Nous allons suspendre… » : une modification annoncée comme décidée, sans carte
_WILL_DO_RE = re.compile(
    r"\bnous allons (?:donc )?(?:suspendre|supprimer|modifier|reprogrammer|cl[ôo]turer|arr[êe]ter)",
    re.IGNORECASE,
)

_LOOKUP_NUDGE_FR = (
    "[Message automatique] Votre réponse dit que vous avez regardé ou vérifié des données, mais aucune consultation "
    "n'a été faite dans cette réponse. Faites maintenant la consultation nécessaire, puis réécrivez votre réponse "
    "complète à partir de son résultat."
)
_LOOKUP_NUDGE_EN = (
    "[Automatic message] Your answer says you looked at or checked data, but no lookup was made in this answer. "
    "Make the lookup you need now, then write your whole answer again from its result."
)
_LOOKUP_NOTICE_FR = ("\n\n*(ℹ️ Aucune donnée n'a été consultée pour cette réponse : elle s'appuie sur le résumé "
                     "chargé au début de la conversation.)*")
_LOOKUP_NOTICE_EN = ("\n\n*(ℹ️ No data was looked up for this answer: it relies on the summary loaded at the start "
                     "of the conversation.)*")
_PENDING_NOTICE_FR = ("\n\n*(ℹ️ Rien n'est encore modifié : la modification ne s'applique qu'une fois la carte "
                      "ci-dessous validée.)*")
_PENDING_NOTICE_EN = "\n\n*(ℹ️ Nothing is changed yet: the change applies only once the card below is validated.)*"
_NOT_DONE_NOTICE_FR = "\n\n*(⚠️ Aucune modification n'a été faite.)*"
_NOT_DONE_NOTICE_EN = "\n\n*(⚠️ No change was made.)*"


def _visible(text: str) -> str:
    return _THINK_RE.sub('', text or '')


def claims_lookup(text: str) -> bool:
    """Le texte dit avoir consulté des données, ou annonce une consultation."""
    return bool(_LOOKUP_RE.search(_visible(text)))


def unbacked_lookup_claim(text: str, tools_called) -> bool:
    """« J'ai vérifié… » alors qu'aucune consultation n'a été faite dans cette réponse."""
    return not list(tools_called) and claims_lookup(text)


def claims_done_action(text: str) -> bool:
    """Le texte dit qu'une modification est faite (alors qu'elle passe toujours par une carte à valider)."""
    return bool(_DONE_RE.search(_visible(text)))


def announces_decided_action(text: str) -> bool:
    """« Nous allons suspendre… » : une modification présentée comme décidée."""
    return bool(_WILL_DO_RE.search(_visible(text)))


def lookup_nudge(lang: str) -> str:
    return _LOOKUP_NUDGE_EN if lang == "en" else _LOOKUP_NUDGE_FR


def lookup_notice(lang: str) -> str:
    return _LOOKUP_NOTICE_EN if lang == "en" else _LOOKUP_NOTICE_FR


# « Fibre Internet (ID 3) », « la récurrence ID 15 », un bloc ```json {"tool_name": …} recopié après la carte :
# des noms internes que la consigne interdit déjà, mais que le modèle écrit encore parfois (banc de décembre 2026)
_ID_PAREN_RE = re.compile(r"[ \t]*\((?:ID|id|Id)\s*:?\s*#?\d+\)")
_ID_INLINE_RE = re.compile(r"[ \t]+\bID\s*:?\s*#?\d+\b")
_TOOL_JSON_RE = re.compile(r"\n*```(?:json)?[ \t]*\n\s*\{[^`]*?\"tool_name\"[^`]*?```[ \t]*", re.IGNORECASE)


def strip_internal_refs(text: str) -> str:
    """Retire de la réponse visible les identifiants de base et les appels d'outils écrits en JSON."""
    if not text:
        return text
    parts = _THINK_RE.split(text)
    thinks = _THINK_RE.findall(text)
    out = []
    for i, part in enumerate(parts):
        out.append(_strip_visible(part))
        if i < len(thinks):
            out.append(thinks[i])
    return "".join(out)


def _strip_visible(text: str) -> str:
    cleaned = _TOOL_JSON_RE.sub("", text)
    cleaned = _ID_PAREN_RE.sub("", cleaned)
    cleaned = _ID_INLINE_RE.sub("", cleaned)
    return re.sub(r"\n{3,}", "\n\n", cleaned) if cleaned != text else text


def done_claim_notice(lang: str, has_card: bool) -> str:
    """Une modification dite faite : rien n'est fait avant la carte, ou rien du tout s'il n'y a pas de carte."""
    if has_card:
        return _PENDING_NOTICE_EN if lang == "en" else _PENDING_NOTICE_FR
    return _NOT_DONE_NOTICE_EN if lang == "en" else _NOT_DONE_NOTICE_FR
