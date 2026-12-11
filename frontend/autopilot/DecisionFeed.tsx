import {LineIcon} from '../layout/LineIcon';
import type { RowActions } from './DecisionRow';
import { createRef, useImperativeHandle, useState } from 'react';
import { BatchCard, type DecisionBatch } from './BatchCard';

const filters = [
    ['', 'all'],
    ['action:AUTO_COMMIT', 'reconciliation_confirmed'],
    ['action:LINKED_COMING', 'linked_coming'],
    ['type:new_entry', 'new_entry'],
    ['type:recurrence_promotion', 'recurrence'],
    ['type:budget_suggestion', 'budget'],
] as const;

export interface FeedQuery {
    filter: string;
    showUndone: boolean;
    page: number;
}
export interface DecisionFeedProps extends RowActions {
    query: FeedQuery;
    total: number | null;
    pageSize: number;
    batches: DecisionBatch[] | 'failed' | null;
    lang: string;
    t(key: string): string;
    change(query: FeedQuery): void;
    restore(id?: string): void;
    rollback(id: string, button: HTMLButtonElement): void;
}

export function decisionParams({ filter, showUndone, page }: FeedQuery, pageSize: number) {
    const params = new URLSearchParams({
        limit: String(pageSize),
        offset: String(page * pageSize),
        show_undone: String(showUndone),
    });
    const [kind, value] = filter.split(':');
    if (value) params.set(kind === 'action' ? 'action' : 'decision_type', value);
    return params;
}

export const activeFeedQuery = createRef<FeedQuery>();

export function DecisionFeed({
    query: initialQuery,
    total,
    pageSize,
    batches,
    lang,
    t,
    change: loadQuery,
    restore,
    rollback,
    openTransaction,
    runDecision,
}: DecisionFeedProps) {
    const [query, setQuery] = useState(initialQuery);
    useImperativeHandle(activeFeedQuery, () => query, [query]);
    function change(next: FeedQuery) {
        setQuery(next);
        loadQuery(next);
    }
    const [allCollapsed, setAllCollapsed] = useState(false);
    const [overrides, setOverrides] = useState<Record<string, boolean>>({});
    const pages = Math.max(1, Math.ceil((total ?? 0) / pageSize));
    const info =
        total === null
            ? ''
            : t('autopilot_feed_pagination_info')
                  .replace('{page}', String(query.page + 1))
                  .replace('{totalPages}', String(pages))
                  .replace('{total}', String(total));
    return (
        <>
            <div className="ap-feed-header">
                <div className="ap-feed-heading">
                    <span style={{ color: 'var(--accent)', display: 'inline-flex' }}>
                        <svg className="ico" width="16" height="16" aria-hidden="true">
                            <use href="#ni-list-bullets" />
                        </svg>
                    </span>
                    <div>
                        <h3>{t('autopilot_feed_title')}</h3>
                        <p>{t('autopilot_feed_desc')}</p>
                    </div>
                </div>
                <div
                    className="ap-feed-filters-bar"
                    style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                >
                    <select
                        id="feedFilterType"
                        className="form-control"
                        aria-label={t('autopilot_filter_all')}
                        value={query.filter}
                        onChange={(e) => change({ ...query, page: 0, filter: e.target.value })}
                    >
                        {filters.map(([value, key]) => (
                            <option key={value} value={value}>
                                {t('autopilot_filter_' + key)}
                            </option>
                        ))}
                    </select>
                    <label className="ap-feed-filter-checkbox-label">
                        <input
                            type="checkbox"
                            id="feedShowUndone"
                            checked={query.showUndone}
                            onChange={(e) => change({ ...query, page: 0, showUndone: e.target.checked })}
                        />
                        <span>{t('autopilot_show_undone')}</span>
                    </label>
                    <button className="btn btn-secondary btn-sm" onClick={() => restore()}>
                        {t('autopilot_restore_points_btn')}
                    </button>
                    <button
                        id="apToggleAllBatchesBtn"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                            setAllCollapsed(!allCollapsed);
                            setOverrides({});
                        }}
                    >
                        {t(allCollapsed ? 'autopilot_feed_expand_batches' : 'autopilot_feed_collapse_batches')}
                    </button>
                </div>
            </div>
            <div className="ap-feed-body-container" style={{ padding: '18px 20px' }}>
                <div id="apDecisionsFeed" style={{ minHeight: 200 }}>
                    {batches === 'failed' ? (
                        <div style={{ textAlign: 'center', padding: 30, color: 'var(--danger)' }}>
                            {t('autopilot_feed_error')}
                        </div>
                    ) : batches === null ? (
                        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                            {t('autopilot_feed_loading')}
                        </div>
                    ) : batches.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'center',
                                    marginBottom: 8,
                                    color: 'var(--accent)',
                                }}
                            >
                                <svg className="ico ico-accent" width="24" height="24" aria-hidden="true">
                                    <use href="#ni-steering-wheel" />
                                </svg>
                            </div>
                            <div style={{ fontWeight: 600 }}>{t('autopilot_feed_empty')}</div>
                            <div style={{ fontSize: 12, marginTop: 4 }}>{t('autopilot_feed_empty_sub')}</div>
                        </div>
                    ) : (
                        batches.map((batch) => {
                            const collapsed = overrides[batch.id] ?? allCollapsed;
                            return (
                                <BatchCard
                                    key={batch.id}
                                    batch={batch}
                                    lang={lang}
                                    t={t}
                                    collapsed={collapsed}
                                    toggle={() => setOverrides((previous) => ({ ...previous, [batch.id]: !collapsed }))}
                                    openTransaction={openTransaction}
                                    runDecision={runDecision}
                                    restore={restore}
                                    rollback={rollback}
                                />
                            );
                        })
                    )}
                </div>
                <div id="apPaginationBar">
                    <span id="apPaginationInfo">{info}</span>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            id="apPrevPageBtn"
                            className="btn btn-secondary btn-sm"
                            disabled={query.page <= 0}
                            onClick={() => change({ ...query, page: query.page - 1 })}
                        >
                            <LineIcon name="caret-left"/> {t('autopilot_feed_pagination_prev')}
                        </button>
                        <button
                            id="apNextPageBtn"
                            className="btn btn-secondary btn-sm"
                            disabled={query.page >= pages - 1}
                            onClick={() => change({ ...query, page: query.page + 1 })}
                        >
                            {t('autopilot_feed_pagination_next')} <LineIcon name="caret-right"/>
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
}
