import { html, setHtml, $, $$ } from './core/html.js';
import { api, session } from './core/api.js';
import { apartments, applyPrefs, find, isAdmin, isOverdue, isPending, load, onChange, prefs, setPref, store } from './core/store.js';
import { date, initials, money, sum } from './core/format.js';
import { icon, logo } from './ui/icons.js';
import { closeAllPanels, hasOpenPanel, openMenu, openPanel, toast } from './ui/overlay.js';
import { initForms } from './ui/forms.js';
import { empty } from './ui/art.js';
import { openPalette } from './ui/palette.js';
import { noticeBadge } from './ui/parts.js';
import { go, route } from './router.js';
import { mountAuth } from './views/auth.js';
import { dashboardView } from './views/dashboard.js';
import { createDues, duesView, setDuesFilter, showOverdue } from './views/dues.js';
import { createExpense, expensesView } from './views/expenses.js';
import { accountsView, createAccount, openAccount } from './views/accounts.js';
import { notificationsView, openNotification, reportPayment, showPending } from './views/notifications.js';
import { openUser, usersView } from './views/users.js';
import { changePassword, settingsView } from './views/settings.js';
import { reportsView } from './views/reports.js';

// Menü sırası ve yetkiler. admin/resident: o roldeki adı; yoksa sayfa o role kapalıdır.
const PAGES = [
    { id: 'genel', view: dashboardView, icon: 'home', admin: 'Genel bakış', resident: 'Genel bakış', group: 'Genel' },
    { id: 'bildirimler', view: notificationsView, icon: 'inbox', admin: 'Ödeme bildirimleri', resident: 'Ödemelerim', short: 'Bildirimler', group: 'Genel' },
    { id: 'aidatlar', view: duesView, icon: 'dues', admin: 'Aidatlar', resident: 'Aidatlarım', short: 'Aidatlar', group: 'Finans yönetimi' },
    { id: 'giderler', view: expensesView, icon: 'expense', admin: 'Giderler', resident: 'Ortak giderler', short: 'Giderler', group: 'Finans yönetimi' },
    { id: 'hesaplar', view: accountsView, icon: 'wallet', admin: 'Kasa ve banka', group: 'Finans yönetimi' },
    { id: 'raporlar', view: reportsView, icon: 'report', admin: 'Raporlar', resident: 'Raporlar', group: 'Finans yönetimi' },
    { id: 'kullanicilar', view: usersView, icon: 'people', admin: 'Kişiler', group: 'Yönetim' },
    { id: 'ayarlar', view: settingsView, icon: 'settings', admin: 'Ayarlar', resident: 'Hesabım', group: 'Yönetim' }
];
const nameOf = page => isAdmin() ? page.admin : page.resident;
const pages = () => PAGES.filter(nameOf);
const listsOf = page => (isAdmin() ? page.view.lists : page.view.residentLists || page.view.lists);

let current = null;
let auth = null;

// ================= Oturum =================
function startSession({ token, ...user }, message) {
    store.user = user;
    localStorage.setItem('ays_user', JSON.stringify(user));
    history.replaceState(null, '', `${location.pathname}#genel`);
    auth = null;
    mountShell();
    if (message) toast(message);
}

// Sayfa yeniden yüklenir; böylece önceki kullanıcının verileri ekranda kalmaz.
function endSession(message) {
    if (!store.user) return;
    store.user = null;
    localStorage.removeItem('ays_user');
    sessionStorage.setItem('ays_message', message);
    history.replaceState(null, '', location.pathname);
    location.reload();
}

async function logout() {
    try {
        await api('POST', '/api/auth/logout');
        endSession('Çıkış yapıldı.');
    } catch (error) {
        // Çerezi yalnızca sunucu silebilir; istek ulaşmadıysa oturum hâlâ açıktır.
        if (store.user) toast(`Çıkış yapılamadı. ${error.message}`, 'bad');
    }
}

