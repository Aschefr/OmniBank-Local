import {registerPlugin} from '@capacitor/core';
import {BackgroundRunner} from '@capacitor/background-runner';
import {LocalNotifications} from '@capacitor/local-notifications';
import {api} from '../common/api';
import {ServerConfig} from '../settings/serverConfig';
import {sessionLock} from '../settings/sessionLock';
import {openFromNotification} from './notificationTap';

export const SYSTEM_NOTIFICATION_KINDS = [
    'bank_sync',
    'bank_sync_2fa',
    'bank_sync_error',
    'budget',
    'report',
    'other',
] as const;

export type SystemNotificationKind = typeof SYSTEM_NOTIFICATION_KINDS[number];

export const DEFAULT_SYSTEM_NOTIFICATION_KINDS: SystemNotificationKind[] = [
    'bank_sync',
    'bank_sync_2fa',
    'bank_sync_error',
    'budget',
    'report',
];

export type SystemNotificationChannel = 'tauri' | 'demo' | 'mobile' | 'web-push' | 'web-insecure' | 'web-unsupported';

export interface SystemNotificationState {
    channel: SystemNotificationChannel;
    enabled: boolean;
    categories: SystemNotificationKind[];
    permission: 'granted' | 'denied' | 'prompt' | 'unknown';
    needsIosInstall?: boolean;
    isIosPlatform?: boolean;
    /** Android refuse les données mobiles en arrière-plan : la relève attend le Wi-Fi. */
    backgroundDataRestricted?: boolean;
}

// Plugin natif de l'appli Android (BackgroundDataPlugin.java)
interface BackgroundDataPlugin {
    getStatus(): Promise<{restricted: boolean}>;
    openSettings(): Promise<void>;
}
const BackgroundData = registerPlugin<BackgroundDataPlugin>('BackgroundData');

const RUNNER_LABEL = 'com.amifystudio.sesterix.notifications';
const MOBILE_PREFS_KEY = 'omnibank_mobile_notif_prefs';
const PENDING_OPEN_KEY = 'omnibank_open_notifications_on_ready';
const PENDING_OPEN_TTL_MS = 5 * 60 * 1000;

interface StoredMobileEntry {
    enabled: boolean;
    token?: string;
    categories: SystemNotificationKind[];
    lastSeenId: number;
}

function getLangCode(): 'fr' | 'en' {
    return window.i18n?.lang === 'en' ? 'en' : 'fr';
}

function getTargetKey(): string {
    const base = api.getBaseUrl() || window.location.origin;
    const profileId = api.getProfileId() || window.app?.activeProfileId || 'default';
    return `${base}|${profileId}`;
}

