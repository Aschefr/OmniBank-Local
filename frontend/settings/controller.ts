import {controllerMethods} from '../controllerMethods';
import {modelPicker} from '../ai/modelPicker';
import {settingsTab} from './SettingsControls';
import {smartLabels} from './smartLabels';

interface SettingsPanels {
    fetchModels(silent: boolean): void;
    loadAiPersonality(): void;
    toggleAI(enabled: boolean): void;
    toggleAIReports(enabled: boolean): void;
    _refreshOrgUsersPanel(): void;
    _refreshLicenseStatus(): void;
    _refreshProfilesPanel(): void;
    _refreshSharedModePanel(): void;
    _refreshAutoBackupStatus(): void;
    loadExchangeRates(): void;
}

export function field(key: string) {
    return document.querySelector<HTMLInputElement>('#conf_' + key)!;
}

export const settingsController = controllerMethods<SettingsPanels>()({
    activeTab: 'general',
    configData: {} as Record<string, string>,

    restoreActiveTab() {
        let saved;
        try { saved = localStorage.getItem('omnibank_config_tab'); } catch {}
        const active = settingsTab(saved ?? undefined);
        this.activeTab = active;
        return active;
    },


    switchTab(tabId: string) {
        tabId = settingsTab(tabId);
        this.activeTab = tabId;
        try {
            localStorage.setItem('omnibank_config_tab', tabId);
        } catch (e) {}

        const searchInput = document.querySelector<HTMLInputElement>('#configSearchInput');
        if (searchInput && searchInput.value.trim() !== '') {
            searchInput.value = '';
        }

        window.app.mountedScreen?.updateTab?.(settingsTab(tabId));

        const panes = document.querySelectorAll<HTMLElement>('.config-tab-pane');
        panes.forEach(pane => {
            const isTarget = pane.id === `configPane_${tabId}`;
            pane.style.display = isTarget ? 'block' : 'none';
        });

        document.querySelectorAll<HTMLElement>('.config-card').forEach(card => {
            card.classList.remove('config-card-hidden');
        });

        if (tabId === 'profiles') {
            this._refreshOrgUsersPanel();
        }
    },

    filterSettings(query: string) {
        const q = (query || '').trim();
        const panes = document.querySelectorAll<HTMLElement>('.config-tab-pane');
        const cards = document.querySelectorAll<HTMLElement>('.config-card');

        if (!q) {
            this.switchTab(this.activeTab || 'general');
            return;
        }

        panes.forEach(pane => {
            pane.style.display = 'block';
        });

        const isOrg = document.querySelector<HTMLInputElement>('#conf_enable_org_mode')?.checked;

        cards.forEach(card => {
            if (card.id === 'configOrgUsersPanel' && !isOrg) {
                card.classList.add('config-card-hidden');
                return;
            }
            const text = card.innerText || card.textContent || '';
            const matches = window.permissiveMatch(text, q);
            card.classList.toggle('config-card-hidden', !matches);
        });

        panes.forEach(pane => {
            const visibleCards = pane.querySelectorAll('.config-card:not(.config-card-hidden)');
            pane.style.display = visibleCards.length > 0 ? 'block' : 'none';
        });
    },

    async init() {
        await this.loadData();
        await smartLabels.init();
        this.switchTab(this.activeTab);
    },

    async loadData() {
        try {
            this.configData = await API.get<Record<string,string>>('/api/config/');

            if (this.configData.ollama_url) {
                field('ollama_url').value = this.configData.ollama_url;
                // If URL is present, fetch models in background without blocking local config UI
                this.fetchModels(true);
            }

            if (this.configData.ollama_temperature) {
                field('ollama_temp').value = this.configData.ollama_temperature;
                field('ollama_temp_slider').value = this.configData.ollama_temperature;
            }
            if (this.configData.ollama_context) {
                // Le serveur n'utilise jamais moins de 16K (consignes + outils de l'assistant)
                field('ollama_ctx').value = String(Math.max(16384, parseInt(this.configData.ollama_context, 10) || 32768));
            }
            field('ollama_think').checked = this.configData.ollama_think !== 'false';

            this.loadAiPersonality();

            for (const key of ['enable_ai', 'enable_bimonthly', 'enable_attachments', 'enable_check_slips', 'enable_org_mode']) {
                field(key).checked = this.configData[key] === 'true';
            }
            this.toggleAI(field('enable_ai').checked);
            const simulator = document.querySelector<HTMLInputElement>('#conf_enable_simulator');
            if (simulator) simulator.checked = this.configData.enable_simulator !== 'false';
            field('recurrence_months').value = this.configData.recurrence_generation_months || '12';

            // Phase 9: Show org users panel if enabled
            this._refreshOrgUsersPanel();
            // Phase 10: Show license status badge
            this._refreshLicenseStatus();
            // Master Profiles panel
            this._refreshProfilesPanel();
            // Improvement 03: Show shared mode status
            this._refreshSharedModePanel();
            // Improvement 05: Auto backup status
            const autoBackupToggle = document.querySelector<HTMLInputElement>('#conf_auto_backup_enabled');
            if (autoBackupToggle) {
                // Default to true if key not set
                const isEnabled = (this.configData.auto_backup_enabled || 'true') === 'true';
                autoBackupToggle.checked = isEnabled;
                this.toggleAutoBackup(isEnabled);
            }
            const freqSel = document.querySelector<HTMLInputElement>('#conf_auto_backup_frequency');
            if (freqSel && this.configData.auto_backup_frequency) {
                freqSel.value = this.configData.auto_backup_frequency;
            }
            const maxSel = document.querySelector<HTMLInputElement>('#conf_auto_backup_max_count');
            if (maxSel && this.configData.auto_backup_max_count) {
                maxSel.value = this.configData.auto_backup_max_count;
            }
            this._refreshAutoBackupStatus();

            // Multi-Currency
            const baseCurrSel = document.querySelector<HTMLInputElement>('#conf_base_currency');
            if (baseCurrSel && this.configData.base_currency) {
                baseCurrSel.value = this.configData.base_currency;
            }
            this.loadExchangeRates();

            // Le point du Cockpit (mode personnel) ou les bilans périodiques (mode organisation)
            const pointAi = document.querySelector<HTMLInputElement>('#conf_home_point_ai');
            if (pointAi) pointAi.checked = (this.configData.home_point_ai || 'true') !== 'false';
            this._syncPointCards(this.configData.enable_org_mode === 'true');

            // AI reports configuration loading
            const aiReportsToggle = document.querySelector<HTMLInputElement>('#conf_ai_reports_enabled');
            if (aiReportsToggle) {
                const isReportsEnabled = (this.configData.ai_reports_enabled || 'false') === 'true';
                aiReportsToggle.checked = isReportsEnabled;
                this.toggleAIReports(isReportsEnabled);
            }
            const aiReportsFreqSel = document.querySelector<HTMLInputElement>('#conf_ai_reports_frequency');
            if (aiReportsFreqSel && this.configData.ai_reports_frequency) {
                aiReportsFreqSel.value = this.configData.ai_reports_frequency;
            }

        } catch (e) {
            console.error("Échec du chargement de la configuration", e);
        }
    },

    // Mode personnel : le point du Cockpit. Mode organisation : le bilan périodique en notification.
    _syncPointCards(isOrg: boolean) {
        const point = document.getElementById('configPointCard');
        const reports = document.getElementById('configAiReportsCard');
        if (point) point.style.display = isOrg ? 'none' : '';
        if (reports) reports.style.display = isOrg ? '' : 'none';
        // Sans l'assistant IA, « Rédiger avec l'IA » n'a pas de sens : la carte dit seulement ce que fait le point
        const aiOn = !!document.querySelector<HTMLInputElement>('#conf_enable_ai')?.checked;
        const show = (id: string, on: boolean) => { const el = document.getElementById(id); if (el) el.style.display = on ? '' : 'none'; };
        show('configPointAiToggle', aiOn);
        show('configPointDescAi', aiOn);
        show('configPointDescNoAi', !aiOn);
    },

    toggleAutoBackup(enabled: boolean) {
        const settings = document.getElementById('autoBackupSettings');
        if (settings) {
            settings.style.display = enabled ? 'block' : 'none';
        }
    },

    async save(btn?: HTMLElement) {
        try {
            const data = {
                ollama_url: field('ollama_url').value,
                ollama_model: field('ollama_model').value,
                ollama_temperature: field('ollama_temp').value,
                ollama_context: field('ollama_ctx').value,
                ollama_think: String(field('ollama_think').checked),
                enable_ai: String(field('enable_ai').checked),
                enable_bimonthly: String(field('enable_bimonthly').checked),
                enable_attachments: String(field('enable_attachments').checked),
                enable_check_slips: String(field('enable_check_slips').checked),
                enable_org_mode: String(field('enable_org_mode').checked),
                enable_simulator: document.querySelector<HTMLInputElement>('#conf_enable_simulator') ? (String(field('enable_simulator').checked)) : 'true',
                auto_backup_enabled: String(field('auto_backup_enabled').checked),
                auto_backup_frequency: field('auto_backup_frequency').value,
                auto_backup_max_count: field('auto_backup_max_count').value,
                home_point_ai: String(field('home_point_ai').checked),
                ai_reports_enabled: String(field('ai_reports_enabled').checked),
                ai_reports_frequency: field('ai_reports_frequency').value,
                recurrence_generation_months: field('recurrence_months').value || "12"
            };

            this._syncPointCards(data.enable_org_mode === 'true');

            // Sync to window.app.config immediately
            if (window.app) {
                window.app.config = { ...window.app.config, ...data };
                if (window.app.updateNavToggles) {
                    window.app.updateNavToggles();
                } else {
                    const isAiEnabled = (data.enable_ai === 'true');
                    document.querySelectorAll<HTMLElement>('.nav-btn[data-view="chat"]').forEach(btn => {
                        btn.style.display = isAiEnabled ? '' : 'none';
                        btn.classList.toggle('is-hidden', !isAiEnabled);
                    });
                    const isSimEnabled = (data.enable_simulator !== 'false');
                    document.querySelectorAll<HTMLElement>('.nav-btn[data-view="simulator"]').forEach(btn => {
                        btn.style.display = isSimEnabled ? '' : 'none';
                        btn.classList.toggle('is-hidden', !isSimEnabled);
                    });
                }
                if (window.app.refreshSidebar) window.app.refreshSidebar();
                if (window.TimelineView && window.app.currentView === 'dashboard') {
                    // Update filters visibility without full refresh if possible, or just render
                    const main = document.getElementById('mainContent');
                    if (main) main.innerHTML = window.TimelineView.render();
                    window.TimelineView.init();
                }
            }

            await API.post('/api/config/', data);
            // La vignette du modèle en service suit la température et le contexte saisis
            modelPicker.markCurrent('configAiModelPicker', data.ollama_model);

            // Phase 9: Refresh org users panel + header switcher visibility
            this._refreshOrgUsersPanel();
            const switcher = document.getElementById('userSwitcher');
            if (switcher) {
                switcher.style.display = data.enable_org_mode === 'true' ? 'block' : 'none';
            }
            if (data.enable_org_mode === 'true') {
                // Ensure default user exists and set it as current if none selected
                const curUser = (window.ProfileSessionStorage ?? sessionStorage).getItem('omni_current_user');
                if (!curUser) {
                    try {
                        const defaultUser = await API.post<{name: string}>('/api/org_users/ensure_default');
                        if (defaultUser && defaultUser.name) {
                            if (window.ProfileSessionStorage) window.ProfileSessionStorage.setItem('omni_current_user', defaultUser.name);
                            else sessionStorage.setItem('omni_current_user', defaultUser.name);
                            if (window.app) window.app.currentUser = defaultUser.name;
                        }
                    } catch(e) {}
                }
                // Update header label
                const label = document.getElementById('currentUserLabel');
                const userName = (window.ProfileSessionStorage ?? sessionStorage).getItem('omni_current_user');
                if (label && userName) label.textContent = userName;
            } else {
                if (window.ProfileSessionStorage) window.ProfileSessionStorage.removeItem('omni_current_user');
                else sessionStorage.removeItem('omni_current_user');
                if (window.app) window.app.currentUser = null;
            }

            if (btn) {
                const originalText = btn.textContent;
                const originalBg = btn.style.backgroundColor;
                btn.textContent = window.i18n.t('btn_saved');
                btn.style.backgroundColor = "var(--color-income)";
                btn.style.transition = "all 0.3s";

                setTimeout(() => {
                    btn.textContent = originalText;
                    btn.style.backgroundColor = originalBg;
                }, 2000);
            } else {
                showToast(window.i18n.t('btn_saved') || 'Enregistré avec succès !', 'success', 2000);
            }
        } catch (e) {
            console.error(e);
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_save_error'));
        }
    },
});
