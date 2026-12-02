import {overviewPilot} from './OverviewPilot';
import {controllerMethods} from '../controllerMethods';
import type {AutomationStatus} from '../autopilot/AutomationSettings';
import type {AuditDecision} from '../autopilot/DecisionDetails';

export interface WidgetStatus extends AutomationStatus {
    unseen_decisions_count?: number;
    unseen_review_count?: number;
    review_queue_count?: number;
    last_execution_at?: string | null;
    last_run_at?: string | null;
    next_execution_at?: string | null;
    next_execution_countdown_seconds?: number | null;
    vault_unlocked?: boolean;
}
export interface WidgetDecision extends AuditDecision {
    id?:number;
    created_at?: string;
    details?: AuditDecision['details'] & {decision_reason?: string};
}
export const cockpitAutopilot = controllerMethods<{_refreshCockpitAutopilotTile(): void}>()({
    _apStatus: null as WidgetStatus | null,
    _widgetRequest:0,
    async _renderAutopilotWidget() {
        const widget = overviewPilot.current;
        if (!widget) return;
        const request = ++this._widgetRequest;
        try {
            const [status, decisionsRes] = await Promise.all([
                API.get<WidgetStatus>('/api/autopilot/status', { silent: true }).catch(() => null),
                API.get<{items: WidgetDecision[]}>('/api/autopilot/decisions?limit=15&deduplicate_entities=true', { silent: true }).catch(() => ({ items: [] }))
            ]);

            if (request !== this._widgetRequest || widget !== overviewPilot.current) return;
            this._apStatus = status || this._apStatus || {
                is_enabled: false,
                threshold: 85.0,
                unseen_decisions_count: 0,
                last_execution_at: null,
                next_execution_at: null,
                next_execution_countdown_seconds: null
            };
            this._refreshCockpitAutopilotTile();
            widget.update(this._apStatus, decisionsRes?.items ?? []);
        } catch (e) {
            console.error('[OverviewView] Échec du rendu du panneau Auto-Pilote :', e);
        }
    },

    showAutopilotPopover() { overviewPilot.current?.open(); },
    closeAutopilotPopover() { overviewPilot.current?.close(); },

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