function readMobilePrefsMap(): Record<string, StoredMobileEntry> {
    try {
        const raw = localStorage.getItem(MOBILE_PREFS_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

function writeMobilePrefsMap(map: Record<string, StoredMobileEntry>) {
    try {
        localStorage.setItem(MOBILE_PREFS_KEY, JSON.stringify(map));
    } catch {}
}

function normalizeKindList(list: unknown): SystemNotificationKind[] {
    if (!Array.isArray(list)) return [...DEFAULT_SYSTEM_NOTIFICATION_KINDS];
    const valid = new Set<string>(SYSTEM_NOTIFICATION_KINDS);
    const out: SystemNotificationKind[] = [];
    for (const item of list) {
        if (typeof item === 'string' && valid.has(item) && !out.includes(item as SystemNotificationKind)) {
            out.push(item as SystemNotificationKind);
        }
    }
    return out;
}

export function getMobileNotifPrefs(): StoredMobileEntry {
    const map = readMobilePrefsMap();
    const entry = map[getTargetKey()];
    if (!entry) {
        return {enabled: false, categories: [...DEFAULT_SYSTEM_NOTIFICATION_KINDS], lastSeenId: 0};
    }
    return {
        enabled: Boolean(entry.enabled),
        token: typeof entry.token === 'string' ? entry.token : undefined,
        categories: normalizeKindList(entry.categories),
        lastSeenId: typeof entry.lastSeenId === 'number' ? entry.lastSeenId : 0,
    };
}

function saveMobileNotifPrefs(entry: StoredMobileEntry) {
    const map = readMobilePrefsMap();
    map[getTargetKey()] = entry;
    writeMobilePrefsMap(map);
}

async function syncBackgroundRunnerConfig(overrides?: Partial<StoredMobileEntry>) {
    if (!api.isCapacitor()) return;
    const prefs = overrides ? {...getMobileNotifPrefs(), ...overrides} : getMobileNotifPrefs();
    const serverUrl = api.getBaseUrl();
    const cfHeaders = serverUrl ? api.getCfAccessHeaders(serverUrl) : {};
    const profileId = api.getProfileId() || window.app?.activeProfileId || 'default';
    try {
        await BackgroundRunner.dispatchEvent({
            label: RUNNER_LABEL,
            event: 'syncConfig',
            details: {
                enabled: Boolean(prefs.enabled && serverUrl),
                serverUrl: serverUrl || '',
                profileId,
                notifToken: prefs.token || '',
                cfClientId: cfHeaders['CF-Access-Client-Id'] || '',
                cfClientSecret: cfHeaders['CF-Access-Client-Secret'] || '',
                lang: getLangCode(),
                categories: prefs.categories,
                lastSeenId: prefs.lastSeenId || 0,
            },
        });
    } catch (err) {
        console.debug('[Notifications] BackgroundRunner syncConfig skipped:', err);
    }
}

// À chaque ouverture de l'appli (profil déverrouillé), le jeton de l'appareil est remplacé : un jeton
// révoqué par un changement de PIN ou expiré après 30 jours sans usage ne laisse pas le téléphone
// sans notifications jusqu'à ce qu'on les désactive puis réactive.
async function renewMobileToken() {
    const current = getMobileNotifPrefs();
    if (!current.enabled || !api.getBaseUrl()) return;
    try {
        const res = await api.post<{token: string; latest_id: number}>('/api/notifications/mobile-token', {
            device_label: window.Capacitor?.getPlatform?.() || 'mobile',
        }, {skipMutateEvent: true, silent: true});
        if (!res?.token) return;
        saveMobileNotifPrefs({...current, token: res.token});
        if (current.token && current.token !== res.token) {
            await api.del('/api/notifications/mobile-token', {token: current.token}, {'X-OmniBank-Notif-Token': current.token}, {skipMutateEvent: true, silent: true}).catch(() => {});
        }
    } catch {
        // Serveur injoignable : on garde l'ancien jeton, nouvel essai à la prochaine ouverture
    }
}

// « Oublier ce serveur » : la vérification en arrière-plan garde sa propre copie (adresse, jeton,
// identifiants Cloudflare) hors de localStorage. On révoque le jeton si le serveur répond vite,
// puis on vide cette copie, sinon le téléphone continuerait d'interroger l'ancien serveur.
export async function forgetSystemNotificationsOnDevice() {
    if (!api.isCapacitor()) return;
    const current = getMobileNotifPrefs();
    if (current.token) {
        const revoke = api.del('/api/notifications/mobile-token', {token: current.token}, {'X-OmniBank-Notif-Token': current.token}, {skipMutateEvent: true, silent: true}).catch(() => {});
        await Promise.race([revoke, new Promise(resolve => setTimeout(resolve, 3000))]);
    }
    try {
        await BackgroundRunner.dispatchEvent({
            label: RUNNER_LABEL,
            event: 'syncConfig',
            details: {
                enabled: false,
                serverUrl: '',
                profileId: '',
                notifToken: '',
                cfClientId: '',
                cfClientSecret: '',
                categories: [],
                lastSeenId: 0,
            },
        });
    } catch (err) {
        console.debug('[Notifications] BackgroundRunner reset skipped:', err);
    }
}

// Notification touchée avant que l'interface soit prête : sa catégorie attend avec l'heure du toucher
export function markPendingOpenNotifications(kind?: string) {
    try {
        localStorage.setItem(PENDING_OPEN_KEY, JSON.stringify({at: Date.now(), kind: kind || null}));
    } catch {}
}

export function consumePendingOpenNotifications(): {kind?: string} | null {
    // Derrière l'écran de verrouillage, la demande attend : le déverrouillage recharge la page et la reprend
    if (sessionLock.snapshot().lock) return null;
    try {
        const raw = localStorage.getItem(PENDING_OPEN_KEY);
        if (!raw) return null;
        localStorage.removeItem(PENDING_OPEN_KEY);
        let at = Number.parseInt(raw, 10), kind: string | undefined;
        if (raw.startsWith('{')) {
            const saved = JSON.parse(raw) as {at?: number; kind?: string | null};
            at = Number(saved.at);
            kind = saved.kind || undefined;
        }
        return Number.isFinite(at) && Date.now() - at < PENDING_OPEN_TTL_MS ? {kind} : null;
    } catch {
        return null;
    }
}

export function capturePendingOpenFromUrl() {
    try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('open_notifications') === '1') {
            markPendingOpenNotifications(params.get('notification_kind') || undefined);
            params.delete('open_notifications');
            params.delete('notification_kind');
            const qs = params.toString();
            const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
            window.history.replaceState(null, '', cleanUrl);
        }
    } catch {}
}

export function openNotificationsOrDefer(kind?: string) {
    const lockActive = Boolean(sessionLock.snapshot().lock);
    if (window.app?._uiInitialized && !lockActive && typeof window.app.openNotificationsMenu === 'function') {
        void openFromNotification(kind);
        return;
    }
    markPendingOpenNotifications(kind);
}

let bridgeInitialized = false;

export async function initSystemNotificationsBridge() {
    capturePendingOpenFromUrl();

    if (bridgeInitialized) return;
    bridgeInitialized = true;

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker) {
        navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
            if (event.data && event.data.type === 'sesterix:open-notifications') {
                openNotificationsOrDefer(typeof event.data.kind === 'string' ? event.data.kind : undefined);
            }
        });
    }

    if (!api.isCapacitor()) return;

    try {
        if (api.isAndroidApp()) {
            await LocalNotifications.createChannel({
                id: 'sesterix_alerts',
                name: 'Sesterix',
                description: 'Alertes neutres Sesterix',
                importance: 4,
            }).catch(() => {});
        }
        await LocalNotifications.addListener('localNotificationActionPerformed', action => {
            const kind = action.notification?.extra?.kind;
            openNotificationsOrDefer(typeof kind === 'string' ? kind : undefined);
        }).catch(() => {});
        await BackgroundRunner.addListener('backgroundRunnerNotificationReceived', () => {
            openNotificationsOrDefer();
        }).catch(() => {});
        await renewMobileToken();
        await syncBackgroundRunnerConfig();
    } catch (err) {
        console.debug('[Notifications] Mobile bridge init failed:', err);
    }
}

