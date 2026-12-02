import { CategoryFilter } from './CategoryFilter';
import type { HistoryFilterChoices } from './historyFilterChoices';
import { TransactionTotals, type Totals } from './TransactionTotals';
import { transactionColumnCss } from './transactionColumnCss';
import { useEffect, useRef, useState } from 'react';
import { PayPeriod, type PayPeriodData, type PeriodDirection } from './PayPeriod';
import { TransactionColumns, transactionColumns, type ColumnsProps } from './TransactionColumns';

export interface TransactionsProps extends ColumnsProps {
    categoryFilter?: { items:string[]; selected:string[]; change(selected:string[]):void; matches(value:string, query:string):boolean };
    filterCount?: number;
    filterChoices?: HistoryFilterChoices;
    payPeriod?: PayPeriodData | null; formatDate(value: string): string;
    totals?: Totals; money(value: number): string;
    drilldown: boolean; periodOpen: boolean;
    actions: {
        navigatePeriod(direction: PeriodDirection): void; skipPeriod(): void;
        back(): void; pending(anchor: HTMLElement): void; period(): void;
        importFile(): void; sync(): void; automations(): void; add(): void;
        filter(): void; changePeriod(): void; navigateMonth(delta: number): void; resetCategories(): void;
    };
}

const monthButton = { display: 'none', padding: '0 6px', fontSize: 11, height: 26, lineHeight: 1, borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-surface)', cursor: 'pointer' };
const dateInput = { minWidth: 110, height: 36, fontSize: 12, padding: '2px 6px', borderRadius: 10 };
function Filters({ view, t, config, actions, filterCount = 0, filterChoices, categoryFilter }: TransactionsProps) {
    const journal = view === 'timeline';
    const [open, setOpen] = useState(false);
    const pillLabel = (icon: string, key: string) => <span className="filter-pill-label">{icon} <span>{t(key)}</span></span>;
    const monthNav = (delta: number) => <button id={delta < 0 ? 'historyMonthPrevBtn' : 'historyMonthNextBtn'} className="btn btn-secondary" style={monthButton} onClick={() => actions.navigateMonth(delta)}
        title={t(delta < 0 ? 'transaction_prev_month' : 'transaction_next_month')}>{delta < 0 ? '◀' : '▶'}</button>;
    return <div id={view + 'FilterBar'} className={'view-filter-bar' + (open ? ' mobile-filters-open' : '')} style={{ marginBottom: 0 }}>
        <div className="view-filter-group">
            <input id={view + 'Search'} className="inline-input" placeholder={t('ph_search')} onInput={actions.filter} style={{ minWidth: 140, maxWidth: journal ? 200 : 180, height: 36, fontSize: 12.5, padding: '0 10px', borderRadius: 10 }} />
            <button type="button" className="btn btn-secondary mobile-filters-toggle" onClick={() => setOpen(!open)} aria-expanded={open}><span>{t('label_filters')}</span> <span className="mobile-filters-count" hidden={!filterCount}>{filterCount}</span></button>
            <div className="filter-pill" style={journal ? undefined : { padding: '0 6px 0 10px' }}>{pillLabel('📅','budget_label_period')}
                {journal ? <select className="filter-pill-select" id="timelineReconciledPeriod" style={{ minWidth: 120 }} onChange={actions.changePeriod}>
                    {['current','plus_5','plus_15','plus_30','all'].map(key => <option key={key} value={key}>{t('filter_period_' + key)}</option>)}
                </select> : <>{monthNav(-1)}<select className="filter-pill-select" id="historyMonthFilter" style={{ minWidth: 115 }} onChange={actions.changePeriod}><option value="">{t('filter_all_months')}</option>
                    {filterChoices?.years.map(([year, months]) => <optgroup key={year} label={year}>
                        {months.map(month => <option key={month.value} value={month.value}>{month.label}</option>)}
                    </optgroup>)}
                </select>{monthNav(1)}</>}
            </div>
            {journal && <div id="timelineDateRange" style={{ display: 'none', alignItems: 'center', gap: 4 }}>
                <input id="timelineStartDate" className="inline-input" type="date" style={dateInput} onChange={actions.changePeriod} />
                <span style={{ color: 'var(--text-muted)', fontSize: 11, fontWeight: 500 }}>{t('filter_range_to')}</span>
                <input id="timelineEndDate" className="inline-input" type="date" style={dateInput} onChange={actions.changePeriod} />
            </div>}
            <div className="filter-pill">{pillLabel('🏷️','col_type')}<select id={view + 'TypeFilter'} className="filter-pill-select" style={{ minWidth: journal ? 100 : 110 }} onChange={actions.filter}>
                <option value="">{t('filter_all_types')}</option>
                {['expense_fixed','expense_var','income','transfer'].map(key => <option key={key} value={key}>{t('type_' + key)}</option>)}
            </select></div>
            {!journal && <div className="filter-pill">{pillLabel('🏦','label_account')}<select id="historyAccountFilter" className="filter-pill-select" style={{ minWidth: 120 }} onChange={actions.filter}><option value="">{t('filter_all_accounts')}</option>
                {filterChoices?.accounts.map(account => <option key={account.value} value={account.value}>{account.label}</option>)}
            </select></div>}
            {categoryFilter && <CategoryFilter id={view + 'CategoryFilter'} journal={journal} t={t} {...categoryFilter}/>}
            <button className="btn btn-secondary" style={{ padding: '0 8px', fontSize: 13, borderRadius: 8, height: 36, lineHeight: '36px', minHeight: 36 }} onClick={actions.resetCategories} title={t('filter_reset_categories')}>↺</button>
        </div>
        <div className="view-filter-toggles">
            {([['UnreconciledFilter','filter_unreconciled_before_pay','tooltip_filter_unreconciled',journal && String(config.enable_org_mode) === 'true'],
                ['AttachmentFilter','filter_attachments','tooltip_filter_attachments',config.enable_attachments !== 'true']] as const).map(([id,label,tip,hidden]) =>
                <div key={id} className="filter-pill" style={{ display: hidden ? 'none' : undefined }}><label className="filter-pill-toggle"><span>{t(label)}</span>
                    <span className="toggle-switch" title={t(tip)}><input id={view + id} type="checkbox" onChange={actions.filter} /><span className="slider" /></span>
                </label></div>)}
        </div>
    </div>;
}

