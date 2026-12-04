import {showSmartLabelAutomations} from './SmartLabelAutomations';
import type {Category} from '../categories/types';
import {errorMessage} from '../banking/vault';
export interface Mapping {
    id:number; raw_pattern:string; category?:string|null; clean_description?:string|null;
    is_gateway_inactive?:boolean; is_ignored?:boolean; is_manual?:boolean; is_multi_category?:boolean; match_count?:number;
}
export interface MappingChanges {
    clean_description: string | null;
    category: string | null;
    is_multi_category: boolean;
    is_manual: boolean;
}
export interface Simulation extends Pick<Mapping,'is_manual'|'is_multi_category'|'category'> {
    description?:string; raw_label?:string; source:string; is_gateway?:boolean; confidence?:number; explanation?:string;
}
export interface LearnedRule {clean_label?:string; raw_pattern:string; category?:string; created_at?:string; is_multi_category?:boolean}
export const smartLabels = {
    mappingState: 'loading' as 'loading' | 'ready' | 'error',
    mappings: [] as Mapping[],
    categories: [] as Category[],

    async init() {
        await this.loadCategories();
        await this.loadMappings();
    },

    async loadCategories() {
        try {
            const categories = await API.get<Category[]>('/api/categories/');

            window.app.categoriesList = categories;
            this.categories = categories.filter(category => !category.is_closed);
            window.dispatchEvent(new Event('smart-label-mappings-changed'));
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

    async addMapping(action: string, pattern: string, description: string, category: string) {
        const raw = pattern.trim();
        const clean = description.trim();
        const cat = category.trim() || null;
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
            return !!res?.ok;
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

    async saveEditModal(m: Mapping, changes: MappingChanges) {
        const id = m.id;
        const prevSnapshot = {
            clean_description: m.clean_description,
            category: m.category,
            is_multi_category: m.is_multi_category,
            is_manual: m.is_manual
        };

        try {
            await API.put(`/api/smart-labels/mappings/${id}`, changes);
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
            return true;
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

    async runSandboxTest(raw: string) {
        try {
            return await API.post<Simulation>('/api/smart-labels/simulate', {raw_label:raw,use_ai_fallback:true});
        } catch (error) {
            console.error('[SmartLabels] Erreur test banc d’essai',error);
            showToast(errorMessage(error),'error');
        }
    },

    async saveSandboxAsRule(raw: string, result: Simulation) {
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
            return true;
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
            save: (create, assign) => this.saveAutomationsConfig(create, assign),
            loadHistory: () => this.loadRecentAutomations(),
        });
    },

    async loadRecentAutomations() {
        try {
            return await API.get<LearnedRule[]>('/api/smart-labels/autopilot/history?limit=5') || [];
        } catch (error) {
            console.error('[SmartLabels] Erreur chargement historique automatismes:', error);
            return [];
        }
    },

    async saveAutomationsConfig(create: boolean, assign: boolean) {
        const payload = {
            auto_create_missing_categories: String(create),
            auto_assign_chameleon_fallback: String(assign),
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
