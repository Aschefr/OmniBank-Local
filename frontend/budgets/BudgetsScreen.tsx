import { useEffect, useState } from 'react';

export interface BudgetActions {
    backToView?: string | null;
    showAddForm(): void; openBudgetAutomationsModal(): void; openSuggestions(): void; openDisplayPrefs(): void; openBulkDelete(): void;
    closeUnifiedModal(): void; showEditSection(): void; toggleType(): void; onPeriodChange(): void;
    selectedCategories: string[]; renderCatCheckboxes(selected: string[]): void; toggleCloseFromModal(): void;
    hideEditSection(): void; saveForm(button: HTMLButtonElement): void;
}
export interface BudgetProps { actions: BudgetActions; t(key: string): string; back(): void; org: boolean }
function Icon({ name, size = 16 }: { name: string; size?: number }) {
    return <svg className="bv-ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><use href={'/static/img/budget-icons.svg#' + name} /></svg>;
}
const stripEmoji = (label: string) => label.replace(/^[\s\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]+/u, '').trim();
function Header({ actions, t, back }: BudgetProps) {
    const [open, setOpen] = useState(false);
    useEffect(() => {
        if (!open) return;
        const close = () => setOpen(false);
        const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
        document.addEventListener('click', close);
        document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', escape); };
    }, [open]);
    const tools = [
        ['sliders','budget_automations_btn','openBudgetAutomationsModal'], ['bulb','sg_menu','openSuggestions'],
        ['pin','bv_prefs_menu','openDisplayPrefs'], ['trash','budget_btn_bulk_delete','openBulkDelete'],
    ] as const;
    return <div className="bv-header view-header">
        <div className="view-header-title-group" style={{ display: 'flex', alignItems: 'center', gap: 10 }}><h2>{t('budget_title')}</h2>
            <button id="btnBudgetsBackToSource" className={'btn btn-secondary toolbar-btn' + (actions.backToView ? ' visible' : '')}
                style={{ display: actions.backToView ? 'inline-flex' : 'none', alignItems: 'center', gap: 6, fontSize: 12.5, height: 34, borderRadius: 8, padding: '0 12px', fontWeight: 600, cursor: 'pointer' }} onClick={back} title={t('btn_back')}><span>⬅️</span> <span>{t('btn_back')}</span></button>
        </div>
        <div className="bv-header-actions"><div className="bv-tools">
            <button type="button" id="bvToolsBtn" className="btn btn-secondary bv-tools-btn" aria-haspopup="menu" aria-expanded={open} aria-controls="bvToolsMenu" onClick={e => { e.stopPropagation(); setOpen(!open); }}>
                <Icon name="sliders" /><span>{t('bv_tools')}</span><Icon name="chevronDown" size={14} /></button>
            <div id="bvToolsMenu" className="bv-tools-menu" role="menu" hidden={!open}>
                {tools.map(([icon, label, action]) => <button key={action} type="button" role="menuitem" className={action === 'openBulkDelete' ? 'bv-tools-danger' : undefined} id={action === 'openSuggestions' ? 'budgetAiBtn' : undefined} onClick={() => { setOpen(false); actions[action](); }}>
                    <Icon name={icon} /><span>{action === 'openBudgetAutomationsModal' ? stripEmoji(t(label)) : t(label)}</span></button>)}
            </div>
        </div><button type="button" className="btn btn-primary bv-btn-new" onClick={() => actions.showAddForm()}><Icon name="plus" /><span>{stripEmoji(t('budget_btn_new').replace(/^\+\s*/, ''))}</span></button></div>
    </div>;
}

