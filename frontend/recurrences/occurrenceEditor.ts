import {useState} from 'react';
import {occurrenceFlags, type Occurrence} from './series';
import type {OccurrenceDetailsProps} from './OccurrenceDetails';

// Ce que la liste des échéances partage entre le téléphone (feuille du bas) et l'ordinateur (fiche ancrée) :
// l'état affiché, la saisie date + montant avec « appliquer aux suivantes », et les actions de l'échéance.
export const statusIcon = {
    adjusted: 'lightning', autoSkipped: 'skip-forward', review: 'warning-circle', reconciled: 'check-plain',
    skipped: 'skip-forward', auto: 'robot', pending: 'hourglass',
} as const;
export type OccurrenceState = keyof typeof statusIcon;
export const statusTone: Record<OccurrenceState, 'gold' | 'warn' | 'muted'> = {
    adjusted: 'gold', autoSkipped: 'muted', review: 'warn', reconciled: 'muted', skipped: 'muted', auto: 'gold', pending: 'gold',
};
const statusKey: Record<OccurrenceState, string> = {
    adjusted: 'rec_status_auto_adjusted', autoSkipped: 'rec_status_auto_skipped', review: 'rec_gantt_status_needs_review',
    reconciled: 'rec_gantt_status_reconciled', skipped: 'rec_gantt_status_skipped', auto: '', pending: 'rec_gantt_status_pending',
};

/** État d'une échéance : le même calcul sert à l'ordinateur et au téléphone. */
export function occurrenceStatus(tx: Occurrence, props: Pick<OccurrenceDetailsProps, 'auto' | 't'>) {
    const {skipped, reconciled, adjusted, autoSkipped} = occurrenceFlags(tx);
    const disabled = skipped || reconciled;
    const auto = !disabled && !adjusted ? props.auto(tx) : null;
    const status: OccurrenceState = adjusted ? 'adjusted' : autoSkipped ? 'autoSkipped' : reconciled ? (tx.needs_review ? 'review' : 'reconciled')
        : skipped ? 'skipped' : auto ? 'auto' : 'pending';
    const confidence = Math.round(tx.confidence_score || 0);
    const label = auto ? auto.shortBadgeText : props.t(statusKey[status]) + (status === 'review' ? ' (' + confidence + '%)' : '');
    const tip = adjusted || autoSkipped ? tx.comment : status === 'review' ? props.t('autopilot_review_reconciled_tip').replace('{conf}', String(confidence)) : auto?.detailedTip;
    return {status, label, tip, disabled, skipped, reconciled, adjusted};
}

/** Saisie d'une échéance : enregistrer seule, ou reporter la date et le montant sur les suivantes. */
export function useOccurrenceDraft(tx: Occurrence, props: OccurrenceDetailsProps, close: () => void) {
    const [date, setDate] = useState(tx.date_operation.split('T')[0]);
    const [amount, setAmount] = useState(tx.amount.toFixed(2));
    const [following, setFollowing] = useState(false);
    const changed = date !== tx.date_operation.split('T')[0] || Math.abs((Number(amount) || 0) - tx.amount) > 0.001;
    const save = () => {
        close();
        if (!changed) return;
        props.change(tx.id, {date_operation: date, amount: parseFloat(amount) || 0});
        if (following) props.propagate(tx.id); else props.save();
    };
    return {date, setDate, amount, setAmount, following, setFollowing, save};
}

export interface OccurrenceAction {key: string; icon: string; label: string; chevron?: boolean; run(): void}

/** Actions d'une échéance (les mêmes que le menu de l'échéance du chronogramme). */
export function occurrenceActions(tx: Occurrence, props: OccurrenceDetailsProps): OccurrenceAction[] {
    const {t} = props;
    const {status, skipped, reconciled, adjusted} = occurrenceStatus(tx, props);
    const actions: (OccurrenceAction | false | undefined)[] = [
        status === 'review' && props.confirm && {key: 'confirm', icon: 'check-circle', label: t('rec_phone_confirm'), run: () => props.confirm!(tx.id)},
        !reconciled && props.skip && {key: 'skip', icon: skipped ? 'arrow-counter-clockwise' : 'skip-forward',
            label: t(skipped ? 'rec_popover_action_unskip' : 'rec_popover_action_skip'), run: () => props.skip!(tx.id)},
        !skipped && props.reconcile && {key: 'reconcile', icon: reconciled ? 'x-circle' : 'link',
            label: t(reconciled ? 'rec_popover_action_unreconcile' : 'rec_popover_action_reconcile'), run: () => props.reconcile!(tx.id)},
        adjusted && {key: 'restore', icon: 'arrow-counter-clockwise', label: t('rec_popover_action_restore_forecast'), run: () => props.restore(tx.id)},
        props.openOperation && {key: 'open', icon: 'note-pencil', label: t('rec_popover_action_edit'), chevron: true, run: () => props.openOperation!(tx.id)},
    ];
    return actions.filter((action): action is OccurrenceAction => !!action);
}