export function syncMobileNotificationCursor(maxId: number) {
    if (!api.isCapacitor() || !Number.isFinite(maxId) || maxId <= 0) return;
    const prefs = getMobileNotifPrefs();
    if (!prefs.enabled || maxId <= prefs.lastSeenId) return;
    const updated = {...prefs, lastSeenId: maxId};
    saveMobileNotifPrefs(updated);
    void syncBackgroundRunnerConfig(updated);
}

export async function syncSystemNotificationLanguage(lang: string) {
    const cleanLang = lang === 'en' ? 'en' : 'fr';
    if (api.isCapacitor()) {
        const prefs = getMobileNotifPrefs();
        if (prefs.enabled) {
            await syncBackgroundRunnerConfig(prefs);
        }
        return;
    }
    if (!window.__TAURI_INTERNALS__ && !ServerConfig.isDemoMode() && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window) {
        try {
            const reg = await navigator.serviceWorker.getRegistration('/');
            const sub = await reg?.pushManager.getSubscription();
            if (sub) {
                const status = await api.get<{subscribed: boolean; categories: SystemNotificationKind[]}>(
                    `/api/notifications/push/status?endpoint=${encodeURIComponent(sub.endpoint)}`,
                    {silent: true},
                );
                if (status.subscribed) {
                    await api.put('/api/notifications/push/preferences', {
                        endpoint: sub.endpoint,
                        categories: status.categories,
                        lang: cleanLang,
                    }, {skipMutateEvent: true, silent: true});
                }
            }
        } catch {}
    }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i += 1) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

function sameKey(current: ArrayBuffer | null | undefined, expected: Uint8Array): boolean {
    if (!current) return false;
    const bytes = new Uint8Array(current);
    return bytes.length === expected.length && bytes.every((byte, i) => byte === expected[i]);
}

