import { SheetIcon, usePhoneSheet } from '../PhoneSheet';
import { ActionIcon } from './DecisionActions';
import { DecisionRow, MoreIcon, type DecisionRowData, type RowActions } from './DecisionRow';

export interface BatchItem {
    batch_id?: string | null;
    created_at?: string;
    is_undone?: boolean;
}

export interface DecisionBatch {
    id: string;
    createdAt?: string;
    undone: boolean;
    restoreId?: string;
    rows: DecisionRowData[];
}

export function decisionBatches<T extends BatchItem>(
    items: T[],
    restorePoints: { id: string; batch_id?: string }[],
    mapRow: (item: T) => DecisionRowData,
): DecisionBatch[] {
    const groups = new Map<string, T[]>();
    for (const item of items) {
        const id = item.batch_id || 'unbatched';
        const group = groups.get(id);
        if (group) group.push(item);
        else groups.set(id, [item]);
    }
    return Array.from(groups, ([id, group]) => ({
        id,
        createdAt: group[0].created_at,
        undone: group.every((item) => item.is_undone),
        restoreId: restorePoints.find((point) => point.batch_id === id)?.id,
        rows: group.map(mapRow),
    }));
}

interface BatchProps extends RowActions {
    batch: DecisionBatch;
    lang: string;
    collapsed: boolean;
    t(key: string): string;
    toggle(): void;
    restore(id: string): void;
    rollback(id: string, button: HTMLButtonElement): void;
}

function Chevron() {
    return (
        <span className="ap-batch-chevron">
            <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <polyline points="6 9 12 15 18 9" />
            </svg>
        </span>
    );
}

export function BatchCard({
    batch,
    lang,
    collapsed,
    t,
    toggle,
    restore,
    rollback,
    openTransaction,
    runDecision,
}: BatchProps) {
    const unbatched = batch.id === 'unbatched';
    const date = batch.createdAt ? new Date(batch.createdAt) : null;
    const when = date
        ? date.toLocaleDateString(lang, { day: '2-digit', month: '2-digit' }) +
          ' · ' +
          date.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })
        : '';
    const title = unbatched
        ? t('autopilot_feed_unbatched_label')
        : t('autopilot_feed_batch_phone_title').replace('{date}', when);
    const count =
        batch.rows.length === 1
            ? t('autopilot_feed_actions_one')
            : t('autopilot_feed_actions_many').replace('{count}', String(batch.rows.length));
    const sheet = usePhoneSheet();
    const restoreId = batch.restoreId;
    const canRollback = !batch.undone && !unbatched;
    const openMenu = (trigger: HTMLButtonElement) =>
        sheet.open({
            trigger,
            className: 'ap-psheet',
            header: (
                <>
                    <div className="ap-psheet-title">{title}</div>
                    <div className="ap-psheet-sub">
                        {count}
                        {!unbatched && (
                            <>
                                {' '}
                                · <span className="ap-psheet-code">#{batch.id.slice(0, 8)}</span>
                            </>
                        )}
                    </div>
                </>
            ),
            actions: [
                ...(restoreId
                    ? [
                          {
                              label: t('autopilot_restore_btn'),
                              icon: <SheetIcon name="restore" size={14} />,
                              run: () => restore(restoreId),
                          },
                      ]
                    : []),
                ...(canRollback
                    ? [
                          {
                              label: t('autopilot_feed_batch_rollback'),
                              icon: <ActionIcon name="arrow-counter-clockwise" />,
                              danger: true,
                              run: () => rollback(batch.id, trigger),
                          },
                      ]
                    : []),
            ],
        });
    return (
        <div
            className={'ap-batch-card' + (collapsed ? ' collapsed' : '')}
            id={'apBatch_' + batch.id}
            data-batch-id={batch.id}
            style={{ opacity: batch.undone ? 0.6 : 1 }}
        >
            <div className="ap-batch-header apl-batch-head" onClick={toggle}>
                <Chevron />
                <span className="apl-batch-title">{title}</span>
                <span className="apl-batch-count">{count}</span>
                {!unbatched && (
                    <code
                        className="ap-batch-code apl-batch-code"
                        title={t('autopilot_feed_batch_id_title').replace('{batchId}', batch.id)}
                    >
                        #{batch.id.slice(0, 8)}
                    </code>
                )}
                <span className="apl-batch-spacer" />
                <span className="apl-batch-actions" onClick={(event) => event.stopPropagation()}>
                    {restoreId && (
                        <button
                            type="button"
                            className="apl-tb"
                            data-point-id={restoreId}
                            onClick={() => restore(restoreId)}
                        >
                            <SheetIcon name="restore" size={14} />
                            <span>{t('autopilot_restore_btn')}</span>
                        </button>
                    )}
                    {canRollback && (
                        <button
                            type="button"
                            className="apl-tb is-danger"
                            data-batch-id={batch.id}
                            onClick={(event) => rollback(batch.id, event.currentTarget)}
                        >
                            <svg width="14" height="14" className="ico" aria-hidden="true">
                                <use href="#ni-arrow-counter-clockwise" />
                            </svg>
                            <span>{t('autopilot_feed_batch_rollback')}</span>
                        </button>
                    )}
                    {batch.undone && <span className="apl-batch-undone">{t('autopilot_feed_batch_undone')}</span>}
                </span>
            </div>
            <div className="ap-mbatch-head" onClick={toggle}>
                <Chevron />
                <span className="ap-mbatch-title">{title}</span>
                <span className="ap-mbatch-count">{count}</span>
                {batch.undone && <span className="ap-mbatch-undone">{t('autopilot_feed_batch_undone')}</span>}
                {(batch.restoreId || canRollback) && (
                    <button
                        type="button"
                        className="ap-mbtn-more"
                        aria-label={t('acc_more_actions')}
                        aria-haspopup="menu"
                        onClick={(event) => {
                            event.stopPropagation();
                            openMenu(event.currentTarget);
                        }}
                    >
                        <MoreIcon />
                    </button>
                )}
            </div>
            <div className="ap-batch-body">
                <div className="apl-head" aria-hidden="true">
                    <span>{t('col_status')}</span>
                    <span>{t('autopilot_col_operation')}</span>
                    <span>{t('col_category')}</span>
                    <span className="apl-acc">{t('autopilot_col_account')}</span>
                    <span className="apl-score">{t('autopilot_col_score')}</span>
                    <span className="apl-num">{t('col_amount')}</span>
                    <span />
                </div>
                {batch.rows.map((row) => (
                    <DecisionRow
                        key={row.id}
                        data={row}
                        t={t}
                        openTransaction={openTransaction}
                        runDecision={runDecision}
                    />
                ))}
            </div>
            {sheet.element}
        </div>
    );
}