// ================= Çerçeve =================
function mountShell() {
    const groups = [...new Set(pages().map(p => p.group))];
    const link = page => html`<a href="#${page.id}" data-page="${page.id}" title="${nameOf(page)}">${icon(page.icon)}<span>${nameOf(page)}</span><b class="count" data-count="${page.id}" hidden></b></a>`;
    const bottom = pages().slice(0, 4);
    const { fullName, email } = store.user;
    setHtml($('#root'), html`
        <a class="skip" href="#icerik">İçeriğe geç</a>
        <div class="app">
            <aside class="sidebar">
                <div class="brand">${logo()}<span><strong>AYS</strong><small>Apartman Yönetim Sistemi</small></span></div>
                <nav aria-label="Ana menü"><i class="nav-mark" aria-hidden="true"></i>${groups.map(g => html`<p>${isAdmin() || g === 'Genel' ? g : g === 'Yönetim' ? 'Hesap' : 'Apartman'}</p>${pages().filter(p => p.group === g).map(link)}`)}</nav>
                <button type="button" class="side-toggle" data-side aria-label="Menüyü daralt veya genişlet">${icon('sidebar')}<span>Menüyü daralt</span></button>
            </aside>
            <div class="main">
                <header class="topbar">
                    <div class="brand topbar-brand">${logo()}<strong>AYS</strong></div>
                    <p class="crumb" data-crumb></p>
                    <button type="button" class="find" data-find>${icon('search')}<span>Ara veya işlem yap</span><kbd>Ctrl K</kbd></button>
                    <button type="button" class="icon-btn" data-theme-toggle aria-label="Açık veya koyu temaya geç"></button>
                    <button type="button" class="icon-btn has-dot" data-center aria-label="Bildirim merkezi">${icon('bell')}<i hidden></i></button>
                    <button type="button" class="me" data-me aria-haspopup="menu" aria-expanded="false"><span class="avatar" aria-hidden="true">${initials(fullName || email)}</span><span class="me-name"><strong>${fullName || email}</strong><small>${isAdmin() ? 'Yönetici' : 'Site sakini'}</small></span>${icon('down')}</button>
                </header>
                <p class="banner offline" data-offline role="status" hidden>${icon('alert')}İnternet bağlantısı kesildi. Ekrandaki bilgiler güncel olmayabilir.</p>
                <main id="icerik" class="content" tabindex="-1"></main>
            </div>
            <nav class="bottom" aria-label="Alt menü">${bottom.map(p => html`<a href="#${p.id}" data-page="${p.id}">${icon(p.icon)}<span>${p.id === 'genel' ? 'Genel' : isAdmin() || p.id !== 'bildirimler' ? p.short : 'Ödemelerim'}</span><b class="count" data-count="${p.id}" hidden></b></a>`)}
                <button type="button" data-more>${icon('menu')}<span>Menü</span></button></nav>
        </div>`);

    const root = $('#root');
    $('.skip', root).addEventListener('click', event => {
        event.preventDefault();
        $('#icerik').focus();
    });
    $('[data-side]', root).addEventListener('click', () => {
        setPref('sidebar', prefs.sidebar === 'narrow' ? 'wide' : 'narrow');
        moveMark();
    });
    $('[data-find]', root).addEventListener('click', openSearch);
    $('[data-theme-toggle]', root).addEventListener('click', toggleTheme);
    $('[data-center]', root).addEventListener('click', openCenter);
    $('[data-more]', root).addEventListener('click', openMore);
    $('[data-me]', root).addEventListener('click', event => openMenu(event.currentTarget, [
        [isAdmin() ? 'Ayarlar' : 'Hesabım', 'settings', () => go('ayarlar')],
        ['Şifremi değiştir', 'key', changePassword],
        ...(isAdmin() ? [['API dokümantasyonu', 'code', () => window.open('/swagger-ui.html', '_blank', 'noopener')]] : []),
        ['Çıkış yap', 'logout', logout]
    ], html`<p class="menu-head">${email}</p>`));
    $('#icerik').addEventListener('click', event => {
        if (event.target.closest('[data-retry]')) load(listsOf(current.page), { force: true });
    });
    drawThemeIcon();
    drawOffline();
    navigate();
    load(['notifications']);
}

