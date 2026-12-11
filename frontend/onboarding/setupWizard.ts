import type {OllamaDraft} from './OllamaSetup';
import {defaultAutomation,balancedAutomationCount,type AutomationDraft} from './wizardAutomation';
import {wizardSurface} from './wizardSurface';
import type {AccountDraft,EntryMode} from './AccountsStep';
import type {SecurityDraft,PayDraft} from './WizardSteps';
import {wizardBank} from './wizardBank';
import {accountColors} from '../accounts/AccountDialog';
import {automationCount,switchedCount} from '../autopilot/automationRules';
import {modelPicker} from '../ai/modelPicker';
import {licenseManager} from '../settings/licenseManager';
import {themeManager} from '../layout/themeManager';

interface Account {id:number; name:string; type:string; initial_balance:number; color?:string; currency?:string; is_closed?:boolean}
interface SetupStatus {needs_setup:boolean; demo_active:boolean}
async function loadOllamaModels(url:string) {
    const result = await API.get<{reachable:boolean;error?:string;models?:{name:string;size:number}[]}>(
        `/api/config/ollama/models?url=${encodeURIComponent(url)}`);
    if (result.reachable === false) throw new Error(result.error || 'Ollama inaccessible');
    return result.models || [];
}

export const setupWizard = {
    ...wizardBank,
    get currentStep() {return wizardSurface.current?.step ?? 0;},
    set currentStep(step:number) {wizardSurface.current?.go(step);},
    totalSteps: 8,
    _demoSeeded: false,
    _recapAI:false,
    createdAccounts: [] as Account[],
    _mainAccountId: null as number | null,
    _orgMode: false,
    get entryMode():EntryMode {return wizardSurface.current?.mode ?? 'manual';},
    preferredHome: 'overview', // the app opens on the Cockpit
    _selectedTheme: 'dark',
    _activeProfileId: 'default',
    _activeProfileName: '',
    // Retour sur l'étape Profil : le PIN déjà posé et le choix de sauvegarde restent affichés
    _activeProfileHasPin: false,
    _autoBackup: true,
    get overlay() {return wizardSurface.current?.open ?? false;},

    get automation() {return wizardSurface.current?.automation ?? defaultAutomation();},

    async checkAndShow() {
        try {
            const data = await API.get<SetupStatus>('/api/setup/status');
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
        this._recapAI = false;
        this.preferredHome = 'overview';

        // 1. Charger les comptes existants pour ne pas écraser si re-lancement
        try {
            const accounts = await API.get<Account[]>('/api/accounts/');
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
            const mainAcc = await API.get<{id:number}>('/api/stats/main_account');
            this._mainAccountId = mainAcc?.id || null;
        } catch (e) {
            this._mainAccountId = null;
        }

        // 4. Récupérer le profil maître actif
        try {
            const pData = await API.get<{active_profile_id:string; profiles:{id:string;name:string;has_pin?:boolean}[]}>('/api/profiles/');
            this._activeProfileId = pData.active_profile_id || 'default';
            const prof = (pData.profiles || []).find(p => p.id === this._activeProfileId);
            this._activeProfileName = prof ? prof.name : 'Finances Personnelles';
            this._activeProfileHasPin = Boolean(prof?.has_pin);
        } catch (e) {
            this._activeProfileId = 'default';
            this._activeProfileName = 'Finances Personnelles';
            this._activeProfileHasPin = false;
        }

        // 5. Thème actuel
        this._selectedTheme = themeManager.currentThemeId || 'dark';

        // 6. Charger l'état actuel de l'Auto-Pilote
        let automation = defaultAutomation();
        try {
            const status = await API.get<{is_enabled?:boolean;preset?:string;threshold?:number;managed_subtoggles?:Record<string,boolean>}>('/api/autopilot/status');
            // Premier passage (aucun compte) : l'assistant propose le réglage recommandé ;
            // assistant relancé plus tard : il reprend l'Auto-Pilote tel qu'il est enregistré
            if (this.createdAccounts.length) {
                automation = {...automation,enabled:status.is_enabled === true,preset:status.preset || 'balanced',
                    threshold:status.threshold || 85,toggles:{...status.managed_subtoggles}};
            }
        } catch { /* utiliser le profil équilibré */ }

        wizardSurface.current?.show(automation);
    },

    dismiss() {
        wizardSurface.current?.dismiss();
    },

    afterDismiss() {
        // Rediriger selon le mode d'entrée choisi lors du wizard
        const route = () => {
            if (this.entryMode === 'import' && window.ImportWizard) {
                Promise.resolve(window.app.loadView(this.preferredHome)).then(() => window.ImportWizard?.open());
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
    },

    _renderStep() {wizardSurface.current?.refresh();},

    _nav(direction:number) {wizardSurface.current?.go(this.currentStep + direction);},

    _applyTheme(id:string) {this._selectedTheme = id; themeManager.applyTheme(id);},

    // ── Étape 0 : Bienvenue, Langue & Thème ────────────────────────
    async _setLang(lang: string) {
        await window.i18n.setLang(lang);
        this._renderStep();
    },

    async _saveStepWelcome(baseCurr: string, org: boolean) {
        this._orgMode = org;
        // Contrôle de licence si mode organisation activé
        if (this._orgMode) {
            const status = await licenseManager.getStatus();
            if (!status.active) {
                const activated = await licenseManager.open();
                if (!activated) {
                    this._orgMode = false;
                    return false;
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
        return true;
    },

    // ── Étape 1 : Profil Maître & Sécurité ─────────────────────────


    async _saveProfileSecurity(draft:SecurityDraft) {
        const name = draft.name.trim();
        const pin = draft.pin.trim();
        const pinConfirm = draft.pinConfirm.trim();
        const {pinEnabled,autoBackup} = draft;

        // Validation PIN si activé (un PIN déjà posé ne se redemande pas)
        const newPin = pinEnabled && !this._activeProfileHasPin;
        if (newPin) {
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
        if (newPin && pin) {
            try {
                const pinRes = await API.post<{session_token?:string;recovery_code?:string}>(`/api/profiles/${this._activeProfileId}/pin`, { pin });
                if (pinRes && pinRes.session_token) API.setSessionToken(pinRes.session_token);
                this._activeProfileHasPin = true;
                if (pinRes && pinRes.recovery_code && window.app && window.app.showRecoveryCode) {
                    await window.app.showRecoveryCode(pinRes.recovery_code);
                }
                showToast(window.i18n.t('wizard_profile_pin_saved'), 'success');
            } catch (e) {
                console.warn('[SetupWizard] Erreur enregistrement PIN', e);
            }
        }

        // Sauvegarder l'auto-backup
        this._autoBackup = autoBackup;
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
    _accountStepProps(mode:EntryMode) {
        return {
            mode, accounts:this.createdAccounts, main:this._mainAccountId, currency:window.appBaseCurrency || 'EUR',
            banks:this._bankConns.map(b => ({id:b.id,name:b.label || b.backend,count:this._linkedCount(b)})),
            bankLoaded:this._bankLoaded, linked:this._hasLinkedBank(), t:(key:string) => window.i18n.t(key), money:formatCurrency,
            changeMode:(mode:EntryMode) => {
                wizardSurface.current?.changeMode(mode);
                // Démo chargée puis autre choix : ses données ne doivent pas se mêler à la vraie configuration
                if (mode !== 'demo' && this._demoSeeded) void this._dropDemo();
                if (mode === 'sync') void this._refreshBankPanel();
            },
            connect:() => this._openBankConnect(), map:(id:number) => this._openBankMapping(id),
            add:(draft:AccountDraft) => this._addAccount(draft), remove:(id:number) => this._removeAccount(id),
            chooseMain:(id:number) => this._setMainAccount(id), back:() => this._nav(-1), next:() => this._goFromAccounts(),
        };
    },

    _refreshAccountStep() {
        this._renderStep();
    },

    // « Import de relevés » choisi dans la fenêtre de connexion : l'outil d'import s'ouvre à la fin de l'assistant
    _importAfterWizard() {wizardSurface.current?.changeMode('import');},

    _t(key: string, fallback: string) {
        const v = window.i18n.t(key);
        return (v && v !== key) ? v : fallback;
    },

    async _addAccount({name,type,currency,initial_balance:balance}:AccountDraft):Promise<boolean> {
        if (!name) {
            showToast(window.i18n.t('wizard_toast_name_required'), 'error');
            return false;
        }
        if (this.createdAccounts.some(a => a.name.toLowerCase() === name.toLowerCase())) {
            showToast(window.i18n.t('wizard_toast_duplicate'), 'error');
            return false;
        }

        try {
            const palette = accountColors;
            const usedColors = this.createdAccounts.map(a => a.color).filter(Boolean);
            let color = palette.find(c => !usedColors.includes(c)) || palette[this.createdAccounts.length % palette.length];
            const created = await API.post<Account>('/api/accounts/', { name, type, initial_balance: balance, is_closed: false, color, currency });
            this.createdAccounts.push(created);

            this._refreshAccountStep();
            if (this.createdAccounts.length === 1 && !this._mainAccountId) {
                await this._setMainAccount(created.id);
            }
            showToast(window.i18n.t('wizard_toast_account_added'), 'success');
            return true;
        } catch (e) {
            console.error('[SetupWizard] Erreur création compte', e);
            showToast(window.i18n.t('wizard_toast_account_error'), 'error');
            return false;
        }
    },

    async _removeAccount(id: number) {
        try {
            await API.del(`/api/accounts/${id}`);
            this.createdAccounts = this.createdAccounts.filter(account => account.id !== id);
            this._refreshAccountStep();
        } catch (e) {
            console.error('[SetupWizard] Erreur suppression compte', e);
        }
    },

    async _setMainAccount(id: number) {
        try {
            await API.post(`/api/stats/main_account/${id}`);
            this._mainAccountId = id;
            this._refreshAccountStep();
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
                const defAcc = await API.post<Account>('/api/accounts/', {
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

    async _savePayDay({day,amount,isBimonthly,day2}:PayDraft) {
        const configData: Record<string,string> = {
            base_pay_day: (day || '28').toString(),
            base_pay_type: isBimonthly ? 'bimonthly' : 'monthly',
            enable_bimonthly: isBimonthly ? 'true' : 'false'
        };
        // Montant vidé : l'ancien montant ne doit pas rester enregistré
        configData.base_pay_amount = amount ? parseFloat(amount).toFixed(2) : '';
        if (isBimonthly && day2) {
            configData.base_pay_day_2 = day2.toString();
        } else {
            configData.base_pay_day_2 = '';
        }

        try {
            await API.post('/api/config/', configData);
            // L'étape relit window.app.config : sans cette copie, un retour réaffichait les valeurs par défaut
            if (window.app) window.app.config = {...(window.app.config || {}), ...configData};
        } catch (e) {
            console.error('[SetupWizard] Erreur sauvegarde jour & montant paie', e);
        }
        this._nav(1);
    },

    // ── Étape 4 : Guide Opérations & Choix de l'Accueil ────────────



    // ── Étape 5 : Assistant IA & Auto-Pilote ─────────────────────
    _automationProps(automation:AutomationDraft) {
        const cfg = window.app?.config || {};
        const t = (key:string) => window.i18n.t(key);
        return {
            ...automation,balancedCount:balancedAutomationCount,t,
            ollama:{initialUrl:String(cfg.ollama_url || 'http://127.0.0.1:11434'),initialEnabled:cfg.enable_ai === 'true',
                configuredModel:String(cfg.ollama_model || ''),t,found:(count:number) => window.i18n.tp('wizard_ai_found_models',{count}),
                load:loadOllamaModels},
            enable:(value:boolean) => wizardSurface.current?.updateAutomation({enabled:value}),
            choose:(name:string) => this._selectAutopilotPreset(name),
            changeThreshold:(value:number) => wizardSurface.current?.updateAutomation({threshold:value}),
            expand:() => wizardSurface.current?.updateAutomation({open:!this.automation.open}),
            toggle:(key:string,value:boolean) => this._toggleSubtoggle(key,value),
            back:() => this._nav(-1),skip:() => this._skipAI(),save:(draft:OllamaDraft) => this._saveAI(draft),
        };
    },

    _selectAutopilotPreset(preset:string) {wizardSurface.current?.choose(preset);},
    _toggleSubtoggle(key:string,checked:boolean) {wizardSurface.current?.toggle(key,checked);},

    async _saveAutopilot(apEnabled?: boolean) {
        if (apEnabled) {
            await API.post('/api/autopilot/toggle', { enabled: true, preset: this.automation.preset });
            await API.put('/api/autopilot/threshold', { threshold: this.automation.threshold });
            if (this.automation.preset === 'custom') {
                for (const [k, v] of Object.entries(this.automation.toggles)) {
                    await API.post('/api/autopilot/subtoggle', { key: k, enabled: Boolean(v) });
                }
            } else {
                await API.post('/api/autopilot/preset', { preset: this.automation.preset });
            }
        } else {
            await API.post('/api/autopilot/toggle', { enabled: false });
        }
    },

    async _saveAI(draft?:OllamaDraft) {
        const cfg = window.app?.config || {};
        const {enabled,url,model,reports} = draft ?? {
            enabled:cfg.enable_ai === 'true',url:String(cfg.ollama_url || ''),model:String(cfg.ollama_model || ''),reports:true,
        };
        const configToSave: Record<string,string> = {};
        if (enabled) {
            configToSave.enable_ai = 'true';
            configToSave.ollama_url = url.trim();
            configToSave.ollama_model = model;
            configToSave.home_point_ai = reports ? 'true' : 'false';
            // Un modèle recommandé part avec la température et le contexte mesurés pour lui
            const preset = modelPicker?.presetFor('wizAIModelPicker', model);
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
                this._recapAI = configToSave.enable_ai === 'true';
            } catch (e) {
                console.error('[SetupWizard] Erreur sauvegarde config IA', e);
            }
        }

        // Sauvegarde Auto-Pilote
        try {
            await this._saveAutopilot(this.automation.enabled);
        } catch (e) {
            console.error('[SetupWizard] Erreur configuration Auto-Pilote', e);
        }

        this._nav(1);
    },

    async _skipAI() {
        // « Passer, je n'ai pas Ollama » : l'IA d'une configuration précédente ne doit pas rester active
        try { await API.post('/api/config/', { enable_ai: 'false' }); this._recapAI = false; } catch (e) {}
        try {
            await this._saveAutopilot(this.automation.enabled);
        } catch (e) {}
        this._nav(1);
    },

    // ── Étape 6 : Confirmation & Lancement ─────────────────────────
    _summaryProps(automation:AutomationDraft,mode:EntryMode) {
        const sync = mode === 'sync';
        const linked = this._hasLinkedBank();
        return {
            accounts:this.createdAccounts.map(account => ({...account,balance:formatCurrency(account.initial_balance, account.currency)})),
            theme:this._t('wizard_theme_'+this._selectedTheme.replace('-','_'),this._selectedTheme),
            home:window.i18n.t('nav_cockpit'), enabled:automation.enabled,
            preset:this._t('autopilot_wizard_preset_'+automation.preset,automation.preset),
            active:switchedCount(automation.toggles),total:automationCount,
            threshold:automation.threshold, ai:this._recapAI, sync, linked, demo:this._demoSeeded,
            t:(key:string) => window.i18n.t(key), launch:() => sync && linked ? this._launchWithFirstStatement() : this.dismiss(),
            seedDemo:() => this._seedDemoAndLaunch(),
        };
    },

    // Retire uniquement les données de la démo (manifeste côté serveur), sans confirmation : elles viennent d'être créées
    async _dropDemo() {
        try {
            const headers = Object.assign({ 'Content-Type': 'application/json' }, API._getCommonHeaders ? API._getCommonHeaders() : {}, { 'X-Confirm-Danger': 'reset-demo' });
            await API.post('/api/setup/reset-demo', undefined, { headers });
            this._demoSeeded = false;
            const accounts = await API.get<Account[]>('/api/accounts/');
            this.createdAccounts = (accounts || []).filter(a => !a.is_closed);
            const mainAcc = await API.get<{id:number} | null>('/api/stats/main_account').catch(() => null);
            this._mainAccountId = mainAcc?.id || null;
            this._refreshAccountStep();
            showToast(this._t('demo_banner_reset_done', 'Données de démonstration supprimées.'), 'info');
        } catch (e) {
            console.error('[SetupWizard] Erreur retrait démo', e);
        }
    },

    async _seedDemo() {
        try {
            const res = await API.post<{ok:boolean}>('/api/setup/seed-demo');
            if (!res.ok) throw new Error('seed-demo');
            this._demoSeeded = true;
            try {
                const accounts = await API.get<Account[]>('/api/accounts/');
                this.createdAccounts = (accounts || []).filter(a => !a.is_closed);
                const mainAcc = await API.get<{id:number}>('/api/stats/main_account');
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

    async demoActive() {
        try {return (await API.get<SetupStatus>('/api/setup/status')).demo_active === true;}
        catch {return false;}
    },

    async resetDemo() {
        const ok = await showInlineConfirm(
            this._t('title_confirmation', 'Confirmation'),
            this._t('demo_banner_confirm', 'Supprimer toutes les données de démonstration ? Vos propres données seront conservées.')
        );
        if (!ok) return;
        try {
            const headers = Object.assign({ 'Content-Type': 'application/json' }, API._getCommonHeaders ? API._getCommonHeaders() : {}, { 'X-Confirm-Danger': 'reset-demo' });
            const res = await API.post<SetupStatus>('/api/setup/reset-demo', undefined, { headers });
            this._demoSeeded = false;
            sessionStorage.removeItem('omni_demo_banner_hidden');
            wizardSurface.current?.hideBanner();
            showToast(this._t('demo_banner_reset_done', 'Données de démonstration supprimées.'), 'success');
            if (res.needs_setup) {
                        await this.show();
            } else if (window.app) {
                window.app.refreshSidebar();
                window.app.loadView(window.app.currentView || this.preferredHome);
            }
        } catch (e) {
            console.error('[SetupWizard] Erreur reset démo', e);
            showToast(e instanceof Error ? e.message : 'Error', 'error');
        }
    }
};

export function startSetupWizard() {
    Object.assign(window, {SetupWizard:setupWizard});
}
