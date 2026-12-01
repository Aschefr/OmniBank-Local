import {controllerMethods} from '../controllerMethods';
import {modelPicker} from '../ai/modelPicker';
type TextKind = 'guide' | 'personality';
interface LocalModel {name: string; size: number}
interface PromptPreview {prompt_tokens: number; tools_tokens: number; num_ctx: number; layers: {id: string; tokens: number; text: string}[]}
interface SettingsHost {configData: Record<string,string>; models: LocalModel[]; save(): void}
export const aiSettings = controllerMethods<SettingsHost>()({
    toggleAI(enabled: boolean) {
        // Toggle settings visibility
        const settings = document.getElementById('ollamaSettings');
        if (settings) {
            settings.style.display = enabled ? 'block' : 'none';
        }
        // The periodic reports are produced by the AI: hide them with it
        const reports = document.getElementById('configAiReportsCard');
        if (reports) {
            reports.style.display = enabled ? '' : 'none';
        }
        const behavior = document.getElementById('configAiBehaviorCard');
        if (behavior) {
            behavior.style.display = enabled ? '' : 'none';
        }

        // Toggle Chat Nav Button instantly
        document.querySelectorAll<HTMLElement>('.nav-btn[data-view="chat"]').forEach(btn => {
            btn.style.display = enabled ? '' : 'none';
        });
        
        // Ensure app.config is synced so other views know
        if (window.app && window.app.config) {
            window.app.config.enable_ai = enabled ? 'true' : 'false';
        }
    },

    toggleAutoBackup(enabled: boolean) {
        const settings = document.getElementById('autoBackupSettings');
        if (settings) {
            settings.style.display = enabled ? 'block' : 'none';
        }
    },

    toggleAIReports(enabled: boolean) {
        const settings = document.getElementById('aiReportsSubSettings');
        if (settings) {
            settings.style.display = enabled ? 'block' : 'none';
        }
    },

    async triggerAIReportGeneration() {
        const btn = document.querySelector<HTMLButtonElement>('#btnTriggerAIReport');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Génération...'; }
        try {
            const res = await fetch('/api/notifications/generate-ai-report', { method: 'POST' });
            if (res.ok) {
                showToast("Bilan lancé en arrière-plan. Vérifiez la cloche de notifications d'ici quelques instants !", 'success', 4000);
                if (window.app && typeof window.app.setFastNotificationsPolling === 'function') {
                    window.app.setFastNotificationsPolling(true);
                }
            } else {
                showToast("Erreur lors du lancement de la génération.", 'error', 3000);
            }
        } catch (e) {
            console.error(e);
            showToast("Erreur de connexion API.", 'error', 3000);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '⚡ <span data-i18n="settings_ai_btn_generate_report">Générer un bilan maintenant</span>';
            }
        }
    },

    _setAiStatus(kind: string, n?: number) {
        const el = document.getElementById('aiConnStatus');
        if (!el) return;
        const text = kind === 'ok' ? window.i18n.t('config_ai_status_ok').replace('{n}', String(n))
            : kind === 'none' ? window.i18n.t('config_ai_status_none')
            : window.i18n.t('config_ai_status_error');
        el.className = 'config-status is-' + kind;
        el.textContent = text;
    },

    // Un modèle recommandé choisi dans la liste reçoit aussi sa température et son contexte, comme depuis sa vignette
    onModelSelected(model: string) {
        if (modelPicker && modelPicker.presetFor('configAiModelPicker', model)) {
            return modelPicker.pick('configAiModelPicker', model);
        }
        this.save();
        if (modelPicker) modelPicker.markCurrent('configAiModelPicker', model);
    },

    // Modèles recommandés : en choisir un règle aussi la température et le contexte affichés plus bas
    _renderModelPicker() {
        if (!modelPicker) return;
        modelPicker.render('configAiModelPicker', {
            current: this.configData.ollama_model,
            showStudy: true,
            // Réglages en cours : la vignette du modèle en service propose de remettre les siens s'ils ont changé
            settings: () => ({
                temperature: parseFloat(document.querySelector<HTMLInputElement>('#conf_ollama_temp')?.value ?? ''),
                num_ctx: parseInt(document.querySelector<HTMLInputElement>('#conf_ollama_ctx')?.value ?? '', 10)
            }),
            onPick: (m) => {
                this.configData.ollama_model = m.name;
                this.configData.ollama_temperature = String(m.temperature);
                this.configData.ollama_context = String(m.num_ctx);
                const select = document.querySelector<HTMLSelectElement>('#conf_ollama_model');
                if (select && [...select.options].some(o => o.value === m.name)) select.value = m.name;
                const temp = document.querySelector<HTMLInputElement>('#conf_ollama_temp');
                const slider = document.querySelector<HTMLInputElement>('#conf_ollama_temp_slider');
                const ctx = document.querySelector<HTMLInputElement>('#conf_ollama_ctx');
                if (temp) temp.value = String(m.temperature);
                if (slider) slider.value = String(m.temperature);
                if (ctx) ctx.value = String(m.num_ctx);
            },
            onDownloaded: () => this.fetchModels(true)
        });
    },

    async fetchModels(silent = false) {
        const url = document.querySelector<HTMLInputElement>('#conf_ollama_url')?.value;
        if (!url) {
            if (!silent) showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_ollama_url_invalid'));
            return;
        }

        // Save URL temporarily to allow backend to proxy
        await API.post('/api/config/', { ollama_url: url });

        try {
            const data = await API.get<{reachable?: boolean; error?: string; models: LocalModel[]}>('/api/config/ollama/models');
            if (data.reachable === false) throw new Error(data.error || 'Ollama unreachable');
            if (data.models && data.models.length > 0) {
                this.models = data.models;
                const select = document.querySelector<HTMLSelectElement>('#conf_ollama_model');
                
                if (!select) return;
                select.innerHTML = this.models.map(m => `<option value="${escapeHtml(m.name)}">${escapeHtml(m.name)} (${(m.size / 1024 / 1024 / 1024).toFixed(1)} GB)</option>`).join('');
                
                if (this.configData.ollama_model && [...select.options].some(o => o.value === this.configData.ollama_model)) {
                    select.value = this.configData.ollama_model;
                } else if (select.options.length > 0) {
                    this.configData.ollama_model = select.value;
                    await API.post('/api/config/', { ollama_model: select.value });
                }
                this._setAiStatus('ok', this.models.length);
                this._renderModelPicker();
                if (!silent) showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_ollama_models_ok'));
            } else {
                // Connexion bonne, aucun modèle : les modèles recommandés s'affichent pour en télécharger un
                this._setAiStatus('none');
                this._renderModelPicker();
                if (!silent) showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_ollama_no_models'));
            }
        } catch (e) {
            console.error(e);
            this._setAiStatus('error');
            if (!silent) showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_ollama_connect_error'));
        }
    },


    // ── Assistant behaviour: editable layers of the system prompt (personality, interface guide) ──
    _aiTextDefaults: null as Record<string,string> | null,
    _aiTextDefaultsLang: '',
    _aiTextFields: {
        personality: { perLang:false, input: 'conf_ai_personality', key: 'ai_chat_personality', defaultField: 'default', saved: 'config_ai_personality_saved' },
        // The guide quotes the interface labels: one version per interface language
        guide: { input: 'conf_ai_guide', key: 'ai_app_guide', perLang: true, defaultField: 'guide', saved: 'config_ai_guide_saved' },
    },

    _aiLang() {
        const lang = (window.i18n && window.i18n.lang) || 'fr';
        return lang === 'en' ? 'en' : 'fr';
    },

    _aiTextKey(kind: TextKind) {
        const field = this._aiTextFields[kind];
        return field.perLang ? `${field.key}_${this._aiLang()}` : field.key;
    },

    async _aiTextDefault(kind: TextKind) {
        const lang = this._aiLang();
        if (!this._aiTextDefaults || this._aiTextDefaultsLang !== lang) {
            this._aiTextDefaults = await API.get<Record<string,string>>(`/api/chat/prompt/personality-default?lang=${lang}`);
            this._aiTextDefaultsLang = lang;
        }
        return this._aiTextDefaults[this._aiTextFields[kind].defaultField] || '';
    },

    async loadAiPersonality() {
        for (const kind of Object.keys(this._aiTextFields) as TextKind[]) {
            const field = this._aiTextFields[kind];
            const el = document.querySelector<HTMLTextAreaElement>('#' + field.input);
            if (!el) continue;
            try {
                const saved = ((this.configData && this.configData[this._aiTextKey(kind)]) || '').trim();
                el.value = saved || await this._aiTextDefault(kind);
            } catch (e) {
                console.error(e);
            }
        }
    },

    async saveAiText(kind: TextKind) {
        const field = this._aiTextFields[kind];
        const el = document.querySelector<HTMLTextAreaElement>('#' + field.input);
        if (!el) return;
        try {
            const def = await this._aiTextDefault(kind);
            const val = el.value.trim();
            // Same text as the default: store nothing so later improvements of the default apply
            const stored = (!val || val === def.trim()) ? '' : val;
            const key = this._aiTextKey(kind);
            await API.post('/api/config/', { [key]: stored });
            if (this.configData) this.configData[key] = stored;
            if (!val) el.value = def;
            showToast(window.i18n.t(field.saved), 'success');
        } catch (e) {
            console.error(e);
            showToast(window.i18n.t('config_ai_personality_error'), 'error');
        }
    },

    async restoreAiText(kind: TextKind) {
        const el = document.querySelector<HTMLTextAreaElement>('#' + this._aiTextFields[kind].input);
        if (!el) return;
        el.value = await this._aiTextDefault(kind);
        await this.saveAiText(kind);
    },

    async previewAiPrompt() {
        const box = document.getElementById('aiPromptPreview');
        if (!box) return;
        const role = document.querySelector<HTMLSelectElement>('#conf_ai_preview_role')?.value || 'advisor';
        box.innerHTML = `<p class="config-help">${window.i18n.t('config_ai_preview_loading')}</p>`;
        try {
            const lang = (window.i18n && window.i18n.lang) || 'fr';
            const data = await API.get<PromptPreview>(`/api/chat/prompt/preview?role=${encodeURIComponent(role)}&lang=${encodeURIComponent(lang)}`);
            const total = data.prompt_tokens + data.tools_tokens;
            const summary = window.i18n.tp('config_ai_preview_tokens', { prompt: data.prompt_tokens, tools: data.tools_tokens, total, ctx: data.num_ctx });
            box.innerHTML = `<p class="config-status ${total > data.num_ctx * 0.6 ? 'is-error' : 'is-ok'}">${escapeHtml(summary)}</p>` +
                data.layers.map(l => `
                    <details class="config-collapse">
                        <summary>${escapeHtml(window.i18n.t('config_ai_layer_' + l.id))} · ${l.tokens} tokens</summary>
                        <pre class="config-prompt-pre">${escapeHtml(l.text)}</pre>
                    </details>`).join('');
        } catch (e) {
            console.error(e);
            box.innerHTML = `<p class="config-status is-error">${window.i18n.t('config_ai_preview_error')}</p>`;
        }
    },

});
