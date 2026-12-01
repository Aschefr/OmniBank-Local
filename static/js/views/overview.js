// overview.js — Cockpit (the app's home view)
window.OverviewView = {
    ...window.OmniBankReact.cockpitFinances,
    ...window.OmniBankReact.cockpitGauges,
    ...window.OmniBankReact.cockpitTiles,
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

    _renderSheetChart(tileKey, period = 'current') {
        const chartSection = document.getElementById('ovSheetChartSection');
        const canvas = document.getElementById('ovSheetChartCanvas');
        if (!chartSection || !canvas || typeof Chart === 'undefined') return;

        if (this._infoSheetChart) {
            this._infoSheetChart.destroy();
            this._infoSheetChart = null;
        }

        const t = (k, fb) => (window.i18n ? window.i18n.t(k) : null) || fb;
        const isOrgMode = window.app?.config?.enable_org_mode === 'true' || window.app?.config?.enable_org_mode === true;
        const isPrivate = document.body.classList.contains('privacy-mode');
        const isForecastNextMonth = tileKey && tileKey.startsWith('next_month_');
        const periodGroup = document.getElementById('ovSheetPeriodGroup');

        // ── CAS PARTICULIER : CAP SUR LE MOIS PROCHAIN (next_month_*) ──────────
        if (isForecastNextMonth) {
            if (periodGroup) {
                periodGroup.innerHTML = '';
            }

            const today = new Date();
            const curY = today.getFullYear();
            const curM = today.getMonth(); // 0-11
            const monthNames = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

            // 6 barres : 4 mois passés + mois en cours + le mois projeté (le mois prochain, ou en mode personnel celui
            // qui couvre le plus de jours de la prochaine période de paie)
            const fcNext = (this._forecastSummary && this._forecastSummary.next_month) || {};
            const projKey = /^\d{4}-\d{2}$/.test(fcNext.month || '') ? fcNext.month : null;
            const projOffset = projKey ? (parseInt(projKey.slice(0, 4), 10) - curY) * 12 + parseInt(projKey.slice(5, 7), 10) - 1 - curM : 1;
            const monthList = [];
            for (let offset = -4; offset <= 1; offset++) {
                const targetD = new Date(curY, curM + (offset === 1 ? Math.max(1, projOffset) : offset), 1);
                const yyyy = targetD.getFullYear();
                const mm = String(targetD.getMonth() + 1).padStart(2, '0');
                const mKey = `${yyyy}-${mm}`;
                const isNext = offset === 1;
                const isCurrent = offset === 0;
                let label = `${monthNames[targetD.getMonth()]} ${yyyy !== curY ? yyyy : ''}`.trim();
                if (isNext) label += ` (${t('cockpit_chart_legend_projected', 'Prévu')})`;
                else if (isCurrent) label += ` (${t('cockpit_chart_period_current', 'En cours')})`;

                monthList.push({ key: mKey, label, isNext, isCurrent });
            }

            // Agrégation des transactions par mois
            const monthIncome = {};
            const monthFixed = {};
            const monthVar = {};

            const accIdStr = this._selectedAccountId ? String(this._selectedAccountId) : null;
            for (const tx of (this._transactions || [])) {
                if (tx.is_skipped) continue;
                if (tx.cross_profile_status === 'pending') continue;
                if (!tx.date_operation) continue;

                let isIncome = false;
                let isExpense = false;

                if (accIdStr) {
                    const isFrom = String(tx.from_account_id) === accIdStr;
                    const isTo = String(tx.to_account_id) === accIdStr;
                    if (!isFrom && !isTo) continue;
                    isIncome = isTo && !isFrom;
                    isExpense = isFrom && !isTo;
                } else {
                    if (tx.from_account_id && tx.to_account_id) continue;
                    const typeStr = String(tx.type || '');
                    if (typeStr === 'income' || (tx.to_account_id && !tx.from_account_id)) {
                        isIncome = true;
                    } else if (typeStr.startsWith('expense') || (tx.from_account_id && !tx.to_account_id)) {
                        isExpense = true;
                    }
                }

                if (!isIncome && !isExpense) {
                    const typeStr = String(tx.type || '');
                    if (typeStr === 'income') isIncome = true;
                    else if (typeStr.startsWith('expense')) isExpense = true;
                }

                const mKey = String(tx.date_operation).substring(0, 7);
                const amt = Math.abs(parseFloat(tx.amount) || 0);
                const typeStr = String(tx.type || '');
                const isFixed = typeStr === 'expense_fixed' || tx.is_monthly || tx.is_yearly || !!tx.recurrence_id;
                const isVar = isExpense && (typeStr === 'expense_var' || !isFixed);

                if (isIncome) {
                    monthIncome[mKey] = (monthIncome[mKey] || 0) + amt;
                } else if (isExpense) {
                    if (isFixed) monthFixed[mKey] = (monthFixed[mKey] || 0) + amt;
                    if (isVar) monthVar[mKey] = (monthVar[mKey] || 0) + amt;
                }
            }

            // Si un salaire ou revenu récurrent est attendu d'ici la fin du mois en cours et n'est pas encore versé,
            // l'intégrer au revenu du mois en cours pour éviter un déficit artificiel (le salaire n'étant pas une transaction passée).
            const curMonthKey = `${curY}-${String(curM + 1).padStart(2, '0')}`;
            const todayISO = `${curY}-${String(curM + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
            const forecast = this._forecastSummary || {};
            const nextPayDate = this._stats?.next_pay_date || forecast.cycle_forecast?.next_pay_date;
            const nextPayAmount = Number(this._stats?.next_pay_amount || forecast.cycle_forecast?.projected_income || 0);
            const mainAccIdStr = String(this._stats?.main_account_id || '1');

            if (!accIdStr || accIdStr === mainAccIdStr) {
                if (nextPayDate && nextPayAmount > 0 && nextPayDate.startsWith(curMonthKey) && nextPayDate >= todayISO) {
                    monthIncome[curMonthKey] = (monthIncome[curMonthKey] || 0) + nextPayAmount;
                }
            }

            // Données prévisionnelles du mois prochain (extraites de _forecastSummary ou fallback _stats)
            const nm = forecast.next_month || forecast.trajectory_3m?.months?.[1] || forecast.cycle_forecast || this._stats?.next_month || {};
            const nmIncome = Number(nm.projected_income ?? nm.income ?? 0);
            const nmFixed = Number(nm.fixed_charges ?? nm.fixed_expense ?? 0);
            const nmVar = Number(nm.variable_expenses ?? nm.variable_expense ?? nm.variable_allocated ?? 0);
            const nmNet = Number(nm.projected_net ?? nm.net_savings ?? (nmIncome - nmFixed - nmVar));

            let chartTitle = '';
            let metricData = [];
            let bgColors = [];
            let borderColors = [];
            let datasetLabel = '';

            if (tileKey === 'next_month_income') {
                chartTitle = `📥 ${t('cockpit_forecast_sheet_income_title', 'Recettes prévues')} — ${t('cockpit_chart_history_and_forecast', 'Historique & Prévision')}`;
                datasetLabel = t('cockpit_forecast_sheet_income_title', 'Recettes');
                metricData = monthList.map(m => m.isNext ? nmIncome : (Math.round((monthIncome[m.key] || 0) * 100) / 100));
                bgColors = monthList.map(m => m.isNext ? 'rgba(16, 185, 129, 0.85)' : (m.isCurrent ? 'rgba(16, 185, 129, 0.55)' : 'rgba(16, 185, 129, 0.35)'));
                borderColors = monthList.map(m => m.isNext ? '#059669' : '#10b981');
            } else if (tileKey === 'next_month_fixed') {
                chartTitle = `📌 ${t('cockpit_forecast_sheet_fixed_title', 'Charges fixes prévues')} — ${t('cockpit_chart_history_and_forecast', 'Historique & Prévision')}`;
                datasetLabel = t('cockpit_forecast_sheet_fixed_title', 'Charges fixes');
                metricData = monthList.map(m => m.isNext ? nmFixed : (Math.round((monthFixed[m.key] || 0) * 100) / 100));
                bgColors = monthList.map(m => m.isNext ? 'rgba(99, 102, 241, 0.85)' : (m.isCurrent ? 'rgba(99, 102, 241, 0.55)' : 'rgba(99, 102, 241, 0.35)'));
                borderColors = monthList.map(m => m.isNext ? '#4f46e5' : '#6366f1');
            } else if (tileKey === 'next_month_variable') {
                chartTitle = `🛒 ${t('cockpit_forecast_sheet_variable_title', 'Dépenses variables estimées')} — ${t('cockpit_chart_history_and_forecast', 'Historique & Prévision')}`;
                datasetLabel = t('cockpit_forecast_sheet_variable_title', 'Dépenses variables');
                metricData = monthList.map(m => m.isNext ? nmVar : (Math.round((monthVar[m.key] || 0) * 100) / 100));
                bgColors = monthList.map(m => m.isNext ? 'rgba(245, 158, 11, 0.85)' : (m.isCurrent ? 'rgba(245, 158, 11, 0.55)' : 'rgba(245, 158, 11, 0.35)'));
                borderColors = monthList.map(m => m.isNext ? '#d97706' : '#f59e0b');
            } else {
                // next_month_remaining
                chartTitle = `💰 ${t('cockpit_forecast_sheet_remaining_title', 'Reste à vivre estimé')} — ${t('cockpit_chart_history_and_forecast', 'Historique & Prévision')}`;
                datasetLabel = t('cockpit_forecast_sheet_remaining_title', 'Marge nette');
                metricData = monthList.map(m => {
                    if (m.isNext) return nmNet;
                    const inc = monthIncome[m.key] || 0;
                    const exp = (monthFixed[m.key] || 0) + (monthVar[m.key] || 0);
                    return Math.round((inc - exp) * 100) / 100;
                });
                bgColors = metricData.map(v => v >= 0 ? 'rgba(16, 185, 129, 0.7)' : 'rgba(239, 68, 68, 0.7)');
                borderColors = metricData.map(v => v >= 0 ? '#10b981' : '#ef4444');
            }

            document.getElementById('ovSheetChartTitle').textContent = chartTitle;
            chartSection.style.display = 'flex';

            this._infoSheetChart = new Chart(canvas, {
                type: 'bar',
                data: {
                    labels: monthList.map(m => m.label),
                    datasets: [{
                        label: datasetLabel,
                        data: metricData,
                        backgroundColor: bgColors,
                        borderColor: borderColors,
                        borderWidth: 1.5,
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 300 },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: 'rgba(15, 23, 42, 0.95)',
                            borderColor: 'rgba(255, 255, 255, 0.1)',
                            borderWidth: 1,
                            padding: 8,
                            titleFont: { size: 11, weight: '700' },
                            bodyFont: { size: 11 },
                            callbacks: {
                                label: (ctx) => {
                                    const val = ctx.raw;
                                    if (val === null || val === undefined) return '';
                                    return `${datasetLabel}: ${isPrivate ? '•••• €' : formatCurrency(val)}`;
                                }
                            }
                        }
                    },
                    scales: {
                        y: {
                            beginAtZero: true,
                            grid: { color: 'rgba(128, 128, 128, 0.08)' },
                            ticks: {
                                color: 'rgba(148, 163, 184, 0.7)',
                                font: { size: 9 },
                                callback: (v) => isPrivate ? '••••' : formatCurrency(v)
                            }
                        },
                        x: {
                            grid: { display: false },
                            ticks: {
                                color: 'rgba(148, 163, 184, 0.8)',
                                font: { size: 9.5, weight: '500' }
                            }
                        }
                    }
                }
            });
            return;
        }

        // Périodes configurables selon le mode
        const periods = isOrgMode ? [
            { key: 'current', label: t('cockpit_chart_period_month', 'Mois en cours') },
            { key: 'quarter', label: t('cockpit_chart_period_quarter', 'Trimestre') },
            { key: 'year', label: t('cockpit_chart_period_year', 'Exercice') },
            { key: '3m', label: t('cockpit_chart_period_3m', '3 mois') }
        ] : [
            { key: 'current', label: (this._stats?.next_pay_date ? t('cockpit_chart_period_current', 'Période en cours') : t('cockpit_chart_period_month', 'Ce mois')) },
            { key: '30d', label: t('cockpit_chart_period_30d', '30 jours') },
            { key: '3m', label: t('cockpit_chart_period_3m', '3 mois') }
        ];

        // Les fiches « Fin de cycle » et « Risque de découvert » ne regardent que devant, sans fenêtre passée à choisir
        const isCycleProjection = tileKey === 'projection';
        const projection = isCycleProjection ? this._calculateProjection(this._stats) : null;
        const overdraftCurve = tileKey === 'hero_overdraft' ? (this._stats?.overdraft_warning?.curve || []) : null;

        if (periodGroup && (isCycleProjection || overdraftCurve)) {
            periodGroup.innerHTML = '';
        } else if (periodGroup) {
            periodGroup.innerHTML = periods.map(p => `
                <button type="button" class="cockpit-sheet-period-btn ${p.key === period ? 'active' : ''}" data-period="${p.key}">
                    ${window.escapeHtml(p.label)}
                </button>
            `).join('');
            periodGroup.querySelectorAll('.cockpit-sheet-period-btn').forEach(btn => {
                btn.onclick = (e) => {
                    e.stopPropagation();
                    const targetPeriod = btn.getAttribute('data-period');
                    this._renderSheetChart(tileKey, targetPeriod);
                };
            });
        }

        // Calcul des dates début et fin
        const today = new Date();
        const todayISO = this._getTodayISO(today);
        let startDate, endDate;

        if (isCycleProjection) {
            startDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
            const [cy, cm, cd] = projection.cutoffDate.split('-').map(Number);
            endDate = new Date(cy, cm - 1, cd);
            if (endDate < startDate) endDate = new Date(startDate);
        } else if (overdraftCurve) {
            const toDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
            startDate = overdraftCurve.length ? toDate(overdraftCurve[0].date) : new Date(today);
            endDate = overdraftCurve.length ? toDate(overdraftCurve[overdraftCurve.length - 1].date) : new Date(today);
        } else if (period === 'current') {
            if (this._stats?.next_pay_date && !isOrgMode) {
                endDate = new Date(this._stats.next_pay_date);
                let prevPayDateStr = null;
                if (Array.isArray(this._stats.pay_history)) {
                    for (const p of this._stats.pay_history) {
                        if (p.date && p.date < this._stats.next_pay_date && p.date <= todayISO) {
                            prevPayDateStr = p.date;
                            break;
                        }
                    }
                }
                if (prevPayDateStr) {
                    startDate = new Date(prevPayDateStr);
                } else {
                    startDate = new Date(endDate.getTime() - 30 * 86400000);
                }
            } else {
                startDate = new Date(today.getFullYear(), today.getMonth(), 1);
                endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
            }
        } else if (period === '30d') {
            startDate = new Date(today.getTime() - 30 * 86400000);
            endDate = new Date(today);
        } else if (period === 'quarter') {
            const qMonth = Math.floor(today.getMonth() / 3) * 3;
            startDate = new Date(today.getFullYear(), qMonth, 1);
            endDate = new Date(today.getFullYear(), qMonth + 3, 0);
        } else if (period === 'year') {
            startDate = new Date(today.getFullYear(), 0, 1);
            endDate = new Date(today.getFullYear(), 11, 31);
        } else if (period === '3m') {
            startDate = new Date(today.getTime() - 90 * 86400000);
            endDate = new Date(today);
        } else {
            startDate = new Date(today.getTime() - 30 * 86400000);
            endDate = new Date(today);
        }

        // Génération du calendrier journalier
        const dateList = [];
        const cur = new Date(startDate);
        let guard = 0;
        const monthNames = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
        while (cur <= endDate && guard < 370) {
            guard++;
            const yyyy = cur.getFullYear();
            const mm = String(cur.getMonth() + 1).padStart(2, '0');
            const dd = String(cur.getDate()).padStart(2, '0');
            const iso = `${yyyy}-${mm}-${dd}`;
            const dLabel = `${cur.getDate()} ${monthNames[cur.getMonth()]}`;
            dateList.push({ iso, label: dLabel });
            cur.setDate(cur.getDate() + 1);
        }

        if (dateList.length === 0) {
            chartSection.style.display = 'none';
            return;
        }

        // Agrégation des opérations
        const dailyExpenses = {};
        const dailyVarExpenses = {};
        const dailyReconciled = {};
        const dailyIncome = {};

        for (const item of dateList) {
            dailyExpenses[item.iso] = 0;
            dailyVarExpenses[item.iso] = 0;
            dailyReconciled[item.iso] = 0;
            dailyIncome[item.iso] = 0;
        }

        const accIdStr = this._selectedAccountId ? String(this._selectedAccountId) : null;
        const mainAccIdStr = this._stats?.main_account_id ? String(this._stats.main_account_id) : accIdStr;
        const targetAccId = tileKey === 'rav' ? (accIdStr || mainAccIdStr) : accIdStr;

        for (const tx of (this._transactions || [])) {
            if (tx.is_skipped) continue;
            if (tx.cross_profile_status === 'pending') continue;
            if (!tx.date_operation) continue;
            const txDate = String(tx.date_operation).substring(0, 10);
            if (dailyExpenses[txDate] === undefined) continue;

            let isIncoming = false;
            let isOutgoing = false;

            if (targetAccId) {
                const isFrom = String(tx.from_account_id) === targetAccId;
                const isTo = String(tx.to_account_id) === targetAccId;
                if (!isFrom && !isTo) continue;
                isIncoming = isTo && !isFrom;
                isOutgoing = isFrom && !isTo;
            } else {
                if (tx.from_account_id && tx.to_account_id) continue;
                const typeStr = String(tx.type || '');
                if (typeStr === 'income' || (tx.to_account_id && !tx.from_account_id)) {
                    isIncoming = true;
                } else if (typeStr.startsWith('expense') || (tx.from_account_id && !tx.to_account_id)) {
                    isOutgoing = true;
                }
            }

            if (!isIncoming && !isOutgoing) {
                const typeStr = String(tx.type || '');
                if (typeStr === 'income') isIncoming = true;
                else isOutgoing = true;
            }

            const amt = Math.abs(parseFloat(tx.amount) || 0);
            const typeStr = String(tx.type || '');
            const isFixed = typeStr === 'expense_fixed' || tx.is_monthly || tx.is_yearly || !!tx.recurrence_id;
            const isVar = isOutgoing && (typeStr === 'expense_var' || !isFixed);

            if (isIncoming) {
                dailyIncome[txDate] += amt;
            } else if (isOutgoing) {
                dailyExpenses[txDate] += amt;
                if (isVar) dailyVarExpenses[txDate] += amt;
                if (tx.reconciliation_date) dailyReconciled[txDate] += amt;
            }
        }

        // Configuration selon la carte (tileKey)
        let chartTitle = '📈 Tendance';
        let datasets = [];
        let chartType = 'line';

        const ctx = canvas.getContext('2d');
        const primaryGradient = ctx.createLinearGradient(0, 0, 0, 150);
        primaryGradient.addColorStop(0, 'rgba(99, 102, 241, 0.35)');
        primaryGradient.addColorStop(1, 'rgba(99, 102, 241, 0.0)');

        const greenGradient = ctx.createLinearGradient(0, 0, 0, 150);
        greenGradient.addColorStop(0, 'rgba(16, 185, 129, 0.35)');
        greenGradient.addColorStop(1, 'rgba(16, 185, 129, 0.0)');

        if (tileKey === 'cadence') {
            chartType = 'bar';
            chartTitle = `⏱️ ${t('cockpit_chart_title_cadence', 'Rythme des dépenses')} (€/j)`;
            const dailyRef = this._cockpitGaugeContext?.dailyRef || this._stats?.daily_ref || 50;

            datasets = [
                {
                    type: 'bar',
                    label: t('cockpit_chart_legend_daily_spent', 'Dépenses du jour'),
                    data: dateList.map(item => item.iso <= todayISO ? (isOrgMode ? dailyExpenses[item.iso] : dailyVarExpenses[item.iso]) : null),
                    backgroundColor: 'rgba(99, 102, 241, 0.5)',
                    borderColor: '#6366f1',
                    borderWidth: 1,
                    borderRadius: 4
                },
                {
                    type: 'line',
                    label: `${t('cockpit_chart_legend_daily_ref', 'Rythme cible')} (${formatCurrency(dailyRef)}/j)`,
                    data: dateList.map(() => dailyRef),
                    borderColor: '#f59e0b',
                    borderDash: [5, 4],
                    pointRadius: 0,
                    borderWidth: 2,
                    fill: false
                }
            ];
        } else if (tileKey === 'rav') {
            chartTitle = isOrgMode
                ? `🏦 ${t('cockpit_chart_title_treasury', 'Trajectoire de trésorerie')}`
                : `💰 ${t('cockpit_chart_title_rav', 'Trajectoire du reste à vivre')}`;

            if (!isOrgMode) {
                // ── Reconstitution dynamique au fil de l'eau du Reste à vivre ──
                const currentRav = (this._stats?.rest_to_live !== undefined)
                    ? Number(this._stats.rest_to_live)
                    : (this._cockpitGaugeContext?.ravAmount || 0);

                const ravSeries = new Array(dateList.length).fill(null);
                const todayIdx = dateList.findIndex(item => item.iso === todayISO);
                const effectiveTodayIdx = todayIdx >= 0 ? todayIdx : (dateList[dateList.length - 1].iso < todayISO ? dateList.length - 1 : 0);

                let runningRav = currentRav;
                ravSeries[effectiveTodayIdx] = Math.round(runningRav * 100) / 100;

                // Remontée chronologique vers le passé
                for (let i = effectiveTodayIdx; i > 0; i--) {
                    const curItem = dateList[i];
                    runningRav = runningRav + (dailyVarExpenses[curItem.iso] || 0) - (dailyIncome[curItem.iso] || 0);
                    ravSeries[i - 1] = Math.round(runningRav * 100) / 100;
                }

                datasets = [
                    {
                        type: 'line',
                        label: t('cockpit_chart_title_rav', 'Reste à vivre disponible'),
                        data: ravSeries,
                        borderColor: '#10b981',
                        backgroundColor: greenGradient,
                        fill: true,
                        tension: 0.2,
                        pointRadius: dateList.length <= 31 ? 2.5 : 0,
                        pointHoverRadius: 5
                    },
                    {
                        type: 'line',
                        label: 'Seuil 0 €',
                        data: dateList.map(() => 0),
                        borderColor: 'rgba(239, 68, 68, 0.45)',
                        borderDash: [4, 4],
                        borderWidth: 1.5,
                        pointRadius: 0,
                        fill: false
                    }
                ];
            } else {
                // Mode Organisation : cumul trésorerie
                let runningBalance = (this._stats?.total_balance || 0);
                let deltaAfter = 0;
                for (const item of dateList) {
                    if (item.iso <= todayISO) {
                        deltaAfter += ((dailyIncome[item.iso] || 0) - (dailyExpenses[item.iso] || 0));
                    }
                }
                let balance = runningBalance - deltaAfter;
                const series = [];
                for (const item of dateList) {
                    if (item.iso <= todayISO) {
                        balance += ((dailyIncome[item.iso] || 0) - (dailyExpenses[item.iso] || 0));
                        series.push(Math.round(balance * 100) / 100);
                    } else {
                        series.push(null);
                    }
                }

                datasets = [
                    {
                        type: 'line',
                        label: t('cockpit_org_sheet_treasury_title', 'Trésorerie nette'),
                        data: series,
                        borderColor: '#6366f1',
                        backgroundColor: primaryGradient,
                        fill: true,
                        tension: 0.25,
                        pointRadius: dateList.length <= 31 ? 2 : 0
                    }
                ];
            }
        } else if (tileKey === 'expenses') {
            chartTitle = isOrgMode
                ? `📊 ${t('cockpit_chart_title_budget', 'Exécution budgétaire')}`
                : `💳 ${t('cockpit_chart_title_expenses', 'Cumul des dépenses')}`;

            let runningSum = 0;
            const cumSeries = [];
            for (const item of dateList) {
                if (item.iso <= todayISO) {
                    runningSum += (dailyReconciled[item.iso] || 0);
                    cumSeries.push(Math.round(runningSum * 100) / 100);
                } else {
                    cumSeries.push(null);
                }
            }

            const totalLimit = isOrgMode
                ? (this._cockpitGaugeContext?.orgBudgetTarget || this._stats?.budget_target || 0)
                : (this._cockpitGaugeContext?.totalCycleExpenses || this._stats?.total_cycle_expenses || (runningSum * 1.2));

            datasets = [
                {
                    type: 'line',
                    label: t('cockpit_chart_legend_cumulative', 'Dépenses cumulées'),
                    data: cumSeries,
                    borderColor: '#a855f7',
                    backgroundColor: 'rgba(168, 85, 247, 0.2)',
                    fill: true,
                    tension: 0.3,
                    pointRadius: dateList.length <= 31 ? 2 : 0
                }
            ];

            if (totalLimit > 0) {
                datasets.push({
                    type: 'line',
                    label: t('cockpit_chart_legend_budget_ceiling', 'Plafond prévu'),
                    data: dateList.map(() => totalLimit),
                    borderColor: 'rgba(148, 163, 184, 0.7)',
                    borderDash: [5, 4],
                    pointRadius: 0,
                    borderWidth: 1.5,
                    fill: false
                });
            }
        } else if (isCycleProjection) {
            // Même calcul que le chiffre de la fiche : le dernier point est le solde annoncé
            chartTitle = `🔮 ${t('cockpit_chart_title_projection', 'Solde bancaire prévisionnel')}`;
            let running = projection.baseBalance;
            const projectedSeries = dateList.map(item => {
                running += projection.dailyFlows[item.iso] || 0;
                return Math.round(running * 100) / 100;
            });

            datasets = [
                {
                    type: 'line',
                    label: t('cockpit_chart_legend_projected_balance', 'Solde projeté'),
                    data: projectedSeries,
                    borderColor: '#8b5cf6',
                    backgroundColor: 'rgba(139, 92, 246, 0.12)',
                    fill: true,
                    stepped: 'after',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 5
                },
                {
                    type: 'line',
                    label: 'Seuil 0 €',
                    data: dateList.map(() => 0),
                    borderColor: 'rgba(239, 68, 68, 0.45)',
                    borderDash: [4, 4],
                    borderWidth: 1.5,
                    pointRadius: 0,
                    fill: false
                }
            ];
        } else if (overdraftCurve) {
            // Les deux simulations du serveur : le dernier point « sans recettes » est le creux annoncé
            chartTitle = `🔮 ${t('cockpit_chart_title_projection', 'Solde bancaire prévisionnel')}`;
            const byDate = {};
            for (const point of overdraftCurve) byDate[point.date] = point;
            const series = (field) => dateList.map(item => byDate[item.iso] ? byDate[item.iso][field] : null);

            datasets = [
                {
                    type: 'line',
                    label: t('cockpit_chart_legend_without_income', 'Sans recettes'),
                    data: series('without_income'),
                    borderColor: '#f97316',
                    borderWidth: 2,
                    stepped: 'after',
                    pointRadius: 0,
                    pointHoverRadius: 5,
                    fill: false
                },
                {
                    type: 'line',
                    label: t('cockpit_chart_legend_with_income', 'Avec les recettes prévues'),
                    data: series('with_income'),
                    borderColor: '#8b5cf6',
                    backgroundColor: 'rgba(139, 92, 246, 0.12)',
                    borderWidth: 2,
                    stepped: 'after',
                    pointRadius: 0,
                    pointHoverRadius: 5,
                    fill: true
                },
                {
                    type: 'line',
                    label: 'Seuil 0 €',
                    data: dateList.map(() => 0),
                    borderColor: 'rgba(239, 68, 68, 0.45)',
                    borderDash: [4, 4],
                    borderWidth: 1.5,
                    pointRadius: 0,
                    fill: false
                }
            ];
        } else {
            // Autres cartes secondaires : solde réel simple
            chartTitle = `🔮 ${t('cockpit_chart_title_projection', 'Solde bancaire')}`;
            let currentBal = this._stats?.total_balance || 0;
            let sumTx = 0;
            for (const item of dateList) {
                if (item.iso <= todayISO) sumTx += ((dailyIncome[item.iso] || 0) - (dailyExpenses[item.iso] || 0));
            }
            let bal = currentBal - sumTx;
            const balSeries = [];
            for (const item of dateList) {
                if (item.iso <= todayISO) {
                    bal += ((dailyIncome[item.iso] || 0) - (dailyExpenses[item.iso] || 0));
                    balSeries.push(Math.round(bal * 100) / 100);
                } else {
                    balSeries.push(null);
                }
            }

            datasets = [
                {
                    type: 'line',
                    label: t('cockpit_chart_title_projection', 'Solde bancaire'),
                    data: balSeries,
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.2)',
                    fill: true,
                    tension: 0.3,
                    pointRadius: dateList.length <= 31 ? 2 : 0
                }
            ];
        }

        // Affichage du titre et de la section
        document.getElementById('ovSheetChartTitle').textContent = chartTitle;
        chartSection.style.display = 'flex';

        // Création de l'instance Chart.js
        this._infoSheetChart = new Chart(canvas, {
            type: chartType,
            data: {
                labels: dateList.map(item => item.label),
                datasets: datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 300 },
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                plugins: {
                    legend: {
                        display: datasets.length > 1,
                        position: 'top',
                        labels: {
                            boxWidth: 8,
                            boxHeight: 8,
                            color: 'rgba(148, 163, 184, 0.85)',
                            font: { size: 10, weight: '600' }
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.95)',
                        borderColor: 'rgba(255, 255, 255, 0.1)',
                        borderWidth: 1,
                        padding: 8,
                        titleFont: { size: 11, weight: '700' },
                        bodyFont: { size: 11 },
                        callbacks: {
                            label: (context) => {
                                const val = context.raw;
                                if (val === null || val === undefined) return '';
                                const formatted = isPrivate ? '•••• €' : formatCurrency(val);
                                return `${context.dataset.label || ''}: ${formatted}`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: tileKey === 'cadence',
                        grid: { color: 'rgba(128, 128, 128, 0.08)' },
                        ticks: {
                            color: 'rgba(148, 163, 184, 0.7)',
                            font: { size: 9 },
                            callback: (v) => isPrivate ? '••••' : formatCurrency(v)
                        }
                    },
                    x: {
                        grid: { display: false },
                        ticks: {
                            color: 'rgba(148, 163, 184, 0.8)',
                            font: { size: 9.5, weight: '500' },
                            maxRotation: 0,
                            autoSkip: true,
                            maxTicksLimit: 6
                        }
                    }
                }
            }
        });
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
