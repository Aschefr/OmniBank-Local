import {controllerMethods} from '../controllerMethods';
import {modelPicker} from '../ai/modelPicker';
import {settingsTab} from './SettingsControls';
import {settingsState, type SettingValues} from './settingsState';
import {smartLabels} from './smartLabels';

interface SettingsPanels {
    fetchModels(silent: boolean): Promise<void>;
    _refreshLicenseStatus(): void;
    _refreshProfilesPanel(): void;
    _refreshSharedModePanel(): void;
    _refreshAutoBackupStatus(): void;
    loadExchangeRates(): void;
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

        settingsState.search('');
        window.app.mountedScreen?.updateTab?.(settingsTab(tabId));
    },

    filterSettings(query: string) {
        settingsState.search(query);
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

            // Phase 10: Show license status badge
            this._refreshLicenseStatus();
            // Master Profiles panel
            this._refreshProfilesPanel();
            // Improvement 03: Show shared mode status
            this._refreshSharedModePanel();
            // Improvement 05: Auto backup status
            this._refreshAutoBackupStatus();

            // Multi-Currency
            this.loadExchangeRates();

        } catch (e) {
            console.error("Échec du chargement de la configuration", e);
        }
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
