import {api} from '../common/api';

// Toucher une notification système mène là où il y a quelque chose à faire ou à voir, pas à la liste qui la répète
export type TapDestination = 'autopilot' | 'overview' | 'accounts' | 'budgets' | 'analytics' | 'notifications';

// Types enregistrés par le serveur → catégorie neutre de la notification système (cf. system_notifications.py)
const KIND_OF_TYPE: Record<string, string> = {
    bank_sync: 'bank_sync', autopilot: 'bank_sync', bank_sync_2fa: 'bank_sync_2fa', bank_sync_error: 'bank_sync_error',
    budget_alert: 'budget', autopilot_budget: 'budget', ai_report: 'report',
};

export interface TapSources {
    // Type de la plus récente notification non lue (l'appli Android ne transmet pas la catégorie au toucher)
    latestUnreadType(): Promise<string | null>;
    reviewCount(): Promise<number>;
}

export async function tapDestination(kind: string | undefined, sources: TapSources): Promise<TapDestination> {
    const category = kind || KIND_OF_TYPE[(await sources.latestUnreadType().catch(() => null)) ?? ''] || 'other';
    switch (category) {
        case 'bank_sync': return (await sources.reviewCount().catch(() => 0)) > 0 ? 'autopilot' : 'overview';
        case 'bank_sync_2fa': return 'overview';
        case 'bank_sync_error': return 'accounts';
        case 'budget': return 'budgets';
        case 'report': return 'analytics';
        default: return 'notifications';
    }
}

const serverSources: TapSources = {
    async latestUnreadType() {
        const list = await api.get<{type?: string; is_read?: boolean}[]>('/api/notifications?archived=false', {silent: true});
        return (Array.isArray(list) ? list.find(item => !item.is_read) : undefined)?.type ?? null;
    },
    async reviewCount() {
        const status = await api.get<{review_queue_count?: number}>('/api/autopilot/status', {silent: true});
        return status?.review_queue_count ?? 0;
    },
};

export async function openFromNotification(kind?: string, sources: TapSources = serverSources) {
    const app = window.app;
    if (!app) return;
    const destination = await tapDestination(kind, sources);
    if (destination === 'notifications') app.openNotificationsMenu?.();
    else await app.loadView(destination);
}
