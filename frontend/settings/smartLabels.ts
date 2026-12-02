import {showSmartLabelAutomations} from './SmartLabelAutomations';
import {renderSourceBadge} from './SmartLabelSource';
import type {Category} from '../categories/types';
import {errorMessage} from '../banking/vault';
export interface Mapping {
    id:number; raw_pattern:string; category?:string|null; clean_description?:string|null;
    is_gateway_inactive?:boolean; is_ignored?:boolean; is_manual?:boolean; is_multi_category?:boolean; match_count?:number;
}
interface Simulation extends Pick<Mapping,'is_manual'|'is_multi_category'|'category'> {
    description?:string; raw_label?:string; source:string; is_gateway?:boolean; confidence?:number; explanation?:string;
}
interface LearnedRule {clean_label?:string; raw_pattern:string; category?:string; created_at?:string; is_multi_category?:boolean}
function esc(value:string|null|undefined) {return window.escapeHtml(value ?? '');}
export const smartLabels = {
    mappingState: 'loading' as 'loading' | 'ready' | 'error',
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
            this.mappingState = 'ready';
        } catch (e) {
            this.mappingState = 'error';
            console.warn('[SmartLabels] Erreur chargement des règles:', e);
        }
        window.dispatchEvent(new Event('smart-label-mappings-changed'));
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

        let cfg: Record<string,unknown> = {};
        try {
            cfg = await API.get<Record<string,unknown>>('/api/config/');
        } catch (err) {
            console.error('[SmartLabels] Erreur chargement config automatismes:', err);
            cfg = window.app?.config || {};
        }

        showSmartLabelAutomations({
            cfg,
            save: () => this.saveAutomationsConfig(),
            loadHistory: () => this._loadRecentAutomationsInModal(),
        });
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
            return true;
        } catch (err) {
            console.error('[SmartLabels] Erreur sauvegarde config automatismes:', err);
            if (typeof showToast === 'function') {
                showToast(window.i18n?.t('smart_label_auto_save_error') || 'Erreur lors de l\'enregistrement des automatismes de catégorisation.', 'error');
            }
            return false;
        }
    }
};
