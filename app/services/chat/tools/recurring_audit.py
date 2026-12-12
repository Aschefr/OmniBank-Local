"""Abonnements et charges récurrentes (prêts et frais bancaires compris) pour l'assistant : ce qui est vraiment prélevé, ce qui change de prix, ce qui
apparaît et ce qui s'arrête.

Avant, l'outil regroupait toutes les dépenses par nom : les pleins d'essence ou la pharmacie passaient pour des
abonnements, une hausse se mesurait entre le dernier montant et le plus bas de six mois (un plein plus gros devenait une hausse), une
prévision non payée comptait comme un prélèvement, et un nouveau prélèvement n'apparaissait qu'à sa troisième fois.
Une question comme « mes frais de compte ont changé de formule, quel est le nouveau prélèvement ? » n'avait donc pas
de réponse, alors que l'ancienne cotisation ne passait plus et que la nouvelle passait chaque mois.

Seuls les prélèvements réels (pointés) comptent. Les hausses suivent la règle du point du Cockpit (prix d'abord
stable). Un prélèvement régulier qui n'est rangé dans aucune récurrence compte dès sa deuxième fois."""
import re
import unicodedata
from collections import defaultdict
from datetime import date, timedelta
from statistics import median
from typing import Optional

from sqlalchemy.orm import Session

from app.models import Account, RecurrenceTemplate, Transaction

WINDOW_DAYS = 180          # historique examiné
LATE_GRACE_DAYS = 7        # une échéance prévue n'est « manquée » qu'une semaine après sa date
PRICE_SINCE_DAYS = 90      # hausses constatées depuis trois mois, ou annoncées dans les 45 jours
PRICE_UNTIL_DAYS = 45
MONTHLY_DAYS = (24, 36)    # écart entre deux prélèvements mensuels
RECENT_DAYS = 45           # un prélèvement non rangé doit être passé récemment pour être « en cours »
STABLE_PCT = 0.05          # montants d'un même prélèvement non rangé : à 5 % près
MIN_AMOUNT = 3.0


def _euros(v) -> float:
    return round(float(v or 0.0), 2)


def _label_key(t: Transaction) -> str:
    from app.services.smart_label_service import normalize_raw_label
    return (normalize_raw_label(t.raw_description or t.description or "") or (t.description or "")).strip().lower()


# Ce qui n'est pas un abonnement à réduire : prêts et logement, impôts, frais de santé dont le montant varie
_LOAN = re.compile(r"\b(pret|emprunt|credit|loyer|logement|immo\w*|hypothec\w*)\b")
_TAX = re.compile(r"\b(impots?|taxes?)\b")
_HEALTH = re.compile(r"\b(sante|medec\w*|pharma\w*|cpam|dentist\w*|hopital|kine\w*|optic\w*)\b")


def _plain(text) -> str:
    return unicodedata.normalize("NFKD", str(text or "")).encode("ascii", "ignore").decode().lower()


def charge_kind(category, description, amounts=()) -> str:
    """subscription, loan_or_housing, tax ou variable_health. La catégorie décide d'abord, le libellé ensuite."""
    for text in (_plain(category), _plain(description)):
        if _LOAN.search(text):
            return "loan_or_housing"
        if _TAX.search(text):
            return "tax"
        if _HEALTH.search(text):
            ref = median(amounts) if amounts else 0
            if ref and any(abs(a - ref) > ref * STABLE_PCT for a in amounts):
                return "variable_health"
            return "subscription"
        if text:
            break  # Une catégorie parlante suffit : le libellé ne la contredit pas
    return "subscription"


