// static/js/views/autopilot_view.js — Centre de Contrôle Auto-Pilote (Étape 6)
// Dashboard temps-réel, Decision Feed avec rollback sémantique, curseur de tolérance et atelier de règles.

window.AutopilotView = {
    _status: null,
    _kpis: null,
    _decisions: [],
    _totalDecisions: null,
    _batches: null,
    _feedQuery: { page: 0, filter: '', showUndone: true },
    _pageSize: 25,
    _feedRequest: 0,
    _reviewRequest: 0,
    _autoRefreshTimer: null,

    _icons: {
        steeringWheel: window.Icon('steering-wheel', 24, 'ico-accent'),
        steeringWheelMini: window.Icon('steering-wheel', 18),
        info: window.Icon('info', 15),
        compass: window.Icon('compass', 15),
        gauge: window.Icon('gauge', 16),
        shield: window.Icon('shield-check', 14),
        settings: window.Icon('gear-six', 14),
        alertCircle: window.Icon('warning-circle', 16),
        list: window.Icon('list-bullets', 16),
        tag: window.Icon('tag', 15),
        repeat: window.Icon('repeat', 15),
        chart: window.Icon('chart-bar', 15),
        package: window.Icon('package', 14),
        link: window.Icon('link', 14),
        check: window.Icon('check', 14),
        edit: window.Icon('pencil-simple', 14),
        undo: window.Icon('arrow-counter-clockwise', 14),
        unpoint: window.Icon('lock-simple-open', 14),
        search: window.Icon('magnifying-glass', 14),
        target: window.Icon('target', 14),
        sparkles: window.Icon('sparkle', 14),
        save: window.Icon('floppy-disk', 14),
        power: window.Icon('power', 16),
    },

    render() {
        return `
            <div class="autopilot-container" style="max-width: 1440px; width: 100%; margin: 0 auto; padding-bottom: 40px; position: relative;">
                <!-- Cockpit Take Control / Engagement HUD Overlay -->
                <div id="apMissionMount"></div>

                <!-- Header / Cockpit Bar (Contrôles ancrés de manière stable sous le titre) -->
                <div class="view-header-bar ap-header-bar" style="position: relative; top: 0; margin-top: 0; padding-top: 6px; display: flex; flex-direction: column; align-items: flex-start; gap: 14px; margin-bottom: 20px;">
                    <div class="view-header-title-group" style="display: flex; align-items: center; gap: 12px; width: 100%;">
                        <div style="width: 100%;">
                            <h2 class="view-header-title" style="margin: 0; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                                <span class="ap-header-title-icon" style="cursor: pointer; display: inline-flex; align-items: center;" onclick="window.AutopilotView.showEngagementHud()" title="${window.i18n ? window.i18n.t('autopilot_hud_tooltip') : 'Afficher le résumé de mission Auto-Pilote'}">
                                    ${this._icons.steeringWheel}
                                </span>
                                <span data-i18n="autopilot_control_center_title">${window.i18n.t('autopilot_control_center_title') || 'Centre de Contrôle Auto-Pilote'}</span>
                                <span id="apStatusBadge" class="badge" onclick="window.AutopilotView.showEngagementHud()" title="${window.i18n ? window.i18n.t('autopilot_status_badge_tooltip') : 'Cliquez pour afficher le résumé de mission Auto-Pilote'}" style="font-size: 12px; padding: 3px 10px; border-radius: 12px; vertical-align: middle; cursor: pointer; transition: transform 0.15s ease;"></span>
                            </h2>
                            <p style="margin: 4px 0 0 0; color: var(--text-muted); font-size: 13px;" data-i18n="autopilot_control_center_desc">
                                ${window.i18n.t('autopilot_control_center_desc') || 'Supervisez l\'autonomie de vos flux bancaires, ajustez le seuil de tolérance et annulez des décisions en un clic.'}
                            </p>
                        </div>
                    </div>
                    <div class="autopilot-header-toolbar">
                        <!-- Encadré 1 : Relevé Bancaire Automatique -->
                        <div id="apBankSyncGroup" class="autopilot-toolbar-group ap-toolbar-sync-group" style="display: none;">
                            <div id="apAutoSyncCompact" class="bank-sync-auto-sync-widget-slot"></div>
                        </div>

                        <!-- Encadré 2 : Actions Rapides & Automatismes -->
                        <div id="apActionButtonsGroup" class="autopilot-toolbar-group ap-toolbar-actions-group">
                            <button type="button" class="btn ap-header-btn" onclick="window.BankSyncView ? window.BankSyncView.openLastStatementModal() : null" title="${window.i18n ? window.i18n.t('autopilot_view_last_statement_tooltip') || 'Consulter le dernier relevé bancaire et l\'audit des actions de l\'Auto-Pilote' : 'Consulter le dernier relevé bancaire et l\'audit des actions de l\'Auto-Pilote'}">
                                <span class="ap-btn-icon">${window.Icon('receipt', 16)}</span> <span class="ap-btn-label" data-i18n="autopilot_view_last_statement_btn">${window.i18n ? window.i18n.t('autopilot_view_last_statement_btn') || 'Dernier relevé' : 'Dernier relevé'}</span>
                            </button>
                            <button type="button" class="btn ap-header-btn" onclick="window.AutopilotView.openSettingsDrawer()" title="${window.i18n ? window.i18n.t('autopilot_settings_btn_title') : 'Configurer les 15 automatismes et le seuil'}">
                                <span class="ap-btn-icon">${this._icons.settings}</span>
                                <span class="ap-btn-label ap-btn-label-full" data-i18n="autopilot_settings_and_bricks">${window.i18n ? window.i18n.t('autopilot_settings_and_bricks') : 'Réglages & Automatismes'}</span>
                                <span class="ap-btn-label ap-btn-label-short" data-i18n="autopilot_settings_short" style="display: none;">${window.i18n ? (window.i18n.t('autopilot_settings_short') || 'Réglages') : 'Réglages'}</span>
                                <span id="apActiveBriquesBadge" class="badge ap-briques-badge" style="font-size: 12px; background: rgba(99,102,241,0.15); color: var(--accent); border: 1px solid var(--accent); padding: 1px 6px; border-radius: 6px;">--/14</span>
                            </button>
                        </div>

                        <!-- Hero Master Cockpit Switch (Bouton d'activation Grand Format & Tactile) -->
                        <div id="apHeroMasterSwitch" class="ap-hero-master-switch is-inactive" onclick="window.AutopilotView.onHeroSwitchClick(event)" title="${window.i18n ? window.i18n.t('autopilot_master_toggle_title') : 'Activer / Mettre en veille le mode Auto-Pilote'}">
                            <div class="ap-hero-switch-knob">
                                <span class="ap-hero-switch-icon-inactive">${this._icons.power}</span>
                                <span class="ap-hero-switch-icon-active">${this._icons.steeringWheelMini}</span>
                            </div>
                            <div class="ap-hero-switch-content">
                                <div class="ap-hero-switch-header">
                                    <span class="ap-hero-switch-title" data-i18n="autopilot_master_toggle">${window.i18n.t('autopilot_master_toggle') || 'Auto-Pilote'}</span>
                                    <span class="ap-hero-switch-dot"></span>
                                </div>
                                <div id="apHeroSwitchStateText" class="ap-hero-switch-state" data-i18n="autopilot_state_standby">${window.i18n ? window.i18n.t('autopilot_state_standby') : 'En veille'}</div>
                            </div>

                            <!-- Slot Compte à Rebours Cylon Scanner (Battlestar Galactica) -->
                            <div id="apHeroCylonScanner" class="ap-cylon-scanner-slot" style="display: none; cursor: pointer;" onclick="window.AutopilotView.onCylonScannerClick(event)" title="Cliquez pour forcer ou inspecter le relevé bancaire">
                                <div class="ap-cylon-track">
                                    <div class="ap-cylon-eye"></div>
                                </div>
                                <div class="ap-cylon-content">
                                    <span class="ap-cylon-label" data-i18n="autopilot_next_sync_label">${window.i18n ? window.i18n.t('autopilot_next_sync_label') : 'PROCHAIN RELEVÉ'}</span>
                                    <span id="apHeroCountdownTime" class="ap-cylon-time">--</span>
                                </div>
                            </div>

                            <input type="checkbox" id="apMasterSwitch" style="display: none;" onchange="window.AutopilotView.toggleMasterSwitch(this.checked)">
                        </div>
                    </div>
                </div>

                <!-- Active Sync Banner if syncing -->
                <div id="apSyncingBanner" style="display: none; background: rgba(99,102,241,0.12); border: 1px solid var(--accent); padding: 12px 18px; border-radius: 10px; margin-bottom: 20px; align-items: center; gap: 12px;">
                    <span class="ap-pulse-dot" style="width: 10px; height: 10px; background: var(--accent); border-radius: 50%; display: inline-block;"></span>
                    <span style="font-size: 13px; font-weight: 500; color: var(--text-main);" data-i18n="autopilot_sync_in_progress">
                        ${window.i18n.t('autopilot_sync_in_progress') || 'Un cycle de synchronisation et d\'arbitrage autonome est actuellement en cours...'}
                    </span>
                </div>

                <!-- Split Cockpit Layout : 2 Colonnes (Grisé quand inactif) -->
                <div id="apCockpitLayout" class="ap-cockpit-layout" style="display: grid; grid-template-columns: 290px 1fr; gap: 24px; align-items: start;">
                    <!-- COLONNE GAUCHE (290px) : KPIs & Performance + Rôle & Philosophie -->
                    <div class="ap-left-column" style="display: flex; flex-direction: column; gap: 18px;">
                        <div class="ap-kpi-panel">
                            <div class="ap-kpi-panel-header">
                                <span class="ap-kpi-panel-icon">${this._icons.gauge}</span>
                                <div>
                                    <h3 class="ap-kpi-panel-title" data-i18n="autopilot_kpi_panel_title">${window.i18n ? window.i18n.t('autopilot_kpi_panel_title') : 'Performance'}</h3>
                                    <p class="ap-kpi-panel-subtitle" data-i18n="autopilot_kpi_panel_subtitle">${window.i18n ? window.i18n.t('autopilot_kpi_panel_subtitle') : 'Gains & précision de l\'auto-pilote'}</p>
                                </div>
                            </div>

                            <div id="apPerformanceCounters" style="display:contents"></div>

                            <!-- System & Sync Info Footer -->
                            <div class="ap-kpi-status-list">
                                <div class="ap-kpi-status-row">
                                    <span class="ap-kpi-status-label" data-i18n="autopilot_kpi_vault_label">${window.i18n ? window.i18n.t('autopilot_kpi_vault_label') : 'Coffre-fort :'}</span>
                                    <span id="apVaultStatusInline" class="ap-kpi-status-val">--</span>
                                </div>
                                <div class="ap-kpi-status-row">
                                    <span class="ap-kpi-status-label" data-i18n="autopilot_kpi_last_sync_label">${window.i18n ? window.i18n.t('autopilot_kpi_last_sync_label') : 'Dernier relevé :'}</span>
                                    <span id="apLastExecTime" class="ap-kpi-status-val">--</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- COLONNE DROITE (1fr) : Tables et Données -->
                    <div class="ap-right-column" style="display: flex; flex-direction: column; gap: 20px; min-width: 0;">
                        <!-- Section 2.5 : Opérations à vérifier (Revue manuelle) -->
                        <div id="apReviewSection" class="ap-collapsible-card" style="border: 1px solid rgba(245, 158, 11, 0.35); background: var(--bg-card, var(--bg-surface));">
                            <div class="ap-collapsible-header" onclick="window.AutopilotView.toggleReviewSection()">
                                <div class="ap-collapsible-title-group">
                                    <span class="ap-collapsible-icon" style="color: #f59e0b;">${this._icons.alertCircle}</span>
                                    <div>
                                        <h3 class="ap-collapsible-title" data-i18n="autopilot_review_title">
                                            ${window.i18n.t('autopilot_review_title') || 'Opérations à vérifier (Revue manuelle)'}
                                        </h3>
                                        <p class="ap-collapsible-subtitle" data-i18n="autopilot_review_subtitle">
                                            ${window.i18n.t('autopilot_review_subtitle') || 'Ces écritures ont été intégrées pour synchroniser vos soldes, mais nécessitent votre confirmation (confiance < seuil ou motif caméléon).'}
                                        </p>
                                    </div>
                                </div>
                                <div class="ap-collapsible-actions">
                                    <span id="apReviewSummaryPill" class="ap-summary-pill" style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; border: 1px solid rgba(245, 158, 11, 0.3);" data-i18n="autopilot_review_pill_initial">${window.i18n ? window.i18n.t('autopilot_review_pill_initial') : '0 à vérifier'}</span>
                                    <span id="apReviewChevron" class="ap-chevron">▾</span>
                                </div>
                            </div>
                            <div id="apReviewContent" class="ap-collapsible-content" style="padding: 12px 14px;">
                                <div id="apReviewListContainer" style="padding: 0;">
                                    <!-- Injected dynamically -->
                                </div>
                            </div>
                        </div>

                        <!-- Section 3 : Decision Feed Section (Main Volet) -->
                        <div id="apDecisionCard" class="ap-collapsible-card"></div>

                        <!-- Section 4 : Atelier des Règles & Apprentissages - Rétractable -->
                        <div id="apWorkshopMount" style="display:contents"></div>

                <!-- Volet Rôle & Philosophie de l'Auto-Pilote (Bas de page) -->
                <div class="ap-role-card ap-role-card-bottom" style="margin-top: 24px;">
                    <div class="ap-role-card-header">
                        <div class="ap-role-header-left">
                            <span class="ap-role-card-icon">${this._icons.compass}</span>
                            <div>
                                <h3 class="ap-role-card-title" data-i18n="autopilot_role_card_title">${window.i18n ? window.i18n.t('autopilot_role_card_title') : 'Rôle & Philosophie'}</h3>
                                <p class="ap-role-card-subtitle" data-i18n="autopilot_role_card_subtitle">${window.i18n ? window.i18n.t('autopilot_role_card_subtitle') : 'Chef d\'orchestre & souveraineté'}</p>
                            </div>
                        </div>
                        <span class="ap-role-badge-optional" data-i18n="autopilot_role_badge_optional">${window.i18n ? window.i18n.t('autopilot_role_badge_optional') : '100% Optionnel'}</span>
                    </div>

                    <div class="ap-role-quote" data-i18n="autopilot_role_summary_quote">
                        ${window.i18n ? window.i18n.t('autopilot_role_summary_quote') : 'L\'Auto-Pilote n\'est pas une boîte noire : c\'est un chapeau d\'orchestration dispensable. Il coordonne vos automatismes, mais vous conservez en permanence le contrôle absolu.'}
                    </div>

                    <div class="ap-role-pillars">
                        <div class="ap-role-pillar-item">
                            <span class="ap-role-pillar-icon">${window.Icon('target', 20)}</span>
                            <div class="ap-role-pillar-content">
                                <div class="ap-role-pillar-title" data-i18n="autopilot_role_pillar_orchestrator_title">${window.i18n ? window.i18n.t('autopilot_role_pillar_orchestrator_title') : 'Chef d\'orchestre global'}</div>
                                <p class="ap-role-pillar-desc" data-i18n="autopilot_role_pillar_orchestrator_desc">${window.i18n ? window.i18n.t('autopilot_role_pillar_orchestrator_desc') : 'Il ne remplace pas vos règles, il active et synchronise les 15 automatismes modulaires sous un seuil de confiance unifié.'}</p>
                            </div>
                        </div>

                        <div class="ap-role-pillar-item">
                            <span class="ap-role-pillar-icon">${window.Icon('bird', 20)}</span>
                            <div class="ap-role-pillar-content">
                                <div class="ap-role-pillar-title" data-i18n="autopilot_role_pillar_dispensable_title">${window.i18n ? window.i18n.t('autopilot_role_pillar_dispensable_title') : '100% Dispensable'}</div>
                                <p class="ap-role-pillar-desc" data-i18n="autopilot_role_pillar_dispensable_desc">${window.i18n ? window.i18n.t('autopilot_role_pillar_dispensable_desc') : 'Désactivé, l\'application repasse en mode manuel classique : vos écritures attendent dans le Sas pour une revue ligne à ligne.'}</p>
                            </div>
                        </div>

                        <div class="ap-role-pillar-item">
                            <span class="ap-role-pillar-icon">${window.Icon('gear-six', 20)}</span>
                            <div class="ap-role-pillar-content">
                                <div class="ap-role-pillar-title" data-i18n="autopilot_role_pillar_modular_title">${window.i18n ? window.i18n.t('autopilot_role_pillar_modular_title') : 'Modulaire & Découplé'}</div>
                                <p class="ap-role-pillar-desc" data-i18n="autopilot_role_pillar_modular_desc">${window.i18n ? window.i18n.t('autopilot_role_pillar_modular_desc') : 'Chaque brique (récurrences, budgets, marchands) peut être activée ou coupée unitairement selon vos préférences.'}</p>
                            </div>
                        </div>

                        <div class="ap-role-pillar-item">
                            <span class="ap-role-pillar-icon">↩️</span>
                            <div class="ap-role-pillar-content">
                                <div class="ap-role-pillar-title" data-i18n="autopilot_role_pillar_reversible_title">${window.i18n ? window.i18n.t('autopilot_role_pillar_reversible_title') : 'Réversibilité Totale'}</div>
                                <p class="ap-role-pillar-desc" data-i18n="autopilot_role_pillar_reversible_desc">${window.i18n ? window.i18n.t('autopilot_role_pillar_reversible_desc') : 'Zéro risque : chaque décision prise peut être dépointée, rectifiée ou annulée par lot en 1 clic dans le Journal.'}</p>
                            </div>
                        </div>
                    </div>

                    <div style="display: flex; justify-content: flex-end; margin-top: 4px;">
                        <button type="button" class="ap-role-action-btn" onclick="window.AutopilotView.openSettingsDrawer()" style="width: auto; padding: 8px 18px;">
                            ${this._icons.settings} <span data-i18n="autopilot_role_manage_bricks_btn">${window.i18n ? window.i18n.t('autopilot_role_manage_bricks_btn') : 'Gérer les 15 automatismes unitaires'}</span>
                        </button>
                    </div>
                </div>
                </div>
            </div>

            <div id="apDrawerMount"></div>

            <!-- Override Modal -->
            <div id="apOverrideModal" class="modal-overlay ap-override-overlay" style="display: none;" onclick="if(event.target === this) window.AutopilotView.closeOverrideModal()">
                <div class="modal modal-content ap-override-modal">
                    <!-- En-tête -->
                    <div class="ap-override-header">
                        <div class="ap-override-title-group">
                            <div class="ap-override-icon-badge">${this._icons.edit}</div>
                            <div>
                                <h3 class="ap-override-title" data-i18n="autopilot_override_modal_title">
                                    ${window.i18n ? window.i18n.t('autopilot_override_modal_title') : 'Corriger la décision Auto-Pilote'}
                                </h3>
                                <p class="ap-override-subtitle" data-i18n="autopilot_override_modal_subtitle">
                                    ${window.i18n ? window.i18n.t('autopilot_override_modal_subtitle') : 'Ajustez le libellé, la catégorie ou le montant retenus par le moteur'}
                                </p>
                            </div>
                        </div>
                        <button type="button" class="ap-override-close-btn" onclick="window.AutopilotView.closeOverrideModal()" title="${window.i18n ? (window.i18n.t('btn_close') || 'Fermer') : 'Fermer'}">&times;</button>
                    </div>

                    <!-- Corps de formulaire -->
                    <div class="ap-override-body">
                        <input type="hidden" id="overrideMode" value="decision">
                        <input type="hidden" id="overrideDecisionId">
                        <input type="hidden" id="overrideTxId">
                        <input type="hidden" id="overrideTargetForecastId">

                        <!-- Candidats prévisions détectés (mode review) -->
                        <div id="overrideCandidateForecastsContainer" style="display: none; margin-bottom: 16px;"></div>

                        <!-- Champ Libellé -->
                        <div class="ap-override-field">
                            <div class="ap-override-label-row">
                                <label for="overrideDescription" class="ap-override-label" data-i18n="autopilot_override_field_label">
                                    ${window.i18n ? window.i18n.t('autopilot_override_field_label') : 'Libellé'}
                                </label>
                                <span class="ap-override-label-hint" data-i18n="autopilot_override_label_hint">
                                    ${window.i18n ? window.i18n.t('autopilot_override_label_hint') : 'Texte de l\'opération'}
                                </span>
                            </div>
                            <div class="ap-override-input-wrap">
                                <input type="text" id="overrideDescription" class="input-styled" autocomplete="off" onkeydown="if(event.key==='Enter') window.AutopilotView.submitOverride()">
                            </div>
                        </div>

                        <!-- Champ Catégorie -->
                        <div class="ap-override-field">
                            <div class="ap-override-label-row">
                                <label for="overrideCategory" class="ap-override-label" data-i18n="autopilot_override_field_category">
                                    ${window.i18n ? window.i18n.t('autopilot_override_field_category') : 'Catégorie'}
                                </label>
                                <span class="ap-override-label-hint" data-i18n="autopilot_override_cat_hint">
                                    ${window.i18n ? window.i18n.t('autopilot_override_cat_hint') : 'Classification budgétaire'}
                                </span>
                            </div>
                            <div style="display: flex; gap: 8px; align-items: center;">
                                <div id="overrideCategoryContainer" style="flex: 1;">
                                    ${window.CategoryPicker ? window.CategoryPicker.renderTriggerHtml({
                                        id: 'overrideCategory',
                                        value: '',
                                        allowedTypes: ['expense_var', 'expense_fixed'],
                                        direction: 'debit',
                                        inputClass: 'input-styled',
                                        placeholder: window.i18n ? (window.i18n.t('cat_picker_select') || '-- Catégorie --') : '-- Catégorie --'
                                    }) : `<input type="text" id="overrideCategory" class="input-styled" placeholder="${window.i18n ? window.i18n.t('autopilot_override_category_placeholder') : 'Catégorie'}">`}
                                </div>
                                <button type="button" 
                                        id="btnOverrideAiClassify" 
                                        class="ap-override-ai-btn" 
                                        onclick="window.AutopilotView.classifyOverrideWithAI(this)" 
                                        title="${window.i18n ? (window.i18n.t('smart_label_ai_suggest_cat_tooltip') || 'Suggérer la catégorie avec l\'IA') : 'Suggérer la catégorie avec l\'IA'}">
                                    ${this._icons.sparkles}
                                </button>
                            </div>
                        </div>

                        <!-- Champ Montant -->
                        <div class="ap-override-field">
                            <div class="ap-override-label-row">
                                <label for="overrideAmount" class="ap-override-label" data-i18n="autopilot_override_field_amount">
                                    ${window.i18n ? window.i18n.t('autopilot_override_field_amount') : 'Montant (€)'}
                                </label>
                                <span class="ap-override-label-hint" data-i18n="autopilot_override_amount_hint">
                                    ${window.i18n ? window.i18n.t('autopilot_override_amount_hint') : 'Montant absolu'}
                                </span>
                            </div>
                            <div class="ap-override-input-wrap">
                                <input type="number" id="overrideAmount" step="0.01" class="input-styled privacy-blur" style="padding-right: 32px; font-weight: 600;" onkeydown="if(event.key==='Enter') window.AutopilotView.submitOverride()">
                                <span class="ap-override-input-icon" style="font-weight: 700;">€</span>
                            </div>
                        </div>

                        <!-- Paiement via un intermédiaire (PayPal…) : explication à la place de la case -->
                        <div id="overrideGatewayNote" class="gw-note" style="display: none;"></div>

                        <!-- Carte Option Mémorisation Règle -->
                        <label class="ap-override-rule-card" id="overrideLearnCard" for="overrideLearnRule">
                            <input type="checkbox" id="overrideLearnRule" checked>
                            <div>
                                <span class="ap-override-rule-title" data-i18n="autopilot_override_learn_rule">
                                    ${window.i18n ? window.i18n.t('autopilot_override_learn_rule') : 'Mémoriser cette règle pour les futures opérations similaires'}
                                </span>
                                <span class="ap-override-rule-desc" data-i18n="autopilot_override_learn_rule_desc">
                                    ${window.i18n ? window.i18n.t('autopilot_override_learn_rule_desc') : 'Enregistre automatiquement cette correspondance dans l\'Atelier pour les prochains relevés bancaires.'}
                                </span>
                            </div>
                        </label>
                    </div>

                    <!-- Pied de page / Actions -->
                    <div class="ap-override-footer">
                        <button type="button" class="btn btn-secondary" onclick="window.AutopilotView.closeOverrideModal()" data-i18n="btn_cancel">
                            ${window.i18n ? window.i18n.t('btn_cancel') : 'Annuler'}
                        </button>
                        <button type="button" id="btnSubmitOverride" class="btn btn-primary" onclick="window.AutopilotView.submitOverride()" style="display: inline-flex; align-items: center; gap: 6px;">
                            ${this._icons.save}
                            <span data-i18n="btn_save">${window.i18n ? window.i18n.t('btn_save') : 'Enregistrer'}</span>
                        </button>
                    </div>
                </div>
            </div>
        `;
    },

    async init() {
        // Mark visited on load to clear notification badge (en arrière-plan sans bloquer le rendu)
        API.post('/api/autopilot/mark-visited', {}, { silent: true })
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

    _nextExecTimer: null,
    _targetNextExecEnd: null,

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
            const status = await API.get('/api/autopilot/status');
            this._status = status;
            this.renderStatus(status);
        } catch (e) {
            console.warn('[AutopilotView] Erreur chargement statut:', e);
        }
    },

    _syncTrackingTimer: null,
    _isTrackingActiveSync: false,
    _lastKnownExecutionAt: null,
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
                    API.get('/api/autopilot/status', { silent: true }).catch(() => null),
                    API.get('/api/bank-sync/status', { silent: true }).catch(() => null)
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
                    this._lastKnownExecutionAt = newLastExec;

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
                this._syncTrackingTimer = setTimeout(poll, 1500);
            }
        };

        this._syncTrackingTimer = setTimeout(poll, 1200);
    },

    _stopActiveSyncTracker() {
        this._isTrackingActiveSync = false;
        this._sawSyncRunning = false;
        if (this._syncTrackingTimer) {
            clearTimeout(this._syncTrackingTimer);
            this._syncTrackingTimer = null;
        }
    },

    async onCylonScannerClick(event) {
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
                launched = await window.BankSyncView.triggerBackgroundSyncNow();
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

    startNextExecCountdown(status) {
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
        if (status?.is_syncing || (remSecFromStatus !== null && remSecFromStatus <= 0)) {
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

        const formatRem = (seconds) => {
            if (seconds <= 0) return window.i18n ? window.i18n.t('autopilot_sync_running') : 'Relevé en cours...';
            const hrs = Math.floor(seconds / 3600);
            const mins = Math.floor((seconds % 3600) / 60);
            const secs = Math.floor(seconds % 60);
            if (hrs > 0) {
                return `${hrs}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`;
            }
            if (mins > 0) {
                return `${mins}m ${secs.toString().padStart(2, '0')}s`;
            }
            return `${secs}s`;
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
            const diffMs = this._targetNextExecEnd - Date.now();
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
        this._nextExecTimer = setInterval(updateTick, 1000);
    },

    renderStatus(status) {
        const isEnabled = !!status.is_enabled;

        const masterSwitch = document.getElementById('apMasterSwitch');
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
                const totalBriques = window.OmniBankReact.automationCount;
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
            const kpis = await API.get('/api/autopilot/kpis');
            this._kpis = kpis;
            this.renderKPIs(kpis);
        } catch (e) {
            console.warn('[AutopilotView] Erreur chargement KPIs:', e);
        }
    },

    renderKPIs(kpis) {
        window.app.mountedScreen?.updateCounters?.(kpis);
        this.updateSummaryPills();
    },

    async applyThresholdToExisting(val) {
        try {
            const res = await API.put('/api/autopilot/threshold', {
                threshold: val,
                apply_to_existing: true
            });
            const applied = res.applied_count || 0;
            showToast(window.i18n ? window.i18n.t('autopilot_toast_threshold_applied').replace('{val}', val).replace('{applied}', applied) : `Seuil fixé à ${val}%. ${applied} écriture(s) mise(s) à jour.`, 'success');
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

    async saveThreshold(val) {
        try {
            const num = parseFloat(val);
            await API.put('/api/autopilot/threshold', { threshold: num });
            showToast(window.i18n ? window.i18n.t('autopilot_toast_threshold_saved').replace('{num}', num) : `Seuil de tolérance fixé à ${num}%`, 'success');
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

    async toggleSubtoggle(key, enabled) {
        try {
            const res = await API.post('/api/autopilot/subtoggle', { key, enabled });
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

    async applyPreset(presetName) {
        try {
            const res = await API.post('/api/autopilot/preset', { preset: presetName });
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

    async loadReviewQueue() {
        const container = document.getElementById('apReviewListContainer');
        if (!container) return;

        const request = ++this._reviewRequest;
        try {
            const res = await API.get('/api/autopilot/review-queue');
            if (!container.isConnected || request !== this._reviewRequest) return;
            this._reviewQueue = Array.isArray(res) ? res : (res && res.items ? res.items : []);
            window.app.mountedScreen.updateReview(this._reviewQueue);
            this.updateSummaryPills();
            // L'IA complète des opérations en arrière-plan : la liste se met à jour d'elle-même pendant ce temps
            clearTimeout(this._aiPendingTimer);
            if (this._reviewQueue.some(i => i.ai_pending)) {
                this._aiPendingTimer = setTimeout(() => this.loadReviewQueue(), 4000);
            }
        } catch (e) {
            console.warn('[AutopilotView] Erreur chargement file de revue:', e);
            if (container.isConnected && request === this._reviewRequest) window.app.mountedScreen.updateReview([], true);
        }
    },

    async validateReviewItem(txId) {
        try {
            await API.post(`/api/autopilot/review/${txId}/validate?force_keep_current=true`, {});
            showToast(window.i18n ? (window.i18n.t('autopilot_review_validated') || 'Opération confirmée avec succès') : 'Opération confirmée avec succès', 'success');
            await this.refresh();
            if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                window.app.updateAutopilotBadge();
            }
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
            window.dispatchEvent(new CustomEvent('transactions_updated'));
        } catch (e) {
            showToast(window.i18n ? window.i18n.t('autopilot_toast_validate_error') : 'Erreur lors de la validation', 'error');
        }
    },

    promptInlineLinkConfirm(btn, txId, forecastId) {
        const parent = btn.closest('.candidate-forecast-btn-wrap') || btn.closest('.candidate-forecast-action') || btn.parentElement;
        if (!parent) return;
        if (!parent._origHtml) {
            parent._origHtml = parent.innerHTML;
        }
        const promptText = window.i18n ? (window.i18n.t('autopilot_review_prompt_link_q') || 'Lier à la prévision ?') : 'Lier à la prévision ?';
        parent.innerHTML = `
            <div style="display: inline-flex; align-items: center; justify-content: center; gap: 5px; background: rgba(16, 185, 129, 0.12); padding: 2px 7px; border-radius: 6px; border: 1px solid rgba(16, 185, 129, 0.3); flex-shrink: 0; white-space: nowrap;" onclick="event.stopPropagation();">
                <span style="font-size: 12px; font-weight: 600; color: #10b981; white-space: nowrap;">${promptText}</span>
                <button type="button" class="btn btn-success btn-sm" style="font-size: 12px; font-weight: 700; padding: 2px 7px; background: #10b981; color: white; border: none; border-radius: 4px; cursor: pointer; line-height: 1.2; white-space: nowrap;" onclick="event.stopPropagation(); window.AutopilotView.linkReviewItem(${txId}, ${forecastId}, this)">${window.i18n.t('autopilot_review_btn_link_confirm')}</button>
                <button type="button" class="btn btn-secondary btn-sm" style="font-size: 12px; padding: 2px 6px; border-radius: 4px; cursor: pointer; line-height: 1.2; white-space: nowrap;" onclick="event.stopPropagation(); window.AutopilotView.cancelInlineLinkConfirm(this)">✕</button>
            </div>
        `;
    },

    cancelInlineLinkConfirm(btn) {
        const container = btn.closest('.candidate-forecast-btn-wrap') || btn.closest('.candidate-forecast-action') || btn.parentElement?.parentElement;
        if (container && container._origHtml) {
            container.innerHTML = container._origHtml;
            delete container._origHtml;
        }
    },

    async linkReviewItem(txId, targetForecastId, btn) {
        try {
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '...';
            }
            const res = await API.post(`/api/autopilot/review/${txId}/link`, {
                target_forecast_id: targetForecastId,
                learn_rule: true
            });
            this.closeOverrideModal();
            showToast(res.message || (window.i18n ? window.i18n.t('autopilot_toast_link_success') : 'Opération liée à la prévision avec succès'), 'success');
            await this.refresh();
            if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                window.app.updateAutopilotBadge();
            }
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
            window.dispatchEvent(new CustomEvent('transactions_updated'));
        } catch (e) {
            showToast(window.i18n ? window.i18n.t('autopilot_toast_link_error') : 'Erreur lors de la liaison avec la prévision', 'error');
            if (btn) {
                btn.disabled = false;
                const linkBtnText = window.i18n ? (window.i18n.t('autopilot_review_btn_link_short') || 'Lier') : 'Lier';
                btn.innerHTML = `${this._icons.link} <span>${linkBtnText}</span>`;
            }
        }
    },

    onHeroSwitchClick(event) {
        if (event) event.preventDefault();
        const checkbox = document.getElementById('apMasterSwitch');
        const nextState = !this._status?.is_enabled;
        if (checkbox) checkbox.checked = nextState;
        this.toggleMasterSwitch(nextState);
    },

    showEngagementHud() {
        window.app.mountedScreen?.showMission?.(this._status);
        // Trigger pulse on left performance panel
        const kpiPanel = document.querySelector('.ap-kpi-panel');
        if (kpiPanel) {
            kpiPanel.classList.remove('ap-panel-engaged');
            void kpiPanel.offsetWidth; // force DOM reflow
            kpiPanel.classList.add('ap-panel-engaged');
        }

    },

    async toggleMasterSwitch(enabled) {
        try {
            const status = await API.post('/api/autopilot/toggle', { enabled });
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

    async loadDecisions() {
        const feed = document.getElementById('apDecisionsFeed');
        if (!feed) return;

        const request = ++this._feedRequest;
        try {
            const params = window.OmniBankReact.decisionParams(this._feedQuery, this._pageSize);
            const [res, points] = await Promise.all([
                API.get(`/api/autopilot/decisions?${params.toString()}`),
                API.get('/api/autopilot/restore-points').catch(() => [])
            ]);
            if (!feed.isConnected || request !== this._feedRequest) return;
            this._restorePoints = points || [];
            this._decisions = res.items || [];
            this._totalDecisions = res.total || 0;
            this._batches = window.OmniBankReact.decisionBatches(this._decisions, this._restorePoints,
                item => window.OmniBankReact.decisionRow(item, window.i18n.currentLang, key => window.i18n.t(key), formatCurrency));
            this.updateFeedControls();
        } catch (e) {
            if (!feed.isConnected || request !== this._feedRequest) return;
            this._batches = 'failed';
            this.updateFeedControls();
        }
    },

    inspectDecisionEntity(decisionId) {
        const d = this._decisions.find(x => x.id === decisionId);
        if (!d) return;

        const snap = d.details || {};
        const entityType = d.entity_type;
        const decisionType = d.decision_type;

        if (entityType === 'transaction' || decisionType === 'reconciliation' || decisionType === 'new_entry' || decisionType === 'transfer_link') {
            const txId = d.entity_id || snap.created_tx_id || snap.matched_db_id || (snap.bank_tx && snap.bank_tx.matched_db_id);
            if (!txId) {
                showToast(window.i18n.t('autopilot_inspect_tx_not_found') || 'Identifiant de transaction introuvable.', 'warning');
                return;
            }
            if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = txId;
            if (window.TimelineView) window.TimelineView._pendingHighlightTxId = txId;
            if (window.OverviewView) window.OverviewView._pendingHighlightTxId = txId;
            if (window.app && typeof window.app.loadView === 'function') {
                window.app.loadView('all_operations');
            }
        } else if (entityType === 'budget' || (decisionType && decisionType.startsWith('budget_'))) {
            const budgetId = d.entity_id || snap.budget_id || snap.target_budget_id;
            const budgetName = snap.budget_name || snap.target_budget_name || d.label;
            if (window.BudgetsView) {
                window.BudgetsView._pendingHighlightId = budgetId;
                window.BudgetsView._pendingHighlightName = budgetName;
            }
            if (window.app && typeof window.app.loadView === 'function') {
                window.app.loadView('budgets');
            }
        } else if (entityType === 'recurrence' || entityType === 'recurrence_template' || (decisionType && decisionType.startsWith('recurrence_'))) {
            const templateId = d.entity_id || snap.template_id;
            if (window.RecurrenceView) {
                window.RecurrenceView._pendingHighlightTemplateId = templateId;
            }
            if (window.app && typeof window.app.loadView === 'function') {
                window.app.loadView('recurrences');
                setTimeout(() => {
                    if (window.RecurrenceView && typeof window.RecurrenceView.scrollToAndHighlightTemplate === 'function') {
                        window.RecurrenceView.scrollToAndHighlightTemplate(templateId);
                    }
                }, 250);
            }
        } else {
            showToast(window.i18n.t('autopilot_inspect_unknown') || 'Type d\'élément non navigable directement.', 'info');
        }
    },

    feedProps() {
        return {
            query: this._feedQuery, pageSize: this._pageSize, total: this._totalDecisions,
            batches: this._batches, lang: window.i18n.currentLang, t: key => window.i18n.t(key),
            restore: id => this.openRestoreDialog(id),
            rollback: (id, button) => this.rollbackCycle(id, button),
            runDecision: (command, id) => this[command](id),
            openTransaction: id => {
                if (window.AllOperationsView) window.AllOperationsView._pendingHighlightTxId = id;
                window.app.loadView('all_operations');
            },
            change: query => {
                this._feedQuery = query;
                this.updateFeedControls();
                this.loadDecisions();
            },
        };
    },

    updateFeedControls() {
        window.app.mountedScreen?.updateFeed?.(this.feedProps());
    },

    async rollbackDecision(decisionId, btn) {
        const title = window.i18n ? window.i18n.t('title_confirmation') : 'Confirmation';
        const msg = window.i18n ? window.i18n.t('autopilot_confirm_rollback_decision') : 'Confirmer l\'annulation de cette décision ?';
        if (await showInlineConfirm(title, msg)) {
            try {
                const res = await API.post(`/api/autopilot/decisions/${decisionId}/rollback`, {});
                // Une opération acceptée revient dans « Opérations à vérifier » pour y être corrigée ; une liaison
                // défaite y envoie la ligne de la banque qu'elle libère
                const line = res.line_to_review;
                const doneMsg = line
                    ? window.i18n.t('autopilot_toast_line_to_review')
                        .replace('{desc}', line.description || '').replace('{amount}', formatCurrency(line.income ? line.amount : -line.amount))
                    : res.sent_to_review
                        ? window.i18n.t('autopilot_toast_sent_to_review')
                        : (res.message || (window.i18n ? window.i18n.t('autopilot_toast_decision_undone') : 'Décision annulée'));
                showToast(doneMsg, 'success', line ? 6000 : undefined);
                await this.refresh();
                window.dispatchEvent(new CustomEvent('autopilot_updated'));
                window.dispatchEvent(new CustomEvent('transactions_updated'));
            } catch (e) {
                showToast(window.i18n ? window.i18n.t('autopilot_toast_rollback_error') : 'Échec de l\'annulation', 'error');
            }
        }
    },

    async unlinkManualForecast(decisionId, btn) {
        const title = window.i18n ? window.i18n.t('title_confirmation') : 'Confirmation';
        const msg = window.i18n ? (window.i18n.t('autopilot_confirm_unlink_forecast') || 'Délier cette opération et rétablir l\'écriture d\'origine ?') : 'Délier cette opération et rétablir l\'écriture d\'origine ?';
        if (await showInlineConfirm(title, msg)) {
            try {
                const res = await API.post(`/api/autopilot/decisions/${decisionId}/unlink-forecast`, {});
                showToast(res.message || (window.i18n ? window.i18n.t('autopilot_toast_decision_undone') : 'Opération déliée et écriture d\'origine rétablie'), 'success');
                await this.refresh();
                window.dispatchEvent(new CustomEvent('autopilot_updated'));
                window.dispatchEvent(new CustomEvent('transactions_updated'));
            } catch (e) {
                showToast(window.i18n ? window.i18n.t('autopilot_toast_rollback_error') : 'Échec du déliement de l\'opération', 'error');
            }
        }
    },

    async unpointDecision(decisionId, btn) {
        const title = window.i18n ? window.i18n.t('title_confirmation') : 'Confirmation';
        const msg = window.i18n ? window.i18n.t('autopilot_confirm_unpoint') : 'Dépointer cette transaction et rétablir la prévision ?';
        if (await showInlineConfirm(title, msg)) {
            try {
                const res = await API.post(`/api/autopilot/decisions/${decisionId}/unpoint`, {});
                showToast(res.message || (window.i18n ? window.i18n.t('autopilot_toast_unpoint_success') : 'Transaction dépointée'), 'success');
                await this.refresh();
                window.dispatchEvent(new CustomEvent('autopilot_updated'));
                window.dispatchEvent(new CustomEvent('transactions_updated'));
            } catch (e) {
                showToast(window.i18n ? window.i18n.t('autopilot_toast_unpoint_error') : 'Échec du dépointage', 'error');
            }
        }
    },

    async rollbackCycle(batchId, btn) {
        const title = window.i18n ? window.i18n.t('title_confirmation') : 'Confirmation';
        const msg = window.i18n ? (window.i18n.t('autopilot_confirm_rollback_batch') || "Annuler l'intégralité du lot {batchId} et le renvoyer dans le Sas d'attente ?").replace('{batchId}', batchId.substring(0, 8)) : `Annuler l'intégralité du lot ${batchId.substring(0, 8)} et le renvoyer dans le Sas d'attente ?`;
        if (await showInlineConfirm(title, msg)) {
            try {
                const res = await API.post(`/api/autopilot/rollback-cycle/${batchId}`, {});
                showToast(res.message || (window.i18n ? window.i18n.t('autopilot_toast_batch_rollback_success') : 'Lot annulé et renvoyé dans le Sas'), 'success');
                await this.refresh();
                window.dispatchEvent(new CustomEvent('autopilot_updated'));
                window.dispatchEvent(new CustomEvent('transactions_updated'));
            } catch (e) {
                showToast(window.i18n ? window.i18n.t('autopilot_toast_batch_rollback_error') : 'Échec du rollback de lot', 'error');
            }
        }
    },

    async openRestoreDialog(preselectId = null) {
        const screenAtOpen = window.app.mountedScreen;
        let points = this._restorePoints;
        try {
            points = await API.get('/api/autopilot/restore-points');
            this._restorePoints = points;
        } catch (e) { /* liste déjà chargée */ }
        if (window.app.mountedScreen !== screenAtOpen) return;
        const title = window.i18n.t('autopilot_restore_title');
        if (!points || points.length === 0) {
            await showInlineMessage(title, window.i18n.t('autopilot_restore_none'));
            return;
        }
        const container = document.createElement('div');
        const selected = { pointId: preselectId || points[0].id, replay: true };
        let choice = selected;
        const screen = window.OmniBankReact.mountRestoreOptions(container, {
            points, selected, change: next => { choice = next; },
            t: key => window.i18n.t(key), tp: (key, params) => window.i18n.tp(key, params),
        });
        try {
            if (!(await showInlineConfirm(title, container))) return;
        } finally {
            screen.unmount();
        }
        const { pointId, replay } = choice;
        try {
            const res = await API.post(`/api/autopilot/restore-points/${encodeURIComponent(pointId)}/restore`, { replay });
            const when = res.restored_at ? new Date(res.restored_at).toLocaleString() : '';
            const msg = res.replayed
                ? window.i18n.tp('autopilot_restore_done_replay', { date: when, count: res.replayed.lines })
                : window.i18n.tp('autopilot_restore_done', { date: when });
            sessionStorage.setItem('omnibank_restore_notice', msg);
            window.location.reload();
        } catch (e) {
            showToast(window.i18n.t('autopilot_restore_error'), 'error');
        }
    },

    async editDecision(decisionId) {
        const d = (this._decisions || []).find(x => x.id === decisionId);
        let txId = d ? d.entity_id : null;
        if (!txId && d && d.details) {
            txId = d.details.created_tx_id || d.details.matched_db_id || (d.details.bank_tx && d.details.bank_tx.matched_db_id);
        }

        if (txId && window.FormView) {
            try {
                const tx = await API.get(`/api/transactions/${txId}`);
                if (tx) {
                    await window.FormView.openEdit(tx, {
                        autopilotContext: {
                            decisionId: decisionId,
                            batchId: d?.batch_id,
                            label: d?.label,
                            category: d?.category
                        }
                    });
                    return;
                }
            } catch (e) {
                console.warn('[AutopilotView] Erreur chargement transaction unifiée:', e);
            }
        }

        // Fallback historique si transaction introuvable
        const label = d?.label || '';
        const category = d?.category || '';
        const amount = parseFloat(d?.amount) || 0;
        this.openOverrideModal(decisionId, label, category, amount);
    },

    async openOverrideModal(decisionId, label, category, amount) {
        const modal = document.getElementById('apOverrideModal');
        if (!modal) return;

        const modeInput = document.getElementById('overrideMode');
        const txIdInput = document.getElementById('overrideTxId');
        const decIdInput = document.getElementById('overrideDecisionId');
        const tfInput = document.getElementById('overrideTargetForecastId');
        if (modeInput) modeInput.value = 'decision';
        if (decIdInput) decIdInput.value = decisionId;
        if (txIdInput) txIdInput.value = '';
        if (tfInput) tfInput.value = '';

        const candContainer = document.getElementById('overrideCandidateForecastsContainer');
        if (candContainer) {
            candContainer.style.display = 'none';
            candContainer.innerHTML = '';
        }

        const titleEl = modal.querySelector('.ap-override-title');
        const subTitleEl = modal.querySelector('.ap-override-subtitle');
        if (titleEl) titleEl.textContent = window.i18n ? (window.i18n.t('autopilot_override_modal_title') || 'Corriger la décision Auto-Pilote') : 'Corriger la décision Auto-Pilote';
        if (subTitleEl) subTitleEl.textContent = window.i18n ? (window.i18n.t('autopilot_override_modal_subtitle') || 'Ajustez le libellé, la catégorie ou le montant retenus par le moteur') : 'Ajustez le libellé, la catégorie ou le montant retenus par le moteur';

        document.getElementById('overrideDescription').value = label || '';
        document.getElementById('overrideAmount').value = Math.abs(amount || 0);
        
        const checkEl = document.getElementById('overrideLearnRule');
        if (checkEl) checkEl.checked = true;
        if (window.GatewayHint) {
            window.GatewayHint.apply(((this._decisions || []).find(x => x.id === Number(decisionId)) || {}).raw_label, checkEl,
                document.getElementById('overrideLearnCard'), document.getElementById('overrideGatewayNote'));
        }

        // Ensure categories list is loaded for CategoryPicker
        if (!window.app?.categoriesList || window.app.categoriesList.length === 0) {
            try {
                window.app = window.app || {};
                window.app.categoriesList = await API.get('/api/categories/');
            } catch (e) {
                window.app.categoriesList = [];
            }
        }

        // Determine direction and allowed types
        let isDebit = (amount < 0);
        if (window.CategoryPicker && typeof window.CategoryPicker._findCategory === 'function') {
            const catObj = window.CategoryPicker._findCategory(category);
            if (catObj) {
                if (catObj.type === 'expense_var' || catObj.type === 'expense_fixed') isDebit = true;
                else if (catObj.type === 'income') isDebit = false;
            }
        }
        this._currentOverrideTxType = isDebit ? 'expense_var' : 'income';
        const allowedTypes = isDebit ? ['expense_var', 'expense_fixed'] : ['income'];
        const direction = isDebit ? 'debit' : 'credit';

        // Render CategoryPicker trigger into container
        const catContainer = document.getElementById('overrideCategoryContainer');
        if (catContainer && window.CategoryPicker) {
            catContainer.innerHTML = window.CategoryPicker.renderTriggerHtml({
                id: 'overrideCategory',
                value: category || '',
                allowedTypes: allowedTypes,
                direction: direction,
                inputClass: 'input-styled',
                placeholder: window.i18n ? (window.i18n.t('cat_picker_select') || '-- Catégorie --') : '-- Catégorie --'
            });
            window.CategoryPicker.setValue('overrideCategory', category || '', false);
        } else if (catContainer) {
            catContainer.innerHTML = `
                <input type="text" id="overrideCategory" class="input-styled" value="${escapeHtml(category || '')}" placeholder="${window.i18n ? window.i18n.t('autopilot_override_category_placeholder') : 'Catégorie'}">
            `;
        }

        modal.style.display = 'flex';

        const aiBtn = document.getElementById('btnOverrideAiClassify');
        const isAiActive = Boolean(window.app?.config?.enable_ai === 'true' || window.app?.config?.enable_ai === true);
        if (aiBtn) {
            aiBtn.title = isAiActive
                ? (window.i18n ? (window.i18n.t('smart_label_ai_suggest_cat_tooltip') || 'Suggérer la catégorie avec l\'IA') : 'Suggérer la catégorie avec l\'IA')
                : (window.i18n ? (window.i18n.t('smart_label_auto_classify_tooltip') || 'Suggérer la catégorie automatiquement') : 'Suggérer la catégorie automatiquement');
        }

        // Keyboard handler (Escape to close)
        if (this._overrideEscHandler) {
            window.removeEventListener('keydown', this._overrideEscHandler);
        }
        this._overrideEscHandler = (e) => {
            const catPop = document.getElementById('categoryPickerPopover');
            if (catPop && catPop.style.display !== 'none') {
                return;
            }
            if (e.key === 'Escape') {
                this.closeOverrideModal();
            }
        };
        window.addEventListener('keydown', this._overrideEscHandler);

        // Autofocus and select description
        setTimeout(() => {
            const input = document.getElementById('overrideDescription');
            if (input) {
                input.focus();
                input.select();
            }
        }, 50);
    },

    onCandidateCardClick(cardEl) {
        if (!cardEl) return;
        const forecastId = parseInt(cardEl.dataset.forecastId, 10);
        const desc = cardEl.dataset.desc || '';
        const cat = cardEl.dataset.cat || '';
        const amount = parseFloat(cardEl.dataset.amount) || 0;
        this.selectCandidateForecastForOverride(forecastId, desc, cat, amount, cardEl);
    },

    selectCandidateForecastForOverride(forecastId, desc, cat, amount, cardEl) {
        const tfInput = document.getElementById('overrideTargetForecastId');
        if (tfInput) tfInput.value = forecastId;
        const descInput = document.getElementById('overrideDescription');
        if (descInput) descInput.value = desc;
        if (cat && window.CategoryPicker) {
            window.CategoryPicker.setValue('overrideCategory', cat, true);
        }

        const allCards = document.querySelectorAll('.candidate-forecast-card');
        allCards.forEach(c => {
            c.style.borderColor = 'var(--border-color)';
            c.style.background = 'var(--bg-surface)';
        });
        if (cardEl) {
            cardEl.style.borderColor = 'var(--accent)';
            cardEl.style.background = 'rgba(99, 102, 241, 0.08)';
        }

        showToast(window.i18n ? window.i18n.t('autopilot_toast_forecast_selected').replace('{desc}', desc) : `Prévision '${desc}' sélectionnée pour fusion (cliquez sur "🔗 Lier" ou "Enregistrer")`, 'info');
    },

    async openReviewModal(txId, label, category, amount) {
        if (txId && window.FormView) {
            try {
                const tx = await API.get(`/api/transactions/${txId}`);
                if (tx) {
                    await window.FormView.openEdit(tx, {
                        autopilotContext: {
                            txId: txId,
                            isReview: true,
                            label: label || tx.description,
                            category: category !== undefined ? category : tx.category
                        }
                    });
                    return;
                }
            } catch (e) {
                console.warn('[AutopilotView] Erreur ouverture FormView pour revue:', e);
            }
        }

        if (!this._reviewQueue || this._reviewQueue.length === 0) {
            try {
                this._reviewQueue = await API.get('/api/autopilot/review-queue') || [];
            } catch (e) {
                // ignore
            }
        }
        let item = (this._reviewQueue || []).find(x => x.id === txId);
        if (!item && (!label || category === undefined || amount === undefined)) {
            try {
                const res = await API.get(`/api/transactions/${txId}`);
                if (res) {
                    item = {
                        id: res.id,
                        description: res.description,
                        category: res.category,
                        amount: res.amount,
                        type: res.type
                    };
                }
            } catch (e) {
                console.warn('[AutopilotView] Impossible de charger transaction:', e);
            }
        }

        const modal = document.getElementById('apOverrideModal');
        if (!modal) return;

        const modeInput = document.getElementById('overrideMode');
        const txIdInput = document.getElementById('overrideTxId');
        const decIdInput = document.getElementById('overrideDecisionId');
        const tfInput = document.getElementById('overrideTargetForecastId');
        if (modeInput) modeInput.value = 'review';
        if (txIdInput) txIdInput.value = txId;
        if (decIdInput) decIdInput.value = '';
        if (tfInput) tfInput.value = '';

        // Render candidate forecasts if available
        const candContainer = document.getElementById('overrideCandidateForecastsContainer');
        if (candContainer) {
            if (item && item.candidate_forecasts && item.candidate_forecasts.length > 0) {
                candContainer.style.display = 'block';
                candContainer.innerHTML = `
                    <div style="background: rgba(99,102,241,0.06); border: 1px solid rgba(99,102,241,0.25); border-radius: 10px; padding: 12px 14px; margin-bottom: 14px;">
                        <div style="font-size: 12px; font-weight: 700; color: var(--accent); margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
                            <span style="display: inline-flex; align-items: center; color: var(--accent);">${this._icons.link}</span> <span data-i18n="autopilot_override_forecast_candidates_title">${window.i18n ? window.i18n.t('autopilot_override_forecast_candidates_title') : 'Prévision(s) récurrente(s) suggérée(s) pour fusion :'}</span>
                        </div>
                        <div style="display: flex; flex-direction: column; gap: 8px;">
                            ${item.candidate_forecasts.map(cf => `
                                <div class="candidate-forecast-card" data-forecast-id="${cf.id}" data-desc="${escapeHtml(cf.description)}" data-cat="${escapeHtml(cf.category || '')}" data-amount="${cf.amount}" style="padding: 10px 14px; background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: 8px; display: flex; justify-content: space-between; align-items: center; cursor: pointer; transition: all 0.15s ease; gap: 14px;" onclick="window.AutopilotView.onCandidateCardClick(this)" title="${window.i18n ? window.i18n.t('autopilot_override_forecast_select_title') : 'Sélectionner pour fusionner avec cette prévision'}">
                                    <div style="flex: 1; min-width: 0;">
                                        <div style="font-weight: 600; font-size: 13px; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(cf.description)}</div>
                                        <div style="font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px;">${window.i18n ? window.i18n.t('autopilot_override_forecast_candidate_due').replace('{date}', cf.date_operation || cf.date || '—').replace('{category}', escapeHtml(cf.category || '—')) : `Prévu le ${cf.date_operation || cf.date || '—'} • Catégorie : ${escapeHtml(cf.category || '—')}`}</div>
                                    </div>
                                    <div class="candidate-forecast-action" style="display: flex; align-items: center; gap: 10px; flex-shrink: 0;">
                                        <span class="privacy-blur" style="font-weight: 700; font-size: 13px; color: var(--accent); white-space: nowrap;">${Number(cf.amount).toFixed(2)} €</span>
                                        <span class="candidate-forecast-btn-wrap" style="display: inline-flex; align-items: center;">
                                            <button type="button" class="btn btn-primary btn-sm" style="font-size: 12px; font-weight: 700; padding: 5px 12px; display: inline-flex; align-items: center; gap: 4px; background: var(--accent); color: white; border: none; border-radius: 6px; cursor: pointer;" onclick="event.stopPropagation(); window.AutopilotView.promptInlineLinkConfirm(this, ${txId}, ${cf.id})">
                                                ${this._icons.link} <span>Lier</span>
                                            </button>
                                        </span>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            } else {
                candContainer.style.display = 'none';
                candContainer.innerHTML = '';
            }
        }

        const finalLabel = label || (item ? item.description : '');
        const finalCategory = category !== undefined ? category : (item ? item.category : '');
        const finalAmount = amount !== undefined ? amount : (item ? item.amount : 0);

        document.getElementById('overrideDescription').value = finalLabel || '';
        document.getElementById('overrideAmount').value = Math.abs(finalAmount || 0);

        const checkEl = document.getElementById('overrideLearnRule');
        if (checkEl) checkEl.checked = true;
        if (window.GatewayHint) {
            window.GatewayHint.apply(item ? item.raw_description : '', checkEl,
                document.getElementById('overrideLearnCard'), document.getElementById('overrideGatewayNote'));
        }

        // Update modal title for review
        const titleEl = modal.querySelector('.ap-override-title');
        const subTitleEl = modal.querySelector('.ap-override-subtitle');
        if (titleEl) titleEl.textContent = window.i18n ? (window.i18n.t('autopilot_review_modal_title') || 'Vérifier / Corriger l\'opération') : 'Vérifier / Corriger l\'opération';
        if (subTitleEl) subTitleEl.textContent = window.i18n ? (window.i18n.t('autopilot_review_modal_subtitle') || 'Ajustez le libellé et la catégorie avant de valider l\'intégration.') : 'Ajustez le libellé et la catégorie avant de valider.';

        // Ensure categories list is loaded for CategoryPicker
        if (!window.app?.categoriesList || window.app.categoriesList.length === 0) {
            try {
                window.app = window.app || {};
                window.app.categoriesList = await API.get('/api/categories/');
            } catch (e) {
                window.app.categoriesList = [];
            }
        }

        let isDebit = (item && item.type) ? (item.type !== 'income') : ((item && item.amount !== undefined) ? (item.amount < 0) : ((amount !== undefined && amount !== 0) ? (amount < 0) : true));
        if (window.CategoryPicker && typeof window.CategoryPicker._findCategory === 'function') {
            const catObj = window.CategoryPicker._findCategory(finalCategory);
            if (catObj) {
                if (catObj.type === 'expense_var' || catObj.type === 'expense_fixed') isDebit = true;
                else if (catObj.type === 'income') isDebit = false;
            }
        }
        this._currentOverrideTxType = isDebit ? 'expense_var' : 'income';
        const allowedTypes = isDebit ? ['expense_var', 'expense_fixed'] : ['income'];
        const direction = isDebit ? 'debit' : 'credit';

        const catContainer = document.getElementById('overrideCategoryContainer');
        if (catContainer && window.CategoryPicker) {
            catContainer.innerHTML = window.CategoryPicker.renderTriggerHtml({
                id: 'overrideCategory',
                value: finalCategory || '',
                allowedTypes: allowedTypes,
                direction: direction,
                inputClass: 'input-styled',
                placeholder: window.i18n ? (window.i18n.t('cat_picker_select') || '-- Catégorie --') : '-- Catégorie --'
            });
            window.CategoryPicker.setValue('overrideCategory', finalCategory || '', false);
        } else if (catContainer) {
            catContainer.innerHTML = `
                <input type="text" id="overrideCategory" class="input-styled" value="${escapeHtml(finalCategory || '')}" placeholder="${window.i18n ? window.i18n.t('autopilot_override_category_placeholder') : 'Catégorie'}">
            `;
        }

        modal.style.display = 'flex';

        const aiBtn = document.getElementById('btnOverrideAiClassify');
        const isAiActive = Boolean(window.app?.config?.enable_ai === 'true' || window.app?.config?.enable_ai === true);
        if (aiBtn) {
            aiBtn.title = isAiActive
                ? (window.i18n ? (window.i18n.t('smart_label_ai_suggest_cat_tooltip') || 'Suggérer la catégorie avec l\'IA') : 'Suggérer la catégorie avec l\'IA')
                : (window.i18n ? (window.i18n.t('smart_label_auto_classify_tooltip') || 'Suggérer la catégorie automatiquement') : 'Suggérer la catégorie automatiquement');
        }

        if (this._overrideEscHandler) {
            window.removeEventListener('keydown', this._overrideEscHandler);
        }
        this._overrideEscHandler = (e) => {
            const catPop = document.getElementById('categoryPickerPopover');
            if (catPop && catPop.style.display !== 'none') return;
            if (e.key === 'Escape') this.closeOverrideModal();
        };
        window.addEventListener('keydown', this._overrideEscHandler);

        setTimeout(() => {
            const input = document.getElementById('overrideDescription');
            if (input) {
                input.focus();
                input.select();
            }
        }, 50);
    },

    closeOverrideModal() {
        const modal = document.getElementById('apOverrideModal');
        if (modal) modal.style.display = 'none';
        if (window.CategoryPicker) {
            window.CategoryPicker.close();
        }
        if (this._overrideEscHandler) {
            window.removeEventListener('keydown', this._overrideEscHandler);
            this._overrideEscHandler = null;
        }
    },

    async classifyOverrideWithAI(btnEl) {
        const descInput = document.getElementById('overrideDescription');
        const rawLabel = descInput ? descInput.value.trim() : '';
        if (!rawLabel) {
            showToast(window.i18n ? (window.i18n.t('smart_label_enter_name_first') || 'Veuillez saisir un libellé à classifier') : 'Veuillez saisir un libellé à classifier', 'warning');
            return;
        }

        const origHtml = btnEl ? btnEl.innerHTML : window.Icon('sparkle', 14);
        if (btnEl) {
            btnEl.innerHTML = window.Icon('hourglass', 14);
            btnEl.disabled = true;
        }

        const amountInput = document.getElementById('overrideAmount');
        const amountVal = amountInput ? parseFloat(amountInput.value) : null;

        try {
            const res = await API.post('/api/smart-labels/simulate', {
                raw_label: rawLabel,
                use_ai_fallback: true,
                tx_type: this._currentOverrideTxType || 'expense_var',
                amount: !isNaN(amountVal) ? amountVal : null
            });

            if (res) {
                const targetTxType = this._currentOverrideTxType || 'expense_var';
                const catObj = res.category ? (window.CategoryPicker?._findCategory(res.category) || (window.app?.categoriesList || []).find(c => c.name.toLowerCase() === res.category.toLowerCase())) : null;
                
                // Strict validation: category must be compatible with targetTxType
                const isIncomeType = (targetTxType === 'income');
                const isExpenseType = (targetTxType === 'expense_var' || targetTxType === 'expense_fixed');
                const isIncompatible = catObj && ((isIncomeType && catObj.type !== 'income') || (isExpenseType && catObj.type === 'income'));

                if (isIncompatible) {
                    showToast(`Catégorie « ${res.category} » incompatible avec une ${isIncomeType ? 'recette' : 'dépense'}`, 'warning');
                } else if (res.category && window.CategoryPicker) {
                    window.CategoryPicker.setValue('overrideCategory', res.category, true);
                    const isAiSource = (res.source === 'ai');
                    const successMsg = isAiSource
                        ? (window.i18n ? (window.i18n.t('smart_label_ai_suggested') || 'Classification IA appliquée') : 'Classification IA appliquée')
                        : (window.i18n ? (window.i18n.t('smart_label_suggested_success') || 'Catégorie suggérée appliquée') : 'Catégorie suggérée appliquée');
                    showToast(successMsg, 'success');
                } else if (res.category) {
                    const catInput = document.getElementById('overrideCategory');
                    if (catInput) catInput.value = res.category;
                    showToast(window.i18n ? (window.i18n.t('smart_label_suggested_success') || 'Catégorie suggérée appliquée') : 'Catégorie suggérée appliquée', 'success');
                } else {
                    showToast(window.i18n ? (window.i18n.t('smart_label_no_category_found') || 'Aucune catégorie correspondante trouvée') : 'Aucune catégorie correspondante trouvée', 'info');
                }
            }
        } catch (e) {
            showToast(window.i18n ? window.i18n.t('autopilot_toast_ai_error') : 'Erreur lors de la suggestion IA', 'error');
        } finally {
            if (btnEl) {
                btnEl.innerHTML = origHtml;
                btnEl.disabled = false;
            }
        }
    },

    async submitOverride() {
        const mode = document.getElementById('overrideMode')?.value || 'decision';
        const decisionId = document.getElementById('overrideDecisionId')?.value;
        const txId = document.getElementById('overrideTxId')?.value;
        const newDescription = document.getElementById('overrideDescription').value.trim();
        const newCategory = document.getElementById('overrideCategory').value.trim();
        const newAmount = parseFloat(document.getElementById('overrideAmount').value);
        const learnRule = document.getElementById('overrideLearnRule')?.checked ?? true;
        const submitBtn = document.getElementById('btnSubmitOverride');

        if (mode === 'review') {
            if (!txId) return;
            const targetForecastId = document.getElementById('overrideTargetForecastId')?.value ? parseInt(document.getElementById('overrideTargetForecastId').value, 10) : null;
            try {
                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.classList.add('is-loading');
                }
                const res = await API.post(`/api/autopilot/review/${txId}/update`, {
                    description: newDescription || null,
                    category: newCategory || null,
                    amount: isNaN(newAmount) ? null : newAmount,
                    target_forecast_id: targetForecastId,
                    learn_rule: learnRule
                });
                if (res && res.propagated > 0) {
                    const n = res.propagated;
                    showToast(window.i18n && window.i18n.tp ? window.i18n.tp('autopilot_review_propagated', { count: n }) : `${n} opération(s) à vérifier ajustée(s) d'après votre correction`, 'info');
                }
                showToast(res.message || (window.i18n ? (window.i18n.t('autopilot_review_updated') || 'Opération corrigée avec succès') : 'Opération corrigée avec succès'), 'success');
                this.closeOverrideModal();
                await this.refresh();
                if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                    window.app.updateAutopilotBadge();
                }
                window.dispatchEvent(new CustomEvent('autopilot_updated'));
                window.dispatchEvent(new CustomEvent('transactions_updated'));
            } catch (e) {
                showToast(window.i18n ? window.i18n.t('autopilot_toast_update_error') : 'Erreur lors de la mise à jour de l\'opération', 'error');
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.classList.remove('is-loading');
                }
            }
            return;
        }

        if (!decisionId) return;

        try {
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.classList.add('is-loading');
            }
            const res = await API.post(`/api/autopilot/decisions/${decisionId}/override`, {
                new_description: newDescription || null,
                new_category: newCategory || null,
                new_amount: isNaN(newAmount) ? null : newAmount,
                learn_rule: learnRule
            });
            showToast(res.message || (window.i18n ? window.i18n.t('autopilot_override_success') : 'Opération mise à jour et règle apprise'), 'success');
            if (res && res.propagated > 0) {
                const n = res.propagated;
                showToast(window.i18n && window.i18n.tp ? window.i18n.tp('autopilot_review_propagated', { count: n }) : `${n} opération(s) à vérifier ajustée(s) d'après votre correction`, 'info');
            }
            this.closeOverrideModal();
            await this.refresh();
            if (window.app && typeof window.app.updateAutopilotBadge === 'function') {
                window.app.updateAutopilotBadge();
            }
            window.dispatchEvent(new CustomEvent('autopilot_updated'));
            window.dispatchEvent(new CustomEvent('transactions_updated'));
        } catch (e) {
            showToast(window.i18n ? window.i18n.t('autopilot_toast_override_error') : 'Erreur lors de la modification', 'error');
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.classList.remove('is-loading');
            }
        }
    },

    async loadLearnedRules() {
        const screen = window.app.mountedScreen;
        if (!screen?.updateRules) return;
        try {
            const rules = await API.get('/api/smart-labels/mappings');
            if (window.app.mountedScreen === screen) screen.updateRules(rules || []);
        } catch (e) {
            if (window.app.mountedScreen === screen) screen.updateRules([], true);
        }
    },

    toggleReviewSection() {
        const section = document.getElementById('apReviewSection');
        if (!section) return;
        const collapsed = section.classList.toggle('collapsed');
        try { localStorage.setItem('autopilot_collapse_review', collapsed ? '1' : '0'); } catch (e) {}
    },

    initCollapsibleSections() {
        document.getElementById('apReviewSection')?.classList.toggle('collapsed', localStorage.getItem('autopilot_collapse_review') === '1');
        this.updateSummaryPills();
    },

    updateSummaryPills() {
        // Header Automatismes Badge
        const briquesBadge = document.getElementById('apActiveBriquesBadge');
        if (briquesBadge && this._status) {
            const subtoggles = this._status.managed_subtoggles || {};
            const vals = Object.values(subtoggles);
            const active = vals.filter(Boolean).length;
            const total = window.OmniBankReact.automationCount;
            briquesBadge.textContent = `${active}/${total}`;
            briquesBadge.title = window.i18n ? window.i18n.t('autopilot_header_briques_badge_tooltip').replace('{active}', active).replace('{total}', total) : `${active} sur ${total} automatismes actifs`;
        }

        // Review pill
        const revPill = document.getElementById('apReviewSummaryPill');
        if (revPill) {
            const count = (this._reviewQueue || []).length;
            revPill.textContent = window.i18n ? window.i18n.t('autopilot_review_count_badge').replace('{count}', count) : `${count} à vérifier`;
            revPill.style.background = count > 0 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.12)';
            revPill.style.color = count > 0 ? '#f59e0b' : '#10b981';
            revPill.style.borderColor = count > 0 ? 'rgba(245, 158, 11, 0.3)' : 'rgba(16, 185, 129, 0.3)';
        }

    },

};

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Message laissé par une restauration avant le rechargement de la page
window.addEventListener('load', () => {
    try {
        const notice = sessionStorage.getItem('omnibank_restore_notice');
        if (notice) {
            sessionStorage.removeItem('omnibank_restore_notice');
            setTimeout(() => showToast(notice, 'success'), 1200);
        }
    } catch (e) { /* stockage indisponible : pas de message */ }
});
