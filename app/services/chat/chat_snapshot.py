"""
app/services/chat/chat_snapshot.py — Capture des snapshots d'entités financières
au moment de la génération d'une réponse IA.

Les données sont stockées dans ChatMessage.entity_snapshots (JSON) pour que les
badges interactifs affichent des chiffres historiquement fidèles lors de la relecture
d'une ancienne conversation.
"""
import json
import logging
import calendar
from datetime import date
from typing import Optional
from sqlalchemy.orm import Session

from app.models import Transaction, Account, Category, Budget, BudgetAllocation, RecurrenceTemplate

logger = logging.getLogger(__name__)


def build_entity_snapshots(final_text: str, db: Session, year: int, month: int) -> dict:
    """
    Détecte les noms d'entités (budgets, comptes, catégories, récurrences, transactions)
    mentionnés dans le texte de la réponse IA et capture leur état financier actuel.

    Args:
        final_text: Texte brut de la réponse de l'IA (après traitement Markdown).
        db: Session SQLAlchemy.
        year: Année courante (au moment de la génération).
        month: Mois courant (au moment de la génération).

    Returns:
        Dict sérialisable en JSON avec les snapshots, clé = "type:name".
    """
    from app.services.chat.thinking import without_thinking
    # Les entités viennent de la réponse affichée, pas du raisonnement du modèle
    final_text = without_thinking(final_text, unclosed=True)
    if not final_text or not final_text.strip():
        return {}

    text_lower = final_text.lower()
    snapshots = {}

    try:
        # ── 1. Budgets ────────────────────────────────────────────────────────
        try:
            budgets = _get_all_budgets_with_status(db, year, month)
            for b in budgets:
                if b.get("name") and b["name"].lower() in text_lower:
                    key = f"budget:{b['name']}"
                    if key not in snapshots:
                        snap = _snapshot_budget(db, b, year, month)
                        if snap:
                            snapshots[key] = snap
        except Exception as e:
            logger.warning(f"[Snapshot] Erreur budgets: {e}")

        # ── 2. Comptes bancaires ──────────────────────────────────────────────
        try:
            accounts = db.query(Account).all()
            for acc in accounts:
                if acc.name and acc.name.lower() in text_lower:
                    key = f"account:{acc.name}"
                    if key not in snapshots:
                        snap = _snapshot_account(db, acc)
                        if snap:
                            snapshots[key] = snap
        except Exception as e:
            logger.warning(f"[Snapshot] Erreur comptes: {e}")

        # ── 3. Catégories ─────────────────────────────────────────────────────
        try:
            categories = db.query(Category).all()
            for cat in categories:
                if cat.name and len(cat.name) >= 3 and cat.name.lower() in text_lower:
                    key = f"category:{cat.name}"
                    if key not in snapshots:
                        snap = _snapshot_category(db, cat, year, month)
                        if snap:
                            snapshots[key] = snap
        except Exception as e:
            logger.warning(f"[Snapshot] Erreur catégories: {e}")

        # ── 4. Récurrences & Abonnements ─────────────────────────────────────
        try:
            recurrences = db.query(RecurrenceTemplate).filter(
                (RecurrenceTemplate.is_closed == False) | (RecurrenceTemplate.is_closed == None)
            ).all()
            for r in recurrences:
                if r.description and len(r.description) >= 3 and r.description.lower() in text_lower:
                    key = f"recurrence:{r.description}"
                    if key not in snapshots:
                        snap = _snapshot_recurrence(db, r)
                        if snap:
                            snapshots[key] = snap
        except Exception as e:
            logger.warning(f"[Snapshot] Erreur récurrences: {e}")

        # ── 5. Opérations & Transactions ─────────────────────────────────────
        try:
            start_date = date(year, month, 1)
            end_date = date(year, month, calendar.monthrange(year, month)[1])
            month_txs = db.query(Transaction).filter(
                Transaction.date_operation >= start_date,
                Transaction.date_operation <= end_date,
            ).all()
            recent_txs = db.query(Transaction).order_by(Transaction.id.desc()).limit(150).all()
            candidate_txs = {t.id: t for t in (month_txs + recent_txs)}.values()

            for t in candidate_txs:
                desc = (t.description or "").strip()
                if desc and len(desc) >= 4 and not desc.isdigit() and desc.lower() in text_lower:
                    key = f"transaction:{desc}"
                    if key not in snapshots:
                        snap = _snapshot_transaction(db, t)
                        if snap:
                            snapshots[key] = snap
        except Exception as e:
            logger.warning(f"[Snapshot] Erreur transactions: {e}")

    except Exception as e:
        logger.error(f"[Snapshot] Erreur générale build_entity_snapshots: {e}")

    logger.debug(f"[Snapshot] {len(snapshots)} entités snapshotées pour {year}-{month:02d}")
    return snapshots


