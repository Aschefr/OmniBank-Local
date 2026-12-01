export type DecisionCommand =
    | 'inspectDecisionEntity'
    | 'rollbackDecision'
    | 'unpointDecision'
    | 'unlinkManualForecast'
    | 'editDecision';

export interface DecisionActionSource {
    action: string;
    decision_type: string;
    entity_type?: string;
    details?: { manual_linked_forecast?: boolean };
}

interface MutationButton {
    command: DecisionCommand;
    label: string;
    title: string;
    icon: string;
}

export function decisionButtons(source: DecisionActionSource) {
    const { action, decision_type: type, entity_type: entity } = source;
    const skipped = action === 'AUTO_SKIPPED_UNRECONCILED' || type === 'recurrence_skip';
    const closed = action === 'AUTO_CLOSED_SKIPPED' || type === 'recurrence_close';
    const canEdit =
        entity === 'transaction' &&
        !skipped &&
        !['recurrence_close', 'transfer_link', 'recurrence_attach'].includes(type);
    const undo = 'arrow-counter-clockwise';
    const unpoint = 'lock-simple-open';
    function button(command: DecisionCommand, label: string, icon: string, title = label): MutationButton {
        return { command, icon, label: 'autopilot_feed_btn_' + label, title: 'autopilot_feed_btn_' + title + '_title' };
    }
    let mutation = button('rollbackDecision', 'rollback', undo);
    if (action === 'LINKED_MANUAL' || source.details?.manual_linked_forecast)
        mutation = button('unlinkManualForecast', 'unlink', undo, 'unlink_manual');
    else if (entity === 'transaction' && ['reconciliation', 'reconcile'].includes(type))
        mutation = ['LINKED_COMING', 'LINKED_COMING_PENDING_REVIEW'].includes(action)
            ? button('rollbackDecision', 'unlink', undo)
            : button('unpointDecision', 'unpoint', unpoint);
    else if (skipped) mutation = button('rollbackDecision', 'restore_recurrence', undo);
    else if (closed) mutation = button('rollbackDecision', 'reopen_recurrence', undo);
    else if (type === 'transfer_link') mutation = button('rollbackDecision', 'unpoint', unpoint);
    return { mutation, canEdit };
}

export function ActionIcon({ name }: { name: string }) {
    return (
        <svg className="ico" width="14" height="14" aria-hidden="true">
            <use href={'#ni-' + name} />
        </svg>
    );
}

export function phoneDecisionActions(
    id: number,
    undone: boolean,
    { mutation, canEdit }: ReturnType<typeof decisionButtons>,
    t: (key: string) => string,
    run: (command: DecisionCommand, id: number) => void,
) {
    const actions = [
        {
            icon: <ActionIcon name="magnifying-glass" />,
            label: t('autopilot_feed_sheet_inspect'),
            run: () => run('inspectDecisionEntity', id),
        },
    ];
    if (!undone) {
        const title = t(mutation.title);
        actions.push({
            icon: <ActionIcon name={mutation.icon} />,
            label: title.length <= 32 ? title : t(mutation.label),
            run: () => run(mutation.command, id),
        });
        if (canEdit)
            actions.push({
                icon: <ActionIcon name="pencil-simple" />,
                label: t('autopilot_feed_btn_override_title'),
                run: () => run('editDecision', id),
            });
    }
    return actions;
}

interface Props {
    id: number;
    undone: boolean;
    buttons: ReturnType<typeof decisionButtons>;
    t(key: string): string;
    run(command: DecisionCommand, id: number): void;
}
export function DecisionActions({ id, undone, buttons: { mutation, canEdit }, t, run }: Props) {
    return (
        <div className="ap-decision-actions">
            <button
                type="button"
                className="btn btn-secondary btn-sm ap-btn-inspect"
                title={t('autopilot_inspect_item')}
                onClick={() => run('inspectDecisionEntity', id)}
            >
                <ActionIcon name="magnifying-glass" />
            </button>
            {undone ? (
                <span className="badge ap-badge-undone">{t('autopilot_feed_badge_undone')}</span>
            ) : (
                <div className="ap-decision-action-btns">
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm ap-btn-action"
                        title={t(mutation.title)}
                        onClick={() => run(mutation.command, id)}
                    >
                        <ActionIcon name={mutation.icon} /> <span>{t(mutation.label)}</span>
                    </button>
                    {canEdit && (
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm ap-btn-override"
                            data-decision-id={id}
                            title={t('autopilot_feed_btn_override_title')}
                            onClick={() => run('editDecision', id)}
                        >
                            <ActionIcon name="pencil-simple" />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
