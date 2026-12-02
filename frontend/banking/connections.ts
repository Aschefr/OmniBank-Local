import {renderContainer} from '../containerRoot';
import {renderBankChoices,renderBankCredentials,renderMappingLoading,renderConnectionError} from './ConnectionFeedback';
import {bankAccountTypes,renderMapping} from './AccountMappingRows';
import {controllerMethods} from '../controllerMethods';
import {accountMapping} from '../accounts/accountMapping';
import type {Connection, ConnectionsProps} from './BankSyncScreen';
import type {CredentialField} from './CredentialFields';
import type {bankDialogs} from './dialogs';
import {errorMessage, type bankVault, type VaultState} from './vault';

interface Backend {name:string;uuid?:string;id?:string;description?:string;fields?:CredentialField[]}
export interface LocalAccount {id:number;name:string;type:string;is_closed?:boolean}
export interface RemoteAccount {id:string;label:string;balance:number;type?:string;number?:string;currency?:string}
type Mapping = Record<string,number|string>;
interface ConnectionHost {
    connections:Connection[]; _connectionsLoaded:boolean; vaultStatus:VaultState;
    backends:Backend[]; localAccounts:LocalAccount[]; selectedBackend:Backend|null;
    screen:{update(props:ConnectionsProps):void}|null; activeConnId:number|null; activeSessionId:string|null;
    mappingEventSource:EventSource|null; currentConnection:Connection|null; currentRemoteAccounts:RemoteAccount[];
    _justLinked:{remoteId:string;name:string}|null;
    updateSyncButtonsVisibility?():void; promptAndSync(id:number):void; openLastStatementModal(id:number):void;
    renderDynamicFields(fields:CredentialField[]):void; show2FAModal(type:string, message:string):void;
    showToast(message:string, kind:string):void; getCachedRemoteAccounts(conn:Connection):RemoteAccount[]|null;
    saveCachedRemoteAccounts(conn:Connection, accounts:RemoteAccount[]):void; clearCachedRemoteAccounts(conn:Connection|number):void;
}
function t(key:string, fallback:string) {
    return (window.i18n && window.i18n.t(key)) || fallback;
}
export const bankConnections = controllerMethods<ConnectionHost & typeof bankDialogs & typeof bankVault>()({


    async loadConnections() {
        try {
            const conns = await API.get<Connection[]>('/api/bank-sync/connections');
            this.connections = conns || [];
            this._connectionsLoaded = true;
            if (typeof this.updateSyncButtonsVisibility === 'function') {
                this.updateSyncButtonsVisibility();
            }
            this.renderVaultStatusBar();
            this.renderConnectionsList();
            // L'assistant de démarrage suit la connexion et l'association des comptes faites dans ces fenêtres
            if (window.SetupWizard && typeof window.SetupWizard._onBankChanged === 'function') {
                window.SetupWizard._onBankChanged();
            }
        } catch (err) {
            console.error('Erreur chargement connexions:', err);
        }
    },

    async loadBackends() {
        if (this.backends && this.backends.length > 0) return;
        try {
            const data = await API.get<Backend[]>('/api/bank-sync/backends');
            this.backends = data || [];
        } catch (err) {
            console.error('Erreur chargement backends:', err);
        }
    },

    async loadLocalAccounts() {
        try {
            // Toujours la liste du serveur, jamais window.app.accounts : juste après « Créer & Lier », la page Comptes
            // se rafraîchit et relançait ce chargement depuis cette copie pas encore à jour. Le nouveau compte
            // disparaissait de la fenêtre d'association, sa ligne s'affichait vide, et un second clic tentait de le
            // recréer. La requête est partagée avec celle que la page Comptes vient de faire (API.get), et ce cache
            // est vidé après chaque écriture.
            const accs = await API.get<LocalAccount[]>('/api/accounts/');
            this.localAccounts = (accs || []).filter(a => !a.is_closed);
        } catch (err) {
            console.error('Erreur chargement comptes locaux:', err);
        }
    },

    connectionProps(): ConnectionsProps {
        return {
            connections: this._connectionsLoaded || this.connections.length ? this.connections : null,
            unlocked: !!this.vaultStatus?.is_unlocked,
            t: key => window.i18n.t(key), add: () => this.openAddModal(), importFile: () => window.ImportWizard?.open(),
            sync: id => this.promptAndSync(id), statement: id => this.openLastStatementModal(id),
            mapping: id => this.openMappingModal(id), remove: id => this.deleteConnection(id),
            copy: detail => window.ErrorReporter?.copyReportToClipboard(detail),
            issue: detail => window.ErrorReporter?.openGitHubIssue(detail),
            diagnostics: () => window.app.navigateToDiagnostics(),
        };
    },

    renderConnectionsList() {
        if (this.screen) this.screen.update(this.connectionProps());
        else if (window.AccountsView?.screen) window.AccountsView.renderTable();
    },

    openAddModal() {
        this.selectedBackend = null;
        const modal = document.getElementById('addBankModal');
        if (!modal) return;
        modal.style.display = 'flex';

        const stepMethod = document.getElementById('stepChooseMethod');
        const stepBank = document.getElementById('stepSelectBank');
        const stepCreds = document.getElementById('stepCredentials');
        const btnSave = document.querySelector<HTMLButtonElement>('#btnSaveConnection');

        if (stepMethod) stepMethod.style.display = 'block';
        if (stepBank) stepBank.style.display = 'none';
        if (stepCreds) stepCreds.style.display = 'none';
        if (btnSave) btnSave.style.display = 'none';

        this.renderBackendsGrid(this.backends);
    },

    chooseAddMethod(method: string) {
        if (method === 'online') {
            const stepMethod = document.getElementById('stepChooseMethod');
            const stepBank = document.getElementById('stepSelectBank');
            if (stepMethod) stepMethod.style.display = 'none';
            if (stepBank) stepBank.style.display = 'block';
            const searchInput = document.querySelector<HTMLInputElement>('#bankSearchInput');
            if (searchInput) {
                searchInput.value = '';
                this.renderBackendsGrid(this.backends);
                setTimeout(() => searchInput.focus(), 50);
            }
        } else if (method === 'file') {
            this.closeAddModal();
            if (window.ImportWizard && typeof window.ImportWizard.open === 'function') {
                window.ImportWizard.open();
            }
        }
    },

    backToMethodSelection() {
        const stepMethod = document.getElementById('stepChooseMethod');
        const stepBank = document.getElementById('stepSelectBank');
        const stepCreds = document.getElementById('stepCredentials');
        const btnSave = document.querySelector<HTMLButtonElement>('#btnSaveConnection');

        if (stepMethod) stepMethod.style.display = 'block';
        if (stepBank) stepBank.style.display = 'none';
        if (stepCreds) stepCreds.style.display = 'none';
        if (btnSave) btnSave.style.display = 'none';
    },

    closeAddModal() {
        document.getElementById('addBankModal')!.style.display = 'none';
    },

    filterBackends(query: string) {
        const q = query || '';
        const filtered = this.backends.filter(b =>
            window.permissiveMatch([b.name, b.description, b.uuid, b.id], q)
        );
        this.renderBackendsGrid(filtered);
    },

    renderBackendsGrid(backendsList: Backend[]) {
        const grid = document.getElementById('backendsGrid');
        if (!grid) return;

        renderBankChoices(grid,backendsList,name => this.selectBackend(name));
    },

    selectBackend(backendName: string) {
        const backend = this.backends.find(b => b.name === backendName);
        if (!backend) return;

        this.selectedBackend = backend;
        document.getElementById('stepSelectBank')!.style.display = 'none';
        document.getElementById('stepCredentials')!.style.display = 'block';
        document.querySelector<HTMLButtonElement>('#btnSaveConnection')!.style.display = 'inline-block';

        document.querySelector<HTMLInputElement>('#connLabelInput')!.value = backend.description || backend.name;
        renderBankCredentials(backend,!!this.vaultStatus?.is_unlocked,!!this.connections?.length,this.vaultStatus?.remaining_days || 0);
        this.renderDynamicFields(backend.fields || []);
    },

    backToBankSelection() {
        document.getElementById('stepSelectBank')!.style.display = 'block';
        document.getElementById('stepCredentials')!.style.display = 'none';
        document.querySelector<HTMLButtonElement>('#btnSaveConnection')!.style.display = 'none';
    },

    async saveConnection() {
        if (!this.selectedBackend) return;

        const label = document.querySelector<HTMLInputElement>('#connLabelInput')!.value.trim();
        const masterPw = document.querySelector<HTMLInputElement>('#connMasterPwInput')?.value;
        const isUnlocked = this.vaultStatus?.is_unlocked;
        const token = this.getVaultToken();
        const errDiv = document.getElementById('addBankErrorMsg');
        if (!errDiv) return;
        errDiv.style.display = 'none';

        if (!label) {
            renderContainer(errDiv,window.i18n ? window.i18n.t('bank_sync_conn_name_required') : 'Veuillez saisir un nom pour cette connexion.');
            errDiv.style.display = 'block';
            return;
        }
        if (!masterPw && !isUnlocked) {
            renderContainer(errDiv,window.i18n ? window.i18n.t('bank_sync_master_pw_required') : 'Veuillez saisir le mot de passe maître pour chiffrer vos identifiants.');
            errDiv.style.display = 'block';
            return;
        }

        const credentials:Record<string,string|boolean|undefined> = {};
        const fields = this.selectedBackend.fields || [];
        if (fields.length === 0) {
            credentials.login = document.querySelector<HTMLInputElement>('#cred_login')?.value?.trim();
            credentials.password = document.querySelector<HTMLInputElement>('#cred_password')?.value;
        } else {
            fields.forEach(f => {
                const el = document.getElementById(`cred_${f.id}`);
                if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
                    credentials[f.id] = el instanceof HTMLInputElement && f.type === 'checkbox' ? el.checked : el.value.trim();
                }
            });
        }

        const btn = document.querySelector<HTMLButtonElement>('#btnSaveConnection');
        if (!btn) return;
        btn.disabled = true;
        btn.innerText = window.i18n ? window.i18n.t('bank_sync_save_btn') || 'Chiffrement & Sauvegarde...' : 'Chiffrement & Sauvegarde...';

        try {
            const payload = {
                backend: this.selectedBackend.name,
                label: label,
                master_password: masterPw || null,
                vault_token: token || null,
                credentials: credentials
            };
            const newConn = await API.post<Connection>('/api/bank-sync/connections', payload);

            // Stocker automatiquement le mot de passe maître en session si saisi
            if (masterPw) {
                try {
                    const unlockRes = await API.post<VaultState>('/api/bank-sync/vault/unlock', {
                        master_password: masterPw,
                        remember_days: 7
                    });
                    if (unlockRes.vault_token) {
                        this.setVaultToken(unlockRes.vault_token);
                        this.vaultStatus = unlockRes;
                        this.renderVaultStatusBar();
                    }
                } catch (_) {}
            }

            this.clearCachedRemoteAccounts(newConn);
            this.closeAddModal();
            await this.loadConnections();
            this.showToast(window.i18n ? window.i18n.t('bank_sync_toast_conn_saved') : 'Connexion bancaire ajoutée et chiffrée avec succès !', 'success');

            // Ouvrir directement la modale de mapping avec rafraîchissement obligatoire
            setTimeout(() => this.openMappingModal(newConn.id, true), 400);

        } catch (err) {
            const rawMsg = errorMessage(err) || 'Erreur lors de la création de la connexion.';
            renderConnectionError(errDiv,{message:rawMsg,report:'Erreur création connexion: '+(this.selectedBackend?.name || ''),close:() => this.closeAddModal()});
            errDiv.style.display = 'block';
        } finally {
            btn.disabled = false;
            btn.innerText = window.i18n.t('bank_sync_save_btn');
        }
    },

    // ── MAPPING DES COMPTES ──────────────────────────────────────────
    async openMappingModal(connId: number, forceRefresh = false) {
        this._justLinked = null;
        this.activeConnId = connId;
        const conn = this.connections.find(c => c.id === connId);
        if (!conn) return;

        const modal = document.getElementById('mappingModal');
        const container = document.getElementById('mappingRowsContainer');
        if (!modal || !container) return;
        modal.style.display = 'flex';

        // 1. Vérifier si les comptes distants sont déjà en cache pour cette connexion exacte
        const cachedAccounts = forceRefresh ? null : this.getCachedRemoteAccounts(conn);
        if (cachedAccounts && cachedAccounts.length > 0 && !forceRefresh) {
            this.currentConnection = conn;
            this.currentRemoteAccounts = cachedAccounts;
            this.renderMappingRows(conn, cachedAccounts);
            return;
        }

        renderMappingLoading(container);

        // 2. Demander le mot de passe maître si le coffre n'est pas déverrouillé
        let pw = null;
        const token = this.getVaultToken();
        if (token && this.vaultStatus?.is_unlocked) {
            pw = "__USE_VAULT_TOKEN__";
        } else {
            pw = await this.promptMasterPassword(
                window.i18n ? window.i18n.t('bank_sync_map_btn', 'Association des comptes') : 'Association des comptes',
                window.i18n ? window.i18n.t('bank_sync_master_pw_modal_msg') : 'Entrez votre mot de passe maître :',
                { forSync: true } // pas de relevé en plus : il se connecterait à la banque en même temps que cette liste
            );
        }

        if (!pw) {
            if (cachedAccounts && cachedAccounts.length > 0) {
                this.currentConnection = conn;
                this.currentRemoteAccounts = cachedAccounts;
                this.renderMappingRows(conn, cachedAccounts);
                return;
            }
            this.closeMappingModal();
            return;
        }

        // Fermer un éventuel flux précédent
        if (this.mappingEventSource) {
            this.mappingEventSource.close();
            this.mappingEventSource = null;
        }

        const streamPath = `/api/bank-sync/connections/${connId}/test-stream`;
        const sseUrl = window.API ? window.API.fullUrl(streamPath) : streamPath;
        const es = new EventSource(window.API ? await window.API.withSession(sseUrl) : sseUrl);
        this.mappingEventSource = es;

        es.addEventListener('progress', (e) => {
            try {
                const d = JSON.parse(e.data);
                const txt = document.getElementById('mappingModalLoadingText');
                if (txt && d.message) txt.innerText = d.message;
            } catch (_) {}
        });

        es.addEventListener('2fa_required', (e) => {
            try {
                const d = JSON.parse(e.data);
                this.activeSessionId = d.session_id;
                this.show2FAModal(d.type, d.message);
            } catch (_) {}
        });

        es.addEventListener('accounts', (e) => {
            try {
                const d = JSON.parse(e.data);
                es.close();
                this.mappingEventSource = null;
                const twoFAModal = document.getElementById('twoFAModal');
                if (twoFAModal) twoFAModal.style.display = 'none';
                this.currentConnection = conn;
                this.currentRemoteAccounts = d.accounts || [];
                this.saveCachedRemoteAccounts(conn, this.currentRemoteAccounts);
                this.renderMappingRows(conn, this.currentRemoteAccounts);
                this.loadConnections();
            } catch (err) {
                console.error('Erreur traitement comptes SSE:', err);
            }
        });

        es.addEventListener('error', (e) => {
            let errorMsg = 'Erreur lors de la communication avec la banque.';
            const twoFAModal = document.getElementById('twoFAModal');
            if (twoFAModal) twoFAModal.style.display = 'none';
            try {
                if (e instanceof MessageEvent && e.data) {
                    const d = JSON.parse(e.data);
                    if (d.message) errorMsg = d.message;
                }
            } catch (_) {}
            es.close();
            this.mappingEventSource = null;

            if (cachedAccounts && cachedAccounts.length > 0) {
                this.currentConnection = conn;
                this.currentRemoteAccounts = cachedAccounts;
                this.renderMappingRows(conn, cachedAccounts);
                this.showToast('Actualisation échouée, affichage des comptes en cache : ' + errorMsg, 'info');
                return;
            }

            renderConnectionError(container,{message:errorMsg,report:'Erreur synchro bancaire: '+(conn.backend || connId),
                close:() => this.closeMappingModal(),retry:() => this.openMappingModal(connId,true)});
        });
    },

    closeMappingModal() {
        this._justLinked = null;
        if (this.mappingEventSource) {
            this.mappingEventSource.close();
            this.mappingEventSource = null;
        }
        document.getElementById('mappingModal')!.style.display = 'none';
    },

    renderMappingRows(connection: Pick<Connection,"account_mapping"> | undefined, remoteAccounts: RemoteAccount[]) {
        const container = document.getElementById('mappingRowsContainer');
        if (!container) return;

        const mapping = accountMapping(connection?.account_mapping);
        const translate = (key:string) => window.i18n.t(key);
        renderMapping(container,{
            bulk:{...this._bulkChoices(remoteAccounts,mapping),submit:() => this.submitBulkCreate(),t:translate},
            cards:remoteAccounts.map(remote => ({
                remote,mapped:String(mapping[remote.id] || ''),detected:this._detectRemoteType(remote),
                linked:this._justLinked?.remoteId === String(remote.id) ? this._justLinked.name : undefined,
                locals:this.localAccounts,t:translate,create:(id,currency) => this.submitQuickCreate(id,currency),
            })),
        });
    },

    _detectRemoteType(r: RemoteAccount) {
        const rawLower = (r.type || '').toLowerCase();
        const nameLower = (r.label || '').toLowerCase();
        if (rawLower.includes('prêt') || rawLower.includes('pret') || rawLower.includes('emprunt') || rawLower.includes('loan') || rawLower.includes('crédit') || rawLower.includes('credit') || nameLower.includes('prêt') || nameLower.includes('pret') || nameLower.includes('emprunt')) {
            return 'Prêt / Emprunt';
        }
        if (rawLower.includes('livret') || rawLower.includes('saving') || rawLower.includes('epargne') || rawLower.includes('épargne')) {
            return 'Livret';
        }
        if (rawLower.includes('pea')) {
            return 'PEA';
        }
        if (rawLower.includes('assurance')) {
            return 'Assurance Vie';
        }
        if (rawLower.includes('per')) {
            return 'PER';
        }
        return 'Compte courant';
    },

    // Comptes distants pas encore associés : une liste à cocher (tout coché) et un seul bouton qui crée et associe
    _unlinkedRemote(remoteAccounts: RemoteAccount[], mapping: Mapping) {
        const localIds = new Set(this.localAccounts.map(a => String(a.id)));
        return remoteAccounts.filter(r => !(mapping[r.id] && localIds.has(String(mapping[r.id]))));
    },

    _bulkChoices(remoteAccounts: RemoteAccount[], mapping: Mapping) {
        const unlinked = this._unlinkedRemote(remoteAccounts, mapping);
        // Des comptes OmniBank existent déjà sans être associés (saisis à la main avant la banque) : tout cocher
        // créerait des doublons. Seuls les homonymes exacts restent cochés, les autres sont à associer ou à cocher.
        const linked = new Set(Object.values(mapping).filter(Boolean).map(String));
        const free = this.localAccounts.filter(a => !linked.has(String(a.id)) && !unlinked.some(r => r.label === a.name));
        const claimed = new Set();  // un compte existant ne sert qu'à un seul compte distant (deux « Livret A »)
        const usedNames = new Set(this.localAccounts.map(a => a.name));
        const rows = unlinked.map(r => {
            const type = this._detectRemoteType(r);
            const existing = this.localAccounts.find(a => a.name === r.label && !linked.has(String(a.id)) && !claimed.has(a.id));
            if (existing) claimed.add(existing.id);
            // Nom du compte à créer : deux comptes distants du même nom, le second prend la fin de son numéro
            const name = existing ? existing.name : (usedNames.has(r.label) ? `${r.label} (${String(r.id).slice(-4)})` : r.label);
            usedNames.add(name);
            const bal = Number(r.balance || 0);
            const description = existing ? t('bank_sync_bulk_links_existing','associé à votre compte « {name} »').replace('{name}',existing.name)
                : t(bankAccountTypes[type],type);
            return {id:r.id,name,existing:existing?.id,selected:!!existing || !free.length,negative:bal < 0,description,
                amount:(bal >= 0 ? '+' : '')+bal.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})+' '+(r.currency || '€')};
        });
        return {rows,free:free.length};
    },

    async submitBulkCreate() {
        const btn = document.querySelector<HTMLButtonElement>('#mappingBulkBtn');
        const remote = this.currentRemoteAccounts || [];
        // Noms et comptes existants décidés à l'affichage : on crée exactement ce que la liste annonçait
        const checked = [...document.querySelectorAll('.mapping-bulk-cb:checked')].map(cb => ({
            rid: cb.getAttribute('data-remote-id'), name: cb.getAttribute('data-name'), existing: cb.getAttribute('data-existing')
        }));
        if (!checked.length) return;
        if (btn) { btn.disabled = true; btn.textContent = t('bank_sync_bulk_working', 'Création en cours…'); }

        const connId = this.activeConnId;
        const mapping = this._readMappingFromDom();
        const linkedIds = new Set(Object.values(mapping).filter(Boolean).map(String));
        const failed = [];
        let done = 0;
        for (const { rid, name, existing } of checked) {
            const r = remote.find(x => String(x.id) === rid);
            // Relié entre-temps à la main dans sa fiche : ce choix l'emporte
            if (!rid || !r || mapping[rid]) continue;
            // Un compte OmniBank du même nom, encore libre : on l'associe au lieu d'en créer un second
            if (existing && !linkedIds.has(existing)) {
                mapping[rid] = Number(existing);
                linkedIds.add(existing);
                done++;
                continue;
            }
            try {
                const acc = await API.post<LocalAccount>('/api/accounts/', {
                    name, type: this._detectRemoteType(r), initial_balance: Number(r.balance || 0), currency: r.currency || 'EUR'
                });
                mapping[rid] = acc.id;
                linkedIds.add(String(acc.id));
                done++;
            } catch (err) {
                failed.push(`${name} : ${errorMessage(err)}`);
            }
        }

        let mappingSaved = false;
        try {
            await API.put(`/api/bank-sync/connections/${connId}`, { account_mapping: mapping });
            mappingSaved = true;
        } catch (err) {
            this.showToast(t('bank_sync_bulk_save_failed', 'Comptes créés, mais l\'association n\'a pas pu être enregistrée : {err}. Cliquez sur « Enregistrer l\'association ».')
                .replace('{err}', errorMessage(err)), 'warning');
        }
        await this.loadLocalAccounts();
        if (window.app && window.app.refreshSidebar) window.app.refreshSidebar();
        if (window.AccountsView && typeof window.AccountsView.loadData === 'function') window.AccountsView.loadData();
        await this.loadConnections();
        const conn = this.connections.find(c => c.id === connId);
        if (conn) conn.account_mapping = JSON.stringify(mapping);

        if (!mappingSaved) {
            this.renderMappingRows({account_mapping:mapping}, remote);
            return;
        }
        const summary = (done > 1 ? t('bank_sync_bulk_done_many', '{n} comptes créés ou associés.') : t('bank_sync_bulk_done_one', '1 compte créé ou associé.')).replace('{n}', String(done));
        if (failed.length) {
            this.showToast(summary + ' ' + t('bank_sync_bulk_failed', 'Non créés : {list}').replace('{list}', failed.join(' ; ')), 'warning');
        } else {
            this.showToast(summary, 'success');
        }
        if (!failed.length && !this._unlinkedRemote(remote, mapping).length) {
            this.closeMappingModal();
            return;
        }
        this.renderMappingRows(conn || { account_mapping: mapping }, remote);
    },

    async submitQuickCreate(remoteId: string, currency = 'EUR') {
        const nameInput = document.getElementById(`qcName_${remoteId}`) as HTMLInputElement | null;
        const typeSelect = document.getElementById(`qcType_${remoteId}`) as HTMLSelectElement | null;
        const balInput = document.getElementById(`qcBal_${remoteId}`) as HTMLInputElement | null;

        const finalName = nameInput ? nameInput.value.trim() : '';
        const finalType = typeSelect ? typeSelect.value : 'Compte courant';
        const finalBal = balInput ? parseFloat(balInput.value) || 0.0 : 0.0;

        if (!finalName) {
            this.showToast('Veuillez indiquer un nom de compte.', 'warning');
            return;
        }

        try {
            const newAcc = await API.post<LocalAccount>('/api/accounts/', {
                name: finalName,
                type: finalType,
                initial_balance: finalBal,
                currency: currency || 'EUR'
            });

            await this.loadLocalAccounts();
            if (!this.localAccounts.some(a => a.id === newAcc.id)) this.localAccounts.push(newAcc);
            if (window.app && window.app.refreshSidebar) {
                window.app.refreshSidebar();
            }
            if (window.AccountsView && typeof window.AccountsView.loadData === 'function') {
                window.AccountsView.loadData();
            }

            // Le compte vient d'être créé pour cette ligne : l'association est enregistrée tout de suite
            // (avec les autres choix de la fenêtre), sans attendre un clic sur « Enregistrer »
            const mapping = this._readMappingFromDom();
            mapping[remoteId] = newAcc.id;
            const connId = this.activeConnId;
            try {
                await API.put(`/api/bank-sync/connections/${connId}`, { account_mapping: mapping });
            } catch (linkErr) {
                // Le compte existe : on le présélectionne pour que « Enregistrer » suffise à réessayer
                const c = this.connections.find(x => x.id === connId);
                if (c) c.account_mapping = JSON.stringify(mapping);
                this.renderMappingRows(c, this.currentRemoteAccounts || []);
                this.showToast(`Compte « ${newAcc.name} » créé, mais l'association n'a pas pu être enregistrée : ${errorMessage(linkErr)}. Cliquez sur « Enregistrer » pour réessayer.`, 'warning');
                return;
            }
            await this.loadConnections();
            const conn = this.connections.find(c => c.id === connId);
            if (conn) conn.account_mapping = JSON.stringify(mapping);

                const remote = this.currentRemoteAccounts || [];
            const remaining = remote.filter(r => !mapping[r.id]).length;
            const done = t('bank_sync_qc_done', 'Compte « {name} » créé et associé.').replace('{name}', newAcc.name);
            if (!remaining) {
                this.closeMappingModal();
                this.showToast(done, 'success');
                return;
            }
            // D'autres comptes distants restent à traiter : la fenêtre reste ouverte, la ligne dit ce qui a été fait
            this._justLinked = { remoteId: String(remoteId), name: newAcc.name };
            this.renderMappingRows(conn, remote);
            this.showToast(done + ' ' + (remaining > 1
                ? t('bank_sync_qc_remaining_many', '{n} autres comptes de cette banque restent à associer ou à laisser hors synchronisation.').replace('{n}', String(remaining))
                : t('bank_sync_qc_remaining_one', 'Un autre compte de cette banque reste à associer ou à laisser hors synchronisation.')), 'success');
        } catch (err) {
            this.showToast('Erreur création compte : ' + (errorMessage(err)), 'error');
        }
    },

    _readMappingFromDom() {
        const mapping:Record<string,number> = {};
        document.querySelectorAll<HTMLSelectElement>('.mapping-select').forEach(sel => {
            const remoteId = sel.getAttribute('data-remote-id');
            const localId = parseInt(sel.value);
            if (remoteId && localId) {
                mapping[remoteId] = localId;
            }
        });
        return mapping;
    },

    async saveMapping() {
        const connId = this.activeConnId;
        if (!connId) return;

        const mapping = this._readMappingFromDom();

        try {
            await API.put(`/api/bank-sync/connections/${connId}`, {
                account_mapping: mapping
            });
            this.closeMappingModal();
            await this.loadConnections();
            this.showToast('Association des comptes enregistrée !', 'success');
        } catch (err) {
            this.showToast('Erreur : ' + (errorMessage(err)), 'error');
        }
    },

    // ── GESTION ANTI-SPAM & COOLDOWN ─────────────────────────────────
    async deleteConnection(connId: number) {
        const title = window.i18n ? window.i18n.t('bank_sync_delete_title') : 'Supprimer la connexion';
        const msg = window.i18n ? window.i18n.t('bank_sync_delete_confirm_msg') : 'Voulez-vous vraiment supprimer cette connexion bancaire et ses identifiants chiffrés ?';
        const confirmed = await this.confirmAction(title, msg);
        if (!confirmed) return;

        try {
            await API.del(`/api/bank-sync/connections/${connId}`);
            this.clearCachedRemoteAccounts(connId);
            await this.loadConnections();
            this.showToast(window.i18n ? (window.i18n.t('bank_sync_delete_success') || 'Connexion bancaire supprimée.') : 'Connexion bancaire supprimée.', 'info');
        } catch (err) {
            this.showToast('Erreur suppression : ' + (errorMessage(err)), 'error');
        }
    }

});