const drawThemeIcon = () => setHtml($('[data-theme-toggle]'), icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'));
function toggleTheme() {
    setPref('theme', document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    drawThemeIcon();
}
function drawOffline() {
    const banner = $('[data-offline]');
    if (banner) banner.hidden = navigator.onLine || ['localhost', '127.0.0.1'].includes(location.hostname);
}

// ================= Sayfa geçişi =================
function navigate() {
    const { page: id, sub } = route();
    const page = pages().find(p => p.id === id) || pages()[0];
    const samePage = current?.page === page;
    closeAllPanels();
    const box = document.createElement('div');
    box.className = `view ${samePage ? '' : 'enter'}`;
    $('#icerik').replaceChildren(box);
    current = { page, view: null };
    current.view = page.view.mount(box, sub);

    document.title = `${nameOf(page)} - AYS`;
    setHtml($('[data-crumb]'), html`<span>${page.group}</span>${icon('right')}<strong>${nameOf(page)}</strong>`);
    $$('[data-page]').forEach(a => a.toggleAttribute('aria-current', false));
    $$(`nav a[data-page="${page.id}"]`).forEach(a => a.setAttribute('aria-current', 'page'));
    moveMark();
    if (!samePage) {
        scrollTo(0, 0);
        if (navigate.ready) $('h1', box)?.focus({ preventScroll: true });
    }
    navigate.ready = true;
    load(listsOf(page)).then(error => error && toast(`Bazı bilgiler yüklenemedi. ${error.message}`, 'bad'));
}

/** Seçili sayfanın yanındaki çizgi, menüde yeni yerine kayar. */
function moveMark() {
    const active = $('.sidebar a[aria-current]');
    const mark = $('.nav-mark');
    if (!active) return;
    mark.style.transform = `translateY(${active.offsetTop}px)`;
    mark.style.height = `${active.offsetHeight}px`;
}

onChange(names => {
    if (names.includes('notifications')) drawCounts();
    if (current?.view && names.some(name => listsOf(current.page).includes(name))) current.view.update(names);
});

function drawCounts() {
    const count = isAdmin() ? (store.lists.notifications || []).filter(isPending).length : 0;
    $$('[data-count=bildirimler]').forEach(b => {
        b.hidden = !count;
        b.textContent = count > 99 ? '99+' : count;
    });
    $('[data-center] i').hidden = !count;
}

// ================= Bildirim merkezi, menü, arama =================
async function openCenter() {
    await load(isAdmin() ? ['notifications', 'dues', 'accounts'] : ['notifications']);
    const notices = (store.lists.notifications || []).filter(n => !isAdmin() || isPending(n));
    const late = isAdmin() ? (store.lists.dues || []).filter(isOverdue) : [];
    const panel = openPanel({
        size: 'sm', title: 'Bildirim merkezi',
        body: notices.length || late.length ? html`
            ${late.length > 0 && html`<button type="button" class="banner banner-button" data-late>${icon('alert')}<span>${late.length} aidat gecikti, toplam ${money(sum(late))}</span>${icon('right')}</button>`}
            <ul class="rows">${notices.slice(0, 20).map(n => html`<li><button type="button" data-notice="${n.id}"><span><strong>${isAdmin() ? n.user?.fullName : n.description}</strong><small>${date(n.notificationDate, 'time')}</small></span>${!isAdmin() && noticeBadge(n.status)}<b>${money(n.kurus)}</b></button></li>`)}</ul>`
            : empty({ art: 'letter', title: 'Yeni bir şey yok', text: isAdmin() ? 'Onay bekleyen bildirim veya geciken aidat yok.' : 'Bildirdiğiniz ödemelerin sonucu burada görünür.' }),
        footer: notices.length > 0 && html`<button type="button" class="btn" data-all>Tümünü aç</button>`,
        onMount: element => element.addEventListener('click', event => {
            const notice = event.target.closest('[data-notice]');
            const target = notice ? () => openNotification(find('notifications', Number(notice.dataset.notice)))
                : event.target.closest('[data-late]') ? showOverdue
                : event.target.closest('[data-all]') ? (isAdmin() ? showPending : () => go('bildirimler')) : null;
            if (!target) return;
            panel.close();
            target();
        })
    });
}

function openMore() {
    const panel = openPanel({
        size: 'sm', title: store.user.fullName || store.user.email, eyebrow: isAdmin() ? 'Yönetici' : 'Site sakini',
        body: html`<ul class="more">${pages().slice(4).map(p => html`<li><a href="#${p.id}">${icon(p.icon)}${nameOf(p)}</a></li>`)}
            <li><button type="button" data-find>${icon('search')}Ara</button></li><li><button type="button" data-theme>${icon('moon')}Temayı değiştir</button></li><li><button type="button" data-out>${icon('logout')}Çıkış yap</button></li></ul>`,
        onMount: element => element.addEventListener('click', event => {
            const on = selector => event.target.closest(selector);
            if (on('[data-theme]')) toggleTheme();
            else if (on('a')) panel.close();
            else if (on('[data-find]')) {
                panel.close();
                openSearch();
            } else if (on('[data-out]')) logout();
        })
    });
}

function openSearch() {
    if (hasOpenPanel()) return;
    load(isAdmin() ? ['dues', 'accounts', 'users', 'expenses'] : []).then(() => openPalette(entries));
}

function entries() {
    const { accounts, users, dues } = store.lists;
    const action = (label, name, run) => ({ group: 'İşlemler', label, icon: name, run, always: true });
    return [
        ...(isAdmin() ? [
            action('Aidat ekle', 'dues', createDues), action('Gider ekle', 'expense', createExpense), action('Hesap ekle', 'wallet', () => createAccount()),
            action('Bekleyen bildirimleri incele', 'inbox', showPending), action('Geciken aidatları göster', 'alert', showOverdue)
        ] : [action('Ödeme bildir', 'inbox', reportPayment)]),
        ...pages().map(p => ({ group: 'Sayfalar', label: nameOf(p), icon: p.icon, run: () => go(p.id), always: true })),
        action('Temayı değiştir', 'moon', toggleTheme),
        ...(isAdmin() ? apartments(dues || []) : []).map(u => ({
            group: 'Daireler', label: u.name, note: `${u.dues.length} aidat`, icon: 'home',
            run() {
                setDuesFilter({ q: u.name });
                go('aidatlar/tablo');
            }
        })),
        ...(isAdmin() ? [
            ...(accounts || []).map(a => ({ group: 'Hesaplar', label: a.accountName, note: money(a.kurus, a.currency), icon: 'wallet', run: () => openAccount(a) })),
            ...(users || []).map(u => ({ group: 'Kişiler', label: u.fullName, note: u.email, icon: 'user', run: () => openUser(u) }))
        ] : [])
    ].sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group));
}
const ORDER = ['İşlemler', 'Sayfalar', 'Daireler', 'Hesaplar', 'Kişiler'];

