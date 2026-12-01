import {controllerMethods} from '../controllerMethods';
import type {AutomationStatus} from '../autopilot/AutomationSettings';
import type {AuditDecision} from '../autopilot/DecisionDetails';

interface WidgetStatus extends AutomationStatus {
    unseen_decisions_count?: number;
    unseen_review_count?: number;
    review_queue_count?: number;
    last_execution_at?: string | null;
    last_run_at?: string | null;
    next_execution_at?: string | null;
    next_execution_countdown_seconds?: number | null;
    vault_unlocked?: boolean;
}
interface WidgetDecision extends AuditDecision {
    created_at?: string;
    details?: AuditDecision['details'] & {decision_reason?: string};
}
function countdownParts(seconds: number) {
    return {hrs: Math.floor(seconds / 3600), mins: Math.floor((seconds % 3600) / 60)};
}

export const cockpitAutopilot = controllerMethods<{_refreshCockpitAutopilotTile(): void}>()({
    _apStatus: null as WidgetStatus | null,
    _apDecisions: [] as WidgetDecision[],
    _apPopoverTimer: undefined as number | undefined,
    _apCountdownInterval: undefined as number | undefined,
    _apTargetCountdownEnd: null as number | null,
    _apSyncTriggered: false,
    _popoverOpenedAt: 0,
    async _renderAutopilotWidget() {
        const btn = document.getElementById('ovAutopilotBtn');
        const label = document.getElementById('ovAutopilotLabel');
        const badge = document.getElementById('ovAutopilotBadge');
        const timerChip = document.getElementById('ovAutopilotTimerChip');
        const popover = document.getElementById('ovAutopilotPopover');
        if (!btn || !popover) return;

        try {
            const [status, decisionsRes] = await Promise.all([
                API.get<WidgetStatus>('/api/autopilot/status', { silent: true }).catch(() => null),
                API.get<{items: WidgetDecision[]}>('/api/autopilot/decisions?limit=15&deduplicate_entities=true', { silent: true }).catch(() => ({ items: [] }))
            ]);

            this._apStatus = status || this._apStatus || {
                is_enabled: false,
                threshold: 85.0,
                unseen_decisions_count: 0,
                last_execution_at: null,
                next_execution_at: null,
                next_execution_countdown_seconds: null
            };
            this._apDecisions = (decisionsRes && Array.isArray(decisionsRes.items)) ? decisionsRes.items : [];
            this._refreshCockpitAutopilotTile();

            const isEnabled = !!this._apStatus.is_enabled;
            const threshold = Math.round(this._apStatus.threshold || 85);
            // Mode silencieux strict : le badge n'apparaît que si des opérations requièrent une vérification manuelle
            const pendingReviewCount = (this._apStatus.unseen_review_count ?? this._apStatus.review_queue_count ?? 0);

            // Set countdown target
            if (this._apStatus.next_execution_countdown_seconds !== null && this._apStatus.next_execution_countdown_seconds !== undefined) {
                this._apTargetCountdownEnd = Date.now() + (this._apStatus.next_execution_countdown_seconds * 1000);
            } else {
                this._apTargetCountdownEnd = null;
            }

            // Update Button State
            if (isEnabled) {
                btn.classList.add('is-active');
                btn.classList.remove('is-inactive');
                btn.setAttribute('title', window.i18n.t('overview_autopilot_btn_active') || 'Auto-Pilote (Actif)');
            } else {
                btn.classList.add('is-inactive');
                btn.classList.remove('is-active');
                btn.setAttribute('title', window.i18n.t('overview_autopilot_btn_inactive') || 'Auto-Pilote (En veille)');
            }

            if (label) {
                label.textContent = window.i18n.t('overview_autopilot_btn') || 'Auto-Pilote';
            }

            if (badge) {
                if (pendingReviewCount > 0) {
                    badge.textContent = pendingReviewCount > 99 ? '99+' : String(pendingReviewCount);
                    badge.style.display = 'inline-block';
                    badge.setAttribute('title', `${pendingReviewCount} ${window.i18n ? window.i18n.t('autopilot_to_review_count') || 'opération(s) à vérifier' : 'opération(s) à vérifier'}`);
                } else {
                    badge.style.display = 'none';
                    badge.removeAttribute('title');
                }
            }

            // Format Last Execution and Next Execution
            const lastExecIso = this._apStatus.last_execution_at || this._apStatus.last_run_at;
            let lastExecDisplay = `<span style="color:var(--text-muted); font-size:11px;">${window.i18n.t('overview_autopilot_no_past_exec') || 'Aucune action'}</span>`;
            let lastExecFull = '';
            if (lastExecIso) {
                try {
                    const dt = new Date(lastExecIso);
                    lastExecDisplay = `${this._formatRelativeTime(lastExecIso)} <span style="opacity:0.75; font-size:10px;">(${dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})</span>`;
                    lastExecFull = dt.toLocaleString();
                } catch (e) {}
            }

            let nextExecHtml = '';
            if (!isEnabled) {
                nextExecHtml = `<span style="color:var(--text-muted); font-size:11px;">⏸️ ${window.i18n.t('overview_autopilot_btn_inactive') || 'En veille'}</span>`;
            } else if (this._apStatus.next_execution_countdown_seconds !== null && this._apStatus.next_execution_countdown_seconds !== undefined && this._apStatus.bank_auto_sync_enabled) {
                const countdownStr = this._formatCountdown(this._apStatus.next_execution_countdown_seconds);
                const vaultWarning = !this._apStatus.vault_unlocked ? `<span style="font-size:9.5px; color:#f59e0b; display:block; margin-top:2px;" title="${window.i18n.t('overview_autopilot_next_exec_vault_locked') || 'En attente de déverrouillage'}">⚠️ Coffre verrouillé</span>` : '';
                nextExecHtml = `<span id="ovApNextCountdownBadge" class="ov-ap-countdown-badge">⏳ ${countdownStr}</span>${vaultWarning}`;
            } else {
                nextExecHtml = `<span style="color:var(--text-muted); font-size:11px;">⚡ ${window.i18n.t('overview_autopilot_next_exec_ondemand') || 'Au prochain import / relevé'}</span>`;
            }

            // Build Decisions Feed HTML
            let decisionsHtml = '';
            if (this._apDecisions.length > 0) {
                decisionsHtml = this._apDecisions.map(d => {
                    let badgeClass = 'badge-blue';
                    let typeLabel = window.i18n.t('autopilot_action_committed') || 'Saisie directe';
                    let tooltipText = '';
                    let icon = '✨';

                    if (d.decision_type === 'reconciliation' || d.decision_type === 'reconcile') {
                        if (d.action === 'LINKED_COMING' || d.action === 'LINKED_COMING_PENDING_REVIEW') {
                            badgeClass = 'badge-amber';
                            typeLabel = window.i18n.t('autopilot_action_linked_coming') || 'Opération à venir liée';
                            tooltipText = window.i18n.t('autopilot_action_linked_coming_desc') || 'L\'opération prévisionnelle a été rattachée à l\'annonce bancaire à venir.';
                            icon = '⏳';
                        } else if (d.action === 'AUTO_RECONCILED_DEVIANT') {
                            badgeClass = 'badge-emerald';
                            typeLabel = window.i18n.t('autopilot_action_deviant_confirmed') || 'Rapprochement ajusté';
                            tooltipText = window.i18n.t('autopilot_action_deviant_confirmed_desc') || 'Le débit effectif a été pointé et le montant ajusté.';
                            icon = '⚡';
                        } else {
                            badgeClass = 'badge-emerald';
                            typeLabel = window.i18n.t('autopilot_action_reconciled_confirmed') || 'Rapprochement confirmé';
                            tooltipText = window.i18n.t('autopilot_action_reconciled_confirmed_desc') || 'Le débit effectif a été pointé et rapproché.';
                            icon = '⚡';
                        }
                    } else if (d.action === 'AUTO_SKIPPED_UNRECONCILED' || d.decision_type === 'recurrence_skip') {
                        badgeClass = 'badge-slate';
                        typeLabel = window.i18n.t('autopilot_action_recurrence_skipped') || 'Échéance ignorée';
                        tooltipText = window.i18n.t('autopilot_action_recurrence_skipped_desc') || 'Échéance récurrente non débitée après 30 jours : ignorée pour préserver l\'exactitude du solde.';
                        icon = '⊝';
                    } else if (d.action === 'AUTO_CLOSED_SKIPPED' || d.decision_type === 'recurrence_close') {
                        badgeClass = 'badge-slate';
                        typeLabel = window.i18n.t('autopilot_action_recurrence_closed') || 'Abonnement clôturé';
                        tooltipText = window.i18n.t('autopilot_action_recurrence_closed_desc') || 'Modèle de récurrence clôturé automatiquement après 3 échéances consécutives non prélevées.';
                        icon = '🔒';
                    } else if (d.decision_type === 'recurrence_promotion' && d.details && d.details.decision_reason === 'first_month_fixed') {
                        badgeClass = 'badge-purple';
                        typeLabel = window.i18n.t('autopilot_action_first_month_recurrence') || 'Récurrence (1er mois)';
                        tooltipText = window.i18n.t('autopilot_action_first_month_recurrence_desc') || '';
                        icon = '🔄';
                    } else if (d.decision_type === 'recurrence' || d.decision_type === 'recurrence_promoted' || d.decision_type === 'recurrence_promotion') {
                        badgeClass = 'badge-purple';
                        typeLabel = window.i18n.t('autopilot_action_promoted') || 'Récurrence';
                        icon = '🔄';
                    } else if (d.decision_type === 'recurrence_hike') {
                        badgeClass = 'badge-purple';
                        typeLabel = window.i18n.t('autopilot_action_hike') || 'Hausse propagée';
                        icon = '🔄';
                    } else if (d.decision_type === 'budget_recurrence_sync') {
                        badgeClass = 'badge-amber';
                        typeLabel = window.i18n.t('autopilot_action_budget_synced') || 'Budget synchronisé';
                        tooltipText = window.i18n.t('autopilot_action_budget_synced_desc') || 'Enveloppe budgétaire automatiquement mise à jour suite à l\'ajustement ou la promotion d\'une récurrence.';
                        icon = '🎯';
                    } else if (d.decision_type === 'budget_enrichment_suggestion') {
                        badgeClass = 'badge-amber';
                        typeLabel = window.i18n.t('autopilot_action_budget_enriched') || 'Catégorie rattachée';
                        tooltipText = window.i18n.t('autopilot_action_budget_enriched_desc') || 'Nouvelle catégorie de dépense récurrente intégrée automatiquement à une enveloppe budgétaire existante.';
                        icon = '🎯';
                    } else if (d.decision_type === 'budget' || d.decision_type === 'budget_adjustment' || d.decision_type === 'budget_suggestion') {
                        badgeClass = 'badge-amber';
                        typeLabel = window.i18n.t('autopilot_action_budget_recalibrated') || 'Budget';
                        icon = '🎯';
                    } else if (d.decision_type === 'transfer_link') {
                        badgeClass = 'badge-blue';
                        typeLabel = window.i18n.t('autopilot_action_transfer_linked') || 'Virement lié';
                        tooltipText = window.i18n.t('autopilot_action_transfer_linked_desc') || 'Virement interne détecté et automatiquement rapproché entre vos comptes.';
                        icon = '🔄';
                    } else if (d.action === 'AUTO_COMMIT_COMING') {
                        badgeClass = 'badge-blue';
                        typeLabel = window.i18n.t('autopilot_action_coming_detected') || 'Débit à venir';
                        tooltipText = window.i18n.t('autopilot_action_coming_detected_desc') || 'Opération bancaire à venir annoncée par la banque.';
                        icon = '⏳';
                    }

                    const isSkipped = d.action === 'AUTO_SKIPPED_UNRECONCILED' || d.decision_type === 'recurrence_skip';
                    const isClosed = d.action === 'AUTO_CLOSED_SKIPPED' || d.decision_type === 'recurrence_close';
                    let formattedAmount = '';
                    let amountClass = 'text-main';

                    if (isSkipped || isClosed) {
                        formattedAmount = `<span style="text-decoration: line-through; opacity: 0.65;">-${formatCurrency(Math.abs(d.amount))}</span>`;
                        amountClass = 'text-muted';
                    } else if (d.decision_type === 'budget_recurrence_sync' && d.details && d.details.old_amount !== undefined && d.details.new_amount !== undefined) {
                        formattedAmount = `<span style="font-size: 11px; opacity: 0.7;">${formatCurrency(d.details.old_amount)} ➔</span> ${formatCurrency(d.details.new_amount)}`;
                        amountClass = 'text-main';
                    } else if (d.amount !== null && d.amount !== undefined) {
                        formattedAmount = `${d.amount > 0 ? '+' : ''}${formatCurrency(d.amount)}`;
                        amountClass = (d.amount > 0 && d.decision_type !== 'transfer_link') ? 'text-green' : 'text-main';
                    }
                    const timeStr = d.created_at ? this._formatRelativeTime(d.created_at) : '';

                    return `
                        <div class="ov-ap-decision-card">
                            <div class="ov-ap-decision-left">
                                <div class="ov-ap-decision-badge ${badgeClass}" title="${escapeHtml(tooltipText)}">
                                    <span>${icon}</span> <span>${typeLabel}</span>
                                </div>
                                <span class="ov-ap-decision-label" title="${escapeHtml(d.label || '')}">${escapeHtml(d.label || 'Opération')}</span>
                                ${d.category ? `<span class="ov-ap-decision-cat">${escapeHtml(d.category)}</span>` : ''}
                            </div>
                            <div class="ov-ap-decision-right">
                                <span class="ov-ap-decision-amount ${amountClass} privacy-blur">${formattedAmount}</span>
                                <span class="ov-ap-decision-time">${timeStr}</span>
                            </div>
                        </div>
                    `;
                }).join('');
            } else {
                decisionsHtml = `
                    <div class="ov-ap-empty-state">
                        <div class="ov-ap-empty-icon">${isEnabled ? '🛡️' : '💤'}</div>
                        <div class="ov-ap-empty-text">
                            ${isEnabled
                                ? (window.i18n.t('overview_autopilot_no_actions_active') || 'Surveillance active : toutes vos opérations sont synchronisées.')
                                : (window.i18n.t('overview_autopilot_no_actions_inactive') || 'Auto-Pilote en veille. Activez-le pour automatiser les rapprochements et saisies.')}
                        </div>
                    </div>
                `;
            }

            popover.innerHTML = `
                <div class="ov-ap-popover-header">
                    <div class="ov-ap-popover-title-row">
                        <div class="ov-ap-popover-title">
                            <svg class="ov-autopilot-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--accent);">
                                <circle cx="12" cy="12" r="9.5"></circle>
                                <circle cx="12" cy="12" r="3"></circle>
                                <line x1="12" y1="15" x2="12" y2="21.5"></line>
                                <line x1="2.5" y1="12" x2="9" y2="12"></line>
                                <line x1="15" y1="12" x2="21.5" y2="12"></line>
                            </svg>
                            <span>${window.i18n.t('overview_autopilot_popover_title') || 'Mode Auto-Pilote'}</span>
                        </div>
                        <div class="ov-ap-toggle-switch-wrapper">
                            <span class="ov-ap-status-pill ${isEnabled ? 'is-active' : 'is-inactive'}">
                                ${isEnabled ? (window.i18n.t('autopilot_status_active') || '🟢 Actif') : (window.i18n.t('autopilot_status_inactive') || '⚪ En veille')}
                            </span>
                            <label class="ov-ap-switch" title="${isEnabled ? 'Désactiver' : 'Activer'}">
                                <input type="checkbox" id="ovApQuickToggle" ${isEnabled ? 'checked' : ''} onchange="window.OverviewView.toggleAutopilotState(event)">
                                <span class="ov-ap-slider"></span>
                            </label>
                            <button type="button" class="ov-ap-close-btn" onclick="window.OverviewView.closeAutopilotPopover()" title="${window.i18n ? window.i18n.t('close') : 'Fermer'}">✕</button>
                        </div>
                    </div>

                    <!-- Execution Timings (Last & Next) -->
                    <div class="ov-ap-timing-grid">
                        <div class="ov-ap-timing-card">
                            <div class="ov-ap-timing-label">
                                <span>⏱️</span>
                                <span>${window.i18n.t('overview_autopilot_last_exec') || 'Dernière action'}</span>
                            </div>
                            <div class="ov-ap-timing-value" title="${escapeHtml(lastExecFull)}">
                                ${lastExecDisplay}
                            </div>
                        </div>
                        <div class="ov-ap-timing-card">
                            <div class="ov-ap-timing-label">
                                <span>⏳</span>
                                <span>${window.i18n.t('overview_autopilot_next_exec') || 'Prochaine synchro'}</span>
                            </div>
                            <div class="ov-ap-timing-value" id="ovApNextTimingValue">
                                ${nextExecHtml}
                            </div>
                        </div>
                    </div>

                    <div class="ov-ap-popover-sub" style="margin-top: 8px;">
                        <span>🎯 ${window.i18n.t('overview_autopilot_tolerance') || 'Tolérance'} : <strong>${threshold}%</strong></span>
                    </div>
                </div>

                <div class="ov-ap-popover-body">
                    <div class="ov-ap-section-title">
                        <span>⚡ ${window.i18n.t('overview_autopilot_recent_actions') || 'Dernières actions'}</span>
                        ${this._apDecisions.length > 0 ? `<span class="ov-ap-actions-count">${this._apDecisions.length}</span>` : ''}
                    </div>
                    ${decisionsHtml}
                </div>

                <div class="ov-ap-popover-footer">
                    <button type="button" class="ov-ap-footer-btn" onclick="window.OverviewView.closeAutopilotPopover(); window.app.loadView('autopilot');">
                        <span>⚙️ ${window.i18n.t('overview_autopilot_open_center') || 'Accéder au Centre de Contrôle'}</span>
                        <span class="ov-ap-footer-arrow">➔</span>
                    </button>
                </div>
            `;
            window.i18n.translateDOM(popover);

            // Start live countdown ticker
            this._startCountdownLoop();
        } catch (e) {
            console.error('[OverviewView] Échec du rendu du panneau Auto-Pilote :', e);
        }
    },

    _startCountdownLoop() {
        if (this._apCountdownInterval) {
            clearInterval(this._apCountdownInterval);
            this._apCountdownInterval = undefined;
        }

        const setTimerChip = (text: string) => {
            const timerChip = document.getElementById('ovAutopilotTimerChip');
            if (!timerChip) return;
            timerChip.textContent = text;
            timerChip.style.display = 'inline-flex';
            // Sur téléphone, cette pastille prend la place du libellé
            document.getElementById('ovAutopilotBtn')?.classList.add('has-chip');
        };

        const updateTick = () => {
            const popoverBadge = document.getElementById('ovApNextCountdownBadge');

            if (!this._apStatus) return;
            const isEnabled = !!this._apStatus.is_enabled;

            if (!isEnabled) {
                setTimerChip('⏸️ ' + (window.i18n.t('overview_autopilot_timer_chip_paused') || 'En veille'));
                return;
            }

            if (this._apTargetCountdownEnd) {
                const now = Date.now();
                const diffMs = this._apTargetCountdownEnd - now;
                const remSec = Math.max(0, Math.floor(diffMs / 1000));

                const formatted = this._formatCountdown(remSec);
                const formattedShort = this._formatCountdownShort(remSec);

                if (popoverBadge) {
                    popoverBadge.textContent = '⏳ ' + formatted;
                }
                setTimerChip('⏳ ' + formattedShort);

                if (remSec === 0 && !this._apSyncTriggered) {
                    this._apSyncTriggered = true;
                    if (window.app && typeof window.app._accelerateSyncWatcher === 'function') {
                        window.app._accelerateSyncWatcher();
                    }
                    setTimeout(() => {
                        this._apSyncTriggered = false;
                        this._renderAutopilotWidget().catch(() => {});
                    }, 3500);
                }
            } else {
                setTimerChip('⚡ ' + (window.i18n.t('overview_autopilot_timer_chip_ondemand') || 'Au prochain import'));
            }
        };

        updateTick();
        this._apCountdownInterval = window.setInterval(updateTick, 1000);
    },

    _formatCountdown(seconds: number) {
        if (seconds <= 0) return window.i18n.t('overview_autopilot_next_exec_imminent') || 'Imminente...';
        const {hrs, mins} = countdownParts(seconds);
        const secs = Math.floor(seconds % 60);
        if (hrs > 0) {
            return `${hrs}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`;
        }
        return `${mins}m ${secs.toString().padStart(2, '0')}s`;
    },

    _formatCountdownShort(seconds: number) {
        if (seconds <= 0) return 'Imminent';
        const {hrs, mins} = countdownParts(seconds);
        if (hrs > 0) return `${hrs}h ${mins}m`;
        return `${mins}m`;
    },

    _formatRelativeTime(isoString: string) {
        if (!isoString) return '';
        try {
            const date = new Date(isoString);
            if (isNaN(date.getTime())) return '';
            const now = new Date();
            const diffMs = now.getTime() - date.getTime();
            const diffSec = Math.floor(diffMs / 1000);
            const diffMin = Math.floor(diffSec / 60);
            const diffHrs = Math.floor(diffMin / 60);
            const diffDays = Math.floor(diffHrs / 24);

            if (diffSec < 60) return "À l'instant";
            if (diffMin < 60) return `Il y a ${diffMin} min`;
            if (diffHrs < 24) return `Il y a ${diffHrs} h`;
            if (diffDays === 1) return `Hier ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
            return date.toLocaleDateString([], { day: 'numeric', month: 'short' });
        } catch (e) {
            return '';
        }
    },

    handleAutopilotBtnClick(e?: Pick<Event, 'stopPropagation' | 'preventDefault'>) {
        if (e) {
            e.stopPropagation();
            if (e.preventDefault) e.preventDefault();
        }
        const popover = document.getElementById('ovAutopilotPopover');
        if (!popover) return;

        // If popover was opened less than 400ms ago (e.g. by touch-synthesized mouseenter), keep it open
        if (popover.style.display !== 'none' && (Date.now() - (this._popoverOpenedAt || 0) < 400)) {
            return;
        }

        if (popover.style.display !== 'none') {
            this.closeAutopilotPopover();
        } else {
            this.showAutopilotPopover();
        }
    },

    showAutopilotPopover() {
        clearTimeout(this._apPopoverTimer);
        const popover = document.getElementById('ovAutopilotPopover');
        const btn = document.getElementById('ovAutopilotBtn');
        const backdrop = document.getElementById('ovAutopilotBackdrop');
        if (!popover) return;

        this._popoverOpenedAt = Date.now();
        popover.classList.add('active');
        popover.style.display = 'block';
        if (btn) btn.setAttribute('aria-expanded', 'true');
        if (backdrop && window.innerWidth <= 768) {
            backdrop.classList.add('active');
            backdrop.style.display = 'block';
        }

        const onOutsideClick = (evt: MouseEvent) => {
            const widget = document.getElementById('ovAutopilotWidget');
            if (widget && evt.target instanceof Node && !widget.contains(evt.target)) {
                this.closeAutopilotPopover();
                document.removeEventListener('click', onOutsideClick);
            }
        };
        setTimeout(() => document.addEventListener('click', onOutsideClick), 20);
    },

    keepAutopilotPopoverOpen() {
        clearTimeout(this._apPopoverTimer);
    },

    scheduleHideAutopilotPopover() {
        if (window.innerWidth <= 1024) return;
        clearTimeout(this._apPopoverTimer);
        this._apPopoverTimer = window.setTimeout(() => {
            this.closeAutopilotPopover();
        }, 280);
    },

    closeAutopilotPopover() {
        clearTimeout(this._apPopoverTimer);
        const popover = document.getElementById('ovAutopilotPopover');
        const btn = document.getElementById('ovAutopilotBtn');
        const backdrop = document.getElementById('ovAutopilotBackdrop');
        if (popover) {
            popover.classList.remove('active');
            popover.style.display = 'none';
        }
        if (btn) btn.setAttribute('aria-expanded', 'false');
        if (backdrop) {
            backdrop.classList.remove('active');
            backdrop.style.display = 'none';
        }
    },

    async toggleAutopilotState(e?: Event) {
        if (e) e.stopPropagation();
        try {
            const currentlyEnabled = !!(this._apStatus && this._apStatus.is_enabled);
            const newState = !currentlyEnabled;

            const res = await API.post<WidgetStatus>('/api/autopilot/toggle', { enabled: newState });
            if (res) {
                this._apStatus = res;
            }

            const msg = newState
                ? (window.i18n.t('overview_autopilot_toggled_on') || 'Mode Auto-Pilote activé')
                : (window.i18n.t('overview_autopilot_toggled_off') || 'Mode Auto-Pilote mis en veille');
            showToast(msg, 'success');

            window.dispatchEvent(new CustomEvent('autopilot_updated'));
            await this._renderAutopilotWidget();
        } catch (err) {
            console.error('[OverviewView] Échec du changement d’état Auto-Pilote :', err);
            showToast('Erreur lors du changement d\'état', 'error');
        }
    },

});
