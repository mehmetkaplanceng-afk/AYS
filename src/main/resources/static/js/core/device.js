import { api } from './api.js';

/** Uygulamanın telefona kurulması ve bu cihazın bildirim alması. */
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isPhone = () => matchMedia('(pointer: coarse)').matches;
// iPad kendini Mac olarak tanıtır
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

let installEvent = null;
addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installEvent = event;
});
addEventListener('appinstalled', () => { installEvent = null; });

/** Tarayıcının kurulum penceresini açar. Tarayıcı desteklemiyorsa null döner; o zaman adımlar anlatılır. */
export async function install() {
    if (!installEvent) return null;
    const event = installEvent;
    installEvent = null;
    try {
        await event.prompt();
        return (await event.userChoice).outcome === 'accepted';
    } catch (_) {
        return null;
    }
}

export const canRunWorker = () => window.isSecureContext && 'serviceWorker' in navigator;

export function startWorker(onOpen) {
    if (!canRunWorker()) return;
    navigator.serviceWorker.register('/sw.js').catch(() => { /* Kurulum ve bildirim olmadan da çalışır */ });
    navigator.serviceWorker.addEventListener('message', event => event.data?.open && onOpen(event.data.open));
}

const subscription = async () => (await navigator.serviceWorker.getRegistration())?.pushManager?.getSubscription() ?? null;

/** on, off, blocked: izin reddedilmiş, install: önce ana ekrana eklenmeli, insecure: adres https değil, none: desteklenmiyor. */
export async function pushState() {
    if (!window.isSecureContext) return 'insecure';
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return isApple() && !isInstalled() ? 'install' : 'none';
    if (Notification.permission === 'denied') return 'blocked';
    return Notification.permission === 'granted' && await subscription() ? 'on' : 'off';
}

const toBytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

export async function enablePush() {
    // İzin penceresi yalnızca dokunuşun hemen ardından açılabilir; bu yüzden ilk iş budur
    if (await Notification.requestPermission() !== 'granted') return false;
    const { publicKey } = await api('GET', '/api/push/key');
    const { pushManager } = await navigator.serviceWorker.ready;
    const options = { userVisibleOnly: true, applicationServerKey: toBytes(publicKey) };
    const device = await pushManager.subscribe(options).catch(async error => {
        // Cihaz, sunucunun eski anahtarıyla abone kalmış
        const old = await pushManager.getSubscription();
        if (!old) throw error;
        await old.unsubscribe();
        return pushManager.subscribe(options);
    });
    await api('POST', '/api/push/subscriptions', device.toJSON());
    return true;
}

export async function disablePush() {
    if (!canRunWorker()) return;
    const device = await subscription();
    if (!device) return;
    await api('DELETE', '/api/push/subscriptions', { endpoint: device.endpoint });
    await device.unsubscribe();
}

/** Şifre değişince sunucu bütün cihazları unutur; bildirim açık kalan cihaz girişte yeniden tanıtılır. */
export async function renewPush() {
    try {
        if (await pushState() === 'on') await enablePush();
    } catch (_) {
        // Sonraki açılışta yeniden denenir
    }
}
