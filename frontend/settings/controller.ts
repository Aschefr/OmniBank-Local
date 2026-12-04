import {controllerMethods} from '../controllerMethods';
import {modelPicker} from '../ai/modelPicker';
import {settingsTab} from './SettingsControls';
import {settingsState, type SettingValues} from './settingsState';
import {smartLabels} from './smartLabels';

interface SettingsPanels {
    fetchModels(silent: boolean): Promise<void>;
    toggleAIReports(enabled: boolean): void;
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

        const isOrg = settingsState.get().values.enable_org_mode === 'true';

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
            await this.pendingSettings;
            this.configData = await API.get<Record<string,string>>('/api/config/');

            settingsState.load(this.configData);
            if (this.configData.ollama_url) void this.fetchModels(true);
            field('recurrence_months').value = this.configData.recurrence_generation_months || '12';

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

    toggleAutoBackup(enabled: boolean) {
        const settings = document.getElementById('autoBackupSettings');
        if (settings) {
            settings.style.display = enabled ? 'block' : 'none';
        }
    },

    async save() {
        await this.persistSettings({
            auto_backup_enabled: String(field('auto_backup_enabled').checked),
            auto_backup_frequency: field('auto_backup_frequency').value,
            auto_backup_max_count: field('auto_backup_max_count').value,
            home_point_ai: String(field('home_point_ai').checked),
            ai_reports_enabled: String(field('ai_reports_enabled').checked),
            ai_reports_frequency: field('ai_reports_frequency').value,
            recurrence_generation_months: field('recurrence_months').value || "12"
        });
    },

    pendingSettings: Promise.resolve(),

    async testModels() {
        await this.pendingSettings;
        await this.fetchModels(false);
    },

    async updateSettings(values: Partial<SettingValues>) {
        await this.persistSettings(values);
    },

    persistSettings(data: Record<string, string>) {
        const write = this.pendingSettings.then(async () => {
            await API.post('/api/config/', data);
            Object.assign(this.configData, data);
            settingsState.update(data);
            if (window.app) {
                window.app.config = {...window.app.config, ...data};
                window.app.updateNavToggles?.();
                window.app.refreshSidebar?.();
            }
            modelPicker.markCurrent('configAiModelPicker', settingsState.get().values.ollama_model);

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
                if (window.app) window.app.currentUser = (window.ProfileSessionStorage ?? sessionStorage).getItem('omni_current_user');
            } else if (data.enable_org_mode === 'false') {
                if (window.ProfileSessionStorage) window.ProfileSessionStorage.removeItem('omni_current_user');
                else sessionStorage.removeItem('omni_current_user');
                if (window.app) window.app.currentUser = null;
            }

            if ('enable_org_mode' in data) {
                window.app?._initUserSwitcher?.();
            }
            showToast(window.i18n.t('btn_saved'), 'success', 2000);
        }).catch(error => {
            console.error("Échec de l’enregistrement de la configuration", error);
            showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_save_error'));
        });
        this.pendingSettings = write;
        return write;
    },
});
