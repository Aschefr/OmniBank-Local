import {controllerMethods} from '../controllerMethods';
import {automationCount} from './AutomationSettings';
import type {WidgetStatus} from '../overview/cockpitAutopilot';
import type {PilotMetrics} from './PerformanceCounters';

interface Status extends WidgetStatus {
    is_syncing?:boolean;last_bank_sync_at?:string|null;last_execution?:string;
    subtoggles?:{enabled?:boolean}[] | Record<string,boolean>;
}
interface Host {
    _pendingReviewTxId:number | null;
    initCollapsibleSections():void; openReviewModal(id:number):void; loadReviewQueue():Promise<void>;
    loadDecisions():Promise<void>;loadLearnedRules():Promise<void>;updateSummaryPills():void;
}

export function countdownLabel(seconds:number, showZeroMinutes=false) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds % 3600 / 60);
    const remainder = String(Math.floor(seconds % 60));
    if (hours) return `${hours}h ${String(minutes).padStart(2,'0')}m ${remainder.padStart(2,'0')}s`;
    if (minutes || showZeroMinutes) return `${minutes}m ${remainder.padStart(2,'0')}s`;
    return remainder + 's';
}

export const pilotStatus = controllerMethods<Host>()({
    _status:null as Status | null,
    _kpis:null as PilotMetrics | null,
    async init() {
        // Mark visited on load to clear notification badge (en arrière-plan sans bloquer le rendu)
        API.post<Status>('/api/autopilot/mark-visited', {}, { silent: true })
            .then(() => {
                if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                    window.app.updateAutopilotBadge();
                }
            })
            .catch(() => {});

        this.initCollapsibleSections();

        // SWR : Rendu instantané si des données sont déjà en mémoire de session (0 ms)
        if (this._status) {
            this.renderStatus(this._status);
        }
        if (this._kpis) {
            this.renderKPIs(this._kpis);
        }

        await this.refresh();

        // If navigating to review a specific transaction
        if (this._pendingReviewTxId) {
            const txIdToOpen = this._pendingReviewTxId;
            this._pendingReviewTxId = null;
            setTimeout(() => {
                const revSec = document.getElementById('apReviewSection');
                if (revSec && revSec.classList.contains('collapsed')) {
                    revSec.classList.remove('collapsed');
                }
                if (revSec) {
                    revSec.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
                this.openReviewModal(txIdToOpen);
            }, 300);
        }

        // Reactive events are handled globally and debounced by App.refreshActiveView
        this._bindEvents();
    },

    _eventsBound: false,
    _bindEvents() {
        if (this._eventsBound) return;
        this._eventsBound = true;
        const onSyncOrDataChanged = () => {
            if (window.app && window.app.currentView === 'autopilot') {
                this.refresh();
            }
        };
        window.addEventListener('bank_sync_completed', onSyncOrDataChanged);
        window.addEventListener('autopilot_updated', onSyncOrDataChanged);
        window.addEventListener('transactions_updated', onSyncOrDataChanged);
    },

    _nextExecTimer: null as number | null,
    _targetNextExecEnd: null as number | null,

    async refresh() {
        const tasks = [
            this.loadStatus(),
            this.loadKPIs(),
            this.loadReviewQueue(),
            this.loadDecisions(),
            this.loadLearnedRules()
        ];
        if (window.BankSyncView) {
            if (typeof window.BankSyncView.loadConnections === 'function') {
                tasks.push(window.BankSyncView.loadConnections().catch(() => {}));
            }
            if (typeof window.BankSyncView.loadVaultStatus === 'function') {
                tasks.push(window.BankSyncView.loadVaultStatus().catch(() => {}));
            }
            if (typeof window.BankSyncView.loadAutoSyncSettings === 'function') {
                tasks.push(window.BankSyncView.loadAutoSyncSettings().catch(() => {}));
            }
        }
        await Promise.all(tasks);
    },

    async loadStatus() {
        try {
            const status = await API.get<Status>('/api/autopilot/status');
            this._status = status;
            this.renderStatus(status);
        } catch (e) {
            console.warn('[AutopilotView] Erreur chargement statut:', e);
        }
    },

    _syncTrackingTimer: null as number | null,
    _isTrackingActiveSync: false,
    _lastKnownExecutionAt: null as string | null,
    _trackerStartedAt: 0,
    _sawSyncRunning: false,

    _startActiveSyncTracker() {
        if (this._syncTrackingTimer) return;
        this._isTrackingActiveSync = true;
        this._trackerStartedAt = Date.now();
        this._sawSyncRunning = false;

        // Assurer que le tracker global BankSyncView est aussi actif pour les boutons du header
        if (window.BankSyncView && typeof window.BankSyncView._startSyncPollingTracker === 'function') {
            window.BankSyncView._startSyncPollingTracker();
        }

        const poll = async () => {
            try {
                const [status, bankSyncStatus] = await Promise.all([
                    API.get<Status>('/api/autopilot/status', { silent: true }).catch(() => null),
                    API.get<{is_running:boolean}>('/api/bank-sync/status', { silent: true }).catch(() => null)
                ]);

                const prevLastExec = this._lastKnownExecutionAt;
                const newLastExec = status?.last_bank_sync_at || status?.last_execution_at;
                const isSyncing = Boolean(status?.is_syncing || (bankSyncStatus && bankSyncStatus.is_running));
                if (isSyncing) {
                    this._sawSyncRunning = true;
                }
                const elapsedMs = Date.now() - this._trackerStartedAt;

                // Le relevé est terminé dès qu'il n'est plus en cours (après une fenêtre d'initialisation de 1.5s, après l'avoir
                // vu tourner, ou si l'horodatage d'exécution a avancé). Cet horodatage avance aussi pendant le relevé.
                const execChanged = Boolean(newLastExec && prevLastExec && newLastExec !== prevLastExec);
                const syncDone = !isSyncing && (this._sawSyncRunning || elapsedMs >= 1500 || execChanged);

                if (syncDone) {
                    this._stopActiveSyncTracker();
                    this._status = status;
                    this._lastKnownExecutionAt = newLastExec ?? null;

                    // Masquer immédiatement le bandeau de synchronisation en cours
                    const syncBanner = document.getElementById('apSyncingBanner');
                    if (syncBanner) syncBanner.style.display = 'none';

                    // Réarmer l'affichage du compte à rebours / statut
                    if (status) {
                        this.startNextExecCountdown(status);
                    }

                    // Actualiser immédiatement toutes les sections de la vue Auto-Pilote (Zero F5)
                    await this.refresh();

                    // Diffuser aux autres vues et composants
                    window.dispatchEvent(new CustomEvent('bank_sync_completed'));
                    window.dispatchEvent(new CustomEvent('autopilot_updated'));
                    window.dispatchEvent(new CustomEvent('transactions_updated'));

                    if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                        window.app.updateAutopilotBadge();
                    }
                    if (window.app && typeof window.app.loadNotifications === 'function') {
                        window.app.loadNotifications(true);
                    }
                    if (window.app && typeof window.app.refreshSidebar === 'function') {
                        window.app.refreshSidebar();
                    }
                    return;
                } else {
                    // Toujours en cours d'exécution : maintenir l'affichage live
                    this._status = status;
                    const syncBanner = document.getElementById('apSyncingBanner');
                    if (syncBanner) syncBanner.style.display = 'flex';
                    const timeEl = document.getElementById('apHeroCountdownTime');
                    if (timeEl) {
                        timeEl.textContent = window.i18n ? window.i18n.t('autopilot_sync_running') : 'Relevé en cours...';
                    }
                }
            } catch (e) {
                console.warn('[AutopilotView] Erreur polling sync reactive:', e);
            }
            if (this._isTrackingActiveSync) {
                this._syncTrackingTimer = window.setTimeout(poll, 1500);
            }
        };

        this._syncTrackingTimer = window.setTimeout(poll, 1200);
    },

    _stopActiveSyncTracker() {
        this._isTrackingActiveSync = false;
        this._sawSyncRunning = false;
        if (this._syncTrackingTimer) {
            clearTimeout(this._syncTrackingTimer);
            this._syncTrackingTimer = null;
        }
    },

    async onCylonScannerClick(event?:Pick<Event,"stopPropagation">) {
        if (event) event.stopPropagation();
        if (this._status?.is_syncing) {
            showToast(window.i18n ? (window.i18n.t('autopilot_sync_in_progress') || 'Un relevé automatique est déjà en cours...') : 'Un relevé automatique est déjà en cours...', 'info');
            return;
        }
        try {
            // Le relevé ne s'affiche « en cours » qu'une fois accepté par le serveur : tant que ce navigateur
            // attend le mot de passe maître, rien n'est parti (un coffre ouvert ailleurs ne suffit pas).
            let launched = false;
            if (window.BankSyncView && typeof window.BankSyncView.triggerBackgroundSyncNow === 'function') {
                launched = !!(await window.BankSyncView.triggerBackgroundSyncNow());
            } else {
                await API.post('/api/bank-sync/trigger-auto-sync', { force: true, trigger_source: 'manual' });
                launched = true;
            }
            if (!launched) return;
            const timeEl = document.getElementById('apHeroCountdownTime');
            if (timeEl) timeEl.textContent = window.i18n ? window.i18n.t('autopilot_sync_running') : 'Relevé en cours...';
            const syncBanner = document.getElementById('apSyncingBanner');
            if (syncBanner) syncBanner.style.display = 'flex';
            this._startActiveSyncTracker();
        } catch (e) {
            console.warn('[AutopilotView] Erreur déclenchement sync manuel:', e);
            this._stopActiveSyncTracker();
            const syncBanner = document.getElementById('apSyncingBanner');
            if (syncBanner) syncBanner.style.display = 'none';
        }
    },

    startNextExecCountdown(status:Status) {
        if (this._nextExecTimer) {
            clearInterval(this._nextExecTimer);
            this._nextExecTimer = null;
        }

        const scannerEl = document.getElementById('apHeroCylonScanner');
        const countdownTimeEl = document.getElementById('apHeroCountdownTime');
        const cylonLabelEl = scannerEl?.querySelector('.ap-cylon-label');
        if (!scannerEl || !countdownTimeEl) return;

        const isEnabled = !!status?.is_enabled;
        const isAutoSyncEnabled = !!status?.bank_auto_sync_enabled;
        const isVaultUnlocked = !!status?.vault_unlocked;
        const nextIso = status?.next_execution_at;
        const remSecFromStatus = status?.next_execution_countdown_seconds;
        this._lastKnownExecutionAt = status?.last_bank_sync_at || status?.last_execution_at || null;

        // Si l'Auto-Pilote est désactivé OU si le relevé bancaire périodique est désactivé : pas de widget Cylon
        if (!isEnabled || !isAutoSyncEnabled) {
            scannerEl.style.display = 'none';
            this._stopActiveSyncTracker();
            return;
        }

        // Visible uniquement si Auto-Pilote ET Relevé auto sont actifs
        scannerEl.style.display = 'flex';

        if (cylonLabelEl) {
            cylonLabelEl.textContent = window.i18n ? window.i18n.t('autopilot_next_sync_label') : 'PROCHAIN RELEVÉ';
        }

        if (!isVaultUnlocked) {
            this._stopActiveSyncTracker();
            countdownTimeEl.innerHTML = `<span style="color: #f59e0b; font-size: 12px; cursor: pointer; font-weight:700;" onclick="event.stopPropagation(); window.BankSyncView && window.BankSyncView.unlockVaultManually()" title="${window.i18n ? window.i18n.t('autopilot_vault_locked_title') : 'Déverrouiller le coffre pour reprendre les relevés'}">${window.Icon('lock-simple', 13)} ${window.i18n ? window.i18n.t('autopilot_vault_locked') : 'Coffre verrouillé'}</span>`;
            return;
        }

        // Si le relevé est actuellement en cours sur le serveur ou que le compte à rebours est à 0
        if (status?.is_syncing || (remSecFromStatus != null && remSecFromStatus <= 0)) {
            countdownTimeEl.textContent = window.i18n ? window.i18n.t('autopilot_sync_running') : 'Relevé en cours...';
            this._startActiveSyncTracker();
            return;
        }

        let targetEnd = null;
        if (nextIso) {
            const parsed = new Date(nextIso).getTime();
            if (!isNaN(parsed)) targetEnd = parsed;
        } else if (remSecFromStatus !== null && remSecFromStatus !== undefined) {
            targetEnd = Date.now() + remSecFromStatus * 1000;
        }

        if (!targetEnd) {
            countdownTimeEl.textContent = window.i18n ? window.i18n.t('autopilot_sync_on_import') : 'À l\'import';
            return;
        }

        this._targetNextExecEnd = targetEnd;

        const formatRem = (seconds:number) => {
            if (seconds <= 0) return window.i18n ? window.i18n.t('autopilot_sync_running') : 'Relevé en cours...';
            return countdownLabel(seconds);
        };

        const updateTick = () => {
            const timeEl = document.getElementById('apHeroCountdownTime');
            if (!timeEl) {
                if (this._nextExecTimer) {
                    clearInterval(this._nextExecTimer);
                    this._nextExecTimer = null;
                }
                return;
            }
            const diffMs = targetEnd - Date.now();
            const remSec = Math.max(0, Math.floor(diffMs / 1000));
            timeEl.textContent = formatRem(remSec);
            if (targetEnd) {
                timeEl.title = window.i18n ? window.i18n.t('autopilot_sync_next_scheduled').replace('{datetime}', new Date(targetEnd).toLocaleString()) : `Prochain relevé prévu le ${new Date(targetEnd).toLocaleString()}`;
            }

            if (remSec <= 0) {
                if (this._nextExecTimer) {
                    clearInterval(this._nextExecTimer);
                    this._nextExecTimer = null;
                }
                timeEl.textContent = window.i18n ? window.i18n.t('autopilot_sync_running') : 'Relevé en cours...';
                // Déclencher proactivement la synchronisation planifiée et démarrer le tracker réactif
                API.post('/api/bank-sync/trigger-auto-sync', { force: false, trigger_source: 'scheduled' }).catch(() => {});
                this._startActiveSyncTracker();
            }
        };

        updateTick();
        this._nextExecTimer = window.setInterval(updateTick, 1000);
    },

    renderStatus(status:Status) {
        const isEnabled = !!status.is_enabled;

        const masterSwitch = document.querySelector<HTMLInputElement>('#apMasterSwitch');
        if (masterSwitch) {
            masterSwitch.checked = isEnabled;
        }

        const heroSwitch = document.getElementById('apHeroMasterSwitch');
        const heroStateText = document.getElementById('apHeroSwitchStateText');
        if (heroSwitch) {
            heroSwitch.classList.toggle('is-active', isEnabled);
            heroSwitch.classList.toggle('is-inactive', !isEnabled);
            heroSwitch.classList.remove('preset-balanced', 'preset-full', 'preset-custom');
            if (isEnabled) {
                const preset = status.preset || 'balanced';
                heroSwitch.classList.add(`preset-${preset}`);
            }
        }
        if (heroStateText) {
            if (!isEnabled) {
                heroStateText.textContent = window.i18n ? (window.i18n.t('autopilot_state_standby') || 'En veille') : 'En veille';
            } else {
                let activeCount = 0;
                if (status.managed_subtoggles && typeof status.managed_subtoggles === 'object') {
                    activeCount = Object.values(status.managed_subtoggles).filter(Boolean).length;
                } else if (Array.isArray(status.subtoggles)) {
                    activeCount = status.subtoggles.filter(s => s && s.enabled).length;
                } else if (status.subtoggles && typeof status.subtoggles === 'object') {
                    activeCount = Object.values(status.subtoggles).filter(Boolean).length;
                }
                const totalBriques = automationCount;
                if (activeCount === 0) {
                    activeCount = status.preset === 'full' ? totalBriques : (status.preset === 'balanced' ? 7 : 0);
                }

                let fullStateText = '';
                let shortStateText = '';
                if (status.preset === 'full') {
                    fullStateText = window.i18n ? (window.i18n.tp ? window.i18n.tp('autopilot_state_full', { count: totalBriques, total: totalBriques }) : window.i18n.t('autopilot_state_full')) || `Autonomie Totale (${totalBriques}/${totalBriques})` : `Autonomie Totale (${totalBriques}/${totalBriques})`;
                    shortStateText = window.i18n ? (window.i18n.tp ? window.i18n.tp('autopilot_state_full_short', { count: totalBriques, total: totalBriques }) : window.i18n.t('autopilot_state_full_short')) || `Totale (${totalBriques}/${totalBriques})` : `Totale (${totalBriques}/${totalBriques})`;
                } else if (status.preset === 'balanced') {
                    fullStateText = window.i18n ? (window.i18n.tp('autopilot_state_balanced', { count: activeCount, total: totalBriques }) || `Mode Équilibré (${activeCount}/${totalBriques})`) : `Mode Équilibré (${activeCount}/${totalBriques})`;
                    shortStateText = window.i18n ? (window.i18n.tp('autopilot_state_balanced_short', { count: activeCount, total: totalBriques }) || `Équilibré (${activeCount}/${totalBriques})`) : `Équilibré (${activeCount}/${totalBriques})`;
                } else {
                    fullStateText = window.i18n ? (window.i18n.tp('autopilot_state_custom', { count: activeCount, total: totalBriques }) || `Personnalisé (${activeCount}/${totalBriques})`) : `Personnalisé (${activeCount}/${totalBriques})`;
                    shortStateText = window.i18n ? (window.i18n.tp('autopilot_state_custom_short', { count: activeCount, total: totalBriques }) || `Perso (${activeCount}/${totalBriques})`) : `Perso (${activeCount}/${totalBriques})`;
                }
                heroStateText.innerHTML = `<span class="ap-state-full">${fullStateText}</span><span class="ap-state-short">${shortStateText}</span>`;
            }
        }

        // Point 2 : Griser / Dégriser la page en mode désactivé
        const cockpit = document.getElementById('apCockpitLayout');
        if (cockpit) {
            cockpit.classList.toggle('is-ap-inactive', !isEnabled);
            cockpit.classList.toggle('is-ap-active', isEnabled);
        }

        const badge = document.getElementById('apStatusBadge');
        if (badge) {
            badge.style.cursor = 'pointer';
            if (isEnabled) {
                badge.textContent = window.i18n ? (window.i18n.t('autopilot_status_active') || 'ACTIF') : 'ACTIF';
                badge.style.background = 'rgba(16,185,129,0.15)';
                badge.style.color = '#10b981';
                badge.style.border = '1px solid #10b981';
                badge.title = window.i18n ? window.i18n.t('autopilot_status_active_tooltip') : 'Auto-Pilote actif — Cliquez pour revoir le résumé de mission';
            } else {
                badge.textContent = window.i18n ? (window.i18n.t('autopilot_status_inactive') || 'INACTIF') : 'INACTIF';
                badge.style.background = 'rgba(107,114,128,0.15)';
                badge.style.color = '#9ca3af';
                badge.style.border = '1px solid #6b7280';
                badge.title = window.i18n ? window.i18n.t('autopilot_status_badge_tooltip') : 'Auto-Pilote en veille — Cliquez pour afficher le briefing';
            }
        }

        const syncBanner = document.getElementById('apSyncingBanner');
        if (syncBanner) {
            syncBanner.style.display = status.is_syncing ? 'flex' : 'none';
        }

        // Format du dernier relevé / cycle
        const lastExecEl = document.getElementById('apLastExecTime');
        if (lastExecEl) {
            const lastIso = status.last_bank_sync_at || status.last_execution_at || status.last_execution || status.last_run_at;
            if (lastIso) {
                try {
                    const dt = new Date(lastIso);
                    const now = new Date();
                    const isToday = dt.toDateString() === now.toDateString();
                    const yesterday = new Date(now);
                    yesterday.setDate(yesterday.getDate() - 1);
                    const isYesterday = dt.toDateString() === yesterday.toDateString();

                    const timeStr = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    if (isToday) {
                        lastExecEl.textContent = window.i18n ? window.i18n.t('autopilot_kpi_today_at').replace('{time}', timeStr) : `Aujourd'hui à ${timeStr}`;
                    } else if (isYesterday) {
                        lastExecEl.textContent = window.i18n ? window.i18n.t('autopilot_kpi_yesterday_at').replace('{time}', timeStr) : `Hier à ${timeStr}`;
                    } else {
                        const dateStr = dt.toLocaleDateString([], { day: '2-digit', month: '2-digit' });
                        lastExecEl.textContent = window.i18n ? window.i18n.t('autopilot_kpi_date_at').replace('{date}', dateStr).replace('{time}', timeStr) : `${dateStr} à ${timeStr}`;
                    }
                    lastExecEl.title = dt.toLocaleString();
                } catch (e) {
                    lastExecEl.textContent = window.i18n ? window.i18n.t('autopilot_kpi_recently') : 'Récemment';
                }
            } else {
                lastExecEl.textContent = window.i18n ? window.i18n.t('autopilot_kpi_no_sync') : 'Aucun relevé';
            }
        }

        // Lancement du compte à rebours dynamique live
        this.startNextExecCountdown(status);

        if (window.BankSyncView && typeof window.BankSyncView.renderVaultStatusBar === 'function') {
            window.BankSyncView.renderVaultStatusBar();
        }

        this.renderSubtogglesInDrawer();
        this.updateSummaryPills();
    },

    async loadKPIs() {
        try {
            const kpis = await API.get<PilotMetrics>('/api/autopilot/kpis');
            this._kpis = kpis;
            this.renderKPIs(kpis);
        } catch (e) {
            console.warn('[AutopilotView] Erreur chargement KPIs:', e);
        }
    },

    renderKPIs(kpis:PilotMetrics) {
        window.app.mountedScreen?.updateCounters?.(kpis);
        this.updateSummaryPills();
    },

    async applyThresholdToExisting(val:number) {
        try {
            const res = await API.put<{applied_count:number}>('/api/autopilot/threshold', {
                threshold: val,
                apply_to_existing: true
            });
            const applied = res.applied_count || 0;
            showToast(window.i18n ? window.i18n.t('autopilot_toast_threshold_applied').replace('{val}', String(val)).replace('{applied}', String(applied)) : `Seuil fixé à ${val}%. ${applied} écriture(s) mise(s) à jour.`, 'success');
            await this.refresh();
            if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                window.app.updateAutopilotBadge();
            }
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
            window.dispatchEvent(new CustomEvent('transactions_updated'));
        } catch (e) {
            showToast(window.i18n ? window.i18n.t('autopilot_toast_threshold_apply_error') : 'Erreur application seuil aux écritures', 'error');

        }
    },

    async saveThreshold(val:number|string) {
        try {
            const num = parseFloat(String(val));
            await API.put<{applied_count:number}>('/api/autopilot/threshold', { threshold: num });
            showToast(window.i18n ? window.i18n.t('autopilot_toast_threshold_saved').replace('{num}', String(num)) : `Seuil de tolérance fixé à ${num}%`, 'success');
            await this.loadStatus();
        } catch (e) {
            showToast(window.i18n ? window.i18n.t('autopilot_toast_threshold_error') : 'Erreur mise à jour seuil', 'error');
        }
    },

    openSettingsDrawer() {
        window.app.mountedScreen?.openSettings?.();
    },

    renderSubtogglesInDrawer() {
        window.app.mountedScreen?.updateAutomations?.(this._status);
    },

    async toggleSubtoggle(key:string, enabled:boolean) {
        try {
            const res = await API.post<Status>('/api/autopilot/subtoggle', { key, enabled });
            this._status = res;
            this.renderSubtogglesInDrawer();
            this.updateSummaryPills();
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
        } catch (e) {
            console.error('[AutopilotView] Erreur mise à jour subtoggle:', e);
            showToast(window.i18n ? window.i18n.t('autopilot_toast_subtoggle_error') : 'Erreur lors de la mise à jour de l\'automatisme', 'error');
            this.renderSubtogglesInDrawer();
        }
    },

    async applyPreset(presetName:string) {
        try {
            const res = await API.post<Status>('/api/autopilot/preset', { preset: presetName });
            this._status = res;
            this.renderSubtogglesInDrawer();
            this.updateSummaryPills();
            const label = presetName === 'full'
                ? (window.i18n ? window.i18n.t('autopilot_preset_full') : 'Autonomie Totale (15)')
                : (window.i18n ? window.i18n.t('autopilot_preset_balanced') : 'Mode Équilibré (8)');
            showToast(
                window.i18n ? window.i18n.t('autopilot_toast_preset_applied').replace('{preset}', label) : `Profil d'autonomie '${label}' activé`,
                'success'
            );
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
        } catch (e) {
            console.error('[AutopilotView] Erreur application profil:', e);
            showToast('Erreur lors de l\'application du profil d\'autonomie', 'error');
        }
    },

    onHeroSwitchClick(event?:Pick<Event,"preventDefault">) {
        if (event) event.preventDefault();
        const checkbox = document.querySelector<HTMLInputElement>('#apMasterSwitch');
        const nextState = !this._status?.is_enabled;
        if (checkbox) checkbox.checked = nextState;
        this.toggleMasterSwitch(nextState);
    },

    showEngagementHud() {
        window.app.mountedScreen?.showMission?.(this._status);
        // Trigger pulse on left performance panel
        const kpiPanel = document.querySelector<HTMLElement>('.ap-kpi-panel');
        if (kpiPanel) {
            kpiPanel.classList.remove('ap-panel-engaged');
            void kpiPanel.offsetWidth; // force DOM reflow
            kpiPanel.classList.add('ap-panel-engaged');
        }

    },

    async toggleMasterSwitch(enabled:boolean) {
        try {
            const status = await API.post<Status>('/api/autopilot/toggle', { enabled });
            this._status = status;
            this.renderStatus(status);
            if (enabled) {
                this.showEngagementHud();
            } else {
                showToast(window.i18n ? window.i18n.t('autopilot_toast_manual_mode') : 'Mode Manuel repris — Auto-Pilote en veille', 'info');
            }
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
        } catch (e) {
            showToast(window.i18n ? window.i18n.t('autopilot_toast_toggle_error') : 'Erreur lors du basculement Auto-Pilote', 'error');
            await this.loadStatus();
        }
    },

});