function BudgetForm({ t, actions, org }: BudgetProps) {
    return <div id="budgetFormSection" className="bv-form" style={{ display: 'none' }}>
        <div className="bv-form-body"><div className="bv-form-main"><input type="hidden" id="budgetEditId" />
            <div id="budgetTypeRow" className="bv-field"><span className="bv-field-label">{t('bv_form_type')}</span>
                <div className="bv-seg">{[
                    ['category','budgetTypeCategory','bv_form_type_cat'], ['project','budgetTypeProject','bv_form_type_project'], ['savings','budgetTypeSavings','bv_form_type_savings'],
                ].map(([value,id,label]) => <label key={id} className="bv-seg-opt"><input type="radio" name="budgetType" id={id} value={value} defaultChecked={value === 'category'} onChange={() => actions.toggleType()} /><span>{t(label)}</span></label>)}</div>
                <p id="budgetTypeHint" className="bv-field-hint" /></div>
            <label className="bv-field"><span className="bv-field-label">{t('budget_label_name')}</span><input id="newBudgetName" type="text" className="inline-input" maxLength={80} placeholder={t('bv_form_name_ph')} /></label>
            <div className="bv-field-row"><label className="bv-field"><span className="bv-field-label" id="budgetAmountLabel">{t('bv_detail_limit')}</span>
                <span className="bv-input-suffix"><input type="number" id="newBudgetAmount" className="inline-input" placeholder="0,00" min="0" step="0.01" inputMode="decimal" /><span aria-hidden="true">€</span></span></label>
                <label className="bv-field" id="budgetPeriodField"><span className="bv-field-label">{t('budget_label_period')}</span><select id="newBudgetPeriod" className="inline-input" onChange={() => actions.onPeriodChange()}>
                    <option value="monthly">{t('budget_opt_monthly')}</option><option value="yearly">{t('budget_opt_yearly')}</option>
                    <option value="indefinite">{t('bv_form_period_long')}</option>{org && <option value="custom">{t('budget_opt_custom')}</option>}</select></label></div>
            <div id="budgetCustomDates" className="bv-field" style={{ display: 'none' }}><span className="bv-field-label">{t('bv_form_dates')}</span><div className="bv-date-range">
                <input type="date" id="newBudgetStartDate" className="inline-input" aria-label={t('bv_custom_start')} onChange={() => actions.onPeriodChange()} /><span aria-hidden="true">→</span>
                <input type="date" id="newBudgetEndDate" className="inline-input" aria-label={t('bv_custom_end')} onChange={() => actions.onPeriodChange()} /></div></div>
            <div id="budgetAccountSection" className="bv-field" style={{ display: org ? undefined : 'none' }}><span className="bv-field-label">{t('budget_account_filter')}</span><div id="budgetAccountCheckboxes" className="bv-acc-picks" /></div>
            <div id="budgetCatSection" className="bv-field"><span className="bv-field-label">{t('bv_form_cats')}</span><div id="budgetCatSelected" className="bv-cat-selected" />
                <input type="search" id="budgetCatSearch" className="inline-input" placeholder={t('bv_form_cat_search')} onInput={() => actions.renderCatCheckboxes(actions.selectedCategories)} /><div id="budgetCatCheckboxes" className="bv-cat-list" /></div>
            <label id="budgetLockSection" className="bv-switch bv-form-lock"><input type="checkbox" id="budgetIsLocked" /><span>{t('bv_detail_lock')}<span className="bv-field-hint"> · {t('bv_form_lock_hint')}</span></span></label>
        </div><aside id="budgetFormPreview" className="bv-form-preview" aria-live="polite" hidden /></div>
        <div className="bv-form-foot"><div id="budgetArchiveSection" style={{ display: 'none' }}>
            <button type="button" id="budgetToggleCloseBtn" className="btn btn-secondary bv-btn-compact" onClick={() => actions.toggleCloseFromModal()}><span id="budgetToggleCloseText" /></button></div>
            <div className="bv-form-actions"><button className="btn btn-secondary" onClick={() => actions.hideEditSection()}>{t('budget_btn_cancel')}</button>
                <button type="button" id="budgetSaveBtn" className="btn btn-primary" onClick={e => actions.saveForm(e.currentTarget)}>{t('budget_btn_save')}</button></div>
        </div>
    </div>;
}

export function BudgetsScreen(props: BudgetProps) {
    const { actions, t } = props;
    return <div><Header {...props} /><div id="budgetStatusContainer" style={{ marginBottom: 30 }} />
        <div id="budgetUnifiedModal" className="modal-overlay" style={{ display: 'none' }} onClick={e => { if (e.target === e.currentTarget) actions.closeUnifiedModal(); }}>
            <div className="modal budget-unified-panel" role="dialog" aria-modal="true" aria-labelledby="budgetUnifiedTitle">
                <div className="bv-unified-head"><h3 id="budgetUnifiedTitle">{t('budget_modal_title')}</h3>
                    <div className="bv-unified-head-actions"><button type="button" id="budgetUnifiedEditBtn" className="btn btn-secondary bv-btn-compact" hidden onClick={() => actions.showEditSection()}><Icon name="pencil" size={14} /><span>{t('tooltip_edit')}</span></button>
                        <button type="button" className="bv-icon-btn" onClick={() => actions.closeUnifiedModal()} aria-label={t('btn_close')} title={t('btn_close')}><Icon name="close" size={18} /></button></div>
                </div><div id="budgetDetailSection" style={{ display: 'none' }}><div id="budgetDetailGraph" /><div id="budgetDetailList" /></div>
                <BudgetForm {...props} />
            </div>
        </div>
    </div>;
}