# ─── Helpers internes ────────────────────────────────────────────────────────

def _get_all_budgets_with_status(db: Session, year: int, month: int) -> list:
    """Charge tous les budgets avec leur statut dépenses/solde pour year/month."""
    from app.services.chat.chat_tools import get_budgets_status_tool
    result = get_budgets_status_tool(db, year, month)
    return result.get("budgets", [])


def _snapshot_budget(db: Session, budget_data: dict, year: int, month: int) -> Optional[dict]:
    """Capture le snapshot d'une enveloppe budgétaire."""
    try:
        budget_id = budget_data.get("id")
        budget_name = budget_data.get("name", "")
        spent = float(budget_data.get("spent", 0.0))
        limit_ = float(budget_data.get("limit", 0.0))
        remaining = float(budget_data.get("remaining", limit_ - spent))
        percent = float(budget_data.get("percent", (spent / limit_ * 100) if limit_ > 0 else 0.0))

        # Dernières transactions du mois pour ce budget (par catégories et budget_id)
        recent_txs = []
        if budget_id:
            try:
                start_date = date(year, month, 1)
                end_date = date(year, month, calendar.monthrange(year, month)[1])
                from app.models import BudgetCategory
                b_cats = [bc.category_name for bc in db.query(BudgetCategory).filter(BudgetCategory.budget_id == budget_id).all()]
                
                query = db.query(Transaction).filter(
                    Transaction.date_operation >= start_date,
                    Transaction.date_operation <= end_date,
                    (Transaction.is_skipped == False) | (Transaction.is_skipped == None),
                    (Transaction.cross_profile_status == None) | (Transaction.cross_profile_status != "pending")
                )
                if b_cats:
                    query = query.filter((Transaction.budget_id == budget_id) | (Transaction.category.in_(b_cats)))
                else:
                    query = query.filter(Transaction.budget_id == budget_id)

                txs = query.order_by(Transaction.date_operation.desc()).limit(5).all()
                for t in txs:
                    recent_txs.append({
                        "description": t.description or "",
                        "amount": float(t.amount),
                        "date": t.date_operation.isoformat() if t.date_operation else "",
                        "is_income": t.amount > 0,
                    })
            except Exception as e:
                logger.debug(f"[Snapshot] Transactions budget {budget_id}: {e}")

        today = date.today()
        is_future = (year > today.year) or (year == today.year and month > today.month)

        return {
            "type": "budget",
            "id": budget_id,
            "name": budget_name,
            "snapshot_year": year,
            "snapshot_month": month,
            "is_future": is_future,
            "spent": round(spent, 2),
            "limit": round(limit_, 2),
            "percent": round(percent, 1),
            "balance": round(remaining, 2),
            "recent_txs": recent_txs,
        }
    except Exception as e:
        logger.warning(f"[Snapshot] _snapshot_budget error: {e}")
        return None


