import type {operationForm} from './formController';
import type {mobileOpForm} from '../layout/mobileHeader';

interface Props {
    form: Pick<typeof operationForm,
        'adjustDate' | 'autoCategorizeCurrent' | 'cancelLinkSelection' | 'close' |
        'convertForeignAmount' | 'createNewCategory' | 'duplicateCurrent' | 'fetchRateOnline' |
        'handleUndoDeleteBtn' | 'hideNewCatInput' | 'onClearAfterSaveToggle' | 'onCustomRateInput' |
        'onKeepOpenToggle' | 'onLinkSearchInput' | 'renderCategories' | 'save' |
        'searchLinkCandidates' | 'showNewCatInput' | 'submitLink' | 'toggleAutopilotMode' |
        'toggleCrossProfile' | 'toggleForeignCurrency' | 'toggleLinkPanel' | 'toggleSkipState' |
        'updateInferredType'>;
    mobile: Pick<typeof mobileOpForm, 'toggleAdvanced' | 'toggleMenu'>;
    open?: boolean;
}

function setField(id: string, value: string) {
    const field = document.getElementById(id);
    if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = value;
}

export function OperationDialog({form, mobile, open = false}: Props) {
    return (
        <div id="operationModal" className="modal-overlay" style={{display: open ? 'flex' : 'none'}}>
        <div className="modal" style={{width: 'min(660px, calc(100vw - 24px))', maxWidth: '95vw', maxHeight: '90vh', borderRadius: '14px', boxShadow: '0 25px 60px -12px rgba(0,0,0,0.6)', padding: '0', overflow: 'hidden', display: 'flex', flexDirection: 'column'}}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 22px', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-surface)', flexShrink: '0', gap: '12px'}}>
                <div style={{display: 'flex', alignItems: 'center', gap: '10px', minWidth: '0', flex: '1', paddingRight: '8px'}}>
                    <div id="op_autopilot_icon" style={{display: 'none', width: '28px', height: '28px', borderRadius: '8px', background: 'rgba(99,102,241,0.15)', color: 'var(--accent)', alignItems: 'center', justifyContent: 'center', fontSize: '14px', flexShrink: '0'}}>⚡</div>
                    <div style={{minWidth: '0', overflow: 'hidden'}}>
                        <h3 id="op_modal_title" style={{margin: '0', fontSize: '15px', fontWeight: '700', letterSpacing: '-0.3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}} data-i18n="form_title">Saisie d'opération</h3>
                        <p id="op_modal_subtitle" style={{display: 'none', margin: '2px 0 0 0', fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}} data-i18n="autopilot_override_modal_subtitle">Ajustez les éléments retenus par le moteur</p>
                    </div>
                </div>
                <div style={{display: 'flex', alignItems: 'center', gap: '8px', flexShrink: '0', whiteSpace: 'nowrap'}}>
                    <button type="button" id="op_autopilot_toggle_btn" className="btn btn-secondary btn-sm" onClick={() => form.toggleAutopilotMode()} style={{display: 'none', fontSize: '12px', fontWeight: '600', padding: '3px 8px', borderRadius: '6px', whiteSpace: 'nowrap', gap: '4px', alignItems: 'center'}} title="Basculer le mode Auto-Pilote pour lier cette opération ou apprendre une règle">🤖 <span id="op_autopilot_toggle_btn_text">Mode Auto-Pilote</span></button>
                    <div id="op_autopilot_badge" className="badge" style={{display: 'none', background: 'rgba(99,102,241,0.2)', color: 'var(--accent)', border: '1px solid rgba(99,102,241,0.4)', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', padding: '4px 8px', borderRadius: '6px', whiteSpace: 'nowrap', flexShrink: '0'}}>🤖 Auto-Pilote</div>
                    <div id="op_inferred_type_display" className="op-inferred-type-badge" style={{backgroundColor: 'var(--accent)', color: 'white', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: '600', letterSpacing: '0.3px', textTransform: 'uppercase', whiteSpace: 'nowrap', flexShrink: '0'}}>neutral</div>
                    <button type="button" id="op_m_more" className="btn btn-secondary op-m-only" onClick={() => mobile.toggleMenu()} aria-expanded="false" data-i18n-title="label_more_actions" title="Plus d'actions">⋯</button>
                    <button type="button" id="op_m_close" className="btn btn-secondary op-m-only" onClick={() => form.close()} data-i18n-title="btn_close" title="Fermer">✕</button>
                    <div id="op_m_menu" className="op-m-menu" hidden></div>
                </div>
            </div>
            <div style={{padding: '20px 24px', overflowY: 'auto', flex: '1'}}>
            <div className="op-modal-grid" style={{display: 'flex', flexDirection: 'column', gap: '16px'}}>
                <div className="op-form-grid-2 op-m-main" style={{display: 'grid', gridTemplateColumns: '1fr 140px', gap: '12px'}}>
                    <div>
                        <label className="input-label" style={{display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px'}} data-i18n="label_description" htmlFor="op_desc">Description*</label>
                        <div id="operationDescriptionMount"></div>
                    </div>
                    <div>
                        <label className="input-label" style={{display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px'}} data-i18n="label_amount">Montant*</label>
                        <div style={{display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--bg-input)', padding: '0 10px 0 0', borderRadius: '6px', border: '1px solid var(--border-color)'}}>
                            <input type="number" id="op_amount" className="inline-input" step="0.01" inputMode="decimal" style={{flex: '1', fontSize: '15px', fontWeight: '700', border: 'none', background: 'transparent', padding: '8px 10px'}} placeholder="0.00" />
                            <span id="op_amount_curr_symbol" style={{fontSize: '14px', fontWeight: '600', color: 'var(--text-muted)'}}>€</span>
                        </div>
                        <div style={{marginTop: '4px', textAlign: 'right'}}>
                            <a href="#" onClick={event => { form.toggleForeignCurrency(); event.preventDefault(); }} style={{fontSize: '12px', color: 'var(--primary)', textDecoration: 'none'}} data-i18n="op_link_foreign_currency">🌐 Devise étrangère</a>
                        </div>
                    </div>
                </div>
                <div id="op_foreign_currency_box" style={{display: 'none', background: 'var(--bg-input)', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', marginTop: '-6px'}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', fontSize: '12px', color: 'var(--text-muted)'}}>
                        <span style={{fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px'}} data-i18n="op_foreign_currency_title">Saisie en Devise Étrangère</span>
                        <span id="op_rate_info_text"></span>
                    </div>
                    <div style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
                        <input type="number" id="op_original_amount" className="inline-input" step="0.01" placeholder="Montant orig." style={{flex: '1.2', fontSize: '12px', padding: '6px 8px'}} onInput={() => form.convertForeignAmount()} />
                        <select id="op_original_currency" className="inline-input" style={{width: '85px', fontSize: '12px', padding: '6px 4px'}} onChange={() => form.convertForeignAmount(true)}>
                            <option value="USD">USD ($)</option>
                            <option value="EUR">EUR (€)</option>
                            <option value="GBP">GBP (£)</option>
                            <option value="CHF">CHF</option>
                            <option value="CAD">CAD</option>
                            <option value="JPY">JPY</option>
                        </select>
                        <div style={{display: 'flex', alignItems: 'center', gap: '4px', background: 'var(--bg-surface)', padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-color)', whiteSpace: 'nowrap'}}>
                            <span style={{fontSize: '12px', color: 'var(--text-muted)'}} id="op_rate_custom_label">1 USD =</span>
                            <input type="number" id="op_custom_rate" className="inline-input" step="0.0001" placeholder="Taux" style={{width: '75px', fontSize: '12px', fontWeight: '600', padding: '3px 4px', textAlign: 'center', border: '1px solid var(--border-color)'}} onInput={() => form.onCustomRateInput()} />
                            <span style={{fontSize: '12px', color: 'var(--text-muted)'}} id="op_rate_target_label">EUR</span>
                        </div>
                        <button type="button" className="btn btn-secondary" id="op_rate_refresh_btn" onClick={() => form.fetchRateOnline()} style={{padding: '5px 8px', fontSize: '12px', borderRadius: '6px', flexShrink: '0'}} data-i18n="op_btn_refresh_rate">🔄 Actualiser le taux</button>
                    </div>
                </div>
                <div className="op-form-grid-2 op-m-accounts" style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px'}}>
                    <div>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
                            <label className="input-label" style={{fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px'}} data-i18n="label_from">Depuis</label>
                            <button className="btn btn-secondary" style={{padding: '1px 6px', fontSize: '12px', borderRadius: '10px', lineHeight: '1.4'}} onClick={() => { setField('op_from_account', ''); form.updateInferredType(); }} data-i18n="btn_deselect">Désélectionner</button>
                        </div>
                        <select id="op_from_account" className="inline-input" size={4} style={{width: '100%', height: '110px', borderRadius: '6px', padding: '4px', fontSize: '12px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-input)', overflowY: 'auto'}} onChange={() => form.updateInferredType()}>
                        </select>
                    </div>
                    <div>
                        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
                            <label className="input-label" style={{fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px'}} data-i18n="label_to">Vers</label>
                            <div style={{display: 'flex', alignItems: 'center', gap: '6px'}}>
                                <label id="op_cross_profile_toggle_wrapper" style={{display: 'none', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', padding: '1px 8px', borderRadius: '10px', lineHeight: '1.4', border: '1px solid var(--border-color)', background: 'var(--bg-surface)', color: 'var(--text-muted)', transition: 'all 0.2s ease', userSelect: 'none', margin: '0'}}>
                                    <input type="checkbox" id="op_cross_profile_toggle" onChange={() => form.toggleCrossProfile()} style={{display: 'none'}} />
                                    <span data-i18n="cross_profile_toggle_btn">↔ Autre profil</span>
                                </label>
                                <button className="btn btn-secondary" style={{padding: '1px 6px', fontSize: '12px', borderRadius: '10px', lineHeight: '1.4'}} onClick={() => { setField('op_to_account', ''); form.updateInferredType(); }} data-i18n="btn_deselect">Désélectionner</button>
                            </div>
                        </div>
                        <div id="op_standard_to_container">
                            <select id="op_to_account" className="inline-input" size={4} style={{width: '100%', height: '110px', borderRadius: '6px', padding: '4px', fontSize: '12px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-input)', overflowY: 'auto'}} onChange={() => form.updateInferredType()}>
                            </select>
                        </div>
                        <div id="op_cross_profile_container" style={{display: 'none', flexDirection: 'column', gap: '4px'}}>
                        </div>
                    </div>
                </div>
                <div id="op_cross_profile_warning" style={{display: 'none', fontSize: '12px', color: '#f59e0b', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)', padding: '6px 10px', borderRadius: '6px', marginTop: '6px'}} data-i18n="cross_profile_pending_warning_generic">
                    Ce virement sera en attente de validation sur le profil destinataire.
                </div>
                <div id="opScheduleMount" className="op-m-adv" style={{background: 'var(--bg-input)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}></div>
                <div id="op_rec_edit_hint" className="op-m-adv" style={{display: 'flex', alignItems: 'center', gap: '8px', margin: '-8px 0 0 0', padding: '6px 14px'}}></div>
                <div id="op_bimonthly_days_container" className="op-m-adv" style={{background: 'var(--bg-sidebar)', padding: '15px', borderRadius: '12px', marginTop: '-10px'}}></div>
                <div className="op-m-cat">
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
                        <label className="input-label" style={{fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px'}} data-i18n="label_category">Catégorie</label>
                        <div style={{display: 'flex', gap: '5px', alignItems: 'center'}}>
                            <input type="text" id="op_category_search" className="inline-input" data-i18n-placeholder="ph_search" placeholder="Rechercher..." style={{padding: '3px 8px', fontSize: '12px', borderRadius: '10px', width: '90px', border: '1px solid var(--border-color)', background: 'var(--bg-input)'}} onInput={() => form.renderCategories()} />
                            <button id="op_autocat_btn" className="btn btn-secondary" style={{padding: '2px 7px', fontSize: '12px', borderRadius: '10px'}} onClick={() => form.autoCategorizeCurrent()} data-i18n-title="tooltip_ai_autocat" title="Auto-catégorisation par IA">✨ IA</button>
                            <button className="btn btn-secondary" style={{padding: '2px 7px', fontSize: '12px', borderRadius: '10px'}} onClick={() => form.showNewCatInput()} data-i18n="btn_new_category">+ Nouvelle</button>
                        </div>
                    </div>
                    <select id="op_category" className="inline-input" size={5} style={{width: '100%', borderRadius: '6px', padding: '4px', fontSize: '12px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-input)', overflowY: 'auto'}}>
                        <option value="" data-i18n="opt_no_category">-- Sans catégorie --</option>
                    </select>
                    <input type="hidden" id="op_tx_type" defaultValue="neutral" />
                </div>
                <div id="newCatForm" style={{display: 'none', gap: '8px', background: 'var(--bg-body)', padding: '12px', borderRadius: '8px', border: '1px dashed var(--border-color)'}}>
                    <input type="text" id="new_cat_name" className="inline-input" data-i18n-placeholder="ph_category_name" placeholder="Nom de la catégorie..." style={{flex: '1', borderRadius: '6px', fontSize: '13px'}} />
                    <button className="btn btn-primary" style={{borderRadius: '6px', fontSize: '12px', padding: '6px 12px'}} onClick={() => form.createNewCategory()} data-i18n="btn_create">Créer</button>
                    <button className="btn btn-secondary" style={{borderRadius: '6px', fontSize: '12px', padding: '6px 12px'}} onClick={() => form.hideNewCatInput()} data-i18n="btn_cancel">Annuler</button>
                </div>
                <div id="op_budget_container" className="op-m-adv"></div>
                <div id="op_is_salary_container" className="op-m-adv" style={{display: 'none', background: 'var(--bg-input)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-color)', alignItems: 'center', justifyContent: 'space-between'}}>
                    <label style={{display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', margin: '0', color: 'var(--text-main)'}}>
                        <input type="checkbox" id="op_is_salary" style={{width: '16px', height: '16px', accentColor: 'var(--accent)'}} />
                        <span data-i18n="label_is_salary">Considérer comme une paye / salaire</span>
                    </label>
                </div>
                <div className="op-m-sep" style={{borderTop: '1px solid var(--border-color)', margin: '2px 0'}}></div>
                <div className="op-form-grid-2 op-m-dates" style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px'}}>
                    <div>
                        <label className="input-label" style={{display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px'}} data-i18n="label_planned_debit_date">Date prélèvement</label>
                        <input type="date" id="op_date" className="inline-input" style={{width: '100%', borderRadius: '6px', padding: '8px 10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-input)'}} />
                        <div style={{display: 'flex', gap: '4px', marginTop: '4px', width: '100%'}}>
                            <button className="btn btn-secondary" style={{flex: '1', borderRadius: '6px', padding: '2px 0', fontWeight: '600', fontSize: '12px'}} onClick={event => { form.adjustDate('op_date', -1); event.preventDefault(); }} type="button">◀</button>
                            <button className="btn btn-secondary" style={{flex: '1', borderRadius: '6px', padding: '2px 0', fontWeight: '600', fontSize: '12px'}} onClick={event => { form.adjustDate('op_date', 1); event.preventDefault(); }} type="button">▶</button>
                            <button className="btn btn-secondary" style={{flex: '1', borderRadius: '6px', padding: '2px 0', fontWeight: '600', fontSize: '12px'}} onClick={event => { setField('op_date', new Date().toISOString().split('T')[0]); event.preventDefault(); }} type="button" data-i18n-title="btn_today" title="Aujourd'hui">📅</button>
                        </div>
                        <input type="hidden" id="op_date_saisie" />
                    </div>
                    <div className="op-m-adv">
                        <label className="input-label" style={{display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px'}} data-i18n="label_reconciliation_date">Date rapprochement</label>
                        <input type="date" id="op_recon_date" className="inline-input" style={{width: '100%', borderRadius: '6px', padding: '8px 10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-input)'}} />
                        <div style={{display: 'flex', gap: '4px', marginTop: '4px', width: '100%'}}>
                            <button className="btn btn-secondary" style={{flex: '1', borderRadius: '6px', padding: '2px 0', fontWeight: '600', fontSize: '12px'}} onClick={event => { form.adjustDate('op_recon_date', -1); event.preventDefault(); }} type="button">◀</button>
                            <button className="btn btn-secondary" style={{flex: '1', borderRadius: '6px', padding: '2px 0', fontWeight: '600', fontSize: '12px'}} onClick={event => { form.adjustDate('op_recon_date', 1); event.preventDefault(); }} type="button">▶</button>
                            <button className="btn btn-secondary" style={{flex: '1', borderRadius: '6px', padding: '2px 0', fontWeight: '600', fontSize: '12px'}} onClick={event => { setField('op_recon_date', new Date().toISOString().split('T')[0]); event.preventDefault(); }} type="button" data-i18n-title="btn_today" title="Aujourd'hui">📅</button>
                            <button className="btn btn-secondary" style={{flex: '1', borderRadius: '6px', padding: '2px 0', fontWeight: '600', fontSize: '12px', color: 'var(--color-expense)'}} onClick={event => { setField('op_recon_date', ''); event.preventDefault(); }} type="button" title="Effacer la date">✕</button>
                            <button className="btn btn-secondary" style={{flex: '1', borderRadius: '6px', padding: '2px 0', fontWeight: '600', fontSize: '12px'}} onClick={event => { setField('op_recon_date', new Date().toISOString().split('T')[0]); event.preventDefault(); }} data-i18n-title="tooltip_reconcile_today" title="Rapprocher aujourd'hui">✓</button>
                        </div>
                        <div id="op_recon_discrepancy_alert" style={{display: 'none', marginTop: '6px', fontSize: '12px', color: '#d97706', background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '6px', padding: '6px 8px', lineHeight: '1.3'}}></div>
                    </div>
                </div>
                <div id="op_optional_container" className="op-form-grid-2 op-m-adv" style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px'}}>
                    <div id="op_check_slip_container" style={{display: 'none'}}>
                        <label className="input-label" style={{display: 'block', fontSize: '12px', fontWeight: '600', marginBottom: '8px', color: 'var(--text-color)'}} data-i18n="label_check_slip">Bordereau de chèque</label>
                        <input type="text" id="op_check_slip" className="inline-input" data-i18n-placeholder="ph_check_slip" placeholder="N° de bordereau" style={{width: '100%', borderRadius: '8px', padding: '10px'}} />
                    </div>
                    <div id="op_attachments_container" style={{display: 'none'}}>
                        <input type="hidden" id="op_attachments" />
                        <div id="opAttachmentsMount"></div>
                    </div>
                </div>
                <button type="button" id="op_m_adv_toggle" className="btn btn-secondary op-m-only" onClick={() => mobile.toggleAdvanced()} aria-expanded="false">
                    <span data-i18n="label_more_options">Plus d'options</span> <span className="op-m-adv-chevron">▾</span>
                </button>
                <div id="op_autopilot_learn_container" style={{display: 'none', background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.25)', borderRadius: '8px', padding: '10px 14px'}}>
                    <div id="op_autopilot_gateway_note" className="gw-note" style={{display: 'none'}}></div>
                    <label id="op_autopilot_learn_card" style={{display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', margin: '0', userSelect: 'none'}}>
                        <input type="checkbox" id="op_autopilot_learn_rule" defaultChecked style={{width: '16px', height: '16px', accentColor: 'var(--accent)', marginTop: '2px'}} />
                        <div style={{flex: '1'}}>
                            <div style={{fontSize: '12.5px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="autopilot_override_learn_rule">Mémoriser cette règle pour les futures opérations similaires</div>
                            <div style={{fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', lineHeight: '1.3'}} data-i18n="autopilot_override_learn_rule_desc">Enregistre automatiquement cette correspondance dans l'Atelier pour les prochains relevés bancaires.</div>
                        </div>
                    </label>
                </div>
                <div id="op_link_container" style={{display: 'none', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '12px'}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                        <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                            <span style={{fontSize: '14px', color: 'var(--accent)'}}>🔗</span>
                            <div>
                                <span style={{fontSize: '12.5px', fontWeight: '700', color: 'var(--text-main)'}} data-i18n="op_link_forecast_title">Lier à une opération existante</span>
                                <p style={{fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0'}} data-i18n="op_link_forecast_sub">Fusionne cette écriture avec une prévision ou facture déjà créée</p>
                            </div>
                        </div>
                        <button type="button" id="op_link_toggle_btn" className="btn btn-secondary btn-sm" onClick={() => form.toggleLinkPanel()} style={{fontSize: '12px', fontWeight: '600', padding: '4px 10px', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '5px'}}>
                            <span id="op_link_toggle_icon">🔍</span> <span id="op_link_toggle_text" data-i18n="op_btn_find_existing">Rechercher en base</span>
                        </button>
                    </div>
                    <div id="op_link_panel" style={{display: 'none', marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border-color)'}}>
                        <div style={{display: 'flex', gap: '8px', marginBottom: '8px'}}>
                            <input type="text" id="op_link_search_input" className="inline-input" placeholder="Filtrer par libellé ou montant..." style={{flex: '1', fontSize: '12px', padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-input)'}} onInput={() => form.onLinkSearchInput()} />
                            <button type="button" className="btn btn-secondary btn-sm" style={{fontSize: '12px', padding: '6px 10px', borderRadius: '6px'}} onClick={() => form.searchLinkCandidates()}>Actualiser</button>
                        </div>
                        <div id="op_link_results" style={{maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px'}}>
                        </div>
                        <div id="op_link_confirm_box" style={{display: 'none', marginTop: '10px', padding: '10px 12px', borderRadius: '8px', background: 'rgba(99, 102, 241, 0.08)', border: '1px solid var(--accent)'}}>
                            <div style={{fontSize: '12px', fontWeight: '700', color: 'var(--accent)', marginBottom: '4px'}} data-i18n="op_link_confirm_title">Confirmer la fusion et liaison</div>
                            <div id="op_link_confirm_desc" style={{fontSize: '12px', color: 'var(--text-main)', marginBottom: '8px', lineHeight: '1.4'}}></div>
                            <div style={{display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px'}}>
                                <label style={{display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-muted)', cursor: 'pointer', userSelect: 'none'}}>
                                    <input type="checkbox" id="op_link_adjust_amount" defaultChecked style={{accentColor: 'var(--accent)'}} />
                                    <span data-i18n="op_link_adjust_amount_label">Ajuster le montant de la prévision au montant bancaire</span>
                                </label>
                            </div>
                            <div style={{display: 'flex', gap: '8px', justifyContent: 'flex-end'}}>
                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => form.cancelLinkSelection()} data-i18n="btn_cancel">Annuler</button>
                                <button type="button" className="btn btn-primary btn-sm" id="op_link_confirm_btn" onClick={() => form.submitLink()} style={{background: 'var(--accent)', color: 'white', border: 'none', fontWeight: '700'}}>
                                    🔗 Confirmer la liaison
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            </div>
            <div className="op-modal-footer" style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', rowGap: '10px', padding: '10px 20px', borderTop: '1px solid var(--border-color)', background: 'var(--bg-surface)', flexShrink: '0'}}>
                <div style={{display: 'flex', flexDirection: 'column', gap: '6px', flexShrink: '0'}}>
                    <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                        <label id="keepOpenLabel" style={{display: 'flex', alignItems: 'center', gap: '7px', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap'}} title="Garder la modale ouverte après l'enregistrement pour saisie rapide">
                            <div style={{position: 'relative', width: '32px', height: '18px', flexShrink: '0'}}>
                                <input type="checkbox" id="op_keep_open" onChange={() => form.onKeepOpenToggle()} style={{opacity: '0', width: '0', height: '0', position: 'absolute'}} />
                                <span className="keep-open-slider" style={{position: 'absolute', cursor: 'pointer', top: '0', left: '0', right: '0', bottom: '0', backgroundColor: 'var(--border-color)', transition: '.3s', borderRadius: '34px'}}></span>
                                <span className="keep-open-knob" style={{position: 'absolute', height: '12px', width: '12px', left: '3px', bottom: '3px', backgroundColor: 'white', transition: '.3s', borderRadius: '50%'}}></span>
                            </div>
                            <span style={{fontSize: '12px', color: 'var(--text-muted)'}} data-i18n="form_keep_open_toggle">Garder ouvert</span>
                        </label>
                        <button id="op_clear_after_save_container" type="button" onClick={() => form.onClearAfterSaveToggle()} style={{display: 'none', height: '22px', padding: '0 9px', borderRadius: '20px', border: '1px solid var(--border-color)', background: 'transparent', fontSize: '12px', color: 'var(--text-muted)', cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s', fontWeight: '500'}} title="Vider automatiquement les champs après chaque enregistrement" data-i18n="form_clear_after_save">✕ Vider champs</button>
                    </div>
                    <button id="op_undo_last_btn" className="btn" style={{display: 'none', height: '26px', padding: '0 10px', fontSize: '12px', borderRadius: '6px', whiteSpace: 'nowrap', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.35)', background: 'rgba(245,158,11,0.06)', alignSelf: 'flex-start'}} onClick={() => form.handleUndoDeleteBtn()} data-i18n="form_undo_last">↩ Supprimer le dernier ajout</button>
                </div>
                <div style={{flex: '1'}}></div>
                <div style={{display: 'flex', gap: '8px', alignItems: 'center', flexShrink: '0'}}>
                    <button id="op_dup_btn" className="btn btn-secondary" style={{display: 'none', height: '34px', padding: '0 14px', fontSize: '13px', borderRadius: '8px', whiteSpace: 'nowrap'}} onClick={event => { form.duplicateCurrent(); event.preventDefault(); }} type="button">
                        <span style={{marginRight: '4px'}}>📋</span><span data-i18n="tooltip_duplicate">Dupliquer</span>
                    </button>
                    <button id="op_skip_btn" className="btn btn-secondary" style={{display: 'none', height: '34px', padding: '0 14px', fontSize: '13px', borderRadius: '8px', whiteSpace: 'nowrap'}} onClick={event => { form.toggleSkipState(); event.preventDefault(); }} type="button">
                        <span style={{marginRight: '4px'}}>⏭️</span><span data-i18n="form_skip_btn_label">Ignorer</span>
                    </button>
                    <button id="op_cancel_btn" className="btn btn-secondary" style={{height: '34px', padding: '0 18px', borderRadius: '8px', fontWeight: '600', fontSize: '13px', whiteSpace: 'nowrap'}} onClick={() => form.close()} data-i18n="btn_cancel">Fermer</button>
                    <button id="op_save_btn" className="btn btn-primary" style={{height: '34px', padding: '0 18px', borderRadius: '8px', fontWeight: '600', fontSize: '13px', whiteSpace: 'nowrap', boxShadow: '0 4px 14px rgba(0,112,243,0.4)'}} onClick={() => form.save()} data-i18n="btn_save_operation">Enregistrer</button>
                </div>
            </div>
        </div>
    </div>
    );
}
