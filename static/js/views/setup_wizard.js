// static/js/views/setup_wizard.js — Assistant de démarrage moderne (OmniBank Local v1.1.0+)
// Intègre : Thèmes Bento instantanés, Profil Maître & PIN, Modes d'entrée, Cold-Start Salaire & Reste à Vivre, Sauvegarde auto, Détection IA & Démo

window.SetupWizard = {
    currentStep: 0,
    totalSteps: 8,
    _demoSeeded: false,
    createdAccounts: [],
    _mainAccountId: null,
    _orgUsers: [],
    _orgMode: false,
    entryMode: 'manual',      // 'manual' | 'import' | 'sync'
    preferredHome: 'overview', // the app opens on the Cockpit
    _selectedTheme: 'dark',
    _activeProfileId: 'default',
    _activeProfileName: '',
    overlay: null,

    _autopilotEnabled: true,
    _autopilotPreset: 'balanced',
    _autopilotThreshold: 85,
    _autopilotSubtoggles: {},
    _autopilotAccordionOpen: false,

    _balancedKeys: [
        'auto_reconcile_transactions',
        'auto_commit_incoming_transactions',
        'auto_assign_chameleon_fallback',
        'auto_close_empty_import_sas',
        'auto_create_missing_categories',
        'enable_budget_creation_suggestions',
        'enable_budget_recalibration_suggestions'
    ],

    _fullKeys: [
        'auto_reconcile_transactions',
        'auto_commit_incoming_transactions',
        'auto_assign_chameleon_fallback',
        'auto_close_empty_import_sas',
        'auto_create_missing_categories',
        'enable_budget_creation_suggestions',
        'enable_budget_recalibration_suggestions',
        'bank_auto_sync_enabled',
        'auto_promote_recurrences',
        'auto_link_deviant_recurrences',
        'auto_propagate_recurrence_hikes',
        'auto_skip_unreconciled_recurrences',
        'auto_close_unreconciled_recurrences',
        'auto_create_budget_envelopes',
        'auto_apply_budget_suggestions'
    ],

    // Automatismes sous l'interrupteur général (le groupe « toujours actif » n'entre pas dans le compte)
    _switchedActiveCount() {
        return this._subtogglesDef.filter(g => !g.always).flatMap(g => g.items)
            .filter(it => Boolean(this._autopilotSubtoggles[it.key])).length;
    },

    _subtogglesDef: [
        {
            categoryKey: 'autopilot_cat_operations',
            category: 'Opérations & Ingestion',
            icon: 'tray',
            items: [
                { key: 'auto_reconcile_transactions', labelKey: 'autopilot_subtoggle_auto_reconcile_transactions', label: 'Rapprocher les opérations de la banque avec les prévisions', descKey: 'autopilot_subtoggle_auto_reconcile_transactions_desc', desc: 'Pointe et réconcilie automatiquement les écritures bancaires avec vos prévisions lorsque le score de confiance atteint le seuil.' },
                { key: 'auto_commit_incoming_transactions', labelKey: 'autopilot_subtoggle_auto_commit_incoming_transactions', label: 'Enregistrer les nouvelles opérations sans passer par le sas', descKey: 'autopilot_subtoggle_auto_commit_incoming_transactions_desc', desc: 'Intègre immédiatement les opérations confirmées en base pour garantir l\'alignement strict du solde bancaire.' },
                { key: 'auto_assign_chameleon_fallback', labelKey: 'autopilot_subtoggle_auto_assign_chameleon_fallback', label: 'Classer les achats des enseignes qui vendent de tout', descKey: 'autopilot_subtoggle_auto_assign_chameleon_fallback_desc', desc: 'Assigne une catégorie de repli temporaire sécurisée pour les marchands inconnus afin de ne bloquer aucun flux.' },
                { key: 'auto_close_empty_import_sas', labelKey: 'autopilot_subtoggle_auto_close_empty_import_sas', label: 'Fermer le sas quand tout est traité', descKey: 'autopilot_subtoggle_auto_close_empty_import_sas_desc', desc: 'Clôture automatiquement le sas d\'import dès que l\'ensemble des écritures du lot ont été traitées.' }
            ]
        },
        {
            categoryKey: 'autopilot_cat_merchants',
            category: 'Marchands & Catégories',
            icon: 'tag',
            items: [
                { key: 'auto_create_missing_categories', labelKey: 'autopilot_subtoggle_auto_create_missing_categories', label: 'Créer les catégories qui manquent', descKey: 'autopilot_subtoggle_auto_create_missing_categories_desc', desc: 'Crée automatiquement les catégories détectées lors de l\'enrichissement des flux bancaires.' }
            ]
        },
        {
            categoryKey: 'autopilot_cat_recurrences',
            category: 'Récurrences & Abonnements',
            icon: 'repeat',
            items: [
                { key: 'auto_promote_recurrences', labelKey: 'autopilot_subtoggle_auto_promote_recurrences', label: 'Créer les récurrences des prélèvements réguliers', descKey: 'autopilot_subtoggle_auto_promote_recurrences_desc', desc: 'Crée les récurrences des charges fixes (prêt, assurance, box, énergie) dès leur premier prélèvement, et celles des abonnements après 3 échéances consécutives.' },
                { key: 'auto_link_deviant_recurrences', labelKey: 'autopilot_subtoggle_auto_link_deviant_recurrences', label: 'Rattacher à sa récurrence un prélèvement au montant différent', descKey: 'autopilot_subtoggle_auto_link_deviant_recurrences_desc', desc: 'Rapproche les prélèvements récurrents dont le montant fluctue dans une fourchette tolérée de ±15%.' },
                { key: 'auto_propagate_recurrence_hikes', labelKey: 'autopilot_subtoggle_auto_propagate_recurrence_hikes', label: 'Suivre une hausse de prix durable', descKey: 'autopilot_subtoggle_auto_propagate_recurrence_hikes_desc', desc: 'Ajuste le montant prévisionnel d\'un abonnement lorsqu\'une hausse tarifaire est constatée sur 3 échéances consécutives.' },
                { key: 'auto_skip_unreconciled_recurrences', labelKey: 'autopilot_subtoggle_auto_skip_unreconciled_recurrences', label: 'Sauter une échéance jamais prélevée', descKey: 'autopilot_subtoggle_auto_skip_unreconciled_recurrences_desc', desc: 'Marque comme passée toute échéance récurrente non constatée à la fin du mois sans altérer le template.' },
                { key: 'auto_close_unreconciled_recurrences', labelKey: 'autopilot_subtoggle_auto_close_unreconciled_recurrences', label: 'Clôturer une récurrence après trois échéances sautées', descKey: 'autopilot_subtoggle_auto_close_unreconciled_recurrences_desc', desc: 'Désactive automatiquement un abonnement récurrent après N échéances consécutives jamais prélevées.' }
            ]
        },
        {
            categoryKey: 'autopilot_cat_budgets',
            category: 'Budgets & Enveloppes',
            icon: 'chart-bar',
            items: [
                
                
                { key: 'auto_create_budget_envelopes', labelKey: 'autopilot_subtoggle_auto_create_budget_envelopes', label: 'Créer les enveloppes des nouvelles catégories', descKey: 'autopilot_subtoggle_auto_create_budget_envelopes_desc', desc: 'Valide et crée immédiatement les enveloppes suggérées sans attendre votre approbation manuelle.' },
                { key: 'auto_apply_budget_suggestions', labelKey: 'autopilot_subtoggle_auto_apply_budget_suggestions', label: 'Ajuster les plafonds qui suivent les récurrences', descKey: 'autopilot_subtoggle_auto_apply_budget_suggestions_desc', desc: 'Applique automatiquement les nouveaux plafonds budgétaires calculés au 1er de chaque mois.' }
            ]
        },
        {
            categoryKey: 'autopilot_cat_always',
            category: 'Toujours actif, même en veille',
            icon: 'power',
            always: true,
            items: [
                { key: 'bank_auto_sync_enabled', labelKey: 'autopilot_subtoggle_bank_auto_sync_enabled', label: 'Relever les comptes en arrière-plan', descKey: 'autopilot_subtoggle_bank_auto_sync_enabled_desc', desc: 'Effectue le relevé bancaire périodique autonome (3h à 48h) lorsque le coffre-fort est déverrouillé.' },
                { key: 'enable_budget_creation_suggestions', labelKey: 'autopilot_subtoggle_enable_budget_creation_suggestions', label: 'Proposer de nouvelles enveloppes', descKey: 'autopilot_subtoggle_enable_budget_creation_suggestions_desc', desc: 'Analyse vos dépenses réelles pour proposer la création d\'enveloppes sur vos postes récurrents.' },
                { key: 'enable_budget_recalibration_suggestions', labelKey: 'autopilot_subtoggle_enable_budget_recalibration_suggestions', label: 'Proposer des plafonds à revoir', descKey: 'autopilot_subtoggle_enable_budget_recalibration_suggestions_desc', desc: 'Signale les enveloppes mensuelles dépassées, ou utilisées à moins de 60 %, trois périodes de suite, et propose un nouveau plafond à valider.' }
            ]
        }
    ],

    async checkAndShow() {
        try {
            const data = await API.get('/api/setup/status');
            if (data.needs_setup) {
                await this.show();
                return true;
            }
        } catch (e) {
            console.error('[SetupWizard] Échec de vérification du statut', e);
        }
        return false;
    },

    async show() {
        this.currentStep = 0;
        this.entryMode = 'manual';
        this.preferredHome = 'overview';

        // 1. Charger les comptes existants pour ne pas écraser si re-lancement
        try {
            const accounts = await API.get('/api/accounts/');
            this.createdAccounts = (accounts || []).filter(a => !a.is_closed);
        } catch (e) {
            this.createdAccounts = [];
        }

        // 2. Récupérer le mode organisation et la config
        const cfg = window.app?.config || {};
        this._orgMode = cfg.enable_org_mode === 'true';
        this.preferredHome = 'overview';

        // 3. Récupérer le compte principal
        try {
            const mainAcc = await API.get('/api/stats/main_account');
            this._mainAccountId = mainAcc?.id || null;
        } catch (e) {
            this._mainAccountId = null;
        }

        // 4. Récupérer le profil maître actif
        try {
            const pData = await API.get('/api/profiles/');
            this._activeProfileId = pData.active_profile_id || 'default';
            const prof = (pData.profiles || []).find(p => p.id === this._activeProfileId);
            this._activeProfileName = prof ? prof.name : 'Finances Personnelles';
        } catch (e) {
            this._activeProfileId = 'default';
            this._activeProfileName = 'Finances Personnelles';
        }

        // 5. Thème actuel
        if (window.ThemeManager) {
            this._selectedTheme = window.ThemeManager.currentThemeId || 'dark';
        }

        // 6. Charger l'état actuel de l'Auto-Pilote
        try {
            const apStatus = await API.get('/api/autopilot/status');
            this._autopilotEnabled = apStatus.enabled !== false;
            this._autopilotPreset = apStatus.preset || 'balanced';
            this._autopilotThreshold = apStatus.threshold || 85;
            this._autopilotSubtoggles = { ...(apStatus.subtoggles || {}) };
        } catch (e) {
            this._autopilotEnabled = true;
            this._autopilotPreset = 'balanced';
            this._autopilotThreshold = 85;
            this._autopilotSubtoggles = {};
            this._balancedKeys.forEach(k => { this._autopilotSubtoggles[k] = true; });
            this._fullKeys.forEach(k => {
                if (this._autopilotSubtoggles[k] === undefined) this._autopilotSubtoggles[k] = false;
            });
        }

        this._buildOverlay();
        this._renderStep();
    },

    dismiss() {
        if (this.overlay) {
            this.overlay.classList.add('wizard-fade-out');
            setTimeout(() => {
                this.overlay.remove();
                this.overlay = null;
                this.refreshDemoBanner();

                // Rediriger selon le mode d'entrée choisi lors du wizard
                const route = () => {
                    if (this.entryMode === 'import' && window.BankSyncView && typeof window.BankSyncView.openReviewModal === 'function') {
                        window.app.loadView(this.preferredHome);
                        setTimeout(() => {
                            const btnImport = document.getElementById('btnImportStatement') || document.querySelector('button[onclick*="import"]');
                            if (btnImport) btnImport.click();
                        }, 250);
                    } else if (this.entryMode === 'sync') {
                        this._afterSyncDismiss();
                    } else {
                        window.app.loadView(this.preferredHome);
                    }
                };
                if (window.app && typeof window.app._initUI === 'function' && !window.app._uiInitialized) {
                    // Premier lancement : l'interface s'initialise d'abord, puis l'import ou la banque prennent le relais
                    Promise.resolve(window.app._initUI()).then(() => {
                        if (this.entryMode === 'import' || this.entryMode === 'sync') route();
                    });
                } else if (window.app) {
                    window.app.refreshSidebar();
                    route();
                }
            }, 350);
        }
    },

    _buildOverlay() {
        if (this.overlay) this.overlay.remove();

        const el = document.createElement('div');
        el.id = 'setupWizardOverlay';
        el.className = 'wizard-overlay';
        el.innerHTML = `
            <button id="wizardSkipBtn" class="wizard-skip-btn" onclick="window.SetupWizard.dismiss()">
                ✕ <span data-i18n="wizard_skip">${window.i18n.t('wizard_skip')}</span>
            </button>
            <div class="wizard-container">
                <div class="wizard-progress" id="wizardProgress"></div>
                <div class="wizard-body" id="wizardBody"></div>
            </div>
        `;
        document.body.appendChild(el);
        this.overlay = el;

        requestAnimationFrame(() => el.classList.add('wizard-visible'));
    },

    _renderProgress() {
        const bar = document.getElementById('wizardProgress');
        if (!bar) return;
        // 7 étapes symétriques (l'étape 3 est "Membres" en mode Org, ou "Salaire" en mode standard)
        const icons = this._orgMode
            ? ['hand-waving', 'lock-simple', 'bank', 'users', 'note-pencil', 'lightning', 'robot', 'rocket-launch']
            : ['hand-waving', 'lock-simple', 'bank', 'coins', 'note-pencil', 'lightning', 'robot', 'rocket-launch'];

        bar.innerHTML = icons.map((ic, i) => `
            <div class="wizard-step-dot ${i < this.currentStep ? 'done' : ''} ${i === this.currentStep ? 'active' : ''}">
                <span class="wizard-dot-icon">${window.Icon(ic, 16)}</span>
                <span class="wizard-dot-line"></span>
            </div>
        `).join('');
    },

    _renderStep() {
        this._renderProgress();
        const body = document.getElementById('wizardBody');
        if (!body) return;

        body.classList.remove('wizard-step-enter');
        void body.offsetWidth; // Force reflow
        body.classList.add('wizard-step-enter');

        switch (this.currentStep) {
            case 0: this._stepWelcome(body); break;
            case 1: this._stepProfileSecurity(body); break;
            case 2: this._stepAccounts(body); break;
            case 3:
                if (this._orgMode) {
                    this._stepUsers(body);
                } else {
                    this._stepPayDay(body);
                }
                break;
            case 4: this._stepGuide(body); break;
            case 5: this._stepAutomations(body); break;
            case 6: this._stepAI(body); break;
            case 7: this._stepConfirm(body); break;
        }

        window.i18n.translateDOM(body);
    },

    _nav(direction) {
        const maxStep = this.totalSteps - 1;
        this.currentStep = Math.max(0, Math.min(maxStep, this.currentStep + direction));
        this._renderStep();
    },

    // ── Étape 0 : Bienvenue, Langue & Thème ────────────────────────
    _stepWelcome(body) {
        const isOrg = this._orgMode || false;
        const themes = [
            { id: 'dark', icon: 'moon', nameKey: 'wizard_theme_dark', bg: '#161c24', accent: '#6366f1' },
            { id: 'light', icon: 'sun', nameKey: 'wizard_theme_light', bg: '#f4f6f8', accent: '#6366f1' },
            { id: 'titanium-dark', icon: 'moon-stars', nameKey: 'wizard_theme_titanium_dark', bg: '#21252d', accent: '#60a5fa' },
            { id: 'titanium-light', icon: 'snowflake', nameKey: 'wizard_theme_titanium_light', bg: '#f7f5f0', accent: '#c25e00' }
        ];

        body.innerHTML = `
            <div class="wizard-step-content wizard-center">
                <div class="wizard-logo-anim">
                    <img src="/static/img/logo.png" alt="OmniBank Logo" style="width: 72px; height: 72px; border-radius: 18px; object-fit: cover; box-shadow: 0 4px 16px rgba(0,0,0,0.25);">
                </div>
                <h1 class="wizard-title" data-i18n="wizard_welcome_title">${window.i18n.t('wizard_welcome_title')}</h1>
                <p class="wizard-subtitle" data-i18n="wizard_welcome_desc">${window.i18n.t('wizard_welcome_desc')}</p>

                <!-- Langue -->
                <div class="wizard-lang-picker">
                    <button class="wizard-lang-btn ${window.i18n.lang === 'fr' ? 'active' : ''}" onclick="window.SetupWizard._setLang('fr')">
                        <span class="fi fi-fr"></span> Français
                    </button>
                    <button class="wizard-lang-btn ${window.i18n.lang === 'en' ? 'active' : ''}" onclick="window.SetupWizard._setLang('en')">
                        <span class="fi fi-gb"></span> English
                    </button>
                </div>

                <!-- Thème visuel interactif immédiat -->
                <div style="margin-top: 18px; width: 100%; max-width: 440px;">
                    <label style="font-size: 11px; font-weight: bold; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px;" data-i18n="wizard_theme_title">
                        ${window.i18n.t('wizard_theme_title') || 'Thème d\'affichage'}
                    </label>
                    <div class="wizard-theme-picker">
                        ${themes.map(t => {
                            const isActive = this._selectedTheme === t.id;
                            const title = window.i18n.t(t.nameKey) || t.id;
                            return `
                                <div class="wizard-theme-card ${isActive ? 'active' : ''}" onclick="window.SetupWizard._selectTheme('${t.id}')">
                                    <span class="wizard-theme-icon">${window.Icon(t.icon, 20)}</span>
                                    <div class="wizard-theme-info">
                                        <span class="wizard-theme-name">${title}</span>
                                        <div class="wizard-theme-dots">
                                            <span class="wizard-theme-dot" style="background: ${t.bg};"></span>
                                            <span class="wizard-theme-dot" style="background: ${t.accent};"></span>
                                        </div>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>

                <!-- Devise Globale -->
                <div style="margin-top: 12px; text-align: center;">
                    <label style="font-size: 11px; font-weight: bold; color: var(--text-muted); text-transform: uppercase;" data-i18n="config_base_currency_label">
                        ${window.i18n.t('config_base_currency_label') || 'Devise Principale Globale'}
                    </label>
                    <select id="wizBaseCurrency" class="wizard-input" style="margin-top: 5px; text-align: center; max-width: 220px; margin-left: auto; margin-right: auto; display: block;">
                        <option value="EUR" ${(window.appBaseCurrency || 'EUR') === 'EUR' ? 'selected' : ''}>EUR (€) - Euro</option>
                        <option value="USD" ${window.appBaseCurrency === 'USD' ? 'selected' : ''}>USD ($) - Dollar US</option>
                        <option value="GBP" ${window.appBaseCurrency === 'GBP' ? 'selected' : ''}>GBP (£) - Livre Sterling</option>
                        <option value="CHF" ${window.appBaseCurrency === 'CHF' ? 'selected' : ''}>CHF - Franc Suisse</option>
                        <option value="CAD" ${window.appBaseCurrency === 'CAD' ? 'selected' : ''}>CAD (CA$) - Dollar Canadien</option>
                        <option value="JPY" ${window.appBaseCurrency === 'JPY' ? 'selected' : ''}>JPY (¥) - Yen Japonais</option>
                    </select>
                </div>

                <!-- Mode Organisation (absent de l'application Android : il demande une clé de licence) -->
                <div class="wizard-org-toggle" ${API.isAndroidApp() ? 'style="display:none;"' : ''}>
                    <label class="wizard-ai-toggle-row" style="justify-content:center; gap:14px;">
                        ${window.Icon('buildings', 18)}
                        <span data-i18n="wizard_org_mode">${window.i18n.t('wizard_org_mode')}</span>
                        <div class="wizard-toggle">
                            <input type="checkbox" id="wizOrgToggle" ${isOrg ? 'checked' : ''} onchange="window.SetupWizard._orgMode = this.checked">
                            <span class="wizard-toggle-slider"></span>
                        </div>
                    </label>
                    <p class="wizard-hint" data-i18n="wizard_org_mode_hint">${window.i18n.t('wizard_org_mode_hint')}</p>
                </div>

                <button class="wizard-btn-primary" onclick="window.SetupWizard._saveStepWelcome()">
                    ${window.i18n.t('wizard_btn_start')} →
                </button>
            </div>
        `;
    },

    _selectTheme(themeId) {
        this._selectedTheme = themeId;
        if (window.ThemeManager) {
            window.ThemeManager.applyTheme(themeId);
        }
        // Rafraîchir les cartes sans re-render complet pour conserver le scroll
        document.querySelectorAll('.wizard-theme-card').forEach((card, i) => {
            const themes = ['dark', 'light', 'titanium-dark', 'titanium-light'];
            card.classList.toggle('active', themes[i] === themeId);
        });
    },

    async _setLang(lang) {
        await window.i18n.setLang(lang);
        const flag = document.getElementById('currentLangFlag');
        if (flag) flag.className = `fi fi-${lang === 'en' ? 'gb' : 'fr'}`;
        this._renderStep();
    },

    async _saveStepWelcome() {
        this._orgMode = document.getElementById('wizOrgToggle')?.checked || false;
        const baseCurr = document.getElementById('wizBaseCurrency')?.value || 'EUR';

        // Contrôle de licence si mode organisation activé
        if (this._orgMode && window.LicenseManager) {
            const status = await window.LicenseManager.getStatus();
            if (!status.active) {
                const activated = await window.LicenseManager.open();
                if (!activated) {
                    this._orgMode = false;
                    const chk = document.getElementById('wizOrgToggle');
                    if (chk) chk.checked = false;
                    return;
                }
            }
        }

        try {
            const val = this._orgMode ? 'true' : 'false';
            await API.post('/api/config/', { enable_org_mode: val, base_currency: baseCurr });
            window.appBaseCurrency = baseCurr;
            if (window.app) {
                if (!window.app.config) window.app.config = {};
                window.app.config.enable_org_mode = val;
                window.app.config.base_currency = baseCurr;
            }
        } catch (e) {
            console.error('[SetupWizard] Erreur sauvegarde mode org & devise', e);
        }

        this._nav(1);
    },

    // ── Étape 1 : Profil Maître & Sécurité ─────────────────────────
    _stepProfileSecurity(body) {
        body.innerHTML = `
            <div class="wizard-step-content">
                <h2 class="wizard-step-title">${window.Icon('lock-simple', 22)} ${window.i18n.t('wizard_profile_title') || 'Profil Maître & Sécurité'}</h2>
                <p class="wizard-step-desc">${window.i18n.t('wizard_profile_desc') || 'Nommez votre espace et protégez vos données financières locales.'}</p>

                <!-- Nom du profil -->
                <div class="wizard-profile-card">
                    <div class="wizard-form-field">
                        <label style="font-size: 11.5px; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">
                            ${window.i18n.t('wizard_profile_name_label') || 'Nom du profil maître'}
                        </label>
                        <input type="text" id="wizProfileName" class="wizard-input" value="${this._activeProfileName || 'Finances Personnelles'}" placeholder="${window.i18n.t('wizard_profile_name_ph') || 'ex: Finances Personnelles, Foyer...'}">
                    </div>
                </div>

                <!-- Verrouillage PIN optionnel -->
                <div class="wizard-profile-card">
                    <label class="wizard-ai-toggle-row">
                        <span style="font-weight: 600; font-size: 13.5px;">${window.Icon('key', 15)} ${window.i18n.t('wizard_profile_pin_enable') || 'Protéger ce profil par un code PIN'}</span>
                        <div class="wizard-toggle">
                            <input type="checkbox" id="wizPinToggle" onchange="document.getElementById('wizPinContainer').style.display = this.checked ? 'block' : 'none';">
                            <span class="wizard-toggle-slider"></span>
                        </div>
                    </label>

                    <div id="wizPinContainer" style="display: none; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--border-color);">
                        <div class="wizard-pin-inputs">
                            <div class="wizard-pin-field">
                                <label>${window.i18n.t('wizard_profile_pin_label') || 'Code PIN (4 à 6 chiffres)'}</label>
                                <input type="password" id="wizPinInput" class="wizard-input" maxlength="6" placeholder="••••" style="text-align: center; letter-spacing: 4px; font-size: 16px;">
                            </div>
                            <div class="wizard-pin-field">
                                <label>${window.i18n.t('wizard_profile_pin_confirm_label') || 'Confirmer le code PIN'}</label>
                                <input type="password" id="wizPinConfirmInput" class="wizard-input" maxlength="6" placeholder="••••" style="text-align: center; letter-spacing: 4px; font-size: 16px;">
                            </div>
                        </div>
                        <p class="wizard-hint" style="margin-top: 8px;">
                            ${window.Icon('lightbulb', 15)} En cas d'inactivité de plus de 5 minutes, OmniBank verrouillera l'écran pour protéger vos données.
                        </p>
                    </div>
                </div>

                <!-- Sauvegarde automatique locale -->
                <div class="wizard-profile-card">
                    <label class="wizard-ai-toggle-row">
                        <div>
                            <span style="font-weight: 600; font-size: 13.5px;">${window.Icon('floppy-disk', 15)} ${window.i18n.t('wizard_autobackup_enable') || 'Sauvegarde automatique locale (recommandé)'}</span>
                            <p style="font-size: 11.5px; color: var(--text-muted); margin: 3px 0 0 0;">${window.i18n.t('wizard_autobackup_hint') || 'Crée des sauvegardes ZIP horodatées chaque semaine sur votre disque.'}</p>
                        </div>
                        <div class="wizard-toggle">
                            <input type="checkbox" id="wizAutoBackupToggle" checked>
                            <span class="wizard-toggle-slider"></span>
                        </div>
                    </label>
                </div>

                <div class="wizard-nav">
                    <button class="wizard-btn-ghost" onclick="window.SetupWizard._nav(-1)">← ${window.i18n.t('wizard_btn_back')}</button>
                    <button class="wizard-btn-primary" onclick="window.SetupWizard._saveProfileSecurity()">
                        ${window.i18n.t('wizard_btn_next')} →
                    </button>
                </div>
            </div>
        `;
    },

    async _saveProfileSecurity() {
        const name = document.getElementById('wizProfileName')?.value.trim();
        const pinEnabled = document.getElementById('wizPinToggle')?.checked;
        const pin = document.getElementById('wizPinInput')?.value.trim();
        const pinConfirm = document.getElementById('wizPinConfirmInput')?.value.trim();
        const autoBackup = document.getElementById('wizAutoBackupToggle')?.checked;

        // Validation PIN si activé
        if (pinEnabled) {
            if (!pin || pin.length < 4 || pin.length > 6 || !/^\d+$/.test(pin)) {
                showToast(window.i18n.t('wizard_profile_pin_len_error') || 'Le code PIN doit comporter entre 4 et 6 chiffres.', 'error');
                return;
            }
            if (pin !== pinConfirm) {
                showToast(window.i18n.t('wizard_profile_pin_mismatch') || 'Les deux codes PIN saisis ne correspondent pas.', 'error');
                return;
            }
        }

        // Sauvegarder le nom du profil
        if (name && name !== this._activeProfileName) {
            try {
                await API.put(`/api/profiles/${this._activeProfileId}`, { name });
                this._activeProfileName = name;
            } catch (e) {
                console.warn('[SetupWizard] Erreur mise à jour profil', e);
            }
        }

        // Sauvegarder le code PIN
        if (pinEnabled && pin) {
            try {
                const pinRes = await API.post(`/api/profiles/${this._activeProfileId}/pin`, { pin });
                if (pinRes && pinRes.session_token) API.setSessionToken(pinRes.session_token);
                if (pinRes && pinRes.recovery_code && window.app && window.app.showRecoveryCode) {
                    await window.app.showRecoveryCode(pinRes.recovery_code);
                }
                showToast('Code PIN configuré avec succès', 'success');
            } catch (e) {
                console.warn('[SetupWizard] Erreur enregistrement PIN', e);
            }
        }

        // Sauvegarder l'auto-backup
        try {
            await API.post('/api/config/', {
                auto_backup_enabled: autoBackup ? 'true' : 'false',
                auto_backup_frequency: 'weekly',
                auto_backup_retention: '10'
            });
        } catch (e) {
            console.warn('[SetupWizard] Erreur auto backup', e);
        }

        this._nav(1);
    },

    // ── Étape 2 : Mode d'entrée & Comptes ──────────────────────────
    _stepAccounts(body) {
        const isManual = this.entryMode === 'manual';
        const isImport = this.entryMode === 'import';
        const isSync = this.entryMode === 'sync';
        const isDemo = this.entryMode === 'demo';

        body.innerHTML = `
            <div class="wizard-step-content">
                <h2 class="wizard-step-title">${window.Icon('bank', 22)} ${window.i18n.t('wizard_accounts_title')}</h2>
                <p class="wizard-step-desc">${window.i18n.t('wizard_accounts_desc')}</p>

                <!-- Choix du mode d'entrée -->
                <div class="wizard-entry-grid">
                    <div class="wizard-entry-tile ${isSync ? 'active' : ''}" onclick="window.SetupWizard._setEntryMode('sync')" style="position:relative;">
                        <span class="wizard-preset-badge" style="position:absolute; top:8px; right:8px;">${window.Icon('star', 12)} ${this._t('wizard_entry_recommended', 'Recommandé')}</span>
                        <div class="wizard-entry-icon">${window.Icon('lightning', 28)}</div>
                        <div class="wizard-entry-title">${this._t('wizard_entry_sync', 'Connecter ma banque')}</div>
                        <div class="wizard-entry-desc">${this._t('wizard_entry_sync_desc', 'Vos opérations arrivent toutes seules. Lecture seule, chiffrées en local.')}</div>
                    </div>
                    <div class="wizard-entry-tile ${isImport ? 'active' : ''}" onclick="window.SetupWizard._setEntryMode('import')">
                        <div class="wizard-entry-icon">${window.Icon('download-simple', 28)}</div>
                        <div class="wizard-entry-title">${window.i18n.t('wizard_entry_import') || 'Importer un relevé'}</div>
                        <div class="wizard-entry-desc">${window.i18n.t('wizard_entry_import_desc') || 'Chargez directement votre premier fichier (CSV, Excel, OFX).'}</div>
                    </div>
                    <div class="wizard-entry-tile ${isManual ? 'active' : ''}" onclick="window.SetupWizard._setEntryMode('manual')">
                        <div class="wizard-entry-icon">${window.Icon('pencil-line', 28)}</div>
                        <div class="wizard-entry-title">${window.i18n.t('wizard_entry_manual') || 'Saisie manuelle'}</div>
                        <div class="wizard-entry-desc">${window.i18n.t('wizard_entry_manual_desc') || 'Créez vos comptes un par un avec leur solde initial.'}</div>
                    </div>
                    <div class="wizard-entry-tile ${isDemo ? 'active' : ''}" onclick="window.SetupWizard._setEntryMode('demo')">
                        <div class="wizard-entry-icon">${window.Icon('flask', 28)}</div>
                        <div class="wizard-entry-title">${this._t('wizard_entry_demo', 'Essayer avec une démo')}</div>
                        <div class="wizard-entry-desc">${this._t('wizard_entry_demo_desc', 'Aucun compte à créer : 6 mois de données fictives, effaçables en un clic.')}</div>
                    </div>
                </div>

                <!-- Formulaire manuel (si manual sélectionné) -->
                <div id="wizManualAccountSection" style="${isManual ? 'display:block;' : 'display:none;'}">
                    <div class="wizard-account-form">
                        <div class="wizard-form-row">
                            <div class="wizard-form-field" style="flex:2;">
                                <label data-i18n="wizard_acc_name">${window.i18n.t('wizard_acc_name')}</label>
                                <input type="text" id="wizAccName" class="wizard-input" placeholder="${window.i18n.t('wizard_acc_name_ph')}">
                            </div>
                            <div class="wizard-form-field" style="flex:1;">
                                <label data-i18n="wizard_acc_type">${window.i18n.t('wizard_acc_type')}</label>
                                <select id="wizAccType" class="wizard-input">
                                    <option value="Compte courant">${window.i18n.t('wizard_type_checking')}</option>
                                    <option value="Livret">${window.i18n.t('wizard_type_savings')}</option>
                                    <option value="PEA">${window.i18n.t('wizard_type_pea')}</option>
                                    <option value="Assurance Vie">${window.i18n.t('wizard_type_life_ins')}</option>
                                    <option value="PER">${window.i18n.t('wizard_type_per')}</option>
                                    <option value="Autre">${window.i18n.t('wizard_type_other')}</option>
                                </select>
                            </div>
                            <div class="wizard-form-field" style="flex:0.8;">
                                <label data-i18n="acc_th_currency">${window.i18n.t('acc_th_currency') || 'Devise'}</label>
                                <select id="wizAccCurrency" class="wizard-input">
                                    <option value="EUR" ${(window.appBaseCurrency || 'EUR') === 'EUR' ? 'selected' : ''}>EUR (€)</option>
                                    <option value="USD" ${window.appBaseCurrency === 'USD' ? 'selected' : ''}>USD ($)</option>
                                    <option value="GBP" ${window.appBaseCurrency === 'GBP' ? 'selected' : ''}>GBP (£)</option>
                                    <option value="CHF" ${window.appBaseCurrency === 'CHF' ? 'selected' : ''}>CHF</option>
                                    <option value="CAD" ${window.appBaseCurrency === 'CAD' ? 'selected' : ''}>CAD (CA$)</option>
                                    <option value="JPY" ${window.appBaseCurrency === 'JPY' ? 'selected' : ''}>JPY (¥)</option>
                                </select>
                            </div>
                            <div class="wizard-form-field" style="flex:1;">
                                <label data-i18n="wizard_acc_balance">${window.i18n.t('wizard_acc_balance')}</label>
                                <input type="number" id="wizAccBalance" class="wizard-input" step="0.01" placeholder="0.00">
                            </div>
                        </div>
                        <button class="wizard-btn-secondary" onclick="window.SetupWizard._addAccount()">
                            + ${window.i18n.t('wizard_btn_add_account')}
                        </button>
                    </div>

                    <div id="wizAccountsList" class="wizard-accounts-list">
                        ${this._renderAccountsList()}
                    </div>
                </div>

                <!-- Message d'information si Import ou Synchro -->
                <div id="wizAlternativeEntryNotice" style="${!isManual ? 'display:block;' : 'display:none;'}; background: var(--bg-base); border: 1px solid var(--border-color); border-radius: 12px; padding: 18px; margin: 16px 0; text-align: left;">
                    ${this._entryNoticeInner(this.entryMode)}
                </div>

                <div class="wizard-nav">
                    <button class="wizard-btn-ghost" onclick="window.SetupWizard._nav(-1)">← ${window.i18n.t('wizard_btn_back')}</button>
                    <button class="wizard-btn-primary" onclick="window.SetupWizard._goFromAccounts()">
                        ${window.i18n.t('wizard_btn_next')} →
                    </button>
                </div>
            </div>
        `;
        if (isSync && typeof this._refreshBankPanel === 'function') this._refreshBankPanel();
    },

    _t(key, fallback) {
        const v = window.i18n.t(key);
        return (v && v !== key) ? v : fallback;
    },

    _entryNoticeInner(mode) {
        const box = (title, desc, extra = '') => `
            <div style="font-weight: 700; font-size: 14px; margin-bottom: 6px; color: var(--accent);">${title}</div>
            <p style="font-size: 12.5px; color: var(--text-muted); margin: 0; line-height: 1.5;">${desc}</p>${extra}`;
        if (mode === 'import') {
            return box(window.Icon('file-text', 16) + ' ' + this._t('wizard_notice_import_title', 'Importation immédiate à la fin du wizard'),
                this._t('wizard_notice_import_desc', 'Dès la fin de l\'assistant, le cockpit d\'importation s\'ouvrira pour charger votre fichier. Vos comptes seront détectés automatiquement à partir des lignes du relevé.'));
        }
        if (mode === 'sync' && this._bankLoaded && typeof this._bankPanelHtml === 'function') {
            return this._bankPanelHtml();
        }
        if (mode === 'sync') {
            const bullets = [
                ['wizard_notice_sync_b1', 'Aucun cloud : identifiants chiffrés dans un coffre-fort local', 'lock-simple'],
                ['wizard_notice_sync_b2', 'Lecture seule : OmniBank ne peut jamais effectuer de paiement', 'eye'],
                ['wizard_notice_sync_b3', 'Combinée à l\'Auto-Pilote, vos opérations se classent et se pointent seules', 'robot']
            ].map(([k, f, ic]) => `<li style="list-style:none; display:flex; gap:7px; align-items:baseline;">${window.Icon(ic, 14)}<span>${this._t(k, f)}</span></li>`).join('');
            return box(window.Icon('lightning', 16) + ' ' + this._t('wizard_notice_sync_title', 'Synchronisation bancaire : la voie royale'),
                this._t('wizard_notice_sync_desc', 'Dès la fin de l\'assistant, nous vous guidons pour connecter votre banque via le coffre-fort sécurisé.'),
                `<ul style="margin:10px 0 0; padding-left:0; font-size:12px; color:var(--text-muted); line-height:1.7;">${bullets}</ul>`);
        }
        if (mode === 'demo') {
            return box(window.Icon('flask', 16) + ' ' + this._t('wizard_notice_demo_title', 'Mode découverte'),
                this._t('wizard_notice_demo_desc', 'Un foyer fictif est chargé : 4 comptes, 6 mois d\'historique, budgets, récurrences et décisions de l\'Auto-Pilote. Un bandeau vous permettra de tout effacer en un clic pour repartir à neuf.'));
        }
        return '';
    },

    _setEntryMode(mode) {
        this.entryMode = mode;
        const isManual = mode === 'manual';
        const manualSec = document.getElementById('wizManualAccountSection');
        const altNotice = document.getElementById('wizAlternativeEntryNotice');
        if (manualSec) manualSec.style.display = isManual ? 'block' : 'none';
        if (altNotice) {
            altNotice.style.display = !isManual ? 'block' : 'none';
            altNotice.innerHTML = this._entryNoticeInner(mode);
        }

        document.querySelectorAll('.wizard-entry-tile').forEach(t => t.classList.remove('active'));
        event.currentTarget?.classList.add('active');
        if (mode === 'sync' && typeof this._refreshBankPanel === 'function') this._refreshBankPanel();
    },

    _renderAccountsList() {
        if (this.createdAccounts.length === 0) {
            return `<p class="wizard-empty-hint" data-i18n="wizard_no_accounts">${window.i18n.t('wizard_no_accounts')}</p>`;
        }
        return this.createdAccounts.map((acc, i) => {
            const isMain = acc.id === this._mainAccountId;
            const curr = acc.currency || window.appBaseCurrency || 'EUR';
            return `
            <div class="wizard-account-card">
                <button class="wizard-star-btn ${isMain ? 'active' : ''}" onclick="window.SetupWizard._setMainAccount(${acc.id})" title="${window.i18n.t('acc_set_main')}">${window.Icon('star', 16)}</button>
                <div class="wizard-account-info">
                    <strong>${window.escapeHtml(acc.name)}</strong>
                    <span class="wizard-account-type">${acc.type} <small style="opacity:0.8;">(${curr})</small></span>
                </div>
                <div class="wizard-account-balance">${formatCurrency(acc.initial_balance, curr)}</div>
                <button class="wizard-btn-remove" onclick="window.SetupWizard._removeAccount(${i})">✕</button>
            </div>
            `;
        }).join('');
    },

    async _addAccount() {
        const name = document.getElementById('wizAccName').value.trim();
        const type = document.getElementById('wizAccType').value;
        const balance = parseFloat(document.getElementById('wizAccBalance').value) || 0;
        const currency = document.getElementById('wizAccCurrency')?.value || window.appBaseCurrency || 'EUR';

        if (!name) {
            showToast(window.i18n.t('wizard_toast_name_required'), 'error');
            return;
        }
        if (this.createdAccounts.some(a => a.name.toLowerCase() === name.toLowerCase())) {
            showToast(window.i18n.t('wizard_toast_duplicate'), 'error');
            return;
        }

        try {
            const palette = (typeof ACCOUNT_COLORS !== 'undefined') ? ACCOUNT_COLORS : ['#3366ff','#36b37e','#ff5630','#ffab00','#00b8d9','#6554c0','#ff8a65','#e91e8a','#8bc34a','#795548'];
            const usedColors = this.createdAccounts.map(a => a.color).filter(Boolean);
            let color = palette.find(c => !usedColors.includes(c)) || palette[this.createdAccounts.length % palette.length];
            const created = await API.post('/api/accounts/', { name, type, initial_balance: balance, is_closed: false, color, currency });
            this.createdAccounts.push(created);

            document.getElementById('wizAccountsList').innerHTML = this._renderAccountsList();
            document.getElementById('wizAccName').value = '';
            document.getElementById('wizAccBalance').value = '';
            document.getElementById('wizAccName').focus();

            const nextBtn = document.querySelector('.wizard-nav .wizard-btn-primary');
            if (nextBtn) nextBtn.disabled = false;

            if (this.createdAccounts.length === 1 && !this._mainAccountId) {
                await this._setMainAccount(created.id);
            }
            showToast(window.i18n.t('wizard_toast_account_added'), 'success');
        } catch (e) {
            console.error('[SetupWizard] Erreur création compte', e);
            showToast(window.i18n.t('wizard_toast_account_error'), 'error');
        }
    },

    async _removeAccount(index) {
        const acc = this.createdAccounts[index];
        try {
            await API.del(`/api/accounts/${acc.id}`);
            this.createdAccounts.splice(index, 1);
            document.getElementById('wizAccountsList').innerHTML = this._renderAccountsList();
        } catch (e) {
            console.error('[SetupWizard] Erreur suppression compte', e);
        }
    },

    async _setMainAccount(id) {
        try {
            await API.post(`/api/stats/main_account/${id}`);
            this._mainAccountId = id;
            document.getElementById('wizAccountsList').innerHTML = this._renderAccountsList();
        } catch (e) {
            console.error('[SetupWizard] Erreur compte principal', e);
        }
    },

    async _goFromAccounts() {
        // Mode démo : aucun compte à créer, le jeu de données fournit tout.
        if (this.entryMode === 'demo') {
            if (!this._demoSeeded && !(await this._seedDemo())) return;
            this._nav(1);
            return;
        }

        // Créer un compte n'est plus obligatoire : un compte courant par défaut est posé en coulisses
        // (sans lui, l'application considérerait l'installation comme vierge au prochain démarrage).
        if (this.createdAccounts.length === 0) {
            try {
                const defAcc = await API.post('/api/accounts/', {
                    name: 'Compte Courant',
                    type: 'Compte courant',
                    initial_balance: 0.0,
                    is_closed: false,
                    color: '#3366ff',
                    currency: window.appBaseCurrency || 'EUR'
                });
                this.createdAccounts.push(defAcc);
                await this._setMainAccount(defAcc.id);
            } catch (e) {
                console.warn('[SetupWizard] Erreur création compte courant par défaut', e);
            }
        }

        this._nav(1);
    },

    // ── Étape 3 (Mode Org) : Utilisateurs ──────────────────────────
    async _stepUsers(body) {
        try { await API.post('/api/org_users/ensure_default'); } catch(e) {}
        try { this._orgUsers = await API.get('/api/org_users/'); } catch(e) { this._orgUsers = []; }

        body.innerHTML = `
            <div class="wizard-step-content">
                <h2 class="wizard-step-title">${window.Icon('users', 22)} ${window.i18n.t('wizard_users_title')}</h2>
                <p class="wizard-step-desc">${window.i18n.t('wizard_users_desc')}</p>

                <div class="wizard-account-form">
                    <div class="wizard-form-row">
                        <div class="wizard-form-field" style="flex:2;">
                            <label data-i18n="ph_user_name">${window.i18n.t('ph_user_name')}</label>
                            <input type="text" id="wizUserName" class="wizard-input" placeholder="${window.i18n.t('ph_user_name')}">
                        </div>
                    </div>
                    <button class="wizard-btn-secondary" onclick="window.SetupWizard._addWizUser()">
                        + ${window.i18n.t('btn_add_user')}
                    </button>
                </div>

                <div id="wizUsersList" class="wizard-accounts-list">
                    ${this._renderWizUsersList()}
                </div>

                <div class="wizard-nav">
                    <button class="wizard-btn-ghost" onclick="window.SetupWizard._nav(-1)">← ${window.i18n.t('wizard_btn_back')}</button>
                    <button class="wizard-btn-primary" onclick="window.SetupWizard._nav(1)">
                        ${window.i18n.t('wizard_btn_next')} →
                    </button>
                </div>
            </div>
        `;
        setTimeout(() => {
            const el = document.getElementById('wizUserName');
            if (el) el.focus();
        }, 100);
    },

    _renderWizUsersList() {
        if (!this._orgUsers || this._orgUsers.length === 0) {
            return '<p class="wizard-empty-hint">—</p>';
        }
        return this._orgUsers.filter(u => u.is_active).map(u => `
            <div class="wizard-account-card">
                <div class="wizard-account-info">
                    <strong>${window.Icon('user', 14)} ${window.escapeHtml(u.name)}</strong>
                </div>
                <button class="wizard-btn-remove" onclick="window.SetupWizard._removeWizUser(${u.id})">✕</button>
            </div>
        `).join('');
    },

    async _addWizUser() {
        const input = document.getElementById('wizUserName');
        const name = input?.value.trim();
        if (!name) { showToast(window.i18n.t('wizard_toast_name_required'), 'error'); return; }
        if (this._orgUsers.some(u => u.name.toLowerCase() === name.toLowerCase())) {
            showToast(window.i18n.t('wizard_toast_duplicate'), 'error'); return;
        }
        try {
            const created = await API.post('/api/org_users/', { name });
            this._orgUsers.push(created);
            document.getElementById('wizUsersList').innerHTML = this._renderWizUsersList();
            input.value = '';
            input.focus();
            showToast(window.i18n.t('toast_user_added'), 'success');
        } catch(e) {
            showToast(e.message || 'Error', 'error');
        }
    },

    async _removeWizUser(id) {
        try {
            await API.put(`/api/org_users/${id}`, { is_active: false });
            this._orgUsers = this._orgUsers.filter(u => u.id !== id);
            document.getElementById('wizUsersList').innerHTML = this._renderWizUsersList();
            showToast(window.i18n.t('toast_user_deactivated'), 'success');
        } catch(e) {
            showToast(e.message || 'Error', 'error');
        }
    },

    // ── Étape 3 (Mode Standard) : Salaire & Reste à Vivre Cold-Start ──
    _stepPayDay(body) {
        body.innerHTML = `
            <div class="wizard-step-content wizard-center">
                <h2 class="wizard-step-title">${window.Icon('coins', 22)} ${window.i18n.t('wizard_pay_title')}</h2>
                <p class="wizard-step-desc" data-i18n="wizard_pay_desc">${window.i18n.t('wizard_pay_desc')}</p>

                <!-- Jour de paie -->
                <div class="wizard-pay-input-group">
                    <label data-i18n="wizard_pay_day_label">${window.i18n.t('wizard_pay_day_label')}</label>
                    <input type="number" id="wizPayDay" class="wizard-input wizard-pay-input" min="1" max="31" placeholder="ex: 28" value="28">
                </div>

                <!-- Montant net estimé (Cold-start Reste à Vivre) -->
                <div class="wizard-pay-input-group" style="margin-top: 14px;">
                    <label>${window.i18n.t('wizard_pay_amount_label') || 'Montant net mensuel estimé'}</label>
                    <input type="number" id="wizPayAmount" class="wizard-input wizard-pay-input" step="0.01" placeholder="${window.i18n.t('wizard_pay_amount_ph') || 'ex: 2500.00'}">
                    <p class="wizard-hint" style="margin-top: 5px; font-size: 11.5px;">
                        ${window.i18n.t('wizard_pay_amount_hint') || 'Sert à reconnaître votre salaire dans les opérations de la banque. Aucune opération n\'est créée.'}
                    </p>
                </div>

                <!-- Option bimensuelle -->
                <label class="wizard-bimonthly-toggle" style="display:flex; align-items:center; gap:10px; margin:16px 0; cursor:pointer; font-size:13px; font-weight:600;">
                    <div class="wizard-toggle">
                        <input type="checkbox" id="wizBimonthlyToggle" onchange="window.SetupWizard._toggleBimonthly()">
                        <span class="wizard-toggle-slider"></span>
                    </div>
                    <span data-i18n="wizard_pay_bimonthly">${window.i18n.t('wizard_pay_bimonthly')}</span>
                </label>

                <div id="wizPayDay2Group" class="wizard-pay-input-group" style="display:none;">
                    <label data-i18n="wizard_pay_day2_label">${window.i18n.t('wizard_pay_day2_label')}</label>
                    <input type="number" id="wizPayDay2" class="wizard-input wizard-pay-input" min="1" max="31" placeholder="ex: 10">
                </div>

                <div class="wizard-nav">
                    <button class="wizard-btn-ghost" onclick="window.SetupWizard._nav(-1)">← ${window.i18n.t('wizard_btn_back')}</button>
                    <button class="wizard-btn-ghost" onclick="window.SetupWizard._nav(1)" data-i18n="wizard_btn_skip_step">${window.i18n.t('wizard_btn_skip_step')}</button>
                    <button class="wizard-btn-primary" onclick="window.SetupWizard._savePayDay()">
                        ${window.i18n.t('wizard_btn_next')} →
                    </button>
                </div>
            </div>
        `;

        const cfg = window.app?.config || {};
        if (cfg.base_pay_day) {
            const el = document.getElementById('wizPayDay');
            if (el) el.value = cfg.base_pay_day;
        }
        if (cfg.base_pay_amount) {
            const elAmt = document.getElementById('wizPayAmount');
            if (elAmt) elAmt.value = cfg.base_pay_amount;
        }
        if (cfg.base_pay_type === 'bimonthly' && (cfg.enable_bimonthly === 'true' || cfg.enable_bimonthly === true)) {
            const toggle = document.getElementById('wizBimonthlyToggle');
            if (toggle) { toggle.checked = true; this._toggleBimonthly(); }
            if (cfg.base_pay_day_2) {
                const el2 = document.getElementById('wizPayDay2');
                if (el2) el2.value = cfg.base_pay_day_2;
            }
        }
    },

    _toggleBimonthly() {
        const checked = document.getElementById('wizBimonthlyToggle').checked;
        document.getElementById('wizPayDay2Group').style.display = checked ? 'flex' : 'none';
    },

    async _savePayDay() {
        const day = document.getElementById('wizPayDay')?.value;
        const amount = document.getElementById('wizPayAmount')?.value;
        const isBimonthly = document.getElementById('wizBimonthlyToggle')?.checked;
        const day2 = document.getElementById('wizPayDay2')?.value;

        const configData = {
            base_pay_day: (day || '28').toString(),
            base_pay_type: isBimonthly ? 'bimonthly' : 'monthly',
            enable_bimonthly: isBimonthly ? 'true' : 'false'
        };
        if (amount) {
            configData.base_pay_amount = parseFloat(amount).toFixed(2);
        }
        if (isBimonthly && day2) {
            configData.base_pay_day_2 = day2.toString();
        } else {
            configData.base_pay_day_2 = '';
        }

        try {
            await API.post('/api/config/', configData);
        } catch (e) {
            console.error('[SetupWizard] Erreur sauvegarde jour & montant paie', e);
        }
        this._nav(1);
    },

    // ── Étape 4 : Guide Opérations & Choix de l'Accueil ────────────
    _stepGuide(body) {
        body.innerHTML = `
            <div class="wizard-step-content">
                <h2 class="wizard-step-title">${window.Icon('note-pencil', 22)} ${window.i18n.t('wizard_guide_title')}</h2>
                <p class="wizard-step-desc">${window.i18n.t('wizard_guide_desc')}</p>

                <!-- Guide des 4 directions de flux -->
                <div class="wizard-guide-cards">
                    <div class="wizard-guide-card wizard-guide-expense">
                        <div class="wizard-guide-card-header">
                            <span class="wizard-guide-icon">${window.Icon('upload-simple', 20)}</span>
                            <strong>${window.i18n.t('wizard_guide_expense')}</strong>
                        </div>
                        <div class="wizard-guide-schema">
                            <div class="wizard-schema-col"><span class="wizard-schema-label">${window.i18n.t('wizard_label_from')}</span><span class="wizard-schema-from">${window.i18n.t('wizard_guide_account')}</span></div>
                            <span class="wizard-schema-arrow">→</span>
                            <div class="wizard-schema-col"><span class="wizard-schema-label">${window.i18n.t('wizard_label_to')}</span><span class="wizard-schema-empty">${window.i18n.t('wizard_guide_empty')}</span></div>
                        </div>
                        <p class="wizard-guide-detail">${window.i18n.t('wizard_guide_expense_detail')}</p>
                    </div>

                    <div class="wizard-guide-card wizard-guide-income">
                        <div class="wizard-guide-card-header">
                            <span class="wizard-guide-icon">${window.Icon('download-simple', 20)}</span>
                            <strong>${window.i18n.t('wizard_guide_income')}</strong>
                        </div>
                        <div class="wizard-guide-schema">
                            <div class="wizard-schema-col"><span class="wizard-schema-label">${window.i18n.t('wizard_label_from')}</span><span class="wizard-schema-empty">${window.i18n.t('wizard_guide_empty')}</span></div>
                            <span class="wizard-schema-arrow">→</span>
                            <div class="wizard-schema-col"><span class="wizard-schema-label">${window.i18n.t('wizard_label_to')}</span><span class="wizard-schema-to">${window.i18n.t('wizard_guide_account')}</span></div>
                        </div>
                        <p class="wizard-guide-detail">${window.i18n.t('wizard_guide_income_detail')}</p>
                    </div>

                    <div class="wizard-guide-card wizard-guide-transfer">
                        <div class="wizard-guide-card-header">
                            <span class="wizard-guide-icon">${window.Icon('arrows-clockwise', 20)}</span>
                            <strong>${window.i18n.t('wizard_guide_transfer')}</strong>
                        </div>
                        <div class="wizard-guide-schema">
                            <div class="wizard-schema-col"><span class="wizard-schema-label">${window.i18n.t('wizard_label_from')}</span><span class="wizard-schema-from">${window.i18n.t('wizard_guide_account')} A</span></div>
                            <span class="wizard-schema-arrow">→</span>
                            <div class="wizard-schema-col"><span class="wizard-schema-label">${window.i18n.t('wizard_label_to')}</span><span class="wizard-schema-to">${window.i18n.t('wizard_guide_account')} B</span></div>
                        </div>
                        <p class="wizard-guide-detail">${window.i18n.t('wizard_guide_transfer_detail')}</p>
                    </div>

                    <div class="wizard-guide-card wizard-guide-neutral">
                        <div class="wizard-guide-card-header">
                            <span class="wizard-guide-icon">${window.Icon('clipboard-text', 20)}</span>
                            <strong>${window.i18n.t('wizard_guide_neutral')}</strong>
                        </div>
                        <div class="wizard-guide-schema">
                            <div class="wizard-schema-col"><span class="wizard-schema-label">${window.i18n.t('wizard_label_from')}</span><span class="wizard-schema-empty">${window.i18n.t('wizard_guide_empty')}</span></div>
                            <span class="wizard-schema-arrow">→</span>
                            <div class="wizard-schema-col"><span class="wizard-schema-label">${window.i18n.t('wizard_label_to')}</span><span class="wizard-schema-empty">${window.i18n.t('wizard_guide_empty')}</span></div>
                        </div>
                        <p class="wizard-guide-detail">${window.i18n.t('wizard_guide_neutral_detail')}</p>
                    </div>
                </div>

                <!-- Badges de pointage -->
                <div class="wizard-recon-section">
                    <h3 class="wizard-subsection-title">${window.Icon('check-circle', 18)} ${window.i18n.t('wizard_recon_title')}</h3>
                    <div class="wizard-recon-badges">
                        <div class="wizard-recon-badge">
                            <span class="wizard-recon-badge-icon" style="background:rgba(54,179,126,0.15);color:var(--success);">${window.Icon('coins', 16)}</span>
                            <div>
                                <strong>${window.i18n.t('wizard_badge_rest_to_live')}</strong>
                                <p>${window.i18n.t('wizard_badge_rest_to_live_desc')}</p>
                            </div>
                        </div>
                        <div class="wizard-recon-badge">
                            <span class="wizard-recon-badge-icon" style="background:rgba(255,86,48,0.15);color:var(--danger);">${window.Icon('warning', 16)}</span>
                            <div>
                                <strong>${window.i18n.t('wizard_badge_unreconciled')}</strong>
                                <p>${window.i18n.t('wizard_badge_unreconciled_desc')}</p>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="wizard-nav">
                    <button class="wizard-btn-ghost" onclick="window.SetupWizard._nav(-1)">← ${window.i18n.t('wizard_btn_back')}</button>
                    <button class="wizard-btn-primary" onclick="window.SetupWizard._nav(1)">
                        ${window.i18n.t('wizard_btn_understood')} →
                    </button>
                </div>
            </div>
        `;
    },


    // ── Étape 5 : Assistant IA & Auto-Pilote ─────────────────────
    _stepAI(body) {
        const activeCount = this._switchedActiveCount();

        body.innerHTML = `
            <div class="wizard-step-content wizard-center">
                <h2 class="wizard-step-title">${window.Icon('robot', 22)} ${window.i18n.t('wizard_ai_title')}</h2>
                <p class="wizard-step-desc" data-i18n="wizard_ai_desc">${window.i18n.t('wizard_ai_desc')}</p>

                <!-- Mode Auto-Pilote & Automatismes -->
                <div class="wizard-autopilot-card">
                    <div class="wizard-ap-header">
                        <div>
                            <div class="wizard-ap-title">
                                ${window.Icon('robot', 18)} <span data-i18n="autopilot_wizard_title">${window.i18n.t('autopilot_wizard_title') || 'Mode Auto-Pilote (Recommandé)'}</span>
                            </div>
                            <div class="wizard-ap-desc" data-i18n="autopilot_wizard_desc">
                                ${window.i18n.t('autopilot_wizard_desc') || 'Prise en charge autonome des flux, réconciliation et classification avec réversibilité totale.'}
                            </div>
                        </div>
                        <div class="wizard-toggle" style="flex-shrink: 0; margin-left: 12px;">
                            <input type="checkbox" id="wizAutopilotToggle" ${this._autopilotEnabled ? 'checked' : ''} onchange="window.SetupWizard._toggleAutopilotMaster(this.checked)">
                            <span class="wizard-toggle-slider"></span>
                        </div>
                    </div>

                    <div id="wizAutopilotBody" class="wizard-ap-body" style="${this._autopilotEnabled ? 'display:flex;' : 'display:none;'}">
                        <!-- Sélecteur de profil d'autonomie -->
                        <div class="wizard-presets-grid">
                            <div id="wizPresetBalanced" class="wizard-preset-card ${this._autopilotPreset === 'balanced' ? 'active' : ''}" onclick="window.SetupWizard._selectAutopilotPreset('balanced')">
                                <span class="wizard-preset-badge">${window.Icon('shield-check', 12)} 5/12 • Recommandé</span>
                                <div class="wizard-preset-name" data-i18n="autopilot_wizard_preset_balanced">${window.i18n.t('autopilot_wizard_preset_balanced') || 'Mode Équilibré'}</div>
                                <div class="wizard-preset-desc" data-i18n="autopilot_wizard_preset_balanced_desc">
                                    ${window.i18n.t('autopilot_wizard_preset_balanced_desc') || 'Rapprochements haute certitude, apprentissage marchands, synchro en arrière-plan et suggestions budgétaires avec validation.'}
                                </div>
                            </div>
                            <div id="wizPresetFull" class="wizard-preset-card full-preset ${this._autopilotPreset === 'full' ? 'active' : ''}" onclick="window.SetupWizard._selectAutopilotPreset('full')">
                                <span class="wizard-preset-badge">${window.Icon('lightning', 12)} 12/12 • Max</span>
                                <div class="wizard-preset-name" data-i18n="autopilot_wizard_preset_full">${window.i18n.t('autopilot_wizard_preset_full') || 'Autonomie Totale'}</div>
                                <div class="wizard-preset-desc" data-i18n="autopilot_wizard_preset_full_desc">
                                    ${window.i18n.t('autopilot_wizard_preset_full_desc') || '100% autonome : auto-création d\'enveloppes, auto-application des budgets, auto-clôture des récurrences.'}
                                </div>
                            </div>
                            <div id="wizPresetCustom" class="wizard-preset-card custom-preset ${this._autopilotPreset === 'custom' ? 'active' : ''}" onclick="window.SetupWizard._selectAutopilotPreset('custom')">
                                <span class="wizard-preset-badge" id="wizPresetCustomBadge" style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; border: 1px solid rgba(245, 158, 11, 0.35);">${window.Icon('wrench', 12)} <span id="wizPresetCustomActiveCount">${activeCount}</span>/12 • Sur-mesure</span>
                                <div class="wizard-preset-name" data-i18n="autopilot_wizard_preset_custom">${window.i18n.t('autopilot_wizard_preset_custom') || 'Personnalisé'}</div>
                                <div class="wizard-preset-desc" data-i18n="autopilot_wizard_preset_custom_desc">
                                    ${window.i18n.t('autopilot_wizard_preset_custom_desc') || 'Configurez à la carte chacune des 12 briques modulaires ci-dessous.'}
                                </div>
                            </div>
                        </div>

                        <!-- Curseur de seuil de tolérance -->
                        <div class="wizard-threshold-box">
                            <div class="wizard-threshold-header">
                                <span data-i18n="autopilot_wizard_threshold_title">${window.i18n.t('autopilot_wizard_threshold_title') || 'Seuil de certitude pour auto-rapprochement :'}</span>
                                <span id="wizThresholdVal" class="wizard-threshold-val">${this._autopilotThreshold}%</span>
                            </div>
                            <input type="range" class="wizard-threshold-slider" min="70" max="99" step="1" value="${this._autopilotThreshold}" oninput="window.SetupWizard._updateThreshold(this.value)">
                            <div style="font-size: 11px; color: var(--text-muted); margin-top: 5px;" data-i18n="autopilot_wizard_threshold_desc">
                                ${window.i18n.t('autopilot_wizard_threshold_desc') || 'Les opérations dont le score de confiance est supérieur ou égal au seuil sont automatiquement pointées et rapprochées.'}
                            </div>
                        </div>

                        <!-- Accordéon déroulant : 12 automatismes, puis ceux toujours actifs -->
                        <div>
                            <button type="button" class="wizard-accordion-btn" onclick="window.SetupWizard._toggleAutopilotAccordion()">
                                <span style="display:flex; align-items:center; gap:6px;">
                                    ${window.Icon('gear-six', 15)} <span data-i18n="autopilot_wizard_customize_btn">${window.i18n.t('autopilot_wizard_customize_btn') || 'Personnaliser les 12 automatismes'}</span>
                                    <span id="wizSubtoggleCountBadge" class="wizard-preset-badge" style="font-size:10px;">${activeCount}/14</span>
                                </span>
                                <span id="wizAccordionIcon">${this._autopilotAccordionOpen ? '▲' : '▼'}</span>
                            </button>

                            <div id="wizSubtogglesContainer" class="wizard-accordion-content" style="${this._autopilotAccordionOpen ? 'display:flex;' : 'display:none;'} margin-top: 8px;">
                                ${this._subtogglesDef.map(cat => `
                                    <div class="wizard-subtoggle-group">
                                        <div class="wizard-subtoggle-group-title">
                                            ${window.Icon(cat.icon, 15)}
                                            <span data-i18n="${cat.categoryKey}">${window.i18n.t(cat.categoryKey) || cat.category}</span>
                                        </div>
                                        ${cat.items.map(item => {
                                            const isChecked = Boolean(this._autopilotSubtoggles[item.key]);
                                            return `
                                                <label class="wizard-subtoggle-item" style="cursor:pointer;">
                                                    <div class="wizard-subtoggle-item-info">
                                                        <span class="wizard-subtoggle-item-label" data-i18n="${item.labelKey}">${window.i18n.t(item.labelKey) || item.label}</span>
                                                        <span class="wizard-subtoggle-item-desc" data-i18n="${item.descKey}">${window.i18n.t(item.descKey) || item.desc}</span>
                                                    </div>
                                                    <input type="checkbox" id="wizSub_${item.key}" ${isChecked ? 'checked' : ''} style="accent-color:var(--accent); cursor:pointer;" onchange="window.SetupWizard._toggleSubtoggle('${item.key}', this.checked)">
                                                </label>
                                            `;
                                        }).join('')}
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Section Moteur IA Local (Ollama) -->
                <div class="wizard-ai-setup" style="margin-top: 8px;">
                    <label class="wizard-ai-toggle-row">
                        <span data-i18n="wizard_ai_enable">${window.i18n.t('wizard_ai_enable')}</span>
                        <div class="wizard-toggle">
                            <input type="checkbox" id="wizAIToggle" onchange="window.SetupWizard._toggleAIFields()">
                            <span class="wizard-toggle-slider"></span>
                        </div>
                    </label>

                    <div id="wizAIFields" class="wizard-ai-fields" style="display:none;">
                        <div class="wizard-form-field">
                            <label data-i18n="wizard_ai_url">${window.i18n.t('wizard_ai_url')}</label>
                            <div class="wizard-ai-url-row">
                                <input type="text" id="wizAIUrl" class="wizard-input" value="http://127.0.0.1:11434" placeholder="http://127.0.0.1:11434">
                                <button class="wizard-btn-secondary" onclick="window.SetupWizard._testOllama()" id="wizTestBtn">
                                    ${window.Icon('arrows-clockwise', 15)} ${window.i18n.t('wizard_ai_test')}
                                </button>
                            </div>
                        </div>
                        <div id="wizAIStatus" class="wizard-ai-status"></div>
                        <div id="wizAIModelPicker"></div>
                        <div id="wizAIModelContainer" class="wizard-form-field" style="display:none;">
                            <label data-i18n="wizard_ai_model">${window.i18n.t('wizard_ai_model')}</label>
                            <select id="wizAIModel" class="wizard-input"></select>
                        </div>
                        <div id="wizAIReportsRow" style="display:none; margin-top: 10px; padding-top: 10px; border-top: 1px dashed var(--border-color);">
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:12.5px;">
                                <input type="checkbox" id="wizAIReportsToggle" checked style="accent-color:var(--accent);">
                                <span>${window.i18n.t('wizard_ai_reports_enable') || "Rédiger le point du Cockpit avec l'IA"}</span>
                            </label>
                        </div>
                    </div>
                </div>

                <p class="wizard-hint" data-i18n="wizard_ai_optional">${window.i18n.t('wizard_ai_optional')}</p>

                <div class="wizard-nav">
                    <button class="wizard-btn-ghost" onclick="window.SetupWizard._nav(-1)">← ${window.i18n.t('wizard_btn_back')}</button>
                    <button class="wizard-btn-ghost" onclick="window.SetupWizard._skipAI()" data-i18n="wizard_btn_skip_ai">${window.i18n.t('wizard_btn_skip_ai')}</button>
                    <button class="wizard-btn-primary" onclick="window.SetupWizard._saveAI()">
                        ${window.i18n.t('wizard_btn_next')} →
                    </button>
                </div>
            </div>
        `;

        const cfg = window.app?.config || {};
        if (cfg.ollama_url) {
            // Avant d'activer l'interrupteur, qui lance un test : sinon le test partait avec l'adresse par défaut
            const urlEl = document.getElementById('wizAIUrl');
            if (urlEl) urlEl.value = cfg.ollama_url;
        }
        if (cfg.enable_ai === 'true') {
            const toggle = document.getElementById('wizAIToggle');
            if (toggle) { toggle.checked = true; this._toggleAIFields(); }
        }
    },

    _toggleAutopilotMaster(checked) {
        this._autopilotEnabled = checked;
        const bodyEl = document.getElementById('wizAutopilotBody');
        if (bodyEl) {
            bodyEl.style.display = checked ? 'flex' : 'none';
        }
    },

    _selectAutopilotPreset(preset) {
        this._autopilotPreset = preset;
        if (preset === 'balanced') {
            this._fullKeys.forEach(k => {
                this._autopilotSubtoggles[k] = this._balancedKeys.includes(k);
            });
        } else if (preset === 'full') {
            this._fullKeys.forEach(k => {
                this._autopilotSubtoggles[k] = true;
            });
        } else if (preset === 'custom') {
            if (!this._autopilotAccordionOpen) {
                this._toggleAutopilotAccordion();
            }
        }
        this._updatePresetUI();
    },

    _toggleSubtoggle(key, checked) {
        this._autopilotSubtoggles[key] = checked;
        const isAllFull = this._fullKeys.every(k => Boolean(this._autopilotSubtoggles[k]));
        const isBalanced = this._balancedKeys.every(k => Boolean(this._autopilotSubtoggles[k])) &&
                           this._fullKeys.filter(k => !this._balancedKeys.includes(k)).every(k => !this._autopilotSubtoggles[k]);

        if (isAllFull) {
            this._autopilotPreset = 'full';
        } else if (isBalanced) {
            this._autopilotPreset = 'balanced';
        } else {
            this._autopilotPreset = 'custom';
        }
        this._updatePresetUI();
    },

    _updateThreshold(val) {
        this._autopilotThreshold = Number(val);
        const valEl = document.getElementById('wizThresholdVal');
        if (valEl) valEl.textContent = `${val}%`;
    },

    _toggleAutopilotAccordion() {
        this._autopilotAccordionOpen = !this._autopilotAccordionOpen;
        const container = document.getElementById('wizSubtogglesContainer');
        const icon = document.getElementById('wizAccordionIcon');
        if (container) {
            container.style.display = this._autopilotAccordionOpen ? 'flex' : 'none';
        }
        if (icon) {
            icon.textContent = this._autopilotAccordionOpen ? '▲' : '▼';
        }
    },

    _updatePresetUI() {
        const balancedCard = document.getElementById('wizPresetBalanced');
        const fullCard = document.getElementById('wizPresetFull');
        const customCard = document.getElementById('wizPresetCustom');
        const customActiveCount = document.getElementById('wizPresetCustomActiveCount');

        if (balancedCard) {
            balancedCard.classList.toggle('active', this._autopilotPreset === 'balanced');
        }
        if (fullCard) {
            fullCard.classList.toggle('active', this._autopilotPreset === 'full');
        }
        if (customCard) {
            customCard.classList.toggle('active', this._autopilotPreset === 'custom');
        }

        this._fullKeys.forEach(k => {
            const chk = document.getElementById(`wizSub_${k}`);
            if (chk) chk.checked = Boolean(this._autopilotSubtoggles[k]);
        });

        const activeCount = this._switchedActiveCount();
        if (customActiveCount) {
            customActiveCount.textContent = activeCount;
        }
        const countBadge = document.getElementById('wizSubtoggleCountBadge');
        if (countBadge) {
            countBadge.textContent = `${activeCount}/15`;
        }
    },

    _toggleAIFields() {
        const checked = document.getElementById('wizAIToggle')?.checked;
        const el = document.getElementById('wizAIFields');
        if (el) el.style.display = checked ? 'flex' : 'none';
        if (checked) {
            this._testOllama();
        }
    },

    async _testOllama() {
        const url = document.getElementById('wizAIUrl')?.value.trim();
        const status = document.getElementById('wizAIStatus');
        const btn = document.getElementById('wizTestBtn');
        const repRow = document.getElementById('wizAIReportsRow');

        if (!url) {
            if (status) status.innerHTML = `<span class="wizard-status-error">${window.Icon('x-circle', 15)} ${window.i18n.t('wizard_ai_url_empty')}</span>`;
            return;
        }

        if (btn) {
            btn.disabled = true;
            btn.innerHTML = window.Icon('hourglass', 15) + ' ...';
        }
        if (status) status.innerHTML = `<span class="wizard-status-loading">${window.Icon('hourglass', 15)} ${window.i18n.t('wizard_ai_testing')}</span>`;

        try {
            // L'adresse n'est enregistrée qu'à la fin de l'étape, IA cochée : un test ne remplace plus la bonne
            const data = await API.get(`/api/config/ollama/models?url=${encodeURIComponent(url)}`);
            if (data.reachable === false) throw new Error(data.error || 'Ollama unreachable');

            if (data.models && data.models.length > 0) {
                if (status) status.innerHTML = `<span class="wizard-status-ok">${window.Icon('check-circle', 15)} ${window.i18n.tp('wizard_ai_found_models', { count: data.models.length })}</span>`;
                const container = document.getElementById('wizAIModelContainer');
                const select = document.getElementById('wizAIModel');
                if (select) {
                    select.innerHTML = data.models.map(m =>
                        `<option value="${window.escapeHtml(m.name)}">${window.escapeHtml(m.name)} (${(m.size / 1024 / 1024 / 1024).toFixed(1)} GB)</option>`
                    ).join('');
                }
                if (container) container.style.display = 'block';
                if (repRow) repRow.style.display = 'block';
                await this._renderModelPicker();
            } else {
                // Le serveur répond : la connexion est bonne, il manque seulement un modèle. Pas de rouge, et les
                // modèles recommandés s'affichent pour en télécharger un.
                if (status) status.innerHTML = `<span class="wizard-status-ok">${window.Icon('check-circle', 15)} ${window.i18n.t('wizard_ai_no_models')}</span>`;
                const container = document.getElementById('wizAIModelContainer');
                if (container) container.style.display = 'none';
                if (repRow) repRow.style.display = 'none';
                await this._renderModelPicker();
            }
        } catch (e) {
            const picker = document.getElementById('wizAIModelPicker');
            if (picker) picker.innerHTML = '';
            const container = document.getElementById('wizAIModelContainer');
            if (container) container.style.display = 'none';
            if (repRow) repRow.style.display = 'none';
            if (status) {
                status.innerHTML = `
                    <div style="font-size:12px; color:var(--text-muted); line-height:1.4; padding:8px; background:rgba(255,86,48,0.08); border-radius:8px; border:1px solid rgba(255,86,48,0.2);">
                        <div style="color:var(--danger); font-weight:700; margin-bottom:4px;">${window.Icon('x-circle', 15)} ${window.i18n.t('wizard_ai_ollama_not_found') || 'Ollama n\'est pas détecté en local.'}</div>
                        <div>${window.i18n.t('wizard_ai_install_hint')}</div>
                    </div>
                `;
            }
        }

        if (btn) {
            btn.disabled = false;
            btn.innerHTML = `${window.Icon('arrows-clockwise', 15)} ${window.i18n.t('wizard_ai_test')}`;
        }
    },

    // Modèles recommandés : un modèle recommandé déjà installé est présélectionné, avec ses réglages
    async _renderModelPicker() {
        if (!window.AiModelPicker) return;
        const select = document.getElementById('wizAIModel');
        const configured = window.app?.config?.ollama_model;
        const testedUrl = document.getElementById('wizAIUrl')?.value.trim() || null;
        await window.AiModelPicker.render('wizAIModelPicker', {
            url: testedUrl,
            current: configured || null,
            onPick: (m) => { if (select && [...select.options].some(o => o.value === m.name)) select.value = m.name; },
            onDownloaded: () => this._testOllama()
        });
        if (!select) return;
        // La liste vient d'être reconstruite et repart sur son premier modèle : on la cale sur le modèle déjà configuré,
        // sinon sur le meilleur modèle recommandé installé. Cartes et liste montrent ainsi ce qui sera enregistré.
        const inList = (m) => !!m && [...select.options].some(o => o.value === m);
        const best = window.AiModelPicker.bestInstalled('wizAIModelPicker');
        const chosen = inList(configured) ? configured : (inList(best) ? best : null);
        if (chosen) select.value = chosen;
        window.AiModelPicker.markCurrent('wizAIModelPicker', select.value);
        select.onchange = () => window.AiModelPicker.markCurrent('wizAIModelPicker', select.value);
    },

    async _saveAI() {
        const enabled = document.getElementById('wizAIToggle')?.checked;
        const apEnabled = document.getElementById('wizAutopilotToggle')?.checked;
        const configToSave = {};

        if (enabled) {
            const url = document.getElementById('wizAIUrl')?.value.trim();
            const model = document.getElementById('wizAIModel')?.value || '';
            const reports = document.getElementById('wizAIReportsToggle')?.checked || false;
            configToSave.enable_ai = 'true';
            configToSave.ollama_url = url;
            configToSave.ollama_model = model;
            configToSave.home_point_ai = reports ? 'true' : 'false';
            // Un modèle recommandé part avec la température et le contexte mesurés pour lui
            const preset = window.AiModelPicker?.presetFor('wizAIModelPicker', model);
            if (preset) {
                configToSave.ollama_temperature = String(preset.temperature);
                configToSave.ollama_context = String(preset.num_ctx);
            }
        } else {
            // Interrupteur sur off : sans ceci, l'IA d'une configuration précédente (gardée par « Vider la base »)
            // restait active
            configToSave.enable_ai = 'false';
        }

        if (Object.keys(configToSave).length > 0) {
            try {
                await API.post('/api/config/', configToSave);
            } catch (e) {
                console.error('[SetupWizard] Erreur sauvegarde config IA', e);
            }
        }

        // Sauvegarde Auto-Pilote
        try {
            if (apEnabled) {
                await API.post('/api/autopilot/toggle', { enabled: true, preset: this._autopilotPreset });
                await API.put('/api/autopilot/threshold', { threshold: this._autopilotThreshold });
                if (this._autopilotPreset === 'custom') {
                    for (const [k, v] of Object.entries(this._autopilotSubtoggles)) {
                        await API.post('/api/autopilot/subtoggle', { key: k, enabled: Boolean(v) });
                    }
                } else {
                    await API.post('/api/autopilot/preset', { preset: this._autopilotPreset });
                }
            } else {
                await API.post('/api/autopilot/toggle', { enabled: false });
            }
        } catch (e) {
            console.error('[SetupWizard] Erreur configuration Auto-Pilote', e);
        }

        this._nav(1);
    },

    async _skipAI() {
        const apEnabled = document.getElementById('wizAutopilotToggle')?.checked;
        // « Passer, je n'ai pas Ollama » : l'IA d'une configuration précédente ne doit pas rester active
        try { await API.post('/api/config/', { enable_ai: 'false' }); } catch (e) {}
        try {
            if (apEnabled) {
                await API.post('/api/autopilot/toggle', { enabled: true, preset: this._autopilotPreset });
                await API.put('/api/autopilot/threshold', { threshold: this._autopilotThreshold });
                if (this._autopilotPreset === 'custom') {
                    for (const [k, v] of Object.entries(this._autopilotSubtoggles)) {
                        await API.post('/api/autopilot/subtoggle', { key: k, enabled: Boolean(v) });
                    }
                } else {
                    await API.post('/api/autopilot/preset', { preset: this._autopilotPreset });
                }
            } else {
                await API.post('/api/autopilot/toggle', { enabled: false });
            }
        } catch (e) {}
        this._nav(1);
    },

    // ── Étape 6 : Confirmation & Lancement ─────────────────────────
    _stepConfirm(body) {
        const aiEnabled = document.getElementById('wizAIToggle')?.checked;

        const accountsHtml = this.createdAccounts.map(a =>
            `<div class="wizard-recap-item">
                <span>${window.Icon('bank', 14)} <strong>${window.escapeHtml(a.name)}</strong> <em>(${a.type})</em></span>
                <span>${formatCurrency(a.initial_balance)}</span>
            </div>`
        ).join('');

        const themeNames = {
            'dark': 'Sombre Classique',
            'light': 'Clair Classique',
            'titanium-dark': 'Titanium Exécutif',
            'titanium-light': 'Albâtre Lumineux'
        };

        const homeName = window.i18n.t('nav_cockpit') || 'Cockpit';

        const activeCount = this._switchedActiveCount();
        const presetNames = {
            'balanced': window.i18n.t('autopilot_wizard_preset_balanced') || 'Mode Équilibré',
            'full': window.i18n.t('autopilot_wizard_preset_full') || 'Autonomie Totale',
            'custom': window.i18n.t('autopilot_wizard_preset_custom') || 'Personnalisé'
        };
        const selectedPresetName = presetNames[this._autopilotPreset] || this._autopilotPreset;

        body.innerHTML = `
            <div class="wizard-step-content wizard-center">
                <div class="wizard-logo-anim wizard-logo-final">${window.Icon('rocket-launch', 56)}</div>
                <h2 class="wizard-step-title" data-i18n="wizard_confirm_title">${window.i18n.t('wizard_confirm_title')}</h2>
                <p class="wizard-step-desc" data-i18n="wizard_confirm_desc">${window.i18n.t('wizard_confirm_desc')}</p>

                <div class="wizard-recap">
                    <div class="wizard-recap-section">
                        <h4>${window.Icon('palette', 16)} ${window.i18n.t('wizard_theme_title') || 'Apparence & Accueil'}</h4>
                        <div class="wizard-recap-item">
                            <span>Thème visuel</span>
                            <strong>${themeNames[this._selectedTheme] || this._selectedTheme}</strong>
                        </div>
                        <div class="wizard-recap-item">
                            <span>Écran d'accueil</span>
                            <strong>${homeName}</strong>
                        </div>
                    </div>

                    <div class="wizard-recap-section">
                        <h4>${window.Icon('bank', 16)} ${window.i18n.t('wizard_recap_accounts')}</h4>
                        ${accountsHtml || `<p style="color:var(--text-muted);">${window.i18n.t('wizard_no_accounts')}</p>`}
                    </div>

                    <div class="wizard-recap-section">
                        <h4>${window.Icon('robot', 16)} ${window.i18n.t('autopilot_wizard_recap_title') || 'Auto-Pilote & Automatismes'}</h4>
                        <div class="wizard-recap-item">
                            <span>Statut</span>
                            <strong>${this._autopilotEnabled ? window.Icon('check-circle', 15) + ' ' + (window.i18n.t('autopilot_wizard_recap_active') || 'Activé') : window.Icon('pause-circle', 15) + ' ' + (window.i18n.t('autopilot_wizard_recap_inactive') || 'En veille / Inactif')}</strong>
                        </div>
                        ${this._autopilotEnabled ? `
                        <div class="wizard-recap-item">
                            <span data-i18n="autopilot_wizard_recap_preset">${window.i18n.t('autopilot_wizard_recap_preset') || 'Profil d\'autonomie'}</span>
                            <strong>${selectedPresetName} (${activeCount}/15)</strong>
                        </div>
                        <div class="wizard-recap-item">
                            <span data-i18n="autopilot_wizard_recap_threshold">${window.i18n.t('autopilot_wizard_recap_threshold') || 'Seuil de confiance'}</span>
                            <strong>${this._autopilotThreshold}%</strong>
                        </div>
                        ` : ''}
                    </div>

                    <div class="wizard-recap-section">
                        <h4>${window.Icon('brain', 16)} ${window.i18n.t('wizard_recap_ai')}</h4>
                        <p>${aiEnabled ? window.Icon('check-circle', 15) + ' ' + window.i18n.t('wizard_recap_ai_on') : window.Icon('skip-forward', 15) + ' ' + window.i18n.t('wizard_recap_ai_off')}</p>
                    </div>
                    ${this._firstStatementRecapHtml()}
                </div>

                <div style="display:flex; flex-direction:column; align-items:center; gap:10px; width:100%; max-width:440px; margin: 0 auto;">
                    ${this._launchButtonHtml()}

                    ${this._demoSeeded ? '' : `<button class="wizard-btn-demo" onclick="window.SetupWizard._seedDemoAndLaunch()">
                        ${window.Icon('flask', 16)} ${window.i18n.t('wizard_btn_demo') || 'Découvrir avec des données de démonstration'}
                    </button>`}
                </div>
            </div>
        `;
    },

    async _seedDemo() {
        try {
            const res = await API.post('/api/setup/seed-demo');
            if (!res.ok) throw new Error('seed-demo');
            this._demoSeeded = true;
            try {
                const accounts = await API.get('/api/accounts/');
                this.createdAccounts = (accounts || []).filter(a => !a.is_closed);
                const mainAcc = await API.get('/api/stats/main_account');
                this._mainAccountId = mainAcc?.id || null;
            } catch (e) { /* rafraîchissement non bloquant */ }
            this.preferredHome = 'overview';
            if (window.app) {
                if (!window.app.config) window.app.config = {};
                window.app.config.enable_overview = 'true';
            }
            showToast(this._t('wizard_toast_demo_success', 'Données de démonstration chargées !'), 'success');
            return true;
        } catch (e) {
            console.error('[SetupWizard] Erreur chargement démo', e);
            showToast(this._t('wizard_toast_demo_error', 'Erreur lors du chargement des données de démo'), 'error');
            return false;
        }
    },

    async _seedDemoAndLaunch() {
        if (this._demoSeeded || await this._seedDemo()) {
            this.dismiss();
        }
    },

    // ── Étape 5 : Les automatismes en action (mise en scène) ───────────────
    _ensureStyles() {
        if (document.getElementById('wizardExtraStyles')) return;
        const st = document.createElement('style');
        st.id = 'wizardExtraStyles';
        st.textContent = `
            .wiz-scene { display:flex; gap:12px; align-items:flex-start; padding:12px 14px; margin-bottom:10px;
                background:var(--bg-base); border:1px solid var(--border-color); border-radius:12px; text-align:left;
                opacity:0; transform:translateY(10px); transition:opacity .45s ease, transform .45s ease; }
            .wiz-scene.visible { opacity:1; transform:none; }
            .wiz-scene-icon { font-size:24px; line-height:1; }
            .wiz-scene-title { font-weight:700; font-size:13px; color:var(--text-main); }
            .wiz-scene-desc { font-size:12px; color:var(--text-muted); margin-top:3px; line-height:1.45; }
            .wiz-scene-tag { display:inline-block; margin-top:6px; font-size:10.5px; font-weight:700; padding:2px 8px;
                border-radius:999px; background:rgba(99,102,241,.14); color:var(--accent); }
            /* In-flow strip under the header: pushes content down instead of covering it. */
            .demo-banner { flex-shrink:0; display:flex; gap:8px 12px; align-items:center; flex-wrap:wrap;
                justify-content:center; padding:6px 16px; background:var(--accent-subtle, rgba(99,102,241,.14));
                border-bottom:1px solid var(--accent-border, rgba(99,102,241,.35)); color:var(--text-main); font-size:13px; }
            .demo-banner-text { line-height:1.3; }
            .demo-banner-actions { display:flex; gap:8px; }
            .demo-banner-btn { border:1px solid var(--border-color); background:var(--bg-surface, transparent); color:var(--text-main);
                border-radius:8px; padding:4px 12px; min-height:30px; cursor:pointer; font-size:12px; font-weight:600; }
            .demo-banner-btn:hover { border-color:var(--accent); }
            .demo-banner-btn:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
            .demo-banner-btn.danger { color:var(--danger, #ff5630); border-color:var(--danger, #ff5630); }
            @media (max-width: 768px) {
                .demo-banner { justify-content:space-between; padding:8px 12px; }
                .demo-banner-btn { min-height:40px; font-size:13px; }
            }
        `;
        document.head.appendChild(st);
    },

    _automationScenes() {
        return [
            { icon: 'tray', tag: 'auto_commit_incoming_transactions',
              title: this._t('wizard_auto_s1_title', 'Une opération arrive de votre banque'),
              desc: this._t('wizard_auto_s1_desc', '« PRLV LOYER APPARTEMENT −850,00 € » est enregistrée immédiatement, sans que vous leviez le petit doigt.'),
              tagLabel: this._t('autopilot_subtoggle_auto_commit_incoming_transactions', 'Enregistrement direct des écritures') },
            { icon: 'link', tag: 'auto_reconcile_transactions',
              title: this._t('wizard_auto_s2_title', 'Elle est rapprochée avec votre prévision'),
              desc: this._t('wizard_auto_s2_desc', 'Confiance 97 % ≥ votre seuil : l\'opération est pointée et liée à l\'échéance « Loyer ».'),
              tagLabel: this._t('autopilot_subtoggle_auto_reconcile_transactions', 'Auto-Rapprochement haute certitude') },
            { icon: 'repeat', tag: 'auto_propagate_recurrence_hikes',
              title: this._t('wizard_auto_s3_title', 'Netflix augmente son tarif'),
              desc: this._t('wizard_auto_s3_desc', '13,49 € → 15,99 € constaté 3 mois de suite : vos prévisions futures sont ajustées.'),
              tagLabel: this._t('autopilot_subtoggle_auto_propagate_recurrence_hikes', 'Propagation automatique des hausses') },
            { icon: 'chart-bar', tag: 'enable_budget_recalibration_suggestions',
              title: this._t('wizard_auto_s4_title', 'Le budget Alimentation déborde'),
              desc: this._t('wizard_auto_s4_desc', 'Après trois périodes de dépassement, un nouveau plafond vous est suggéré, à valider d\'un clic.'),
              tagLabel: this._t('autopilot_subtoggle_enable_budget_recalibration_suggestions', 'Suggestions de recalibrage mensuel') }
        ];
    },

    _stepAutomations(body) {
        this._ensureStyles();
        const scenes = this._automationScenes().map((s, i) => `
            <div class="wiz-scene" id="wizScene${i}">
                <div class="wiz-scene-icon">${window.Icon(s.icon, 24)}</div>
                <div>
                    <div class="wiz-scene-title">${window.escapeHtml(s.title)}</div>
                    <div class="wiz-scene-desc">${window.escapeHtml(s.desc)}</div>
                    <span class="wiz-scene-tag">${window.Icon('robot', 13)} ${s.tagLabel}</span>
                </div>
            </div>`).join('');

        body.innerHTML = `
            <div class="wizard-step-content">
                <h2 class="wizard-step-title">${window.Icon('lightning', 22)} ${this._t('wizard_auto_title', 'Vos finances sur pilote automatique')}</h2>
                <p class="wizard-step-desc">${this._t('wizard_auto_desc', 'Voici ce qui se passe, jour après jour, quand l\'Auto-Pilote est activé. Vous réglerez son niveau d\'autonomie à l\'étape suivante.')}</p>
                <div id="wizScenes">${scenes}</div>
                <p class="wizard-hint">${window.Icon('shield-check', 14)} ${this._t('wizard_auto_reversible', 'Rien n\'est définitif : chaque décision est inscrite au journal Auto-Pilote et peut être annulée.')}</p>
                <div class="wizard-nav">
                    <button class="wizard-btn-ghost" onclick="window.SetupWizard._nav(-1)">← ${window.i18n.t('wizard_btn_back')}</button>
                    <button class="wizard-btn-ghost" onclick="window.SetupWizard._playScenes()">↻ ${this._t('wizard_auto_replay', 'Rejouer')}</button>
                    <button class="wizard-btn-primary" onclick="window.SetupWizard._nav(1)">${window.i18n.t('wizard_btn_next')} →</button>
                </div>
            </div>
        `;
        this._playScenes();
    },

    _playScenes() {
        const token = (this._scenesToken = (this._scenesToken || 0) + 1);
        const n = this._automationScenes().length;
        for (let i = 0; i < n; i++) document.getElementById(`wizScene${i}`)?.classList.remove('visible');
        for (let i = 0; i < n; i++) {
            setTimeout(() => {
                if (token === this._scenesToken) document.getElementById(`wizScene${i}`)?.classList.add('visible');
            }, 350 + i * 900);
        }
    },

    // ── Bandeau « Mode démo » + retour à zéro ────────────────────────────────
    async refreshDemoBanner() {
        let active = false;
        try { active = (await API.get('/api/setup/status')).demo_active === true; } catch (e) { /* silencieux */ }
        const existing = document.getElementById('demoModeBanner');
        if (!active || sessionStorage.getItem('omni_demo_banner_hidden') === '1') {
            if (existing) existing.remove();
            return;
        }
        if (existing || this.overlay) return;
        this._ensureStyles();
        const el = document.createElement('div');
        el.id = 'demoModeBanner';
        el.className = 'demo-banner';
        el.innerHTML = `
            <span class="demo-banner-text"><strong>${this._t('demo_banner_title', 'Mode démo')}</strong> — ${this._t('demo_banner_desc', 'vous explorez des données fictives.')}</span>
            <span class="demo-banner-actions">
                <button id="demoBannerReset" class="demo-banner-btn danger" onclick="window.SetupWizard.resetDemo()">↺ ${this._t('demo_banner_reset', 'Repartir à neuf')}</button>
                <button id="demoBannerKeep" class="demo-banner-btn" onclick="window.SetupWizard.hideDemoBanner()">${this._t('demo_banner_keep', 'Garder et continuer')}</button>
            </span>`;
        const header = document.querySelector('.app-header');
        if (header) header.after(el); else document.body.appendChild(el);
    },

    hideDemoBanner() {
        sessionStorage.setItem('omni_demo_banner_hidden', '1');
        document.getElementById('demoModeBanner')?.remove();
    },

    async resetDemo() {
        const ok = await showInlineConfirm(
            this._t('title_confirmation', 'Confirmation'),
            this._t('demo_banner_confirm', 'Supprimer toutes les données de démonstration ? Vos propres données seront conservées.')
        );
        if (!ok) return;
        try {
            const headers = Object.assign({ 'Content-Type': 'application/json' }, API._getCommonHeaders ? API._getCommonHeaders() : {}, { 'X-Confirm-Danger': 'reset-demo' });
            const res = await API.post('/api/setup/reset-demo', undefined, { headers });
            this._demoSeeded = false;
            sessionStorage.removeItem('omni_demo_banner_hidden');
            document.getElementById('demoModeBanner')?.remove();
            showToast(this._t('demo_banner_reset_done', 'Données de démonstration supprimées.'), 'success');
            if (res.needs_setup) {
                this.entryMode = 'manual';
                await this.show();
            } else if (window.app) {
                window.app.refreshSidebar();
                window.app.loadView(window.app.currentView || this.preferredHome);
            }
        } catch (e) {
            console.error('[SetupWizard] Erreur reset démo', e);
            showToast(e.message || 'Error', 'error');
        }
    }
};

// Réactivité sans F5 : le bandeau démo suit l'état serveur (démarrage, retour d'onglet, mutations)
setTimeout(() => window.SetupWizard.refreshDemoBanner(), 2000);
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) window.SetupWizard.refreshDemoBanner();
});
if (window.EventBus && typeof window.EventBus.on === 'function') {
    window.EventBus.on('data:mutated', () => window.SetupWizard.refreshDemoBanner());
}
