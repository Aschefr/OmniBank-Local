// static/js/views/config/config_ai.js — Configuration Ollama, Assistant IA & Multi-Devises
window.ConfigView = Object.assign(window.ConfigView || {}, {
    toggleAI(enabled) {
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
        document.querySelectorAll('.nav-btn[data-view="chat"]').forEach(btn => {
            btn.style.display = enabled ? '' : 'none';
        });
        
        // Ensure app.config is synced so other views know
        if (window.app && window.app.config) {
            window.app.config.enable_ai = enabled ? 'true' : 'false';
        }
    },

    toggleAutoBackup(enabled) {
        const settings = document.getElementById('autoBackupSettings');
        if (settings) {
            settings.style.display = enabled ? 'block' : 'none';
        }
    },

    toggleAIReports(enabled) {
        const settings = document.getElementById('aiReportsSubSettings');
        if (settings) {
            settings.style.display = enabled ? 'block' : 'none';
        }
    },

    async triggerAIReportGeneration() {
        const btn = document.getElementById('btnTriggerAIReport');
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

    _setAiStatus(kind, n) {
        const el = document.getElementById('aiConnStatus');
        if (!el) return;
        const text = kind === 'ok' ? window.i18n.t('config_ai_status_ok').replace('{n}', n)
            : kind === 'none' ? window.i18n.t('config_ai_status_none')
            : window.i18n.t('config_ai_status_error');
        el.className = 'config-status is-' + kind;
        el.textContent = text;
    },

    // Un modèle recommandé choisi dans la liste reçoit aussi sa température et son contexte, comme depuis sa vignette
    onModelSelected(model) {
        if (window.AiModelPicker && window.AiModelPicker.presetFor('configAiModelPicker', model)) {
            return window.AiModelPicker.pick('configAiModelPicker', model);
        }
        this.save();
        if (window.AiModelPicker) window.AiModelPicker.markCurrent('configAiModelPicker', model);
    },

    // Modèles recommandés : en choisir un règle aussi la température et le contexte affichés plus bas
    _renderModelPicker() {
        if (!window.AiModelPicker) return;
        window.AiModelPicker.render('configAiModelPicker', {
            current: this.configData.ollama_model,
            showStudy: true,
            // Réglages en cours : la vignette du modèle en service propose de remettre les siens s'ils ont changé
            settings: () => ({
                temperature: parseFloat(document.getElementById('conf_ollama_temp')?.value),
                num_ctx: parseInt(document.getElementById('conf_ollama_ctx')?.value, 10)
            }),
            onPick: (m) => {
                this.configData.ollama_model = m.name;
                this.configData.ollama_temperature = String(m.temperature);
                this.configData.ollama_context = String(m.num_ctx);
                const select = document.getElementById('conf_ollama_model');
                if (select && [...select.options].some(o => o.value === m.name)) select.value = m.name;
                const temp = document.getElementById('conf_ollama_temp');
                const slider = document.getElementById('conf_ollama_temp_slider');
                const ctx = document.getElementById('conf_ollama_ctx');
                if (temp) temp.value = m.temperature;
                if (slider) slider.value = m.temperature;
                if (ctx) ctx.value = m.num_ctx;
            },
            onDownloaded: () => this.fetchModels(true)
        });
    },

    async fetchModels(silent = false) {
        const url = document.getElementById('conf_ollama_url').value;
        if (!url) {
            if (!silent) showInlineMessage(window.i18n.t('title_info'), window.i18n.t('msg_ollama_url_invalid'));
            return;
        }

        // Save URL temporarily to allow backend to proxy
        await API.post('/api/config/', { ollama_url: url });

        try {
            const data = await API.get('/api/config/ollama/models');
            if (data.reachable === false) throw new Error(data.error || 'Ollama unreachable');
            if (data.models && data.models.length > 0) {
                this.models = data.models;
                const select = document.getElementById('conf_ollama_model');
                
                select.innerHTML = this.models.map(m => `<option value="${window.escapeHtml(m.name)}">${window.escapeHtml(m.name)} (${(m.size / 1024 / 1024 / 1024).toFixed(1)} GB)</option>`).join('');
                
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


    async saveBaseCurrency() {
        const val = document.getElementById('conf_base_currency').value;
        try {
            await API.post('/api/config/', { base_currency: val });
            window.appBaseCurrency = val;
            showToast(window.i18n.t('toast_config_saved') || 'Devise de référence enregistrée', 'success');
            if (window.app && window.app.refreshAll) {
                window.app.refreshAll();
            }
        } catch (e) {
            console.error(e);
            showToast('Erreur lors de la sauvegarde de la devise', 'error');
        }
    },

    ratesData: [],

    async loadExchangeRates() {
        const tbody = document.getElementById('exchangeRatesBody');
        if (!tbody) return;

        try {
            this.ratesData = await API.get('/api/config/exchange-rates') || [];
            this.filterExchangeRates();
        } catch (e) {
            console.error(e);
            tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:var(--danger); padding:10px;">Erreur de chargement des taux de change</td></tr>`;
        }
    },

    filterExchangeRates() {
        const tbody = document.getElementById('exchangeRatesBody');
        const countBadge = document.getElementById('rateCountBadge');
        if (!tbody) return;

        const query = (document.getElementById('rateSearchInput')?.value || '').trim();
        const filtered = this.ratesData.filter(r =>
            window.permissiveMatch([r.from_currency, r.to_currency, `${r.from_currency}/${r.to_currency}`, `${r.from_currency} ${r.to_currency}`], query)
        );

        if (countBadge) {
            countBadge.textContent = `${this.ratesData.length} devises`;
        }

        if (filtered.length === 0) {
            tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:var(--text-muted); padding:14px;">${this.ratesData.length === 0 ? 'Aucun taux de change enregistré' : 'Aucun résultat trouvé'}</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map(r => `
            <tr style="border-bottom: 1px solid var(--border-color);">
                <td style="padding: 7px 10px; white-space: nowrap;">
                    <span style="font-weight: 700; color: var(--accent); font-size: 12px;">${r.from_currency}</span>
                    <span style="color: var(--text-muted); font-size: 12px; margin: 0 3px;">➔</span>
                    <span style="font-weight: 700; color: var(--text-main); font-size: 12px;">${r.to_currency}</span>
                </td>
                <td style="padding: 7px 10px; font-weight: 600; color: var(--text-main); font-family: monospace; font-size: 12px;">
                    1 <span style="font-weight: 400; color: var(--text-muted);">${r.from_currency}</span> = <strong style="color: var(--accent);">${r.rate}</strong> <span style="font-weight: 400; color: var(--text-muted);">${r.to_currency}</span>
                </td>
                <td style="text-align: center; padding: 4px 6px;">
                    <button class="btn-delete-rate" onclick="window.ConfigView.deleteExchangeRate(${r.id})" title="Supprimer" aria-label="Supprimer">✕</button>
                </td>
            </tr>
        `).join('');
    },

    async addExchangeRate() {
        const fromEl = document.getElementById('rate_from');
        const toEl = document.getElementById('rate_to');
        const valEl = document.getElementById('rate_value');

        const fromCurr = fromEl.value.trim().toUpperCase();
        const toCurr = toEl.value.trim().toUpperCase();
        const rate = parseFloat(valEl.value);

        if (!fromCurr || !toCurr || isNaN(rate) || rate <= 0) {
            return showToast('Veuillez saisir des devises valides et un taux positif', 'error');
        }

        try {
            await API.post('/api/config/exchange-rates', {
                from_currency: fromCurr,
                to_currency: toCurr,
                rate: rate
            });
            fromEl.value = '';
            toEl.value = '';
            valEl.value = '';
            showToast('Taux de change enregistré', 'success');
            await this.loadExchangeRates();
        } catch (e) {
            console.error(e);
            showToast(e.message || 'Erreur lors de l\'enregistrement du taux', 'error');
        }
    },

    async deleteExchangeRate(id) {
        try {
            await API.del(`/api/config/exchange-rates/${id}`);
            showToast('Taux de change supprimé', 'success');
            await this.loadExchangeRates();
        } catch (e) {
            console.error(e);
            showToast('Erreur lors de la suppression', 'error');
        }
    },

    async fetchOnlineRates() {
        const btn = document.getElementById('btnFetchOnlineRates');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Actualisation...'; }

        try {
            const res = await API.post('/api/config/exchange-rates/fetch-online', {});
            showToast(window.i18n.tp('config_toast_rates_updated', {count: res.updated}) || `${res.updated} taux de change mis à jour en ligne`, 'success');
            await this.loadExchangeRates();
        } catch (e) {
            console.error(e);
            showToast('Impossible d\'actualiser les taux (vérifiez votre connexion)', 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = '🌐 Actualiser en ligne';
            }
        }
    },

    // ── Assistant behaviour: editable layers of the system prompt (personality, interface guide) ──
    _aiTextFields: {
        personality: { input: 'conf_ai_personality', key: 'ai_chat_personality', defaultField: 'default', saved: 'config_ai_personality_saved' },
        // The guide quotes the interface labels: one version per interface language
        guide: { input: 'conf_ai_guide', key: 'ai_app_guide', perLang: true, defaultField: 'guide', saved: 'config_ai_guide_saved' },
    },

    _aiLang() {
        const lang = (window.i18n && window.i18n.lang) || 'fr';
        return lang === 'en' ? 'en' : 'fr';
    },

    _aiTextKey(kind) {
        const field = this._aiTextFields[kind];
        return field.perLang ? `${field.key}_${this._aiLang()}` : field.key;
    },

    async _aiTextDefault(kind) {
        const lang = this._aiLang();
        if (!this._aiTextDefaults || this._aiTextDefaultsLang !== lang) {
            this._aiTextDefaults = await API.get(`/api/chat/prompt/personality-default?lang=${lang}`);
            this._aiTextDefaultsLang = lang;
        }
        return this._aiTextDefaults[this._aiTextFields[kind].defaultField] || '';
    },

    async loadAiPersonality() {
        for (const kind of Object.keys(this._aiTextFields)) {
            const field = this._aiTextFields[kind];
            const el = document.getElementById(field.input);
            if (!el) continue;
            try {
                const saved = ((this.configData && this.configData[this._aiTextKey(kind)]) || '').trim();
                el.value = saved || await this._aiTextDefault(kind);
            } catch (e) {
                console.error(e);
            }
        }
    },

    async saveAiText(kind) {
        const field = this._aiTextFields[kind];
        const el = document.getElementById(field.input);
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

    async restoreAiText(kind) {
        const el = document.getElementById(this._aiTextFields[kind].input);
        if (!el) return;
        el.value = await this._aiTextDefault(kind);
        await this.saveAiText(kind);
    },

    async previewAiPrompt() {
        const box = document.getElementById('aiPromptPreview');
        if (!box) return;
        const role = document.getElementById('conf_ai_preview_role')?.value || 'advisor';
        box.innerHTML = `<p class="config-help">${window.i18n.t('config_ai_preview_loading')}</p>`;
        try {
            const lang = (window.i18n && window.i18n.lang) || 'fr';
            const data = await API.get(`/api/chat/prompt/preview?role=${encodeURIComponent(role)}&lang=${encodeURIComponent(lang)}`);
            const total = data.prompt_tokens + data.tools_tokens;
            const summary = window.i18n.tp('config_ai_preview_tokens', { prompt: data.prompt_tokens, tools: data.tools_tokens, total, ctx: data.num_ctx });
            box.innerHTML = `<p class="config-status ${total > data.num_ctx * 0.6 ? 'is-error' : 'is-ok'}">${window.escapeHtml(summary)}</p>` +
                data.layers.map(l => `
                    <details class="config-collapse">
                        <summary>${window.escapeHtml(window.i18n.t('config_ai_layer_' + l.id))} · ${l.tokens} tokens</summary>
                        <pre class="config-prompt-pre">${window.escapeHtml(l.text)}</pre>
                    </details>`).join('');
        } catch (e) {
            console.error(e);
            box.innerHTML = `<p class="config-status is-error">${window.i18n.t('config_ai_preview_error')}</p>`;
        }
    },

});
