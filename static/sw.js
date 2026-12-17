/* Service Worker Sesterix — Web Push neutre et ouverture directe sur la cloche */
self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
    let payload = {};
    if (event.data) {
        try {
            payload = event.data.json();
        } catch (_err) {
            payload = {};
        }
    }
    const title = typeof payload.title === 'string' && payload.title ? payload.title : 'Sesterix';
    const body = typeof payload.body === 'string' && payload.body ? payload.body : 'Nouvelle notification disponible.';
    const tag = typeof payload.tag === 'string' && payload.tag ? payload.tag : 'sesterix-notif';

    event.waitUntil(
        self.registration.showNotification(title, {
            body,
            tag,
            icon: '/static/img/logo.png',
            badge: '/static/img/logo.png',
            data: { open_notifications: true, kind: payload.kind || 'other' },
        })
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    // La catégorie neutre choisit la page à ouvrir (relevé → opérations à vérifier, budget → Budgets…)
    const kind = (event.notification.data && event.notification.data.kind) || 'other';
    event.waitUntil((async () => {
        const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of list) {
            if ('focus' in client) {
                try {
                    await client.focus();
                    client.postMessage({ type: 'sesterix:open-notifications', kind });
                    return;
                } catch (_err) {
                    // Continuer vers openWindow si le focus échoue
                }
            }
        }
        if (self.clients.openWindow) {
            await self.clients.openWindow('/?open_notifications=1&notification_kind=' + encodeURIComponent(kind));
        }
    })());
});
