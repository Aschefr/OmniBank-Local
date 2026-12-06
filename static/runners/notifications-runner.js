/* Runner arrière-plan Capacitor (@capacitor/background-runner) — relevé silencieux des notifications Sesterix. */
var CONFIG_KEY = 'sesterix_notif_runner_config';

var KIND_PRIORITY = [
    'bank_sync_2fa',
    'bank_sync_error',
    'bank_sync',
    'budget',
    'report',
    'other',
];

var NEUTRAL_BODIES = {
    fr: {
        bank_sync: 'Nouveau relevé bancaire disponible.',
        bank_sync_2fa: "Validation demandée sur l'application bancaire.",
        bank_sync_error: "Un relevé bancaire n'a pas pu aboutir.",
        budget: 'Nouvelle alerte budgétaire disponible.',
        report: 'Nouveau bilan disponible.',
        other: 'Nouvelle notification disponible.',
    },
    en: {
        bank_sync: 'New bank statement available.',
        bank_sync_2fa: 'Approval required in the banking app.',
        bank_sync_error: 'A bank statement sync could not complete.',
        budget: 'New budget alert available.',
        report: 'New financial summary available.',
        other: 'New notification available.',
    },
};

function readConfig() {
    try {
        var entry = CapacitorKV.get(CONFIG_KEY);
        var raw = entry && typeof entry === 'object' ? entry.value : entry;
        if (!raw) return null;
        return JSON.parse(raw);
    } catch (_e) {
        return null;
    }
}

function writeConfig(cfg) {
    try {
        CapacitorKV.set(CONFIG_KEY, JSON.stringify(cfg));
    } catch (_e) {}
}

function pickPrimaryKind(kinds) {
    if (!Array.isArray(kinds) || kinds.length === 0) return 'other';
    for (var i = 0; i < KIND_PRIORITY.length; i += 1) {
        if (kinds.indexOf(KIND_PRIORITY[i]) !== -1) return KIND_PRIORITY[i];
    }
    return kinds[0] || 'other';
}

addEventListener('syncConfig', function (resolve, _reject, args) {
    try {
        var current = readConfig() || {};
        var next = Object.assign({}, current, args || {});
        var sameTarget =
            current.serverUrl === next.serverUrl &&
            current.profileId === next.profileId;
        if (sameTarget && typeof current.lastSeenId === 'number' && typeof next.lastSeenId === 'number') {
            next.lastSeenId = Math.max(current.lastSeenId, next.lastSeenId);
        } else if (typeof next.lastSeenId !== 'number') {
            next.lastSeenId = sameTarget && typeof current.lastSeenId === 'number' ? current.lastSeenId : 0;
        }
        writeConfig(next);
    } catch (_e) {}
    resolve();
});

addEventListener('checkNotifications', async function (resolve, _reject, _args) {
    try {
        var cfg = readConfig();
        if (!cfg || !cfg.enabled || !cfg.serverUrl) {
            resolve();
            return;
        }
        var categories = Array.isArray(cfg.categories) ? cfg.categories : [];
        if (categories.length === 0) {
            resolve();
            return;
        }

        var baseUrl = String(cfg.serverUrl).replace(/\/+$/, '');
        var lastSeenId = typeof cfg.lastSeenId === 'number' && cfg.lastSeenId >= 0 ? cfg.lastSeenId : 0;
        var url =
            baseUrl +
            '/api/notifications/since?after_id=' +
            encodeURIComponent(String(lastSeenId)) +
            '&kinds=' +
            encodeURIComponent(categories.join(','));

        var headers = { Accept: 'application/json' };
        if (cfg.profileId) headers['X-OmniBank-Profile'] = String(cfg.profileId);
        if (cfg.notifToken) headers['X-OmniBank-Notif-Token'] = String(cfg.notifToken);
        if (cfg.cfClientId && cfg.cfClientSecret) {
            headers['CF-Access-Client-Id'] = String(cfg.cfClientId);
            headers['CF-Access-Client-Secret'] = String(cfg.cfClientSecret);
        }

        var response = await fetch(url, { method: 'GET', headers: headers });
        if (!response || !response.ok) {
            resolve();
            return;
        }

        var data = await response.json();
        if (!data || typeof data !== 'object') {
            resolve();
            return;
        }

        var latestId = typeof data.latest_id === 'number' ? data.latest_id : lastSeenId;
        if (latestId > lastSeenId) {
            cfg.lastSeenId = latestId;
            writeConfig(cfg);
        }

        if (data.new_count > 0 && Array.isArray(data.kinds) && data.kinds.length > 0) {
            var lang = String(cfg.lang || 'fr').toLowerCase().slice(0, 2) === 'en' ? 'en' : 'fr';
            var kind = pickPrimaryKind(data.kinds);
            var body = (NEUTRAL_BODIES[lang] && NEUTRAL_BODIES[lang][kind]) || NEUTRAL_BODIES[lang].other;
            var notifId = (Math.floor(Date.now() / 1000) % 2000000000) + 1;

            CapacitorNotifications.schedule([
                {
                    id: notifId,
                    title: 'Sesterix',
                    body: body,
                    scheduleAt: new Date(Date.now() + 1000),
                    autoCancel: true,
                    channelId: 'sesterix_alerts',
                    smallIcon: 'ic_stat_omnibank',
                    actionTypeId: 'open_notifications',
                    extra: { open_notifications: true, kind: kind },
                },
            ]);
        }
    } catch (_e) {
        // Hors réseau ou serveur injoignable : aucune notification, réessai au prochain cycle
    } finally {
        resolve();
    }
});