def _unregistered(db: Session, today: date, since: date, accounts: dict) -> list:
    """Prélèvements réels réguliers rangés dans aucune récurrence : même libellé bancaire, montant stable (le dernier
    peut avoir changé), un mois d'écart environ, le dernier passé récemment. Deux suffisent."""
    rows = db.query(Transaction).filter(
        Transaction.recurrence_id.is_(None),
        Transaction.reconciliation_date.isnot(None),
        Transaction.type.in_(("expense_var", "expense_fixed")),
        Transaction.to_account_id.is_(None),
        Transaction.date_operation >= since, Transaction.date_operation <= today,
        (Transaction.is_skipped == False) | (Transaction.is_skipped == None),  # noqa: E712
    ).order_by(Transaction.date_operation).all()
    groups = defaultdict(list)
    for t in rows:
        if (t.amount or 0) > MIN_AMOUNT:
            groups[(t.from_account_id, _label_key(t))].append(t)
    out = []
    for (_acc, _key), items in groups.items():
        if len(items) < 2 or items[-1].date_operation < today - timedelta(days=RECENT_DAYS):
            continue
        gaps = [(b.date_operation - a.date_operation).days for a, b in zip(items, items[1:])]
        if not all(MONTHLY_DAYS[0] <= g <= MONTHLY_DAYS[1] for g in gaps):
            continue
        # Deux prélèvements : même montant. Trois et plus : montant stable, le dernier peut avoir changé
        before = [t.amount for t in (items if len(items) == 2 else items[:-1])]
        ref = median(before)
        if not all(abs(a - ref) <= ref * STABLE_PCT for a in before):
            continue
        last = items[-1]
        out.append({
            "description": last.description, "bank_label": last.raw_description, "category": last.category,
            "amount_euros": _euros(last.amount), "previous_amount_euros": _euros(ref),
            "annual_cost_euros": _euros(last.amount * 12), "frequency": "Monthly",
            "first_seen": items[0].date_operation.isoformat(), "last_paid": last.date_operation.isoformat(),
            "charges_count": len(items), "account_name": accounts.get(last.from_account_id, ""),
            "registered": False, "transaction_ids": [t.id for t in items],
        })
    out.sort(key=lambda u: -u["annual_cost_euros"])
    return out