// ================= Başlangıç =================
async function start() {
    applyPrefs();
    initForms();
    session.onExpired = () => endSession('Oturumunuz sona erdi. Lütfen tekrar giriş yapın.');

    const notice = sessionStorage.getItem('ays_message');
    sessionStorage.removeItem('ays_message');

    // E-postadaki bağlantı, bu tarayıcıda oturum açık olsa da yeni şifre ekranını açmalı
    const resetting = () => location.hash.startsWith('#sifre-yenile=');
    if (!resetting()) {
        try {
            store.user = JSON.parse(localStorage.getItem('ays_user'));
        } catch (_) {
            localStorage.removeItem('ays_user');
        }
    }

    addEventListener('hashchange', () => {
        if (!store.user) auth?.show();
        else if (resetting()) location.reload();
        else navigate();
    });
    addEventListener('online', drawOffline);
    addEventListener('offline', drawOffline);
    addEventListener('keydown', event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && store.user) {
            event.preventDefault();
            openSearch();
        }
    });
    // Sekmeye dönünce başkasının yaptığı değişiklikler görünsün
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && store.user && current && !hasOpenPanel()) load(listsOf(current.page));
    });

    if (store.user) return mountShell();
    let failure;
    try {
        store.config = await api('GET', '/api/auth/config');
    } catch (error) {
        failure = error.message;
    }
    auth = mountAuth($('#root'), { onSession: startSession, notice: failure || notice });
}

start();