function isIosSafariBrowser(): boolean {
    if (typeof navigator === 'undefined') return false;
    return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isStandaloneDisplayMode(): boolean {
    if (typeof window === 'undefined') return false;
    const nav = window.navigator as Navigator & {standalone?: boolean};
    return Boolean(window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone);
}

function mapPermission(state: string | undefined): SystemNotificationState['permission'] {
    if (state === 'granted' || state === 'denied' || state === 'prompt') return state;
    if (state === 'default') return 'prompt';
    return 'unknown';
}

export const systemNotificationService = {
    async getState(): Promise<SystemNotificationState> {
        if (typeof window !== 'undefined' && window.__TAURI_INTERNALS__) {
            return {channel: 'tauri', enabled: false, categories: [...DEFAULT_SYSTEM_NOTIFICATION_KINDS], permission: 'unknown'};
        }
        if (ServerConfig.isDemoMode()) {
            return {channel: 'demo', enabled: false, categories: [...DEFAULT_SYSTEM_NOTIFICATION_KINDS], permission: 'unknown'};
        }
        if (api.isCapacitor()) {
            const prefs = getMobileNotifPrefs();
            let permission: SystemNotificationState['permission'] = 'prompt';
            try {
                const status = await LocalNotifications.checkPermissions();
                permission = mapPermission(status?.display);
            } catch {}
            let backgroundDataRestricted = false;
            if (api.isAndroidApp()) {
                try {
                    backgroundDataRestricted = Boolean((await BackgroundData.getStatus()).restricted);
                } catch {}
            }
            return {
                channel: 'mobile',
                enabled: prefs.enabled,
                categories: prefs.categories,
                permission,
                isIosPlatform: window.Capacitor?.getPlatform?.() === 'ios',
                backgroundDataRestricted,
            };
        }

        const isIos = isIosSafariBrowser();
        if (typeof window !== 'undefined' && !window.isSecureContext) {
            return {
                channel: 'web-insecure',
                enabled: false,
                categories: [...DEFAULT_SYSTEM_NOTIFICATION_KINDS],
                permission: 'unknown',
                needsIosInstall: isIos && !isStandaloneDisplayMode(),
                isIosPlatform: isIos,
            };
        }
        if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
            return {
                channel: 'web-unsupported',
                enabled: false,
                categories: [...DEFAULT_SYSTEM_NOTIFICATION_KINDS],
                permission: 'unknown',
                needsIosInstall: isIos && !isStandaloneDisplayMode(),
                isIosPlatform: isIos,
            };
        }

        const permission = mapPermission(Notification.permission);
        try {
            const reg = await navigator.serviceWorker.getRegistration('/');
            const sub = await reg?.pushManager.getSubscription();
            if (!sub) {
                return {
                    channel: 'web-push',
                    enabled: false,
                    categories: [...DEFAULT_SYSTEM_NOTIFICATION_KINDS],
                    permission,
                    isIosPlatform: isIos,
                };
            }
            const status = await api.get<{subscribed: boolean; categories: SystemNotificationKind[]}>(
                `/api/notifications/push/status?endpoint=${encodeURIComponent(sub.endpoint)}`,
                {silent: true},
            );
            return {
                channel: 'web-push',
                enabled: Boolean(status.subscribed),
                categories: normalizeKindList(status.categories),
                permission,
                isIosPlatform: isIos,
            };
        } catch {
            return {
                channel: 'web-push',
                enabled: false,
                categories: [...DEFAULT_SYSTEM_NOTIFICATION_KINDS],
                permission,
                isIosPlatform: isIos,
            };
        }
    },

    async enable(categories: SystemNotificationKind[]): Promise<SystemNotificationState> {
        const cleanCategories = normalizeKindList(categories);
        if (api.isCapacitor()) {
            const perm = await LocalNotifications.requestPermissions();
            if (perm.display !== 'granted') {
                throw new Error('PERMISSION_DENIED');
            }
            try {
                await BackgroundRunner.requestPermissions({apis: ['notifications']});
            } catch {}
            const res = await api.post<{token: string; latest_id: number}>('/api/notifications/mobile-token', {
                device_label: window.Capacitor?.getPlatform?.() || 'mobile',
            }, {skipMutateEvent: true});
            const current = getMobileNotifPrefs();
            const entry: StoredMobileEntry = {
                enabled: true,
                token: res.token,
                categories: cleanCategories,
                lastSeenId: Math.max(current.lastSeenId || 0, res.latest_id || 0),
            };
            saveMobileNotifPrefs(entry);
            await syncBackgroundRunnerConfig(entry);
            return this.getState();
        }

        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
            throw new Error('PERMISSION_DENIED');
        }
        const reg = await navigator.serviceWorker.register('/sw.js', {scope: '/'});
        await navigator.serviceWorker.ready;
        const {public_key} = await api.get<{public_key: string}>('/api/notifications/push/vapid-public-key', {silent: true});
        const keyBytes = urlBase64ToUint8Array(public_key);
        let sub = await reg.pushManager.getSubscription();
        // Abonnement fait avec une ancienne clé du serveur (données remises à zéro) : le service de
        // notification refuserait les envois, il faut s'abonner de nouveau.
        if (sub && !sameKey(sub.options?.applicationServerKey, keyBytes)) {
            await sub.unsubscribe().catch(() => {});
            sub = null;
        }
        if (!sub) {
            sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: keyBytes.buffer as ArrayBuffer,
            });
        }
        const json = sub.toJSON();
        if (!json.keys?.p256dh || !json.keys?.auth) {
            throw new Error('PUSH_KEYS_MISSING');
        }
        await api.post('/api/notifications/push/subscribe', {
            endpoint: sub.endpoint,
            keys: {p256dh: json.keys.p256dh, auth: json.keys.auth},
            categories: cleanCategories,
            lang: getLangCode(),
        }, {skipMutateEvent: true});
        return this.getState();
    },

    async disable(): Promise<SystemNotificationState> {
        if (api.isCapacitor()) {
            const current = getMobileNotifPrefs();
            if (current.token) {
                await api.del('/api/notifications/mobile-token', {token: current.token}, {'X-OmniBank-Notif-Token': current.token}, {skipMutateEvent: true, silent: true}).catch(() => {});
            }
            const next: StoredMobileEntry = {
                enabled: false,
                categories: current.categories,
                lastSeenId: current.lastSeenId,
            };
            saveMobileNotifPrefs(next);
            await syncBackgroundRunnerConfig(next);
            return this.getState();
        }

        const reg = await navigator.serviceWorker.getRegistration('/');
        const sub = await reg?.pushManager.getSubscription();
        // Seule la ligne du serveur est retirée : l'abonnement du navigateur reste, car un autre profil
        // ouvert dans ce même navigateur peut encore s'en servir. Une erreur remonte à la carte.
        if (sub) await api.post('/api/notifications/push/unsubscribe', {endpoint: sub.endpoint}, {skipMutateEvent: true, silent: true});
        return this.getState();
    },

    async updateCategories(categories: SystemNotificationKind[]): Promise<SystemNotificationState> {
        const cleanCategories = normalizeKindList(categories);
        if (api.isCapacitor()) {
            const current = getMobileNotifPrefs();
            const next = {...current, categories: cleanCategories};
            saveMobileNotifPrefs(next);
            await syncBackgroundRunnerConfig(next);
            return this.getState();
        }

        const reg = await navigator.serviceWorker.getRegistration('/');
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
            await api.put('/api/notifications/push/preferences', {
                endpoint: sub.endpoint,
                categories: cleanCategories,
                lang: getLangCode(),
            }, {skipMutateEvent: true, silent: true});
        }
        return this.getState();
    },

    async openBackgroundDataSettings(): Promise<void> {
        await BackgroundData.openSettings();
    },

    async sendTest(): Promise<void> {
        const lang = getLangCode();
        const body = lang === 'en' ? 'System notifications are working.' : 'Les notifications système fonctionnent.';
        if (api.isCapacitor()) {
            const perm = await LocalNotifications.requestPermissions();
            if (perm.display !== 'granted') throw new Error('PERMISSION_DENIED');
            await LocalNotifications.schedule({
                notifications: [{
                    id: Math.floor(Date.now() % 2000000000) + 1,
                    title: 'Sesterix',
                    body,
                    schedule: {at: new Date(Date.now() + 1000)},
                    channelId: api.isAndroidApp() ? 'sesterix_alerts' : undefined,
                    smallIcon: 'ic_stat_omnibank',
                    extra: {open_notifications: true, kind: 'test'},
                }],
            });
            return;
        }

        const reg = await navigator.serviceWorker.getRegistration('/');
        const sub = await reg?.pushManager.getSubscription();
        if (!sub) throw new Error('NOT_SUBSCRIBED');
        await api.post('/api/notifications/push/test', {endpoint: sub.endpoint, lang}, {skipMutateEvent: true});
    },
};

export type SystemNotificationService = typeof systemNotificationService;