export function TransactionsScreen(props: TransactionsProps) {
    const { view, periodOpen, drilldown, actions, t } = props;
    const journal = view === 'timeline';
    const [actionsOpen, setActionsOpen] = useState(false);
    const actionsTrigger = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (!actionsOpen) return;
        const dismiss = (event: MouseEvent) => {
            if (event.target instanceof Node && !actionsTrigger.current?.contains(event.target)) setActionsOpen(false);
        };
        document.addEventListener('click', dismiss, true);
        return () => document.removeEventListener('click', dismiss, true);
    }, [actionsOpen]);
    const [columnsOpen, setColumnsOpen] = useState(false);
    const [mobile, setMobile] = useState(() => matchMedia('(max-width: 768px)').matches);
    useEffect(() => {
        const query = matchMedia('(max-width: 768px)');
        const resize = () => setMobile(query.matches);
        query.addEventListener('change', resize);
        return () => query.removeEventListener('change', resize);
    }, []);
    const widget = journal && props.payPeriod && <div id="timelinePaycheckWidget" className={periodOpen ? 'mobile-period-open' : undefined}>
        <PayPeriod data={props.payPeriod} t={t} money={props.money} formatDate={props.formatDate} navigate={actions.navigatePeriod} skip={actions.skipPeriod}/>
    </div>;
    const pending = () => document.getElementById('btnMobilePendingSync')?.click();
    return <>
        <style id={view + 'ColsStyle'}>{transactionColumnCss(props.settings)}</style>
        <TransactionColumns {...props} open={columnsOpen} onClose={() => setColumnsOpen(false)} />
        <div id={view + 'Header'} className={'view-header-sticky-container' + (actionsOpen ? ' mobile-actions-open' : '')}>
            <div className="view-header-bar" style={{ position: 'static', margin: 0, padding: '0 0 10px 0' }}>
                <div className="view-header-title-group"><h2 className="view-header-title">{journal ? '📒' : '📋'} <span>{t(journal ? 'nav_timeline' : 'nav_history')}</span></h2>
                    {journal ? <>
                        <button id="btnMobilePendingSync" className="btn btn-gold btn-sm mobile-pending-sync-btn" title={t('bank_sync_pending_review_tooltip')} onClick={e => actions.pending(e.currentTarget)}>
                            <span>📥</span> <span id="btnMobilePendingSyncLabel">{t('bank_sync_pending_badge_short')}</span> <span id="btnMobilePendingSyncCount" className="badge" style={{ background: 'rgba(0,0,0,0.3)', color: '#fff', padding: '1px 6px', borderRadius: 10, fontSize: 11 }}>0</span>
                        </button>
                        <button id="btnMobilePeriodToggle" hidden={!props.payPeriod} className={'btn btn-secondary btn-sm mobile-period-toggle' + (periodOpen ? ' is-open' : '')} aria-controls="timelinePaycheckWidget" aria-expanded={periodOpen} onClick={actions.period}><span>📅</span> <span>{t('label_period')}</span></button>
                    </> : <button id="btnHistoryBackToAnalytics" className={'btn btn-secondary toolbar-btn' + (drilldown ? ' visible' : '')} style={{ display: drilldown ? 'inline-flex' : 'none', alignItems: 'center', gap: 6, fontSize: 12.5, height: 34, borderRadius: 8, padding: '0 12px', fontWeight: 600, cursor: 'pointer' }} title={t('btn_back')} onClick={actions.back}><span>⬅️</span> <span>{t('btn_back')}</span></button>}
                    <button className="btn btn-secondary btn-sm mobile-actions-toggle" ref={actionsTrigger} aria-expanded={actionsOpen} aria-label={t('label_more_actions')} title={t('label_more_actions')} onClick={() => setActionsOpen(!actionsOpen)}>⋯</button>
                </div>
                <div className="view-header-toolbar">
                    {journal && <button id="btnTimelinePendingMenu" className="btn btn-secondary toolbar-btn mobile-pending-menu-item" onClick={pending} title={t('bank_sync_pending_review_tooltip')}><span>📥</span> <span className="pending-menu-label">{t('bank_sync_pending_badge_short')}</span> <span className="pending-menu-count badge" /></button>}
                    <button className="btn btn-secondary toolbar-btn" data-i18n="btn_columns" onClick={() => setColumnsOpen(true)}>{t('btn_columns')}</button>
                    <button id="btnImportStatement" className="btn btn-secondary toolbar-btn" onClick={actions.importFile}><span>📥</span> <span data-i18n="btn_import_statement">{t('btn_import_statement')}</span></button>
                    <button id={journal ? 'btnTimelineBgSync' : 'btnHistoryBgSync'} className="btn btn-secondary toolbar-btn overview-bank-sync-btn" style={{ display: 'none' }} onClick={actions.sync} title={t('bank_sync_run_background_tooltip')}><span>⚡</span> <span data-i18n="bank_sync_run_background_btn">{t('bank_sync_run_background_btn')}</span></button>
                    <button id={journal ? 'btnTimelineAutomations' : 'btnOperationsAutomations'} className="btn btn-secondary toolbar-btn" title={t('op_automations_title')} onClick={actions.automations}><span>⚙️</span> <span>{t('op_automations_btn')}</span></button>
                    <button className="btn btn-primary toolbar-btn mobile-fab" data-i18n="btn_add_operation" aria-label={t('btn_add_operation')} onClick={actions.add}>{t('btn_add_operation')}</button>
                </div>
            </div>
            <Filters {...props} />
            {journal && <div id="timelineGhostBox" style={{ display: 'none', marginTop: 10 }} />}
            {mobile && widget}
        </div>
        <div className="timeline-table-container" style={{ paddingBottom: 20 }}><table className="data-table timeline-table mobile-card-table">
            <thead><tr><th className="col-marker" />{Object.entries(transactionColumns).map(([key,label]) => <th key={key} className={'col-' + key} data-i18n={label} style={{ textAlign: key === 'recon' ? 'center' : undefined }}>{t(label)}</th>)}
                <th className="col-actions" data-i18n="th_actions" style={{ textAlign: 'right' }}>{t('th_actions')}</th></tr></thead>
            <tbody id={journal ? 'timelineBody' : 'allOperationsBody'} />
        </table></div>
        {journal ? !mobile && widget : <div id="historyTotalsFooter" className="view-footer" style={{ position: 'sticky', bottom: -32, margin: '0 -32px -32px -32px', background: 'var(--bg-surface)', padding: '12px 32px 32px', borderTop: '2px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 -4px 10px rgba(0,0,0,0.1)', zIndex: 50, fontWeight: 500 }}>{props.totals && <TransactionTotals totals={props.totals} t={t} money={props.money} />}</div>}
    </>;
}