def recurring_charges(db: Session, today: Optional[date] = None) -> dict:
    from app.services import home_point
    today = today or date.today()
    since = today - timedelta(days=WINDOW_DAYS)
    accounts = {a.id: a.name for a in db.query(Account).all()}
    templates = {t.id: t for t in db.query(RecurrenceTemplate).filter(
        (RecurrenceTemplate.is_closed == False) | (RecurrenceTemplate.is_closed == None)).all()}  # noqa: E711,E712

    active, stopped = [], []
    for tpl in templates.values():
        if tpl.type != "expense_fixed":
            continue
        rows = home_point._active(db.query(Transaction).filter(Transaction.recurrence_id == tpl.id)).order_by(
            Transaction.date_operation).all()
        real = [t for t in rows if t.reconciliation_date and t.date_operation <= today]
        planned = [t for t in rows if not t.reconciliation_date]
        missed = [t for t in planned if t.date_operation < today - timedelta(days=LATE_GRACE_DAYS)]
        last = real[-1] if real else None
        freq = home_point._freq(tpl)
        per_year = home_point.PER_YEAR.get(freq, 12)
        base = {"description": tpl.description, "category": tpl.category, "frequency": tpl.frequency,
                "recurrence_id": tpl.id, "account_name": accounts.get(tpl.from_account_id, "")}
        if missed and (last is None or last.date_operation < missed[0].date_operation):
            # Plus rien de payé depuis la première échéance manquée : résiliée, remplacée, ou en retard
            stopped.append({**base, "planned_amount_euros": _euros(missed[0].amount),
                            "last_paid": last.date_operation.isoformat() if last else None,
                            "last_paid_amount_euros": _euros(last.amount) if last else None,
                            "missed_dates": [t.date_operation.isoformat() for t in missed],
                            "still_planned_ahead": sum(1 for t in planned if t.date_operation >= today)})
            continue
        rare = freq in home_point.RARE_FREQUENCIES
        if last and (rare or last.date_operation >= since):
            active.append({**base, "amount_euros": _euros(last.amount), "annual_cost_euros": _euros(last.amount * per_year),
                           "last_paid": last.date_operation.isoformat(), "registered": True,
                           "kind": charge_kind(tpl.category, tpl.description, [t.amount for t in real[-6:]])})

    changes, new = home_point._price_changes(db, templates, today - timedelta(days=PRICE_SINCE_DAYS),
                                             today + timedelta(days=PRICE_UNTIL_DAYS))
    unregistered = _unregistered(db, today, since, accounts)
    for u in unregistered:
        u["kind"] = charge_kind(u["category"], u["description"])
    price_changes = [{
        "description": c["label"], "old_amount_euros": c["old"], "new_amount_euros": c["new"],
        "change_euros": c["delta"], "change_percent": f"{'+' if c['delta'] > 0 else ''}{round(c['delta'] / c['old'] * 100, 1)}%",
        "date": c["date"], "status": c["status"], "annual_effect_euros": c["per_year"],
    } for c in changes if c["old"]]
    for u in unregistered:
        old, new_amt = u["previous_amount_euros"], u["amount_euros"]
        if u["charges_count"] >= 3 and old and home_point._changed(old, new_amt):
            delta = round(new_amt - old, 2)
            price_changes.append({"description": u["description"], "old_amount_euros": old, "new_amount_euros": new_amt,
                                  "change_euros": delta, "change_percent": f"{'+' if delta > 0 else ''}{round(delta / old * 100, 1)}%",
                                  "date": u["last_paid"], "status": "observed", "annual_effect_euros": _euros(delta * 12)})

    # Une charge qui s'arrête et une autre qui démarre dans la même catégorie : probablement un changement de formule
    starting = [{"description": n["label"], "amount_euros": n["amount"], "first_seen": n["date"], "category":
                 (templates.get(n["recurrence_id"]).category if templates.get(n["recurrence_id"]) else None)} for n in new]
    starting += [{"description": u["description"], "amount_euros": u["amount_euros"], "first_seen": u["first_seen"],
                  "category": u["category"]} for u in unregistered]
    replacements = []
    for s in stopped:
        if not s["category"]:
            continue
        # La nouvelle charge démarre après le dernier paiement de l'ancienne, au plus un mois après sa première
        # échéance manquée
        latest_start = (date.fromisoformat(s["missed_dates"][0]) + timedelta(days=31)).isoformat()
        for n in starting:
            after_last = s["last_paid"] is None or n["first_seen"] >= s["last_paid"]
            if n["category"] == s["category"] and after_last and n["first_seen"] <= latest_start:
                replacements.append({"stopped": s["description"], "stopped_amount_euros": s["planned_amount_euros"],
                                     "last_paid": s["last_paid"], "replaced_by": n["description"],
                                     "new_amount_euros": n["amount_euros"], "first_seen": n["first_seen"],
                                     "category": s["category"]})

    active.sort(key=lambda a: -a["annual_cost_euros"])
    charges = active + unregistered
    subscriptions = [c for c in charges if c["kind"] == "subscription"]
    return {
        "basis": "Only real (reconciled) bank debits count; planned payments that never happened are listed as stopped or late.",
        "detected_subscriptions": subscriptions,
        "annual_total_subscriptions_euros": _euros(sum(c["annual_cost_euros"] for c in subscriptions)),
        "other_recurring_charges": [c for c in charges if c["kind"] != "subscription"],
        "other_charges_note": "Loans and housing, taxes and health costs whose amount varies are not subscriptions to cancel "
                              "or renegotiate: they are listed apart and count only in the total of recurring charges.",
        "annual_total_recurring_charges_euros": _euros(sum(c["annual_cost_euros"] for c in charges)),
        "price_increases_detected": price_changes,
        "new_recurring_charges": [{"description": n["label"], "amount_euros": n["amount"], "first_seen": n["date"],
                                   "frequency": n["frequency"], "annual_cost_euros": n["per_year"]} for n in new],
        "unregistered_subscriptions": [u for u in unregistered if u["kind"] == "subscription"],
        "stopped_or_late_recurring_charges": stopped,
        "possible_replacements": replacements,
    }
