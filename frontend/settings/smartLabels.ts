import {renderSourceBadge} from './SmartLabelSource';
import type {Category} from '../categories/types';
import {errorMessage} from '../banking/vault';
interface Mapping {
    id:number; raw_pattern:string; category?:string|null; clean_description?:string|null;
    is_gateway_inactive?:boolean; is_ignored?:boolean; is_manual?:boolean; is_multi_category?:boolean; match_count?:number;
}
interface Simulation extends Pick<Mapping,'is_manual'|'is_multi_category'|'category'> {
    description?:string; raw_label?:string; source:string; is_gateway?:boolean; confidence?:number; explanation?:string;
}
interface LearnedRule {clean_label?:string; raw_pattern:string; category?:string; created_at?:string; is_multi_category?:boolean}
function esc(value:string|null|undefined) {return window.escapeHtml(value ?? '');}
export const smartLabels = {
    mappings: [] as Mapping[],
    _editingMappingId: null as number | null,
    _currentEditSelectedCat: null as string | null,
    _lastSandboxResult: null as {raw:string;result:Simulation} | null,



    toggleActionType() {
        const action = document.querySelector<HTMLSelectElement>('#smart_label_action_select')?.value;
        const cleanInput = document.querySelector<HTMLInputElement>('#smart_label_clean_input');
        const catSelect = document.querySelector<HTMLSelectElement>('#smart_label_cat_select');

        if (action === 'ignore') {
            if (cleanInput) {
                cleanInput.value = '';
                cleanInput.disabled = true;
                cleanInput.style.opacity = '0.5';
                cleanInput.placeholder = window.i18n?.t('smart_label_ignored_placeholder') || 'Ignoré (Pas d\'auto-suggestion)';
            }
            if (catSelect) {
                catSelect.value = '';
                catSelect.disabled = true;
                catSelect.style.opacity = '0.5';
            }
        } else if (action === 'multi') {
            if (cleanInput) {
                cleanInput.disabled = false;
                cleanInput.style.opacity = '1';
                cleanInput.placeholder = window.i18n?.t('smart_label_clean_placeholder') || 'Nom personnalisé (ex: Carrefour, Amazon)';
            }
            if (catSelect) {
                catSelect.value = '';
                catSelect.disabled = true;
                catSelect.style.opacity = '0.5';
            }
        } else {
            if (cleanInput) {
                cleanInput.disabled = false;
                cleanInput.style.opacity = '1';
                cleanInput.placeholder = window.i18n?.t('smart_label_clean_placeholder') || 'Nom personnalisé (ex: Fulli - Péages)';
            }
            if (catSelect) {
                catSelect.disabled = false;
                catSelect.style.opacity = '1';
            }
        }
    },

    async init() {
        await this.loadCategories();
        await this.loadMappings();
    },

    async loadCategories() {
        try {
            const categories = await API.get<Category[]>('/api/categories/');

            window.app.categoriesList = categories;
            const sel = document.querySelector<HTMLSelectElement>('#smart_label_cat_select');
            if (sel) {
                const noCatText = window.i18n?.t('smart_label_no_cat') || '-- Sans catégorie --';
                const typeLabels:Record<string,string> = {
                    'expense_var': window.i18n ? window.i18n.t('cat_picker_variable') || 'Dépenses variables' : 'Dépenses variables',
                    'expense_fixed': window.i18n ? window.i18n.t('cat_picker_fixed') || 'Dépenses fixes' : 'Dépenses fixes',
                    'income': window.i18n ? window.i18n.t('cat_picker_income') || 'Recettes' : 'Recettes',
                    'transfer': window.i18n ? window.i18n.t('cat_picker_transfer') || 'Virements' : 'Virements'
                };
                const order = ['expense_var', 'expense_fixed', 'income', 'transfer'];
                const activeCats = categories.filter(c => !c.is_closed);

                let optGroupsHtml = '';
                for (const t of order) {
                    const groupCats = activeCats.filter(c => c.type === t);
                    if (groupCats.length > 0) {
                        optGroupsHtml += `<optgroup label="${typeLabels[t] || t}">` +
                            groupCats.map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('') +
                            `</optgroup>`;
                    }
                }

                sel.innerHTML = `<option value="">${noCatText}</option>` + optGroupsHtml;
            }
        } catch (e) {
            console.warn('[SmartLabels] Erreur chargement catégories:', e);
        }
    },

    async loadMappings() {
        try {
            this.mappings = await API.get<Mapping[]>('/api/smart-labels/mappings') || [];
            this.renderMappings(this.mappings);
        } catch (e) {
            console.warn('[SmartLabels] Erreur chargement des règles:', e);
            const tbody = document.getElementById('smartLabelsTableBody');
            if (tbody) {
                tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px; color: var(--text-muted);" data-i18n="smart_label_load_error">${window.i18n?.t('smart_label_load_error') || 'Erreur de chargement.'}</td></tr>`;
            }
        }
    },

    renderMappings(list: Mapping[]) {
        const tbody = document.getElementById('smartLabelsTableBody');
        const badge = document.getElementById('smartLabelsCountBadge');
        if (badge) {
            const ruleWord = this.mappings.length > 1 ? (window.i18n?.t('smart_label_rules_plural') || 'règles') : (window.i18n?.t('smart_label_rules_singular') || 'règle');
            badge.textContent = `${this.mappings.length} ${ruleWord}`;
        }
        if (!tbody) return;

        if (!list || list.length === 0) {
            const emptyMsg = window.i18n?.t('smart_label_no_rules') || 'Aucune règle de correspondance. Elles s\'ajouteront automatiquement au fil de vos validations.';
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 25px; color: var(--text-muted); font-style: italic;">${emptyMsg}</td></tr>`;
            return;
        }

        tbody.innerHTML = list.map(m => {
            if (m.is_ignored) {
                const customDesc = m.clean_description
                    ? `<span style="color: var(--text-muted); font-style: italic; font-size: 12px; text-decoration: line-through 1px rgba(239, 68, 68, 0.4);">${esc(m.clean_description)}</span> <span style="font-size: 12px; color: #ef4444; opacity: 0.8;">(${window.i18n?.t('smart_label_ignored_badge') || '🚫 Ignoré'})</span>`
                    : `<span style="color: var(--text-muted); font-style: italic; font-size: 12px;">${window.i18n?.t('smart_label_ignored_desc') || 'Ne jamais faire de suggestion automatique'}</span>`;

                return `
                    <tr style="border-bottom: 1px solid var(--border-color); background: rgba(239, 68, 68, 0.025);">
                        <td style="padding: 8px 12px; font-family: monospace; font-size: 12px; font-weight: 700; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${esc(m.raw_pattern)}">
                            ${esc(m.raw_pattern)}
                        </td>
                        <td style="padding: 8px 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                            ${customDesc}
                        </td>
                        <td style="padding: 8px 12px;">
                            <button type="button" onclick="window.ConfigSmartLabels.toggleMappingStatus(${m.id})" title="${window.i18n?.t('smart_label_toggle_to_map') || 'Cliquer pour basculer en statut Associé'}" style="cursor: pointer; border: 1px solid rgba(239, 68, 68, 0.3); background: rgba(239, 68, 68, 0.12); color: #ef4444; padding: 2px 8px; border-radius: 6px; font-weight: 600; font-size: 12px; transition: transform 0.1s, background 0.15s; display: inline-flex; align-items: center; gap: 4px;">
                                ${window.i18n?.t('smart_label_ignored_badge') || '🚫 Ignoré'}
                            </button>
                        </td>
                        <td style="padding: 8px 6px; text-align: center;">
                            <span class="badge" style="background: rgba(148, 163, 184, 0.15); color: var(--text-muted); font-weight: 700; font-size: 12px; padding: 2px 8px; border-radius: 6px;">
                                ${m.match_count || 1}
                            </span>
                        </td>
                        <td class="col-actions" style="padding: 8px 12px; text-align: right; overflow: visible;">
                            <div style="display: inline-flex; align-items: center; justify-content: flex-end; gap: 4px;">
                                <button class="btn btn-secondary" onclick="window.ConfigSmartLabels.toggleMappingStatus(${m.id})" title="${window.i18n?.t('smart_label_toggle_to_map') || 'Passer en statut Associé'}" style="padding: 2px 8px; font-size: 12px; height: 26px; color: #10b981; border-color: rgba(16, 185, 129, 0.3); background: rgba(16, 185, 129, 0.08); display: inline-flex; align-items: center; gap: 4px; border-radius: 6px; font-weight: 600; cursor: pointer;">
                                    🏷️ <span style="font-size: 12px;">${window.i18n?.t('smart_label_btn_map') || 'Associer'}</span>
                                </button>
                                <button class="btn btn-secondary" onclick="window.ConfigSmartLabels.deleteMapping(${m.id})" title="${window.i18n?.t('btn_delete') || 'Supprimer'}" style="padding: 2px 6px; font-size: 12px; height: 26px; color: var(--text-muted); border-radius: 6px; cursor: pointer;">
                                    ✕<span class="sl-act-label">${window.i18n?.t('btn_delete') || 'Supprimer'}</span>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }

            if (m.is_gateway_inactive) return this._gatewayInactiveRow(m);

            const originBadge = m.is_manual
                ? `<button type="button" class="badge" onclick="window.ConfigSmartLabels.toggleManual(${m.id})" title="${window.i18n?.t('smart_label_btn_demote_tip') || 'Règle sanctuarisée (cliquer pour repasser en auto)'}" style="cursor: pointer; border: 1px solid rgba(16, 185, 129, 0.4); background: rgba(16, 185, 129, 0.15); color: #10b981; font-weight: 700; font-size: 12px; padding: 2px 7px; border-radius: 4px; display: inline-flex; align-items: center; gap: 2px; transition: transform 0.1s ease;">${window.i18n?.t('smart_label_badge_manual') || '🛡️ Manuelle'}</button>`
                : `<button type="button" class="badge" onclick="window.ConfigSmartLabels.toggleManual(${m.id})" title="${window.i18n?.t('smart_label_btn_promote_tip') || 'Règle auto-apprise (cliquer pour sanctuariser en manuelle)'}" style="cursor: pointer; border: 1px solid rgba(99, 102, 241, 0.35); background: rgba(99, 102, 241, 0.12); color: var(--accent); font-weight: 600; font-size: 12px; padding: 2px 7px; border-radius: 4px; display: inline-flex; align-items: center; gap: 2px; transition: transform 0.1s ease;">${window.i18n?.t('smart_label_badge_auto') || '🤖 Auto'}</button>`;

            let catDisplay = '';
            if (m.is_multi_category) {
                catDisplay = `<button type="button" class="badge" onclick="window.ConfigSmartLabels.openEditModal(${m.id})" style="cursor: pointer; border: 1px solid rgba(245, 158, 11, 0.4); background: rgba(245, 158, 11, 0.15); color: #f59e0b; padding: 2px 8px; border-radius: 6px; font-weight: 600; font-size: 12px; display: inline-flex; align-items: center; gap: 4px; transition: transform 0.1s ease;" title="${window.i18n?.t('smart_label_multi_click_tip') || 'Marchand multi-catégories (cliquer pour modifier ou assigner une catégorie)'}">${window.i18n?.t('smart_label_badge_multi') || '🔀 Multi'}</span></button> ${originBadge}`;
            } else if (m.category) {
                catDisplay = `<button type="button" class="badge" onclick="window.ConfigSmartLabels.openEditModal(${m.id})" style="cursor: pointer; border: 1px solid rgba(99, 102, 241, 0.3); background: rgba(99, 102, 241, 0.12); color: var(--accent); padding: 2px 8px; border-radius: 6px; font-weight: 600; font-size: 12px; display: inline-flex; align-items: center; gap: 4px; transition: transform 0.1s ease;" title="${window.i18n?.t('smart_label_cat_click_tip') || 'Cliquer pour modifier la catégorie ou le nom'}">🏷️ ${esc(m.category)}</button> ${originBadge}`;
            } else {
                catDisplay = `<button type="button" class="badge" onclick="window.ConfigSmartLabels.openEditModal(${m.id})" style="cursor: pointer; border: 1px dashed var(--border-color); background: transparent; color: var(--text-muted); padding: 2px 8px; border-radius: 6px; font-style: italic; font-size: 12px;" title="${window.i18n?.t('smart_label_cat_click_tip') || 'Cliquer pour assigner une catégorie'}">—</button> ${originBadge}`;
            }

            const promoteBtn = (!m.is_ignored)
                ? `<button class="btn btn-secondary" onclick="window.ConfigSmartLabels.toggleManual(${m.id})" title="${m.is_manual ? (window.i18n?.t('smart_label_btn_demote_tip') || 'Règle sanctuarisée (cliquer pour repasser en auto)') : (window.i18n?.t('smart_label_btn_promote_tip') || 'Sanctuariser cette règle')}" style="padding: 2px 6px; font-size: 12px; height: 26px; color: ${m.is_manual ? '#10b981' : 'var(--text-muted)'}; border-color: ${m.is_manual ? 'rgba(16, 185, 129, 0.4)' : 'var(--border-color)'}; background: ${m.is_manual ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255, 255, 255, 0.04)'}; display: inline-flex; align-items: center; border-radius: 6px; font-weight: 700; cursor: pointer;">
                    🛡️<span class="sl-act-label">${m.is_manual ? (window.i18n?.t('smart_label_act_protected') || 'Protégée') : (window.i18n?.t('smart_label_act_protect') || 'Protéger')}</span>
                </button>`
                : '';

            const toggleMultiBtn = (!m.is_ignored)
                ? `<button class="btn btn-secondary" onclick="window.ConfigSmartLabels.toggleMultiMapping(${m.id})" title="${m.is_multi_category ? (window.i18n?.t('smart_label_btn_unmulti_tip') || 'Mode multi-catégories actif (cliquer pour rétablir une catégorie)') : (window.i18n?.t('smart_label_btn_multi_tip') || 'Bascule Multi-catégories')}" style="padding: 2px 6px; font-size: 12px; height: 26px; color: ${m.is_multi_category ? '#f59e0b' : 'var(--text-muted)'}; border-color: ${m.is_multi_category ? 'rgba(245, 158, 11, 0.4)' : 'var(--border-color)'}; background: ${m.is_multi_category ? 'rgba(245, 158, 11, 0.15)' : 'rgba(255, 255, 255, 0.04)'}; display: inline-flex; align-items: center; border-radius: 6px; font-weight: 700; cursor: pointer;">
                    🔀<span class="sl-act-label">${window.i18n?.t('smart_label_act_multi') || 'Multi-catégories'}</span>
                </button>`
                : '';

            const editBtn = (!m.is_ignored)
                ? `<button class="btn btn-secondary" onclick="window.ConfigSmartLabels.openEditModal(${m.id})" title="${window.i18n?.t('smart_label_btn_edit_tip') || 'Modifier cette règle'}" style="padding: 2px 6px; font-size: 12px; height: 26px; color: var(--accent); border-color: rgba(99, 102, 241, 0.3); background: rgba(99, 102, 241, 0.08); display: inline-flex; align-items: center; border-radius: 6px; font-weight: 600; cursor: pointer;">
                    ✏️<span class="sl-act-label">${window.i18n?.t('smart_label_act_edit') || 'Modifier'}</span>
                </button>`
                : '';

            return `
                <tr style="border-bottom: 1px solid var(--border-color);">
                    <td style="padding: 8px 12px; font-family: monospace; font-size: 12px; font-weight: 700; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${esc(m.raw_pattern)}">
                        ${esc(m.raw_pattern)}
                    </td>
                    <td style="padding: 8px 12px; font-weight: 600; color: var(--text-main); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer;" title="Double-cliquer pour modifier" ondblclick="window.ConfigSmartLabels.openEditModal(${m.id})">
                        ${esc(m.clean_description)}
                    </td>
                    <td style="padding: 8px 12px;">
                        ${catDisplay}
                    </td>
                    <td style="padding: 8px 6px; text-align: center;">
                        <span class="badge" style="background: rgba(16, 185, 129, 0.12); color: #10b981; font-weight: 700; font-size: 12px; padding: 2px 8px; border-radius: 6px;">
                            ${m.match_count || 1}
                        </span>
                    </td>
                    <td class="col-actions" style="padding: 8px 12px; text-align: right; overflow: visible;">
                        <div style="display: inline-flex; align-items: center; justify-content: flex-end; gap: 4px;">
                            ${promoteBtn}
                            ${toggleMultiBtn}
                            ${editBtn}
                            <button class="btn btn-secondary" onclick="window.ConfigSmartLabels.toggleMappingStatus(${m.id})" title="${window.i18n?.t('smart_label_toggle_to_ignore') || 'Passer en statut Ignoré'}" style="padding: 2px 6px; font-size: 12px; height: 26px; color: #ef4444; border-color: rgba(239, 68, 68, 0.3); background: rgba(239, 68, 68, 0.08); display: inline-flex; align-items: center; border-radius: 6px; font-weight: 600; cursor: pointer;">
                                🚫<span class="sl-act-label">${window.i18n?.t('smart_label_act_ignore') || 'Ignorer'}</span>
                            </button>
                            <button class="btn btn-secondary" onclick="window.ConfigSmartLabels.deleteMapping(${m.id})" title="${window.i18n?.t('btn_delete') || 'Supprimer'}" style="padding: 2px 6px; font-size: 12px; height: 26px; color: var(--text-muted); border-radius: 6px; cursor: pointer;">
                                ✕<span class="sl-act-label">${window.i18n?.t('btn_delete') || 'Supprimer'}</span>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    },

    // Règle de nommage sur un libellé PayPal & co : gardée dans la liste, mais plus appliquée
    _gatewayInactiveRow(m: Mapping) {
        const t = (k:string, f:string) => window.i18n?.t(k) || f;
        const tip = t('smart_label_gateway_inactive_tip', "Libellé d'un intermédiaire de paiement (PayPal, SumUp…) : cette règle n'est plus appliquée. Ces paiements sont nommés d'après les paiements déjà nommés du même montant, vers le même jour du mois.");
        return `
            <tr class="sl-row-inactive" title="${esc(tip)}">
                <td class="sl-inactive-pattern" title="${esc(m.raw_pattern)}">${esc(m.raw_pattern)}</td>
                <td class="sl-inactive-name"><span class="sl-inactive-old">${esc(m.clean_description)}</span>
                    <span class="sl-inactive-why">${esc(t('smart_label_gateway_inactive_why', 'Plus appliquée : ce libellé ne dit pas qui a été payé.'))}</span></td>
                <td><span class="sl-inactive-badge">${window.Icon ? window.Icon('pause-circle', 13) : ''}${esc(t('smart_label_gateway_inactive_badge', 'Inactive'))}</span></td>
                <td style="padding: 8px 6px; text-align: center;"><span class="badge sl-inactive-count">${m.match_count || 1}</span></td>
                <td class="col-actions" style="padding: 8px 12px; text-align: right; overflow: visible;">
                    <div style="display: inline-flex; align-items: center; justify-content: flex-end; gap: 4px;">
                        <button class="btn btn-secondary sl-inactive-btn" onclick="window.ConfigSmartLabels.toggleMappingStatus(${m.id})" title="${esc(t('smart_label_act_to_exclusion_tip', 'Ne jamais proposer de nom pour ce libellé'))}">
                            🚫<span class="sl-act-label">${esc(t('smart_label_act_to_exclusion', 'Transformer en exclusion'))}</span>
                        </button>
                        <button class="btn btn-secondary sl-inactive-btn" onclick="window.ConfigSmartLabels.deleteMapping(${m.id})" title="${esc(t('btn_delete', 'Supprimer'))}">
                            ✕<span class="sl-act-label">${esc(t('btn_delete', 'Supprimer'))}</span>
                        </button>
                    </div>
                </td>
            </tr>`;
    },

    filterMappings() {
        const query = (document.querySelector<HTMLInputElement>('#smartLabelSearchInput')?.value || '').trim();
        if (!query) {
            this.renderMappings(this.mappings);
            return;
        }

        const filtered = this.mappings.filter(m => {
            const statusLabel = m.is_ignored ? 'Ignoré' : (m.is_multi_category ? 'Multi' : (m.is_manual ? 'Manuelle' : 'Auto'));
            const fields = [
                m.raw_pattern,
                m.clean_description,
                m.category,
                statusLabel
            ];
            return window.permissiveMatch(fields, query);
        });
        this.renderMappings(filtered);
    },

    async toggleMappingStatus(id: number) {
        const m = this.mappings.find(x => x.id === id);
        if (!m) return;

        try {
            if (m.is_ignored) {
                // Passer d'Ignoré -> Associé
                let cleanDesc = m.clean_description;
                if (!cleanDesc || cleanDesc.trim() === '') {
                    const defaultName = m.raw_pattern ? m.raw_pattern.charAt(0).toUpperCase() + m.raw_pattern.slice(1).toLowerCase() : '';
                    const promptTitle = window.i18n?.t('smart_label_prompt_clean_name') || 'Nom personnalisé pour ce motif :';
                    const inputName = typeof showInlinePrompt === 'function'
                        ? await showInlinePrompt(promptTitle, defaultName)
                        : prompt(promptTitle, defaultName);

                    if (inputName === null || inputName === undefined) {
                        return; // Annulation utilisateur
                    }
                    cleanDesc = inputName.trim() || defaultName;
                }

                await API.post(`/api/smart-labels/mappings/${id}/toggle`, {
                    clean_description: cleanDesc,
                    category: m.category || null
                });

                if (typeof showToast === 'function') {
                    showToast(window.i18n?.t('smart_label_status_mapped_toast') || 'Règle de correspondance réactivée', 'success', 4000, {
                        action: {
                            text: '↩️ Annuler',
                            callback: () => this.toggleMappingStatus(id)
                        }
                    });
                }
            } else {
                // Passer d'Associé -> Ignoré
                await API.post(`/api/smart-labels/mappings/${id}/toggle`, {});

                if (typeof showToast === 'function') {
                    showToast(window.i18n?.t('smart_label_status_ignored_toast') || 'Motif exclu des suggestions automatiques', 'info', 4000, {
                        action: {
                            text: '↩️ Annuler',
                            callback: () => this.toggleMappingStatus(id)
                        }
                    });
                }
            }

            await this.loadMappings();
            const searchInput = document.querySelector<HTMLInputElement>('#smartLabelSearchInput');
            if (searchInput && searchInput.value.trim()) {
                this.filterMappings();
            }
        } catch (e) {
            console.error('[SmartLabels] Erreur lors de la bascule de statut:', e);
            if (typeof showInlineMessage === 'function') {
                showInlineMessage('Erreur', errorMessage(e) || 'Impossible de modifier le statut de la règle');
            }
        }
    },

    async addMapping() {
        const action = document.querySelector<HTMLSelectElement>('#smart_label_action_select')?.value || 'map';
        const rawInput = document.querySelector<HTMLInputElement>('#smart_label_raw_input');
        const cleanInput = document.querySelector<HTMLInputElement>('#smart_label_clean_input');
        const catSelect = document.querySelector<HTMLSelectElement>('#smart_label_cat_select');

        const raw = rawInput?.value?.trim();
        const clean = cleanInput?.value?.trim();
        const cat = catSelect?.value?.trim() || null;
        const isIgnored = action === 'ignore';
        const isMulti = action === 'multi';

        if (!raw) {
            if (typeof showInlineMessage === 'function') {
                showInlineMessage(window.i18n?.t('title_info') || 'Information', 'Veuillez saisir un motif bancaire.');
            }
            return;
        }

        try {
            const res = await API.post<{id:number;ok?:boolean}>('/api/smart-labels/mappings', {
                raw_pattern: raw,
                clean_description: clean,
                category: cat,
                is_ignored: isIgnored,
                is_manual: true,
                is_multi_category: isMulti
            });

            if (res && res.ok) {
                if (rawInput) rawInput.value = '';
                if (cleanInput) cleanInput.value = '';
                if (catSelect) catSelect.value = '';
                await this.loadMappings();

                if (typeof showToast === 'function') {
                    showToast(window.i18n?.t('toast_config_saved') || 'Règle enregistrée avec succès', 'success', 4000, {
                        action: {
                            text: '↩️ Annuler',
                            callback: async () => {
                                if (res.id) {
                                    await API.delete(`/api/smart-labels/mappings/${res.id}`);
                                    await this.loadMappings();
                                    showToast('Création de la règle annulée', 'info');
                                }
                            }
                        }
                    });
                }
            }
        } catch (e) {
            console.error('[SmartLabels] Erreur ajout règle:', e);
            if (typeof showInlineMessage === 'function') {
                showInlineMessage('Erreur', errorMessage(e) || 'Impossible d\'enregistrer la règle');
            }
        }
    },

    async toggleManual(id: number) {
        const m = this.mappings.find(x => x.id === id);
        if (!m) return;
        const wasManual = !!m.is_manual;

        try {
            const res = await API.post(`/api/smart-labels/mappings/${id}/toggle-manual`, {});
            await this.loadMappings();

            const toastMsg = wasManual
                ? (window.i18n?.t('smart_label_toast_demoted') || 'Règle rétablie en auto-apprentissage 🤖')
                : (window.i18n?.t('smart_label_toast_promoted') || 'Règle sanctuarisée en manuelle 🛡️');

            if (typeof showToast === 'function') {
                showToast(toastMsg, wasManual ? 'info' : 'success', 4000, {
                    action: {
                        text: '↩️ Annuler',
                        callback: () => this.toggleManual(id)
                    }
                });
            }
        } catch (e) {
            console.error('[SmartLabels] Erreur toggle manual:', e);
            if (typeof showToast === 'function') showToast('Erreur: ' + (errorMessage(e)), 'error');
        }
    },

    async promoteMapping(id: number) {
        return this.toggleManual(id);
    },

    async toggleMultiMapping(id: number) {
        const m = this.mappings.find(x => x.id === id);
        if (!m) return;
        const wasMulti = !!m.is_multi_category;

        try {
            const res = await API.post<Mapping>(`/api/smart-labels/mappings/${id}/toggle-multi`, {});
            await this.loadMappings();

            const toastMsg = wasMulti
                ? (res.category
                    ? `Mode multi-catégories désactivé (Catégorie : ${res.category})`
                    : (window.i18n?.t('smart_label_toast_multi_off') || 'Mode multi-catégories désactivé'))
                : (window.i18n?.t('smart_label_toast_multi_on') || 'Mode multi-catégories activé 🔀');

            if (typeof showToast === 'function') {
                showToast(toastMsg, 'info', 4000, {
                    action: {
                        text: '↩️ Annuler',
                        callback: () => this.toggleMultiMapping(id)
                    }
                });
            }
        } catch (e) {
            console.error('[SmartLabels] Erreur toggle multi:', e);
            if (typeof showToast === 'function') showToast('Erreur: ' + (errorMessage(e)), 'error');
        }
    },

    openEditModal(id: number) {
        const m = this.mappings.find(x => x.id === id);
        if (!m) return;
        this._editingMappingId = id;
        this._currentEditSelectedCat = m.category || '';

        const modal = document.getElementById('smartLabelEditModal');
        const rawEl = document.querySelector<HTMLInputElement>('#smartLabelEditRaw');
        const cleanEl = document.querySelector<HTMLInputElement>('#smartLabelEditClean');
        const isMultiEl = document.querySelector<HTMLInputElement>('#smartLabelEditIsMulti');
        const catWrapEl = document.getElementById('smartLabelEditCatWrap');
        const searchInput = document.querySelector<HTMLInputElement>('#smartLabelEditCatSearch');
        const isManualEl = document.querySelector<HTMLInputElement>('#smartLabelEditIsManual');

        if (!modal) return;

        if (rawEl) rawEl.textContent = m.raw_pattern || '';
        if (cleanEl) cleanEl.value = m.clean_description || '';
        if (isMultiEl) isMultiEl.checked = !!m.is_multi_category;
        if (isManualEl) isManualEl.checked = !!m.is_manual;

        if (searchInput) searchInput.value = '';
        this.filterEditCategories('');

        if (catWrapEl) {
            catWrapEl.style.display = m.is_multi_category ? 'none' : 'block';
        }

        modal.style.display = 'flex';
        setTimeout(() => { if (cleanEl) cleanEl.focus(); }, 100);
    },

    filterEditCategories(query: string) {
        const catSelect = document.querySelector<HTMLSelectElement>('#smartLabelEditCat');
        const clearBtn = document.getElementById('smartLabelEditCatSearchClear');
        const badgeEl = document.getElementById('smartLabelEditCatBadge');
        if (!catSelect) return;

        const q = (query || '').trim();
        if (clearBtn) {
            clearBtn.style.display = q ? 'block' : 'none';
        }

        const categories = (window.app?.categoriesList || []).filter(c => !c.is_closed);

        let matched = categories;
        if (q) {
            matched = categories.filter(c => window.permissiveMatch ? window.permissiveMatch(c.name, q) : c.name.toLowerCase().includes(q.toLowerCase()));
        }

        if (badgeEl) {
            if (q) {
                const countTpl = window.i18n?.t('smart_label_edit_cat_matches') || '{count} catégorie(s)';
                badgeEl.textContent = countTpl.replace('{count}', String(matched.length));
                badgeEl.style.color = matched.length === 0 ? 'var(--danger-color, #ef4444)' : 'var(--text-muted)';
            } else {
                badgeEl.textContent = `${categories.length} catégories`;
                badgeEl.style.color = 'var(--text-muted)';
            }
        }

        const selectedVal = this._currentEditSelectedCat;
        const noCatText = window.i18n?.t('smart_label_no_cat') || '-- Sans catégorie --';

        let html = '';
        const matchPermissive = window.permissiveMatch || ((hay:string, needle:string) => (hay || '').toLowerCase().includes((needle || '').toLowerCase()));
        if (!q || matchPermissive(noCatText, q) || matchPermissive('sans categorie', q)) {
            html += `<option value="" ${!selectedVal ? 'selected' : ''}>${noCatText}</option>`;
        }

        matched.forEach(c => {
            const isSel = (c.name === selectedVal);
            html += `<option value="${window.escapeHtml(c.name)}" ${isSel ? 'selected' : ''}>🏷️ ${window.escapeHtml(c.name)}</option>`;
        });

        if (matched.length === 0 && !html) {
            const noMatchText = window.i18n?.t('smart_label_edit_cat_no_match') || 'Aucune catégorie trouvée';
            html = `<option value="" disabled style="color: var(--text-muted); font-style: italic;">⚠️ ${noMatchText}</option>`;
        }

        catSelect.innerHTML = html;

        // Si l'utilisateur tape une recherche et qu'un seul résultat ressort, on le pré-sélectionne
        if (q && matched.length === 1) {
            this._currentEditSelectedCat = matched[0].name;
            catSelect.value = matched[0].name;
        } else if (matched.some(c => c.name === selectedVal)) {
            catSelect.value = selectedVal ?? '';
        } else if (!selectedVal) {
            catSelect.value = '';
        }

        this.updateSelectedCatLabel();
    },

    clearEditCatSearch() {
        const searchInput = document.querySelector<HTMLInputElement>('#smartLabelEditCatSearch');
        if (searchInput) {
            searchInput.value = '';
            searchInput.focus();
        }
        this.filterEditCategories('');
    },

    selectNoCategory() {
        this._currentEditSelectedCat = '';
        const catSelect = document.querySelector<HTMLSelectElement>('#smartLabelEditCat');
        if (catSelect) catSelect.value = '';
        this.updateSelectedCatLabel();
    },

    onCatSelectChange(val: string) {
        this._currentEditSelectedCat = val || '';
        this.updateSelectedCatLabel();
    },

    onCatSearchKeydown(e: KeyboardEvent) {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            const catSelect = document.querySelector<HTMLSelectElement>('#smartLabelEditCat');
            if (catSelect) catSelect.focus();
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const catSelect = document.querySelector<HTMLSelectElement>('#smartLabelEditCat');
            if (catSelect && catSelect.options.length > 0) {
                const firstValid = Array.from(catSelect.options).find(opt => !opt.disabled);
                if (firstValid && !this._currentEditSelectedCat) {
                    this._currentEditSelectedCat = firstValid.value;
                    catSelect.value = firstValid.value;
                    this.updateSelectedCatLabel();
                }
            }
            this.saveEditModal();
        } else if (e.key === 'Escape') {
            e.stopPropagation();
            if (e.target instanceof HTMLInputElement && e.target.value) {
                this.clearEditCatSearch();
            } else {
                this.closeEditModal();
            }
        }
    },

    updateSelectedCatLabel() {
        const currentEl = document.getElementById('smartLabelEditCatCurrent');
        if (!currentEl) return;
        const prefix = window.i18n?.t('smart_label_edit_cat_selection') || 'Sélection :';
        if (this._currentEditSelectedCat) {
            currentEl.innerHTML = `<span style="color: var(--text-muted);">${prefix}</span> <span style="font-weight: 700; color: var(--primary-color, #3b82f6); background: rgba(59, 130, 246, 0.12); padding: 2px 6px; border-radius: 4px;">🏷️ ${this._currentEditSelectedCat}</span>`;
        } else {
            const noneText = window.i18n?.t('smart_label_no_cat') || '-- Sans catégorie --';
            currentEl.innerHTML = `<span style="color: var(--text-muted);">${prefix}</span> <span style="color: var(--text-muted); font-style: italic;">${noneText}</span>`;
        }
    },

    onEditMultiToggle(isChecked:boolean) {
        const catWrapEl = document.getElementById('smartLabelEditCatWrap');
        if (catWrapEl) {
            catWrapEl.style.display = isChecked ? 'none' : 'block';
        }
    },

    closeEditModal() {
        const modal = document.getElementById('smartLabelEditModal');
        if (modal) modal.style.display = 'none';
        this._editingMappingId = null;
        this._currentEditSelectedCat = null;
    },

    async saveEditModal() {
        const id = this._editingMappingId;
        if (!id) return;
        const m = this.mappings.find(x => x.id === id);
        if (!m) return;

        const cleanDesc = document.querySelector<HTMLInputElement>('#smartLabelEditClean')?.value?.trim() || null;
        const isMulti = !!document.querySelector<HTMLInputElement>('#smartLabelEditIsMulti')?.checked;
        const catSelect = document.querySelector<HTMLSelectElement>('#smartLabelEditCat');
        const category = isMulti ? null : (this._currentEditSelectedCat || catSelect?.value?.trim() || null);
        const isManual = !!document.querySelector<HTMLInputElement>('#smartLabelEditIsManual')?.checked;

        const prevSnapshot = {
            clean_description: m.clean_description,
            category: m.category,
            is_multi_category: m.is_multi_category,
            is_manual: m.is_manual
        };

        try {
            await API.put(`/api/smart-labels/mappings/${id}`, {
                clean_description: cleanDesc,
                category: category,
                is_multi_category: isMulti,
                is_manual: isManual
            });

            this.closeEditModal();
            await this.loadMappings();

            if (typeof showToast === 'function') {
                showToast(window.i18n?.t('toast_config_saved') || 'Règle mise à jour avec succès', 'success', 4000, {
                    action: {
                        text: '↩️ Annuler',
                        callback: async () => {
                            try {
                                await API.put(`/api/smart-labels/mappings/${id}`, prevSnapshot);
                                await this.loadMappings();
                                showToast('Modification annulée', 'info');
                            } catch (_) {}
                        }
                    }
                });
            }
        } catch (e) {
            console.error('[SmartLabels] Erreur sauvegarde édition règle:', e);
            if (typeof showToast === 'function') showToast('Erreur: ' + (errorMessage(e)), 'error');
        }
    },

    async deleteMapping(id: number) {
        const m = this.mappings.find(x => x.id === id);
        const confirmMsg = window.i18n?.t('smart_label_delete_confirm') || 'Supprimer cette règle de correspondance ?';
        const ok = await showInlineConfirm('Suppression', confirmMsg);
        if (!ok) return;

        const prevSnapshot = m ? {
            raw_pattern: m.raw_pattern,
            clean_description: m.clean_description,
            category: m.category,
            is_ignored: m.is_ignored,
            is_manual: m.is_manual,
            is_multi_category: m.is_multi_category
        } : null;

        try {
            await API.delete(`/api/smart-labels/mappings/${id}`);
            await this.loadMappings();

            if (typeof showToast === 'function') {
                showToast('Règle supprimée', 'info', 4000, {
                    action: prevSnapshot ? {
                        text: '↩️ Annuler',
                        callback: async () => {
                            try {
                                await API.post<{id:number;ok?:boolean}>('/api/smart-labels/mappings', prevSnapshot);
                                await this.loadMappings();
                                showToast('Suppression annulée : règle restaurée', 'success');
                            } catch (_) {}
                        }
                    } : null
                });
            }
        } catch (e) {
            console.error('[SmartLabels] Erreur suppression règle:', e);
            if (typeof showInlineMessage === 'function') {
                showInlineMessage('Erreur', errorMessage(e) || 'Impossible de supprimer la règle');
            }
        }
    },

    // ── BANC D'ESSAI & SIMULATION IA ─────────────────────────────────

    async runSandboxTest() {
        const inputEl = document.querySelector<HTMLInputElement>('#sandboxRawInput');
        const btn = document.querySelector<HTMLButtonElement>('#btnRunSandboxTest');
        const card = document.getElementById('sandboxResultCard');
        if (!inputEl || !btn) return;

        const raw = inputEl.value.trim();
        if (!raw) {
            inputEl.focus();
            return;
        }

        // 1. Masquer immédiatement le précédent résultat pour une UX réactive et nette
        if (card) {
            card.style.display = 'none';
        }
        this._lastSandboxResult = null;

        // 2. État visuel de chargement avec largeur stable (évite tout saut ou clignotement)
        const origHtml = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span> <span>' + (window.i18n?.t('smart_label_sandbox_testing') || 'Simulation en cours...') + '</span>';

        const startTime = Date.now();

        try {
            const res = await API.post<Simulation>('/api/smart-labels/simulate', {
                raw_label: raw,
                use_ai_fallback: true
            });

            // Plancher de 250ms pour que l'utilisateur perçoive nettement la transition même si la réponse SQLite est quasi-instantanée
            const elapsed = Date.now() - startTime;
            if (elapsed < 250) {
                await new Promise(r => setTimeout(r, 250 - elapsed));
            }

            if (res) {
                this._lastSandboxResult = { raw: raw, result: res };

                const rawEl = document.getElementById('sandboxResRaw');
                const nameEl = document.getElementById('sandboxResName');
                const catEl = document.getElementById('sandboxResCat');
                const sourceEl = document.getElementById('sandboxResSource');
                const explEl = document.getElementById('sandboxResExplanation');

                if (rawEl) rawEl.textContent = res.raw_label || raw;
                if (nameEl) nameEl.textContent = res.description || raw;
                if (catEl) {
                    if (res.is_multi_category) {
                        catEl.innerHTML = '<span class="badge" style="background: rgba(168, 85, 247, 0.15); color: #a855f7; font-weight: 700;">🔀 Multi-catégories</span>';
                    } else if (res.category) {
                        catEl.innerHTML = `<span class="badge" style="background: rgba(16, 185, 129, 0.15); color: #10b981; font-weight: 700;">🏷️ ${esc(res.category)}</span>`;
                    } else {
                        catEl.innerHTML = '<span style="color: var(--text-muted); font-style: italic;">-- Non catégorisé --</span>';
                    }
                }

                if (sourceEl) renderSourceBadge(sourceEl, res, window.i18n?.t('smart_label_sandbox_gateway') || 'Intermédiaire de paiement');

                if (explEl) {
                    explEl.textContent = res.is_gateway
                        ? (window.i18n?.t('smart_label_sandbox_gateway_expl') || "Ce libellé ne dit pas qui a été payé : aucune règle ne s'applique. À l'import, le paiement prend le nom et la catégorie d'un paiement déjà nommé du même montant, vers le même jour du mois ; sinon il reste à nommer.")
                        : (res.explanation || '');
                }

                if (card) {
                    card.style.display = 'block';
                    card.style.animation = 'configFadeIn 0.25s ease-out';
                }
            }
        } catch (e) {
            console.error('[SmartLabels] Erreur test banc d\'essai:', e);
            if (typeof showToast === 'function') {
                showToast('Erreur test simulation : ' + (errorMessage(e)), 'error');
            }
        } finally {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    },

    closeSandboxResult() {
        const card = document.getElementById('sandboxResultCard');
        if (card) card.style.display = 'none';
        this._lastSandboxResult = null;
    },

    async saveSandboxAsRule() {
        if (!this._lastSandboxResult) return;
        const { raw, result } = this._lastSandboxResult;

        try {
            const payload = {
                raw_pattern: raw,
                clean_description: result.description || null,
                category: result.is_multi_category ? null : (result.category || null),
                is_manual: true,
                is_multi_category: !!result.is_multi_category,
                is_ignored: result.source === 'ignored'
            };

            await API.post<{id:number;ok?:boolean}>('/api/smart-labels/mappings', payload);
            await this.loadMappings();

            const toastMsg = window.i18n?.t('smart_label_sandbox_saved_toast') || 'Règle mémorisée avec succès !';
            if (typeof showToast === 'function') {
                showToast(toastMsg, 'success');
            }
            this.closeSandboxResult();
        } catch (e) {
            console.error('[SmartLabels] Erreur sauvegarde règle sandbox:', e);
            if (typeof showToast === 'function') {
                showToast('Erreur enregistrement règle : ' + (errorMessage(e)), 'error');
            }
        }
    },

    async openAutomationsModal() {
        const existing = document.getElementById('smartLabelsAutomationsModal');
        if (existing) existing.remove();

        let cfg: Record<string,unknown> = {};
        try {
            cfg = await API.get<Record<string,unknown>>('/api/config/');
        } catch (err) {
            console.error('[SmartLabels] Erreur chargement config automatismes:', err);
            cfg = window.app?.config || {};
        }

        const isAutopilotActive = (cfg.auto_pilot_enabled ?? 'false') === 'true';
        const isCreateCats = (cfg.auto_create_missing_categories ?? 'false') === 'true';
        const isChameleon = (cfg.auto_assign_chameleon_fallback ?? 'false') === 'true';
        const isAiEnabled = (cfg.enable_ai === 'true' || cfg.enable_ai === true);

        const isCreateCatsAp = isAutopilotActive && isCreateCats;
        const isChameleonAp = isAutopilotActive && isChameleon;

        const apBadgeHtml = `
            <span class="badge" title="${window.i18n?.t('autopilot_badge_driven_hint') || 'Cet automatisme est actuellement actif sous le contrôle de l\'Auto-Pilote.'}" style="font-size: 12px; font-weight: 700; padding: 2px 7px; border-radius: 4px; background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3); display: inline-flex; align-items: center; gap: 4px;">
                🤖 ${window.i18n?.t('autopilot_badge_driven') || 'Auto-Pilote'}
            </span>
        `;

        const modal = document.createElement('div');
        modal.id = 'smartLabelsAutomationsModal';
        modal.className = 'modal-overlay';
        modal.style.cssText = 'position: fixed; inset: 0; z-index: 10000; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; overflow-y: auto; padding: clamp(12px, 3vh, 24px) clamp(8px, 2vw, 16px); box-sizing: border-box;';

        modal.onclick = (e) => {
            if (e.target === modal) modal.remove();
        };

        const escHandler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                modal.remove();
                document.removeEventListener('keydown', escHandler);
            }
        };
        document.addEventListener('keydown', escHandler);

        const title = window.i18n?.t('smart_label_automations_title') || 'Automatismes de Catégorisation & Apprentissage';
        const desc = window.i18n?.t('smart_label_automations_desc') || 'Configurez l\'auto-apprentissage des commerçants et la création autonome des catégories manquantes.';

        modal.innerHTML = `
            <div class="modal smart-labels-automations-modal" style="width: 96%; max-width: 640px; min-width: 0; max-height: min(90vh, 90dvh); display: flex; flex-direction: column; background: var(--bg-surface); color: var(--text-main); border: 1px solid var(--border-color); border-radius: 14px; box-shadow: var(--shadow-md); padding: 0; overflow: hidden; animation: modalFadeIn 0.3s ease;">

                <!-- Pinned Header -->
                <div class="automations-modal-header">
                    <div style="display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0;">
                        <div class="modal-header-icon-badge">
                            ⚙️
                        </div>
                        <div class="modal-header-info">
                            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                <h3 class="modal-header-title">${title}</h3>
                                ${isAutopilotActive ? apBadgeHtml : ''}
                            </div>
                            <div class="modal-header-desc">${desc}</div>
                        </div>
                    </div>
                    <button type="button" class="modal-close-btn" onclick="document.getElementById('smartLabelsAutomationsModal')?.remove()" aria-label="${window.i18n?.t('btn_close') || 'Fermer'}" title="${window.i18n?.t('btn_close') || 'Fermer'}">✕</button>
                </div>

                <!-- Form wrapping scrollable body + pinned footer -->
                <form id="smartLabelsAutomationsForm" onsubmit="event.preventDefault(); window.ConfigSmartLabels.saveAutomationsConfig();" style="display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; overflow: hidden; margin: 0;">

                    <!-- Scrollable Body -->
                    <div style="flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: clamp(14px, 3vw, 20px) clamp(16px, 3.5vw, 24px); display: flex; flex-direction: column; gap: 14px; scrollbar-width: thin;">

                        <!-- Option 1 : Création automatique des catégories manquantes -->
                        <div style="padding: 12px 14px; border-radius: 10px; border: ${isCreateCatsAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isCreateCatsAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)'}; box-shadow: ${isCreateCatsAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; transition: all 0.2s ease;">
                            <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                <input type="checkbox" id="cfg_auto_create_missing_categories" ${isCreateCats ? 'checked' : ''} style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isCreateCatsAp ? '#10b981' : 'var(--accent, #6366f1)'}; cursor: pointer;">
                                <div style="flex: 1; min-width: 0;">
                                    <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                        <span style="display: flex; align-items: center; gap: 6px;"><span>📁</span> <span>${window.i18n?.t('smart_label_auto_create_cats_label') || 'Création automatique des catégories manquantes'}</span></span>
                                        ${isCreateCatsAp ? apBadgeHtml : ''}
                                    </div>
                                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                        ${window.i18n?.t('smart_label_auto_create_cats_desc') || 'Crée automatiquement les catégories issues de vos relevés, des règles marchands ou déduites par l\'IA lorsqu\'elles n\'existent pas encore.'}
                                    </div>
                                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 8px; padding: 6px 10px; border-radius: 6px; background: var(--bg-surface); border: 1px dashed var(--border-color); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                        <span>${window.i18n?.t('smart_label_engine_deterministic_hint') || '⚙️ Mode Déterministe : 100% hors-ligne (colonnes de relevés et règles marchands).'}</span>
                                        <span style="font-size: 12px; font-weight: 600; padding: 2px 7px; border-radius: 4px; background: ${isAiEnabled ? 'rgba(99, 102, 241, 0.15)' : 'rgba(148, 163, 184, 0.15)'}; color: ${isAiEnabled ? 'var(--accent, #6366f1)' : 'var(--text-muted)'};">
                                            ${isAiEnabled ? (window.i18n?.t('smart_label_engine_ai_active_hint') || '🤖 IA locale active (enrichissement sémantique)') : (window.i18n?.t('smart_label_engine_ai_disabled_hint') || '⚪ IA désactivée (mode 100% déterministe)')}
                                        </span>
                                    </div>
                                </div>
                            </label>
                        </div>


                        <!-- Option 3 : Affectation automatique des marchands polyvalents -->
                        <div style="padding: 12px 14px; border-radius: 10px; border: ${isChameleonAp ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-color)'}; background: ${isChameleonAp ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-base)'}; box-shadow: ${isChameleonAp ? '0 0 12px rgba(16, 185, 129, 0.08)' : 'none'}; transition: all 0.2s ease;">
                            <label style="display: flex; align-items: flex-start; gap: 12px; cursor: pointer; margin: 0;">
                                <input type="checkbox" id="cfg_auto_assign_chameleon_fallback" ${isChameleon ? 'checked' : ''} style="margin-top: 3px; width: 18px; height: 18px; flex-shrink: 0; accent-color: ${isChameleonAp ? '#10b981' : 'var(--accent, #6366f1)'}; cursor: pointer;">
                                <div style="flex: 1; min-width: 0;">
                                    <div style="font-size: 13px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
                                        <span style="display: flex; align-items: center; gap: 6px;"><span>🦎</span> <span>${window.i18n?.t('smart_label_auto_chameleon_label') || 'Affectation automatique des marchands polyvalents'}</span></span>
                                        ${isChameleonAp ? apBadgeHtml : ''}
                                    </div>
                                    <div style="font-size: 12px; color: var(--text-muted); margin-top: 3px; line-height: 1.4;">
                                        ${window.i18n?.t('smart_label_auto_chameleon_desc') || 'Autorise la validation automatique même pour les commerçants multi-catégories (Amazon, PayPal, etc.) vers la catégorie la plus fréquente.'}
                                    </div>
                                </div>
                            </label>
                        </div>

                        <!-- Bloc Historique des règles apprises -->
                        <div style="border: 1px solid var(--border-color); border-radius: 10px; padding: 12px 14px; background: var(--bg-surface);">
                            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
                                <span style="font-size: 12.5px; font-weight: 700; color: var(--text-main); display: flex; align-items: center; gap: 6px;">
                                    <span>📜</span> <span>${window.i18n?.t('smart_label_auto_history_title') || 'Dernières règles & catégories apprises'}</span>
                                </span>
                            </div>
                            <div id="smartLabelRecentAutomationsList" style="display: flex; flex-direction: column; gap: 6px; max-height: 240px; overflow-y: auto; padding-right: 2px; scrollbar-width: thin;">
                                <div style="font-size: 12px; color: var(--text-muted); text-align: center; padding: 10px;">
                                    <span>⏳ Chargement...</span>
                                </div>
                            </div>
                        </div>

                    </div>

                    <!-- Pinned Footer -->
                    <div class="modal-footer-pinned">
                        <button type="button" class="btn btn-secondary" onclick="document.getElementById('smartLabelsAutomationsModal')?.remove()">
                            ${window.i18n?.t('btn_cancel') || 'Annuler'}
                        </button>
                        <button type="submit" class="btn btn-primary" style="font-weight: 600;">
                            ${window.i18n?.t('btn_save') || 'Enregistrer'}
                        </button>
                    </div>

                </form>
            </div>
        `;

        document.body.appendChild(modal);
        this._loadRecentAutomationsInModal();
    },

    async _loadRecentAutomationsInModal() {
        const listEl = document.getElementById('smartLabelRecentAutomationsList');
        if (!listEl) return;

        try {
            const items = await API.get<LearnedRule[]>('/api/smart-labels/autopilot/history?limit=5');
            if (!items || !items.length) {
                listEl.innerHTML = `
                    <div style="font-size: 12px; color: var(--text-muted); text-align: center; padding: 10px; font-style: italic;">
                        ${window.i18n?.t('smart_label_auto_history_empty') || 'Aucun apprentissage automatique récent.'}
                    </div>
                `;
                return;
            }


            listEl.innerHTML = items.map(it => {
                const label = it.clean_label || it.raw_pattern || 'Motif bancaire';
                const cat = it.category && it.category !== '—' ? it.category : '';
                const dateStr = it.created_at ? new Date(it.created_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
                const multiBadge = it.is_multi_category ? '<span style="font-size: 12px; font-weight: 700; padding: 1px 5px; border-radius: 4px; background: rgba(245, 158, 11, 0.15); color: #f59e0b; flex-shrink: 0; white-space: nowrap;">Multi</span>' : '';

                return `
                    <div style="padding: 8px 10px; border-radius: 8px; background: var(--bg-base); border: 1px solid var(--border-color); display: flex; flex-direction: column; gap: 4px; font-size: 12px; box-sizing: border-box;">
                        <!-- Ligne 1 : Badge + Motif & Tag Multi -->
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0;">
                            <div style="display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1;">
                                <span style="font-size: 12px; font-weight: 700; padding: 2px 6px; border-radius: 4px; background: rgba(99, 102, 241, 0.12); color: var(--accent, #6366f1); white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center; gap: 3px;">
                                    <span>🧠</span> <span>${esc(window.i18n?.t('smart_label_learned_rule') || 'Règle apprise')}</span>
                                </span>
                                <span style="font-weight: 600; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1;" title="${esc(it.raw_pattern || label)}">
                                    ${esc(label)}
                                </span>
                            </div>
                            ${multiBadge}
                        </div>
                        <!-- Ligne 2 : Catégorie cible & Date -->
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--text-muted); min-width: 0;">
                            <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1;" title="${esc(cat || 'Sans catégorie')}">
                                📁 ${esc(cat || (window.i18n?.t('uncategorized') || 'Sans catégorie'))}
                            </span>
                            ${dateStr ? `
                            <span style="white-space: nowrap; flex-shrink: 0; font-size: 12px; margin-left: 6px;">
                                🕒 ${esc(dateStr)}
                            </span>` : ''}
                        </div>
                    </div>
                `;
            }).join('');
        } catch (err) {
            console.error('[SmartLabels] Erreur chargement historique automatismes:', err);
            listEl.innerHTML = `
                <div style="font-size: 12px; color: var(--text-muted); text-align: center; padding: 10px; font-style: italic;">
                    ${window.i18n?.t('smart_label_auto_history_empty') || 'Aucun apprentissage automatique récent.'}
                </div>
            `;
        }
    },

    async saveAutomationsConfig() {
        const createCatsChk = document.querySelector<HTMLInputElement>('#cfg_auto_create_missing_categories');
        const chameleonChk = document.querySelector<HTMLInputElement>('#cfg_auto_assign_chameleon_fallback');

        const payload = {
            auto_create_missing_categories: createCatsChk?.checked ? 'true' : 'false',
            auto_assign_chameleon_fallback: chameleonChk?.checked ? 'true' : 'false',
        };

        try {
            await API.post('/api/config/', payload);
            if (window.app && window.app.config) {
                Object.assign(window.app.config, payload);
            }
            if (typeof showToast === 'function') {
                showToast(window.i18n?.t('smart_label_auto_save_success') || 'Paramètres d\'automatisation des catégories enregistrés.', 'success');
            }
            document.getElementById('smartLabelsAutomationsModal')?.remove();
        } catch (err) {
            console.error('[SmartLabels] Erreur sauvegarde config automatismes:', err);
            if (typeof showToast === 'function') {
                showToast(window.i18n?.t('smart_label_auto_save_error') || 'Erreur lors de l\'enregistrement des automatismes de catégorisation.', 'error');
            }
        }
    }
};
