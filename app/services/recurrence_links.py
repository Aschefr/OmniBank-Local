"""Liens entre les opérations et leurs récurrences : prévisions qui suivent le montant de la récurrence, retrait d'une
opération de sa série, et mémoire de ces retraits pour que la détection ne la remette pas dedans."""
from typing import Optional, Set

from sqlalchemy.orm import Session

from app.models import ActionHistory, RecurrenceTemplate, Transaction
from app.services.history_service import record_action, snapshot_entity

# Noms d'auteur de l'historique qui marquent une opération sortie de sa série, par l'utilisateur ou en annulant un
# rattachement de l'Auto-Pilote : la détection des récurrences ne l'y remet plus
DETACH_USER = "Utilisateur (Retrait de la récurrence)"
DETACH_ROLLBACK_USER = "Rollback Auto-Pilote (Rattachement récurrence)"
ATTACH_USER = "Automatisme (Rattachement récurrence)"
FOLLOW_USER = "Automatisme (Montant de la récurrence)"


def follow_amount(db: Session, tpl: RecurrenceTemplate, old_amount: Optional[float]) -> int:
    """Le montant de la récurrence vient de changer : ses prévisions non pointées encore à l'ancien montant prennent le
    nouveau. Sans cela, une récurrence passée de 72,50 à 31,90 € gardait des mois de prévisions à 72,50 €.
    Une prévision à un autre montant (modifiée à la main), sautée ou déjà liée à une ligne annoncée par la banque
    garde le sien."""
    new = tpl.amount
    if old_amount is None or new is None or abs(float(old_amount) - float(new)) < 0.005:
        return 0
    rows = db.query(Transaction).filter(
        Transaction.recurrence_id == tpl.id,
        Transaction.reconciliation_date.is_(None),
        Transaction.raw_description.is_(None),
        (Transaction.is_skipped == False) | (Transaction.is_skipped == None),  # noqa: E712
    ).all()
    n = 0
    for t in rows:
        if t.amount is None or abs(float(t.amount) - float(old_amount)) >= 0.005:
            continue
        before = snapshot_entity(t)
        t.amount = new
        db.flush()
        record_action(db, "transaction", t.id, "UPDATE", before, snapshot_entity(t), user_name=FOLLOW_USER)
        n += 1
    return n


def detach(db: Session, tx: Transaction, user_name: str = DETACH_USER) -> Optional[int]:
    """Sort une opération pointée de sa récurrence : elle reste une opération à part, une dépense fixe redevient
    variable. Les échéances de la série ne changent pas."""
    if not tx.recurrence_id:
        return None
    before = snapshot_entity(tx)
    tx.recurrence_id = None
    tx.is_monthly = False
    tx.is_yearly = False
    tx.is_bimonthly = False
    if tx.type == "expense_fixed":
        tx.type = "expense_var"
    db.flush()
    return record_action(db, "transaction", tx.id, "UPDATE", before, snapshot_entity(tx), user_name=user_name)


def detached_tx_ids(db: Session) -> Set[int]:
    """Opérations sorties de leur série (retrait ou rattachement annulé, non défait depuis)."""
    rows = db.query(ActionHistory.entity_id).filter(
        ActionHistory.entity_type == "transaction",
        ActionHistory.user_name.in_((DETACH_USER, DETACH_ROLLBACK_USER)),
        (ActionHistory.is_undone == False) | (ActionHistory.is_undone == None),  # noqa: E712
    ).all()
    return {r[0] for r in rows if r[0] is not None}
