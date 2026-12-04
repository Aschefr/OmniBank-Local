import {controllerMethods} from '../controllerMethods';
import {modelPicker} from '../ai/modelPicker';
import {settingsState, type SettingValues} from './settingsState';
interface LocalModel {name: string; size: number}
interface SettingsHost {configData: Record<string,string>; updateSettings(values: Partial<SettingValues>): Promise<void>}
export const aiSettings = controllerMethods<SettingsHost>()({
    async triggerAIReportGeneration() {
        try {
            const res = await fetch('/api/notifications/generate-ai-report', { method: 'POST' });
            if (res.ok) {
                showToast(window.i18n.t('settings_ai_report_queued'), 'success', 4000);
                if (window.app && typeof window.app.setFastNotificationsPolling === 'function') {
                    window.app.setFastNotificationsPolling(true);
                }
            } else {
                showToast(window.i18n.t('settings_ai_report_failed'), 'error', 3000);
            }
        } catch (e) {
            console.error(e);
            showToast(window.i18n.t('settings_ai_report_connection_error'), 'error', 3000);
        }
    },

    onModelSelected(model: string) {
        if (modelPicker.presetFor('configAiModelPicker', model)) {
            return modelPicker.pick('configAiModelPicker', model);
        }
        return this.updateSettings({ollama_model: model});
    },

    _renderModelPicker() {
        modelPicker.render('configAiModelPicker', {
            current: settingsState.get().values.ollama_model,
            showStudy: true,
            settings: () => {
                const {ollama_temperature, ollama_context} = settingsState.get().values;
                return {temperature: Number(ollama_temperature), num_ctx: Number(ollama_context)};
            },
            onPick: model => {
                const values = {
                    ollama_model: model.name,
                    ollama_temperature: String(model.temperature),
                    ollama_context: String(model.num_ctx),
                };
                Object.assign(this.configData, values);
                settingsState.update(values);
            },
            onDownloaded: () => this.fetchModels(true),
        });
    },

    async fetchModels(silent = false, url = settingsState.get().values.ollama_url) {
        if (!url) {
            if (!silent) showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_ollama_url_invalid'));
            return;
        }
        try {
            const data = await API.get<{reachable?: boolean; error?: string; models: LocalModel[]}>(
                '/api/config/ollama/models?url=' + encodeURIComponent(url)
            );
            if (settingsState.get().values.ollama_url !== url) return;
            if (data.reachable === false) throw new Error(data.error || 'Ollama indisponible');
            const models = data.models ?? [];
            const first = models[0];
            if (first && !models.some(model => model.name === settingsState.get().values.ollama_model)) {
                await this.updateSettings({ollama_model: first.name});
            }
            settingsState.connection(first ? 'ok' : 'none', models);
            this._renderModelPicker();
            if (!silent) showInlineMessage(window.i18n.t('title_info'),
                window.i18n.t(first ? 'msg_ollama_models_ok' : 'msg_ollama_no_models'));
        } catch (error) {
            if (settingsState.get().values.ollama_url !== url) return;
            console.error("Échec de la connexion à Ollama", error);
            settingsState.connection('error');
            if (!silent) showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_ollama_connect_error'));
        }
    },

});