def _snapshot_account(db: Session, account: Account) -> Optional[dict]:
    """Capture le snapshot d'un compte bancaire (soldes réconcilié et projeté)."""
    try:
        from app.services.finance_engine import calculate_balances
        rec_balances = calculate_balances(db, only_reconciled=True)
        proj_balances = calculate_balances(db, end_date=date.today(), only_reconciled=False)

        return {
            "type": "account",
            "id": account.id,
            "name": account.name,
            "account_type": account.type or "",
            "snapshot_date": date.today().isoformat(),
            "balance_reconciled": round(float(rec_balances.get(account.id, 0.0)), 2),
            "balance_projected": round(float(proj_balances.get(account.id, 0.0)), 2),
        }
    except Exception as e:
        logger.warning(f"[Snapshot] _snapshot_account error: {e}")
        return None


def _snapshot_category(db: Session, category: Category, year: int = None, month: int = None) -> Optional[dict]:
    """Capture les 4 dernières transactions d'une catégorie."""
    try:
        today = date.today()
        y = year or today.year
        m = month or today.month
        
        # Try finding transactions in targeted month first
        start_date = date(y, m, 1)
        end_date = date(y, m, calendar.monthrange(y, m)[1])
        
        txs = (
            db.query(Transaction)
            .filter(
                Transaction.category == category.name,
                Transaction.date_operation >= start_date,
                Transaction.date_operation <= end_date,
            )
            .order_by(Transaction.date_operation.desc())
            .limit(4)
            .all()
        )
        
        if not txs:
            # Fallback to recent transactions up to today
            txs = (
                db.query(Transaction)
                .filter(
                    Transaction.category == category.name,
                    Transaction.date_operation <= today,
                )
                .order_by(Transaction.date_operation.desc())
                .limit(4)
                .all()
            )
            
        recent_txs = [
            {
                "description": t.description or "",
                "amount": float(t.amount),
                "date": t.date_operation.isoformat() if t.date_operation else "",
                "is_income": t.amount > 0,
            }
            for t in txs
        ]
        return {
            "type": "category",
            "name": category.name,
            "snapshot_year": y,
            "snapshot_month": m,
            "snapshot_date": today.isoformat(),
            "recent_txs": recent_txs,
        }
    except Exception as e:
        logger.warning(f"[Snapshot] _snapshot_category error: {e}")
        return None


def _snapshot_recurrence(db: Session, rec: RecurrenceTemplate) -> Optional[dict]:
    """Capture le snapshot d'un modèle de récurrence / abonnement."""
    try:
        from_acc = db.query(Account).filter(Account.id == rec.from_account_id).first() if rec.from_account_id else None
        to_acc = db.query(Account).filter(Account.id == rec.to_account_id).first() if rec.to_account_id else None
        return {
            "type": "recurrence",
            "id": rec.id,
            "description": rec.description,
            "amount": round(float(rec.amount or 0.0), 2),
            "frequency": rec.frequency or "Monthly",
            "category": rec.category or "",
            "from_account_name": from_acc.name if from_acc else None,
            "to_account_name": to_acc.name if to_acc else None,
            "from_account": from_acc.name if from_acc else None,
            "to_account": to_acc.name if to_acc else None,
            "day_of_month": rec.day_of_month,
        }
    except Exception as e:
        logger.warning(f"[Snapshot] _snapshot_recurrence error: {e}")
        return None


def _snapshot_transaction(db: Session, tx: Transaction) -> Optional[dict]:
    """Capture le snapshot d'une transaction."""
    try:
        acc_id = tx.from_account_id or tx.to_account_id
        acc = db.query(Account).filter(Account.id == acc_id).first() if acc_id else None
        return {
            "type": "transaction",
            "id": tx.id,
            "description": tx.description,
            "amount": round(float(tx.amount or 0.0), 2),
            "date": tx.date_operation.isoformat() if tx.date_operation else "",
            "date_operation": tx.date_operation.isoformat() if tx.date_operation else "",
            "category": tx.category or "",
            "account_name": acc.name if acc else None,
            "from_account": acc.name if acc else None,
            "is_income": tx.type == "income" or (tx.amount and tx.amount < 0),
        }
    except Exception as e:
        logger.warning(f"[Snapshot] _snapshot_transaction error: {e}")
        return None

