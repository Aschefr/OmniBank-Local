// overview.js — Cockpit (the app's home view)
window.OverviewView = {
    ...window.OmniBankReact.cockpitFinances,
    ...window.OmniBankReact.cockpitGauges,
    ...window.OmniBankReact.cockpitTiles,
    ...window.OmniBankReact.sheetCharts,
    _selectedAccountId: '',
    _statsLookback: '6m', // 'all', '12m', '6m', '3m', '1m', '1w' — window of the spending-pace average
    _cachedMonthlyAverages: { income: 0, fixed: 0, variable: 0 },
    _stats: null,
    _accounts: [],
    _transactions: [],
    _accountsMap: {},
    ...window.OmniBankReact.cockpitAutopilot,
    _apIsPopoverOpen: false,
    _apListenerBound: false,
    _forecastSummary: null,

    mount(container) {
        if (window.ProfileStorage) {
            const savedAcc = window.ProfileStorage.get('overview_account_id');
            if (savedAcc !== null && savedAcc !== undefined) this._selectedAccountId = savedAcc;
            const savedLookback = window.ProfileStorage.get('overview_stats_lookback');
            if (savedLookback) this._statsLookback = savedLookback;
        }
        if (window.app?.config) {
            if ((this._selectedAccountId === '' || this._selectedAccountId === null || this._selectedAccountId === undefined) &&
                window.app.config.overview_account_id !== undefined &&
                (!window.ProfileStorage || window.ProfileStorage.get('overview_account_id') === null)) {
                this._selectedAccountId = window.app.config.overview_account_id;
            }
            if (window.app.config.overview_stats_lookback) this._statsLookback = window.app.config.overview_stats_lookback;
        }

        return window.OmniBankReact.mountOverview(container, { actions: this, t: key => window.i18n.t(key),
            sync: () => window.BankSyncView ? window.BankSyncView.triggerBackgroundSyncNow() : window.app.loadView('accounts') });
    },

    _initInFlight: false,
    _queuedInit: false,


    async _fetchRhythmAverages() {
        try {
            const accParam = this._selectedAccountId ? `&account_id=${this._selectedAccountId}` : '';
            const lookback = this._statsLookback || '6m';
            const data = await API.get(`/api/stats/rhythm?lookback=${lookback}${accParam}`);
            if (data) {
                this._cachedMonthlyAverages = { ...data, _serverComputed: true };
                this._renderCockpit();
            }
        } catch (e) {
            console.warn('[OverviewView] Erreur actualisation rhythm averages:', e);
        }
    },

    async _fetchForecastSummary(simAccParam = '', pending = null) {
        try {
            const fs = await (pending || API.get('/api/simulator/forecast-summary' + simAccParam));
            if (fs) {
                this._forecastSummary = fs;
                this._renderCockpitForecast();
            }
        } catch (err) {
            console.warn('[OverviewView] Erreur chargement forecast summary:', err);
        }
    },

    async _fetchForecastTracking(simAccParam = '', pending = null) {
        try {
            this._forecastTracking = await (pending || API.get('/api/simulator/forecast-tracking' + simAccParam));
        } catch (err) {
            console.warn('[OverviewView] Erreur chargement suivi de la prévision:', err);
            this._forecastTracking = null;
        }
        this._renderForecastTracking();
    },

    _trackingEuro(value) {
        return `${Math.round(Math.abs(value || 0)).toLocaleString(window.i18n?.lang === 'en' ? 'en-US' : 'fr-FR')} €`;
    },

    _trackingDate(iso, withYear = false) {
        const options = withYear ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' };
        const isEn = window.i18n?.lang === 'en';
        const text = new Date(`${iso}T12:00:00`).toLocaleDateString(isEn ? 'en-GB' : 'fr-FR', options);
        return isEn ? text : text.replace(/^1 /, '1er ');
    },

    /** Le repère de rythme, à partir de la projection affichée sur le Cockpit. */
    _trackingPace(data) {
        const pace = data.pace;
        if (!pace) return null;
        const t = window.i18n.t.bind(window.i18n);
        const money = value => this._trackingEuro(value);
        if (pace.kind === 'exercise') {
            if (pace.engageable < 0) return { level: 'warning', text: t('cockpit_track_pace_org_over').replace('{amount}', money(pace.engageable)) };
            const text = t('cockpit_track_pace_org').replace('{amount}', money(pace.engageable));
            return { level: pace.engageable < pace.expected_spending ? 'warning' : 'calm', text };
        }
        if (!this._stats || !pace.days_left) return null;
        const known = this._calculateProjection(this._stats).projectedEnd;
        if (known < 0) return { level: 'warning', text: t('cockpit_track_pace_over').replace('{amount}', money(known)) };
        if (pace.usual_per_day * pace.days_left <= known) return { level: 'calm', text: t('cockpit_track_pace_ok') };
        const text = t('cockpit_track_pace_tight')
            .replace('{usual}', Math.round(pace.usual_per_day).toLocaleString(window.i18n?.lang === 'en' ? 'en-US' : 'fr-FR'))
            .replace('{allowed}', Math.round(known / pace.days_left).toLocaleString(window.i18n?.lang === 'en' ? 'en-US' : 'fr-FR'));
        return { level: 'warning', text };
    },

    _renderForecastTracking() {
        const container = document.getElementById('ovCockpitTracking');
        if (!container) return;
        if (this._trackingChart) {
            this._trackingChart.destroy();
            this._trackingChart = null;
        }
        const data = this._forecastTracking;
        if (!data || !data.available) {
            window.app.mountedScreen?.updateTracking?.(undefined);
            return;
        }

        const t = window.i18n.t.bind(window.i18n);
        const isExercise = data.kind === 'exercise';
        const title = isExercise
            ? t('cockpit_track_title_exercise').replace('{year}', data.period_start.slice(0, 4))
            : t('cockpit_track_title_period');
        const statusText = data.is_first_day
            ? t('cockpit_track_first_day')
            : t(`cockpit_track_${data.status}`).replace('{amount}', this._trackingEuro(data.gap));
        const created = t('cockpit_track_recorded').replace('{date}', this._trackingDate(data.created_on, true));
        const notes = [created];
        if (data.recent_history) notes.push(t('cockpit_track_recent'));
        const pace = this._trackingPace(data);
        const hint = t('cockpit_track_title_hint');

        const stored = window.ProfileStorage?.get('ov_tracking_open');
        const open = (stored === null || stored === undefined || stored === '') ? window.innerWidth > 768 : stored === 'true';

        window.app.mountedScreen?.updateTracking?.({
            title, hint, status: data.is_first_day ? 'first-day' : data.status, statusText,
            open, hintOpen: !!this._trackingHintOpen, exercise: isExercise, note: notes.join(' · '), pace,
        });
        if (open) this._drawForecastTracking(data);
    },

    toggleForecastTrackingHint() {
        this._trackingHintOpen = !this._trackingHintOpen;
        this._renderForecastTracking();
    },

    toggleForecastTracking() {
        const stored = window.ProfileStorage?.get('ov_tracking_open');
        const open = (stored === null || stored === undefined || stored === '') ? window.innerWidth > 768 : stored === 'true';
        window.ProfileStorage?.set('ov_tracking_open', String(!open));
        this._renderForecastTracking();
    },

    _drawForecastTracking(data) {
        const canvas = document.getElementById('ovTrackingCanvas');
        if (!canvas || typeof Chart === 'undefined') return;
        const realByDate = Object.fromEntries(data.real.map(p => [p.date, p.balance]));
        const forecastByDate = Object.fromEntries(data.points.map(p => [p.date, p]));
        const dates = [...new Set([...data.points.map(p => p.date), ...data.real.map(p => p.date)])].sort();
        const styles = getComputedStyle(document.body);
        const accent = styles.getPropertyValue('--accent').trim() || '#6366f1';
        const muted = styles.getPropertyValue('--text-muted').trim() || '#94a3b8';
        const grid = styles.getPropertyValue('--border-color').trim() || 'rgba(148,163,184,0.2)';
        const band = 'rgba(148,163,184,0.14)';
        const forecast = day => forecastByDate[day]?.balance ?? null;
        const limit = (day, sign) => forecastByDate[day] ? forecastByDate[day].balance + sign * forecastByDate[day].tolerance : null;
        const isExercise = data.kind === 'exercise';
        const euro = value => `${Math.round(value).toLocaleString(window.i18n?.lang === 'en' ? 'en-US' : 'fr-FR')} €`;

        this._trackingChart = new Chart(canvas, {
            type: 'line',
            data: {
                labels: dates,
                datasets: [
                    { label: 'high', order: 3, data: dates.map(d => limit(d, 1)), borderWidth: 0, pointRadius: 0, backgroundColor: band, fill: '+1', spanGaps: true },
                    { label: 'low', order: 3, data: dates.map(d => limit(d, -1)), borderWidth: 0, pointRadius: 0, fill: false, spanGaps: true },
                    { label: window.i18n.t('cockpit_track_legend_forecast'), order: 2, data: dates.map(forecast), borderColor: muted, borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0, tension: 0, fill: false, spanGaps: true },
                    { label: window.i18n.t('cockpit_track_legend_real'), order: 1, data: dates.map(d => realByDate[d] ?? null), borderColor: accent, backgroundColor: accent, borderWidth: 2.5, pointRadius: dates.length <= 14 || data.real.length <= 1 ? 3 : 0, tension: 0, fill: false, spanGaps: true },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        filter: item => item.datasetIndex >= 2 && item.parsed.y !== null,
                        callbacks: {
                            title: items => this._trackingDate(items[0].label),
                            label: item => `${item.dataset.label} : ${euro(item.parsed.y)}`,
                        },
                    },
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: muted, maxTicksLimit: isExercise ? 12 : 6, maxRotation: 0, font: { size: 12 }, callback: (value, index) => this._trackingDate(dates[index]) },
                    },
                    y: {
                        grid: { color: grid },
                        border: { display: false },
                        ticks: { color: muted, maxTicksLimit: 4, font: { size: 12 }, callback: value => euro(value) },
                    },
                },
            },
        });
    },

    async loadData() {
        return this.init();
    },

    async init() {
        if (this._initInFlight) {
            this._queuedInit = true;
            return;
        }
        this._initInFlight = true;

        try {
            // 1. Résolution synchrone de la configuration serveur (déjà chargée dans window.app.config)
            const config = (window.app && window.app.config)
                ? window.app.config
                : await API.get('/api/config/').catch(() => null);

            if (window.app && config && !window.app.config) {
                window.app.config = config;
            }

            // 2. Initialisation des préférences (ProfileStorage prioritaire, repli sur config serveur)
            if (window.ProfileStorage) {
                const savedAcc = window.ProfileStorage.get('overview_account_id');
                if (savedAcc !== null && savedAcc !== undefined) this._selectedAccountId = savedAcc;
                const savedLookback = window.ProfileStorage.get('overview_stats_lookback');
                if (savedLookback) this._statsLookback = savedLookback;
            }

            if (config) {
                const hasExplicitSavedAcc = window.ProfileStorage && window.ProfileStorage.get('overview_account_id') !== null;
                if (!hasExplicitSavedAcc && config.overview_account_id !== undefined) {
                    this._selectedAccountId = config.overview_account_id;
                    if (window.ProfileStorage && this._selectedAccountId) {
                        window.ProfileStorage.set('overview_account_id', this._selectedAccountId);
                    }
                }
                if (config.overview_stats_lookback !== undefined && (!window.ProfileStorage || window.ProfileStorage.get('overview_stats_lookback') === null)) {
                    this._statsLookback = config.overview_stats_lookback;
                }
            }

            // 2b. Rendu instantané SWR (Stale-While-Revalidate) si des données de session sont déjà en mémoire
            if (this._stats && this._accounts && this._accounts.length > 0) {
                this._populateAccountSelect();
                this._renderHealthBadge(this._stats);
                this._renderCockpit();
            }

            // 3. À CE STADE, this._selectedAccountId et this._statsLookback sont résolus AVANT les requêtes
            const lookback = this._statsLookback || '6m';
            const accParam = this._selectedAccountId ? `&account_id=${this._selectedAccountId}` : '';
            const simAccParam = this._selectedAccountId ? `?account_id=${this._selectedAccountId}` : '';

            // Non attendu : le widget met à jour sa tuile lui-même dès que le statut arrive
            this._renderAutopilotWidget().catch(e => console.warn('[OverviewView] Erreur widget autopilot:', e));

            // Le point, la prévision et le suivi partent en même temps que le reste, pas après : ce sont les calculs
            // les plus longs, et le point arrivait en dernier en poussant les tuiles vers le bas
            if (window.OverviewPoint) window.OverviewPoint.load();
            const forecastSummaryReq = API.get('/api/simulator/forecast-summary' + simAccParam);
            const forecastTrackingReq = API.get('/api/simulator/forecast-tracking' + simAccParam);
            forecastSummaryReq.catch(() => {});
            forecastTrackingReq.catch(() => {});

            const [stats, accounts, transactions, pendingData, rhythmAverages] = await Promise.all([
                API.get('/api/stats/dashboard'),
                API.get('/api/stats/accounts'),
                API.get('/api/transactions/?overview_window=true&limit=2000'),
                API.get('/api/bank-sync/pending').catch(err => {
                    console.warn('[OverviewView] Erreur chargement pending sync', err);
                    return null;
                }),
                API.get(`/api/stats/rhythm?lookback=${lookback}${accParam}`).catch(err => {
                    console.warn('[OverviewView] Erreur chargement rhythm stats', err);
                    return null;
                })
            ]);
            this._pendingData = pendingData;
            if (pendingData?.matches_by_tx_id && window.BankSyncView) {
                window.BankSyncView.pendingMatches = pendingData.matches_by_tx_id;
            }
            if (pendingData?.discrepancies_by_tx_id && window.BankSyncView) {
                window.BankSyncView.pendingDiscrepancies = pendingData.discrepancies_by_tx_id;
            }

            if (rhythmAverages) {
                this._cachedMonthlyAverages = { ...rhythmAverages, _serverComputed: true };
            }

            this._stats = stats;
            this._accounts = accounts || [];
            this._transactions = transactions || [];
            this._accountsMap = {};
            this._accounts.forEach(a => { this._accountsMap[a.id] = a; });

            this._populateAccountSelect();
            this._renderHealthBadge(stats);
            this._calculateAverages();

            // ── PRIORITÉ RÉACTIVITÉ (Zéro blocage) ──────────────────────────────
            // Dessiner immédiatement les composants sous les yeux de l'utilisateur
            this._renderCockpit();

            // ── CHARGEMENT EN ARRIÈRE-PLAN (Non-bloquant) ──────────────────────
            // Prévision et suivi, déjà demandés : dessinés dès leur arrivée (le suivi a besoin des stats ci-dessus)
            this._fetchForecastSummary(simAccParam, forecastSummaryReq).catch(e => console.warn('[OverviewView] Erreur forecast summary:', e));
            this._fetchForecastTracking(simAccParam, forecastTrackingReq);
            this._checkBankConnections().catch(e => console.warn('[OverviewView] Erreur check connections:', e));
        } finally {
            this._initInFlight = false;
            if (this._queuedInit) {
                this._queuedInit = false;
                this.init();
            }
        }
    },

    async saveConfig(updates) {
        try {
            if (window.app && window.app.config) {
                Object.assign(window.app.config, updates);
            }
            await API.post('/api/config/', updates);
        } catch (e) {
            console.error('[overview] Erreur sauvegarde config', e);
        }
    },

    toggleAccountDropdown(e) {
        if (e) e.stopPropagation();
        const menu = document.getElementById('ovAccountMenu');
        const trigger = document.querySelector('.overview-acc-trigger');
        const container = document.getElementById('ovAccountSelect');
        if (!menu) return;
        const isOpen = menu.style.display !== 'none';
        if (isOpen) {
            this.closeAccountDropdown();
        } else {
            menu.style.display = 'block';
            if (trigger) trigger.setAttribute('aria-expanded', 'true');
            if (container) container.classList.add('open');

            const onOutsideClick = (evt) => {
                if (container && !container.contains(evt.target)) {
                    this.closeAccountDropdown();
                    document.removeEventListener('click', onOutsideClick);
                }
            };
            setTimeout(() => document.addEventListener('click', onOutsideClick), 10);
        }
    },

    closeAccountDropdown() {
        const menu = document.getElementById('ovAccountMenu');
        const trigger = document.querySelector('.overview-acc-trigger');
        const container = document.getElementById('ovAccountSelect');
        if (menu) menu.style.display = 'none';
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
        if (container) container.classList.remove('open');
    },

    selectAccount(accId) {
        this.closeAccountDropdown();
        this.onAccountChange(accId);
        this._populateAccountSelect();
    },

    _populateAccountSelect() {
        const container = document.getElementById('ovAccountSelect');
        const menu = document.getElementById('ovAccountMenu');
        const triggerLabel = document.getElementById('ovAccountTriggerLabel');
        const triggerIcon = document.getElementById('ovAccountTriggerIcon');
        if (!container || !menu) return;

        const groups = {
            checking: { label: window.i18n.t('acc_section_checking') || 'Comptes Courants & Cartes', icon: '💳', accounts: [] },
            savings: { label: window.i18n.t('acc_section_savings') || 'Épargne & Placements', icon: '📈', accounts: [] },
            loans: { label: window.i18n.t('acc_section_loans') || 'Crédits & Emprunts', icon: '🏷️', accounts: [] }
        };

        let selectedAccount = null;
        for (const a of this._accounts) {
            if (a.is_closed) continue;
            if (String(a.id) === String(this._selectedAccountId)) {
                selectedAccount = a;
            }
            const t = (a.type || '').toLowerCase();
            let cat = 'checking';
            if (t.includes('prêt') || t.includes('pret') || t.includes('emprunt') || t.includes('loan') || t.includes('crédit') || t.includes('credit')) {
                cat = 'loans';
            } else if (t.includes('livret') || t.includes('saving') || t.includes('epargne') || t.includes('épargne') || t.includes('pea') || t.includes('assurance') || t.includes('per') || t.includes('titres')) {
                cat = 'savings';
            }
            groups[cat].accounts.push(a);
        }

        // Update trigger display
        if (selectedAccount) {
            if (triggerIcon) {
                const dotColor = selectedAccount.color || '#6366f1';
                triggerIcon.innerHTML = `<span class="overview-acc-color-dot" style="background-color: ${dotColor}"></span>`;
            }
            if (triggerLabel) {
                triggerLabel.innerHTML = `${escapeHtml(selectedAccount.name)} (<span class="privacy-blur">${formatCurrency(selectedAccount.balance)}</span>)`;
            }
        } else {
            if (triggerIcon) triggerIcon.textContent = '🏦';
            if (triggerLabel) triggerLabel.textContent = window.i18n.t('overview_filter_all_accounts') || 'Tous les comptes';
        }

        // Build dropdown menu items
        const allLabel = window.i18n.t('overview_filter_all_accounts') || 'Tous les comptes';
        const isAllSelected = !this._selectedAccountId;

        let html = `
            <div class="overview-acc-item ${isAllSelected ? 'selected' : ''}" onclick="window.OverviewView.selectAccount('')">
                <div class="overview-acc-item-left">
                    <span class="overview-acc-item-icon">🏦</span>
                    <span class="overview-acc-item-name">${allLabel}</span>
                </div>
                <div class="overview-acc-item-right">
                    ${isAllSelected ? '<span class="overview-acc-item-check">✓</span>' : ''}
                </div>
            </div>
            <div class="overview-acc-divider"></div>
        `;

        ['checking', 'savings', 'loans'].forEach(k => {
            const grp = groups[k];
            if (grp.accounts.length === 0) return;
            html += `
                <div class="overview-acc-group">
                    <div class="overview-acc-group-header">
                        <span class="overview-acc-group-icon">${grp.icon}</span>
                        <span>${window.escapeHtml(grp.label)}</span>
                    </div>
                    <div class="overview-acc-group-items">
            `;
            for (const a of grp.accounts) {
                const isSel = String(a.id) === String(this._selectedAccountId);
                const dotColor = a.color || '#6366f1';
                html += `
                    <div class="overview-acc-item ${isSel ? 'selected' : ''}" onclick="window.OverviewView.selectAccount('${a.id}')">
                        <div class="overview-acc-item-left">
                            <span class="overview-acc-color-dot" style="background-color: ${dotColor}"></span>
                            <span class="overview-acc-item-name">${escapeHtml(a.name)}</span>
                        </div>
                        <div class="overview-acc-item-right">
                            <span class="overview-acc-item-balance privacy-blur">${formatCurrency(a.balance)}</span>
                            ${isSel ? '<span class="overview-acc-item-check">✓</span>' : ''}
                        </div>
                    </div>
                `;
            }
            html += `
                    </div>
                </div>
            `;
        });

        menu.innerHTML = html;
    },

    async onAccountChange(accId) {
        this._selectedAccountId = accId || '';
        this.saveConfig({ overview_account_id: this._selectedAccountId });
        if (window.ProfileStorage) {
            window.ProfileStorage.set('overview_account_id', this._selectedAccountId);
        }
        await this._fetchRhythmAverages();
        this._renderCockpit();
        const trackingParam = this._selectedAccountId ? '?account_id=' + this._selectedAccountId : '';
        this._fetchForecastSummary(trackingParam);
        this._fetchForecastTracking(trackingParam);
    },

    async openUserPicker() {
        if (window.app && typeof window.app._showUserPicker === 'function') {
            await window.app._showUserPicker();
            await this.init();
        }
    },

    async _checkBankConnections() {
        if (window.BankSyncView && typeof window.BankSyncView.ensureSyncButtonsVisibility === 'function') {
            await window.BankSyncView.ensureSyncButtonsVisibility();
            return;
        }
        const syncBtn = document.querySelector('.overview-bank-sync-btn');
        try {
            const conns = await API.get('/api/bank-sync/connections');
            if (syncBtn) {
                syncBtn.style.display = (conns && conns.some(c => c.is_active)) ? 'inline-flex' : 'none';
            }
        } catch (_) {
            if (syncBtn) syncBtn.style.display = 'none';
        }
    },

    // Historique court (premier relevé) : des charges régulières manquent encore, les chiffres sont trop optimistes.
    // Vide quand l'historique suffit ; le serveur ne le signale jamais en mode organisation.
    showAddModal() {
        if (window.FormView) {
            window.FormView.open();
        }
    },

    // ── Cockpit Mode: Simplified View ──────────────────────────────────────

    _cockpitT(key, fallback) {
        const val = window.i18n.t(key);
        return (val && val !== key) ? val : fallback;
    },

    _cockpitApVaultLocked() {
        const ap = this._apStatus;
        return !!(ap && ap.is_enabled && !ap.vault_unlocked && ap.bank_auto_sync_enabled !== false);
    },

    // Statut encore inconnu : rien plutôt qu'un « Veille » faux
    _cockpitApBadgeHtml(opensPopover) {
        const ap = this._apStatus;
        if (!ap) return '<span id="ovCockpitApBadge"></span>';
        const t = (key, fallback) => this._cockpitT(key, fallback);
        const enabled = !!ap.is_enabled;
        const locked = this._cockpitApVaultLocked();
        const badgeClass = enabled ? (locked ? 'badge-warning' : 'badge-active') : 'badge-inactive';
        const dotClass = enabled ? (locked ? 'warning' : 'active') : 'inactive';
        const label = enabled
            ? (locked ? t('cockpit_ap_active_vault_locked', 'Actif · 🔒 Verrouillé') : t('cockpit_ap_active', 'Actif'))
            : t('cockpit_ap_inactive', 'Veille');
        const tooltip = locked
            ? t('cockpit_ap_vault_locked_tooltip', 'Auto-Pilote actif mais coffre-fort verrouillé : les relevés bancaires automatiques sont suspendus. Cliquez pour déverrouiller.')
            : (enabled ? t('cockpit_ap_active_tooltip', 'Auto-Pilote actif : surveillance et automatisations opérationnelles.') : t('cockpit_ap_inactive_tooltip', 'Auto-Pilote en veille.'));
        let click = '';
        if (locked) {
            click = `onclick="event.stopPropagation(); if (window.BankSyncView && typeof window.BankSyncView.unlockVaultManually === 'function') window.BankSyncView.unlockVaultManually(); else window.OverviewView.showAutopilotPopover();"`;
        } else if (opensPopover) {
            click = `onclick="event.stopPropagation(); window.OverviewView.showAutopilotPopover();"`;
        }
        return `<span id="ovCockpitApBadge" data-opens-popover="${opensPopover ? '1' : ''}" class="cockpit-card-badge ${badgeClass}" title="${tooltip}" ${click}>
                            <span class="cockpit-ap-dot ${dotClass}"></span>
                            <span>${label}</span>
                        </span>`;
    },

    // Seule la tuile est réécrite : un rendu complet rejouerait l'animation des jauges
    _refreshCockpitAutopilotTile() {
        const badge = document.getElementById('ovCockpitApBadge');
        if (badge) badge.outerHTML = this._cockpitApBadgeHtml(badge.dataset.opensPopover === '1');
    },

    _getCockpitUnreconciledCount() {
        const transactions = this._transactions || [];
        const todayISO = this._getTodayISO();
        let count = 0;
        for (const tx of transactions) {
            if (tx.reconciliation_date) continue;
            if (tx.is_skipped) continue;
            if (tx.cross_profile_status === 'pending') continue;
            if (tx.date_operation > todayISO) continue;
            count++;
        }
        return count;
    },

    async showCockpitTileInfo(tileKey) {
        if (!this._cachedCockpitTileData) this._cachedCockpitTileData = {};
        let data = this._cachedCockpitTileData[tileKey];

        // Handle hero overdraft card on demand
        if (!data && tileKey === 'hero_overdraft' && this._stats?.overdraft_warning) {
            const od = this._stats.overdraft_warning;
            const isCovered = !!od.covered_by_income;
            const incAmt = od.planned_income_before_risk || od.planned_income_total || 0;
            data = {
                icon: isCovered ? '⏳' : '⚠️',
                title: isCovered ? (window.i18n.t('overview_contingent_cashflow') || 'Vigilance trésorerie') : (window.i18n.t('overview_overdraft_risk') || 'Risque Découvert'),
                value: formatCurrency(od.projected_balance),
                valueClass: isCovered ? 'text-orange' : 'text-red',
                badge: isCovered ? '✅ Couvert' : '⚠️ Découvert',
                badgeClass: isCovered ? 'badge-warning' : 'badge-danger',
                subtitle: `${formatDate(od.date)} (${od.transaction_description})`,
                rows: [
                    { label: 'Date d\'impact estimée', value: formatDate(od.date) },
                    { label: 'Opération déclenchante', value: od.transaction_description },
                    { label: 'Montant de l\'opération', value: `-${formatCurrency(od.transaction_amount)}` },
                    { label: 'Creux théorique sans recettes', value: formatCurrency(od.projected_balance), valueClass: 'text-red' },
                    ...(isCovered ? [
                        { label: 'Recettes prévues absorbant le creux', value: `+${formatCurrency(incAmt)}`, valueClass: 'text-green' },
                        { label: 'Solde minimal avec recettes', value: formatCurrency(od.projected_balance_with_income || 0), valueClass: 'text-green' }
                    ] : [])
                ],
                text: isCovered
                    ? (window.i18n.tp ? window.i18n.tp('overview_health_contingent_tooltip', { date: formatDate(od.date), amount: formatCurrency(od.projected_balance), income: formatCurrency(incAmt) }) : `Creux de trésorerie temporaire absorbé par les rentrées prévues (+${formatCurrency(incAmt)}).`)
                    : `Risque de découvert le ${formatDate(od.date)} suite au débit de cette opération si aucune rentrée n'intervient.`
            };
        }

        // Handle next_month forecast cards on demand
        if (!data && tileKey && tileKey.startsWith('next_month_')) {
            this._renderCockpitForecast();
            data = this._cachedCockpitTileData ? this._cachedCockpitTileData[tileKey] : null;
        }

        if (!data) return;
        this._openInfoSheet(data, tileKey);
    },

    _openInfoSheet(data, tileKey) {
        this._currentSheetTileKey = tileKey;
        let overlay = document.getElementById('ovCockpitInfoSheetOverlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'ovCockpitInfoSheetOverlay';
            overlay.className = 'cockpit-info-sheet-overlay';
            overlay.innerHTML = `
                <div class="cockpit-info-sheet" role="dialog" aria-modal="true">
                    <div class="cockpit-info-sheet-handle"></div>
                    <div class="cockpit-info-sheet-header">
                        <div class="cockpit-info-sheet-title-group">
                            <span class="cockpit-info-sheet-icon" id="ovSheetIcon">💡</span>
                            <span class="cockpit-info-sheet-title" id="ovSheetTitle">Titre</span>
                        </div>
                        <button class="cockpit-info-sheet-close" id="ovSheetCloseBtn" aria-label="Fermer">✕</button>
                    </div>
                    <div class="cockpit-info-sheet-value-card" id="ovSheetValueCard">
                        <div>
                            <div class="cockpit-info-sheet-value privacy-blur" id="ovSheetValue">—</div>
                            <div class="cockpit-gauge-detail privacy-blur" id="ovSheetSubtitle" style="margin-top: 4px;"></div>
                        </div>
                        <span id="ovSheetBadge" class="cockpit-card-badge"></span>
                    </div>

                    <!-- Mini-graphique temporel avec sélecteur de durée -->
                    <div class="cockpit-info-sheet-chart-section" id="ovSheetChartSection" style="display:none;">
                        <div class="cockpit-sheet-chart-header">
                            <span class="cockpit-sheet-chart-title" id="ovSheetChartTitle">📈 Tendance</span>
                            <div class="cockpit-sheet-period-segmented" id="ovSheetPeriodGroup"></div>
                        </div>
                        <div class="cockpit-sheet-chart-canvas-wrapper">
                            <canvas id="ovSheetChartCanvas"></canvas>
                        </div>
                    </div>

                    <div class="cockpit-info-sheet-rows" id="ovSheetRows"></div>
                    <div class="cockpit-info-sheet-text" id="ovSheetText"></div>
                    <div class="cockpit-info-sheet-actions">
                        <button class="cockpit-info-sheet-btn-secondary" id="ovSheetSecondaryBtn" style="display:none;"></button>
                        <button class="cockpit-info-sheet-btn" id="ovSheetActionBtn">Compris</button>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);

            // Close handlers
            const closeBtn = document.getElementById('ovSheetCloseBtn');
            const actionBtn = document.getElementById('ovSheetActionBtn');
            if (closeBtn) closeBtn.onclick = () => this.closeInfoSheet();
            if (actionBtn) actionBtn.onclick = () => this.closeInfoSheet();
            overlay.onclick = (e) => {
                if (e.target === overlay) this.closeInfoSheet();
            };
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && overlay.classList.contains('active')) {
                    this.closeInfoSheet();
                }
            });
        }

        const t = (k, fb) => (window.i18n ? window.i18n.t(k) : null) || fb;
        document.getElementById('ovSheetIcon').textContent = data.icon || 'ℹ️';
        document.getElementById('ovSheetTitle').textContent = data.title || '';
        const valEl = document.getElementById('ovSheetValue');
        valEl.textContent = data.value || '—';
        valEl.className = `cockpit-info-sheet-value privacy-blur ${data.valueClass || ''}`;

        const subEl = document.getElementById('ovSheetSubtitle');
        if (data.subtitle) {
            subEl.style.display = 'block';
            subEl.textContent = data.subtitle;
        } else {
            subEl.style.display = 'none';
        }

        const badgeEl = document.getElementById('ovSheetBadge');
        if (data.badge) {
            badgeEl.style.display = 'inline-flex';
            badgeEl.className = `cockpit-card-badge ${data.badgeClass || ''}`;
            badgeEl.textContent = data.badge;
        } else {
            badgeEl.style.display = 'none';
        }

        // Rendu du mini-graphique
        this._renderSheetChart(tileKey, 'current');

        const rowsEl = document.getElementById('ovSheetRows');
        if (data.rows && data.rows.length > 0) {
            rowsEl.style.display = 'flex';
            rowsEl.innerHTML = data.rows.map(r => `
                <div class="cockpit-info-sheet-row">
                    <span class="cockpit-info-sheet-row-label">${window.escapeHtml(r.label)}</span>
                    <span class="cockpit-info-sheet-row-value privacy-blur ${r.valueClass || ''}">${r.value}</span>
                </div>
            `).join('');
        } else {
            rowsEl.style.display = 'none';
        }

        const textEl = document.getElementById('ovSheetText');
        if (data.text) {
            textEl.style.display = 'block';
            textEl.textContent = data.text;
        } else {
            textEl.style.display = 'none';
        }

        const secBtn = document.getElementById('ovSheetSecondaryBtn');
        if (secBtn) {
            if (data.onActionClick && data.actionBtnText) {
                secBtn.style.display = 'flex';
                secBtn.textContent = `${data.actionBtnText} ➔`;
                secBtn.onclick = () => {
                    this.closeInfoSheet();
                    data.onActionClick();
                };
            } else {
                secBtn.style.display = 'none';
                secBtn.onclick = null;
            }
        }

        const actionBtn = document.getElementById('ovSheetActionBtn');
        if (actionBtn) {
            actionBtn.textContent = t('cockpit_sheet_close', 'Compris');
            actionBtn.onclick = () => this.closeInfoSheet();
        }

        requestAnimationFrame(() => {
            overlay.classList.add('active');
        });
    },

    closeInfoSheet() {
        if (this._infoSheetChart) {
            this._infoSheetChart.destroy();
            this._infoSheetChart = null;
        }
        const overlay = document.getElementById('ovCockpitInfoSheetOverlay');
        if (overlay) {
            overlay.classList.remove('active');
        }
    },

        openSimulatorInCockpitMode() {
        if (typeof ProfileStorage !== 'undefined') {
            ProfileStorage.set('sim_mode', 'recommended');
            ProfileStorage.set('sim_conservative_weight', '1.0');
            ProfileStorage.set('sim_income_mode', 'auto');
            ProfileStorage.set('sim_var_expense_adj', '0.0');
            ProfileStorage.set('sim_inflation_rate', '0.0');
            ProfileStorage.set('sim_seasonality_mode', 'disabled');
            if (this._selectedAccountId) {
                ProfileStorage.set('sim_account', this._selectedAccountId);
            }
        }
        if (window.app && window.app.loadView) {
            window.app.loadView('simulator');
        }
    },

    async enableAndOpenSimulator() {
        const t = (key, fallback) => {
            const val = window.i18n.t(key);
            return (val && val !== key) ? val : fallback;
        };
        const title = t('title_confirmation', 'Confirmation');
        const message = t('cockpit_forecast_confirm_enable_sim_msg', 'Le simulateur de scénarios What-If est actuellement désactivé. Voulez-vous l\'activer et y accéder ?');

        const confirmed = await showInlineConfirm(title, message);
        if (!confirmed) return;

        try {
            await this.saveConfig({ enable_simulator: 'true' });
            if (window.app) {
                window.app.config = { ...window.app.config, enable_simulator: 'true' };
                if (window.app.updateNavToggles) {
                    window.app.updateNavToggles();
                } else {
                    document.querySelectorAll('.nav-btn[data-view="simulator"]').forEach(btn => {
                        btn.style.display = '';
                        btn.classList.remove('is-hidden');
                    });
                }
                if (window.app.refreshSidebar) window.app.refreshSidebar();
            }
            if (typeof showToast === 'function') {
                showToast(t('cockpit_forecast_sim_enabled_toast', 'Simulateur activé avec succès'), 'success');
            }
            window.app.loadView('simulator');
        } catch (err) {
            console.error('[OverviewView] Erreur activation simulateur:', err);
            if (typeof showToast === 'function') {
                showToast(t('cockpit_forecast_sim_enable_error', 'Erreur lors de l\'activation du simulateur'), 'error');
            }
        }
    },

    destroy() {
        this.closeInfoSheet();
        if (window.OverviewPoint) window.OverviewPoint.destroy();
        if (this._trackingChart) {
            this._trackingChart.destroy();
            this._trackingChart = null;
        }
    }
};
