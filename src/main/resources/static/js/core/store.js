import { api, ApiError } from './api.js';
import { toKurus, today, fold, byText, daysBetween } from './format.js';

const ENDPOINTS = {
    notifications: '/api/notifications', dues: '/api/dues', expenses: '/api/expenses',
    accounts: '/api/bank-accounts', users: '/api/users', me: '/api/users/me', settings: '/api/settings'
};
const FRESH_MS = 20_000;

/** lists: yüklenmeyen liste undefined, yüklenemeyen null olur; ekranda sıfır yerine bu durum gösterilir. */
export const store = { user: null, config: { recaptchaSiteKey: null, passwordResetEnabled: true }, lists: {} };

export const isAdmin = () => store.user?.role === 'ADMIN';
export const isPending = notification => notification.status === 'Bekliyor';

const loadedAt = {};
const latestRequest = {};
const listeners = new Set();
export const onChange = listener => listeners.add(listener);
const emit = names => listeners.forEach(listener => listener(names));

const normalize = {
    accounts: account => ({ ...account, kurus: toKurus(account.balance) }),
    settings: null
};

/** Listeleri birlikte yükler ve ekranı bir kez günceller; aidat ile bakiye ayrı anlarda değişmiş görünmez. */
export async function load(names, { force = false } = {}) {
    const wanted = names.filter(name => force || !(Date.now() - loadedAt[name] < FRESH_MS));
    if (!wanted.length) return;
    const failures = [];
    await Promise.all(wanted.map(async name => {
        const request = latestRequest[name] = {};
        loadedAt[name] = Date.now();
        let list = null;
        try {
            const data = await api('GET', ENDPOINTS[name]);
            list = Array.isArray(data) ? data.map(normalize[name] || (item => ({ ...item, kurus: toKurus(item.amount) }))) : data;
        } catch (error) {
            failures.push(error);
        }
        // Daha yeni bir istek başladıysa bu yanıt eskidir
        if (latestRequest[name] !== request) return;
        store.lists[name] = list;
        if (!list) loadedAt[name] = 0;
    }));
    if (store.user) emit(wanted);
    return failures[0];
}

/** Yeni eklenen veya değişen kayıt ("dues:5"); listede kısa süre vurgulanır. */
const fresh = new Set();
export const isFresh = (name, id) => fresh.has(`${name}:${id}`);
function markFresh(key) {
    fresh.add(key);
    setTimeout(() => fresh.delete(key), 2500);
}

/**
 * Değişikliği gönderir, sonra yalnızca etkilenen listeleri yeniler. changed: değişen kaydın anahtarı veya
 * yeni kayıtlarda listenin adı.
 */
export async function mutate(method, endpoint, body, affected, changed) {
    try {
        const result = await api(method, endpoint, body);
        if (changed) markFresh(changed === affected[0] ? `${changed}:${result.id}` : changed);
        await load(affected, { force: true });
        return result;
    } catch (error) {
        if (error.uncertain) {
            await load(affected, { force: true });
            throw new ApiError('Sunucudan yanıt gelmedi; işlem kaydedilmiş olabilir. Tekrar göndermeden önce listeyi kontrol edin.');
        }
        // Kayıt bu sırada başka biri tarafından değiştirilmiş olabilir
        if ([404, 409].includes(error.status)) await load(affected, { force: true });
        throw error;
    }
}

export const find = (name, id) => store.lists[name]?.find(item => item.id === id);

// ---------- Aidat durumu ----------
export const isPaid = due => due.status === 'PAID';
export const isOverdue = due => !isPaid(due) && due.dueDate < today();
export const dueState = due => isPaid(due) ? 'paid' : isOverdue(due) ? 'overdue' : 'pending';
export const lateDays = due => daysBetween(due.dueDate, today());

export function groupState(dues) {
    const states = new Set(dues.map(dueState));
    return !states.size ? 'none' : states.size === 1 ? [...states][0] : 'mixed';
}

/** Aidatları daireye göre toplar. Yalnızca büyük-küçük harfi farklı yazımlar aynı daire sayılır. */
export function apartments(dues = []) {
    const groups = new Map();
    for (const due of dues) {
        const key = fold(due.apartmentNo);
        if (!groups.has(key)) groups.set(key, { key, name: due.apartmentNo, dues: [] });
        groups.get(key).dues.push(due);
    }
    return [...groups.values()].sort((a, b) => byText(a.name, b.name));
}

// ---------- Kişilerin daireleri ----------
/** Sakinin yöneticinin atadığı dairesi; atanmadıysa boş metin, henüz yüklenmediyse undefined. */
export const myUnit = () => store.lists.me ? store.lists.me.apartmentNo || '' : undefined;

/** Bir dairede kayıtlı kişiler. Kişi listesini yalnızca yönetici yükleyebilir. */
export const peopleOf = unit => (store.lists.users || []).filter(u => u.apartmentNo && fold(u.apartmentNo) === fold(unit));

/** Yöneticinin oturduğu daire: 'own' oturumdaki yönetici, 'admin' başka bir yönetici, diğerleri boş. */
export function homeKind(unit) {
    const admins = peopleOf(unit).filter(u => u.role === 'ADMIN');
    return admins.some(u => u.id === store.user.userId) ? 'own' : admins.length ? 'admin' : '';
}

// ---------- Kişisel tercihler ----------
const DEFAULT_PREFS = { theme: 'system', motion: 'on', density: 'comfortable', sidebar: 'wide', hideBalances: false, hiddenColumns: {} };

export const prefs = { ...DEFAULT_PREFS };
try {
    Object.assign(prefs, JSON.parse(localStorage.getItem('ays_prefs')));
} catch (_) {
    localStorage.removeItem('ays_prefs');
}

const systemDark = matchMedia('(prefers-color-scheme: dark)');

export function applyPrefs() {
    const root = document.documentElement;
    const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && systemDark.matches);
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.motion = prefs.motion;
    root.dataset.density = prefs.density;
    root.dataset.sidebar = prefs.sidebar;
    document.querySelector('meta[name=theme-color]').content = dark ? '#0f2a25' : '#123d36';
}
systemDark.addEventListener('change', applyPrefs);

export function setPref(name, value) {
    prefs[name] = value;
    localStorage.setItem('ays_prefs', JSON.stringify(prefs));
    applyPrefs();
}

export const motionOff = () => prefs.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
