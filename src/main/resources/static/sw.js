/*
 * Uygulamanın telefona kurulmasını, bağlantı yokken düzgün bir ekran göstermesini ve bildirim almasını sağlar.
 * Aidat ve kişi bilgileri bilerek saklanmaz: eski bilgi göstermesin, telefonda iz kalmasın.
 */
const CACHE = 'ays-1';
const OFFLINE = '/cevrimdisi.html';

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([OFFLINE, '/assets/favicon.svg'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
    event.waitUntil(caches.keys()
        .then(names => Promise.all(names.filter(name => name !== CACHE).map(name => caches.delete(name))))
        .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
    if (event.request.mode === 'navigate') event.respondWith(open(event.request));
    else if (new URL(event.request.url).pathname === '/assets/favicon.svg') {
        event.respondWith(fetch(event.request).catch(() => caches.match('/assets/favicon.svg')));
    }
});

async function open(request) {
    try {
        const response = await fetch(request);
        // 502-504 ve Cloudflare'in 52x/530 kodları: adres açık ama uygulama kapalı
        if (response.status < 502) return response;
    } catch (_) {
        // Bağlantı yok
    }
    return caches.match(OFFLINE);
}

self.addEventListener('push', event => {
    const { title = 'AYS', body = '', site = '', url = '/' } = event.data?.json() ?? {};
    event.waitUntil(self.registration.showNotification(title, {
        body: site ? `${body}\n${site}` : body,
        icon: '/assets/app/icon-192.png',
        badge: '/assets/app/badge-96.png',
        lang: 'tr',
        data: { url }
    }));
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    const { url } = event.notification.data;
    event.waitUntil(self.clients.matchAll({ type: 'window' }).then(windows => {
        const client = windows.find(w => new URL(w.url).pathname === '/');
        if (!client) return self.clients.openWindow(url);
        client.postMessage({ open: url });
        return client.focus();
    }));
});
