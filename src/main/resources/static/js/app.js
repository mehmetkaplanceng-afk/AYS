import { html, setHtml, $, $$ } from './core/html.js';
import { api, session } from './core/api.js';
import { apartments, applyPrefs, find, isChief, isManager, isOverdue, isPending, load, onChange, prefs, setPref, store } from './core/store.js';
import { disablePush, isInstalled, isPhone, renewPush, startWorker } from './core/device.js';
import { date, initials, money, sum } from './core/format.js';
import { icon, logo } from './ui/icons.js';
import { closeAllPanels, hasOpenPanel, openMenu, openPanel, toast } from './ui/overlay.js';
import { initForms } from './ui/forms.js';
import { empty } from './ui/art.js';
import { installApp } from './ui/install.js';
import { openPalette } from './ui/palette.js';
import { failed, noticeBadge } from './ui/parts.js';
import { go, route } from './router.js';
import { mountAuth } from './views/auth.js';
import { dashboardView } from './views/dashboard.js';
import { createDues, createDuesForAll, duesView, setDuesFilter, showOverdue } from './views/dues.js';
import { createExpense, expensesView } from './views/expenses.js';
import { accountsView, createAccount, openAccount } from './views/accounts.js';
import { notificationsView, openNotification, reportPayment, showPending } from './views/notifications.js';
import { isWaiting, openUser, usersView } from './views/users.js';
import { changePassword, settingsView } from './views/settings.js';
import { reportsView } from './views/reports.js';
import { announcementsView, editAnnouncement } from './views/announcements.js';
import { createRequest, isOpenRequest, requestsView } from './views/requests.js';
import { documentsView } from './views/documents.js';
import { buildingView, mountWaiting, openBuildingMenu } from './views/building.js';

// Menü sırası ve yetkiler. admin/resident: o roldeki adı; yoksa sayfa o role kapalıdır. bottom: telefondaki alt menüde yer alır.
const PAGES = [
    { id: 'genel', view: dashboardView, icon: 'home', admin: 'Genel bakış', resident: 'Genel bakış', bottom: 'Genel', group: 'Genel' },
    { id: 'duyurular', view: announcementsView, icon: 'megaphone', admin: 'Duyurular', resident: 'Duyurular', bottom: 'Duyurular', group: 'Genel' },
    { id: 'bildirimler', view: notificationsView, icon: 'inbox', admin: 'Ödeme bildirimleri', resident: 'Ödemelerim', bottom: 'Ödemeler', group: 'Genel' },
    { id: 'talepler', view: requestsView, icon: 'wrench', admin: 'Arıza ve talepler', resident: 'Taleplerim', group: 'Genel' },
    { id: 'aidatlar', view: duesView, icon: 'dues', admin: 'Aidatlar', resident: 'Aidatlarım', bottom: 'Aidatlar', group: 'Finans' },
    { id: 'giderler', view: expensesView, icon: 'expense', admin: 'Giderler', resident: 'Ortak giderler', group: 'Finans' },
    { id: 'hesaplar', view: accountsView, icon: 'wallet', admin: 'Kasa ve banka', group: 'Finans' },
    { id: 'raporlar', view: reportsView, icon: 'report', admin: 'Raporlar', resident: 'Raporlar', group: 'Finans' },
    { id: 'apartman', view: buildingView, icon: 'grid', admin: 'Apartman bilgileri', resident: 'Daire planı', group: 'Apartman' },
    { id: 'belgeler', view: documentsView, icon: 'folder', admin: 'Belgeler', resident: 'Belgeler', group: 'Apartman' },
    { id: 'kullanicilar', view: usersView, icon: 'people', admin: 'Kişiler', group: 'Apartman' },
    { id: 'ayarlar', view: settingsView, icon: 'settings', admin: 'Ayarlar', resident: 'Hesabım', group: 'Hesap' }
];
/** Menüdeki sayılar: yöneticide ilgilenmesi gerekenler, sakinde okunmamış duyurular. */
const COUNTS = {
    bildirimler: ['notifications', n => isManager() && isPending(n)], duyurular: ['announcements', a => a.unread],
    talepler: ['requests', r => isManager() && isOpenRequest(r)], kullanicilar: ['users', isWaiting]
};
const roleName = () => isChief() ? 'Genel yönetici' : isManager() ? 'Yönetici' : 'Site sakini';
const nameOf = page => isManager() ? page.admin : page.resident;
const pages = () => PAGES.filter(nameOf);
const listsOf = page => (isManager() ? page.view.lists : page.view.residentLists || page.view.lists);

let current = null;
let auth = null;

// ================= Oturum =================
function startSession({ token, ...user }, message) {
    store.user = user;
    localStorage.setItem('ays_user', JSON.stringify(user));
    history.replaceState(null, '', `${location.pathname}#genel`);
    auth = null;
    enter();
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
        // Çıkış yapılan telefona bildirim gitmesin
        await disablePush();
        await api('POST', '/api/auth/logout');
        endSession('Çıkış yapıldı.');
    } catch (error) {
        // Çerezi yalnızca sunucu silebilir; istek ulaşmadıysa oturum hâlâ açıktır.
        if (store.user) toast(`Çıkış yapılamadı. ${error.message}`, 'bad');
    }
}

/** Önce kişinin apartmanlarını öğrenir; onaylı apartmanı yoksa bekleme ekranını açar. */
async function enter() {
    await load(['me'], { force: true });
    if (!store.user) return;
    const root = $('#root');
    if (!store.lists.me) {
        setHtml(root, html`<main class="waiting">${failed()}</main>`);
        $('[data-retry]', root).addEventListener('click', enter);
    } else if (store.building) {
        mountShell();
        renewPush();
    }
    else mountWaiting(root, { onRefresh: () => enter().then(() => !store.building && toast('Henüz onaylanmadı.', 'info')), onLogout: logout });
}

/** Yönetici kişinin yetkisini veya üyeliğini değiştirdiyse ekran baştan kurulur. */
let shownAccess = '';
const accessKey = () => `${store.building?.id} ${isManager()}`;

// ================= Çerçeve =================
function mountShell() {
    const groups = [...new Set(pages().map(p => p.group))];
    const link = page => html`<a href="#${page.id}" data-page="${page.id}" title="${nameOf(page)}">${icon(page.icon)}<span>${nameOf(page)}</span><b class="count" data-count="${page.id}" hidden></b></a>`;
    const bottom = pages().filter(p => p.bottom);
    shownAccess = accessKey();
    const { fullName, email } = store.user;
    setHtml($('#root'), html`
        <a class="skip" href="#icerik">İçeriğe geç</a>
        <div class="app">
            <aside class="sidebar">
                <div class="brand">${logo()}<span><strong>AYS</strong><small>Apartman Yönetim Sistemi</small></span></div>
                <button type="button" class="site-switch" data-site aria-haspopup="menu" aria-expanded="false" aria-label="Apartman değiştir">${icon('dues')}<span data-site-name></span>${icon('down')}</button>
                <nav aria-label="Ana menü"><i class="nav-mark" aria-hidden="true"></i>${groups.map(g => html`<p>${g}</p>${pages().filter(p => p.group === g).map(link)}`)}</nav>
                <button type="button" class="side-toggle" data-side aria-label="Menüyü daralt veya genişlet">${icon('sidebar')}<span>Menüyü daralt</span></button>
            </aside>
            <div class="main">
                <header class="topbar">
                    <button type="button" class="brand topbar-brand" data-site aria-haspopup="menu" aria-expanded="false" aria-label="Apartman değiştir">${logo()}<strong data-site-name></strong>${icon('down')}</button>
                    <p class="crumb" data-crumb></p>
                    <button type="button" class="find" data-find>${icon('search')}<span>Ara veya işlem yap</span><kbd>Ctrl K</kbd></button>
                    <button type="button" class="icon-btn" data-theme-toggle aria-label="Açık veya koyu temaya geç"></button>
                    <button type="button" class="icon-btn has-dot" data-center aria-label="Bildirim merkezi">${icon('bell')}<i hidden></i></button>
                    <button type="button" class="me" data-me aria-haspopup="menu" aria-expanded="false"><span class="avatar" aria-hidden="true">${initials(fullName || email)}</span><span class="me-name"><strong>${fullName || email}</strong><small>${roleName()}</small></span>${icon('down')}</button>
                </header>
                <p class="banner offline" data-offline role="status" hidden>${icon('alert')}İnternet bağlantısı kesildi. Ekrandaki bilgiler güncel olmayabilir.</p>
                <main id="icerik" class="content" tabindex="-1"></main>
            </div>
            <nav class="bottom" aria-label="Alt menü">${bottom.map(p => html`<a href="#${p.id}" data-page="${p.id}">${icon(p.icon)}<span>${p.bottom}</span><b class="count" data-count="${p.id}" hidden></b></a>`)}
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
        [isManager() ? 'Ayarlar' : 'Hesabım', 'settings', () => go('ayarlar')],
        ['Şifremi değiştir', 'key', changePassword],
        ...(isChief() ? [['API dokümantasyonu', 'code', () => window.open('/swagger-ui.html', '_blank', 'noopener')]] : []),
        ['Çıkış yap', 'logout', logout]
    ], html`<p class="menu-head">${email}</p>`));
    $('#icerik').addEventListener('click', event => {
        if (event.target.closest('[data-retry]')) load(listsOf(current.page), { force: true });
    });
    $$('[data-site]', root).forEach(b => b.addEventListener('click', () => openBuildingMenu(b)));
    drawSite();
    drawThemeIcon();
    drawOffline();
    navigate();
    load(['notifications', 'announcements', 'units', ...(isManager() ? ['requests', 'users'] : [])]);
}

const drawSite = () => $$('[data-site-name]').forEach(name => { name.textContent = store.building.name; });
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
    if (!current) return;
    if (names.includes('me') && store.lists.me) {
        if (accessKey() !== shownAccess) return location.reload();
        drawSite();
    }
    if (Object.values(COUNTS).some(([list]) => names.includes(list))) drawCounts();
    if (current.view && names.some(name => listsOf(current.page).includes(name))) current.view.update(names);
});

const countOf = page => {
    const [list, test] = COUNTS[page];
    return (store.lists[list] || []).filter(test).length;
};

function drawCounts() {
    let total = 0;
    for (const page of Object.keys(COUNTS)) {
        const count = countOf(page);
        total += count;
        $$(`[data-count=${page}]`).forEach(b => {
            b.hidden = !count;
            b.textContent = count > 99 ? '99+' : count;
        });
    }
    $('[data-center] i').hidden = !total;
}

// ================= Bildirim merkezi, menü, arama =================
async function openCenter() {
    await load(isManager() ? ['notifications', 'dues', 'accounts', 'requests', 'users'] : ['notifications', 'announcements']);
    const notices = (store.lists.notifications || []).filter(n => !isManager() || isPending(n));
    const late = isManager() ? (store.lists.dues || []).filter(isOverdue) : [];
    const news = [['kullanicilar', 'people', 'kişi katılmak için onay bekliyor'], ['talepler', 'wrench', 'yeni arıza veya talep var'], ['duyurular', 'megaphone', 'okunmamış duyuru var']]
        .filter(([page]) => pages().some(p => p.id === page) && countOf(page));
    const panel = openPanel({
        size: 'sm', title: 'Bildirim merkezi',
        body: notices.length || late.length || news.length ? html`
            ${news.map(([page, name, text]) => html`<button type="button" class="banner banner-button banner-calm" data-go="${page}">${icon(name)}<span>${countOf(page)} ${text}</span>${icon('right')}</button>`)}
            ${late.length > 0 && html`<button type="button" class="banner banner-button" data-late>${icon('alert')}<span>${late.length} aidat gecikti, toplam ${money(sum(late))}</span>${icon('right')}</button>`}
            <ul class="rows">${notices.slice(0, 20).map(n => html`<li><button type="button" data-notice="${n.id}"><span><strong>${isManager() ? n.user?.fullName : n.description}</strong><small>${date(n.notificationDate, 'time')}</small></span>${!isManager() && noticeBadge(n.status)}<b>${money(n.kurus)}</b></button></li>`)}</ul>`
            : empty({ art: 'letter', title: 'Yeni bir şey yok', text: isManager() ? 'Onay bekleyen bildirim, yeni talep veya geciken aidat yok.' : 'Duyurular ve bildirdiğiniz ödemelerin sonucu burada görünür.' }),
        footer: notices.length > 0 && html`<button type="button" class="btn" data-all>Tümünü aç</button>`,
        onMount: element => element.addEventListener('click', event => {
            const notice = event.target.closest('[data-notice]');
            const target = notice ? () => openNotification(find('notifications', Number(notice.dataset.notice)))
                : event.target.closest('[data-go]') ? () => go(event.target.closest('[data-go]').dataset.go)
                : event.target.closest('[data-late]') ? showOverdue
                : event.target.closest('[data-all]') ? (isManager() ? showPending : () => go('bildirimler')) : null;
            if (!target) return;
            panel.close();
            target();
        })
    });
}

function openMore() {
    const panel = openPanel({
        size: 'sm', title: store.user.fullName || store.user.email, eyebrow: roleName(),
        body: html`<ul class="more">${pages().filter(p => !p.bottom).map(p => html`<li><a href="#${p.id}">${icon(p.icon)}${nameOf(p)}${COUNTS[p.id] && countOf(p.id) > 0 && html`<b class="count">${countOf(p.id)}</b>`}</a></li>`)}
            <li><button type="button" data-find>${icon('search')}Ara</button></li>${!isInstalled() && html`<li><button type="button" data-install>${icon('phone')}Telefona yükle</button></li>`}<li><button type="button" data-swap-theme>${icon('moon')}Temayı değiştir</button></li><li><button type="button" data-out>${icon('logout')}Çıkış yap</button></li></ul>`,
        onMount: element => element.addEventListener('click', event => {
            const on = selector => event.target.closest(selector);
            if (on('[data-swap-theme]')) toggleTheme();
            else if (on('a')) panel.close();
            else if (on('[data-find]')) {
                panel.close();
                openSearch();
            } else if (on('[data-install]')) {
                panel.close();
                installApp();
            } else if (on('[data-out]')) logout();
        })
    });
}

function openSearch() {
    if (hasOpenPanel()) return;
    load(isManager() ? ['dues', 'accounts', 'users', 'expenses'] : []).then(() => openPalette(entries));
}

function entries() {
    const { accounts, users, dues } = store.lists;
    const action = (label, name, run) => ({ group: 'İşlemler', label, icon: name, run, always: true });
    return [
        ...(isManager() ? [
            action('Aidat ekle', 'dues', createDues), action('Bütün dairelere aidat ekle', 'dues', createDuesForAll), action('Duyuru yayınla', 'megaphone', () => editAnnouncement()), action('Gider ekle', 'expense', createExpense), action('Hesap ekle', 'wallet', () => createAccount()),
            action('Bekleyen bildirimleri incele', 'inbox', showPending), action('Geciken aidatları göster', 'alert', showOverdue)
        ] : [action('Ödeme bildir', 'inbox', reportPayment), action('Arıza veya talep bildir', 'wrench', createRequest)]),
        ...pages().map(p => ({ group: 'Sayfalar', label: nameOf(p), icon: p.icon, run: () => go(p.id), always: true })),
        action('Temayı değiştir', 'moon', toggleTheme),
        ...(isManager() ? apartments(dues || []) : []).map(u => ({
            group: 'Daireler', label: u.name, note: `${u.dues.length} aidat`, icon: 'home',
            run() {
                setDuesFilter({ q: u.name });
                go('aidatlar/tablo');
            }
        })),
        ...(isManager() ? [
            ...(accounts || []).map(a => ({ group: 'Hesaplar', label: a.accountName, note: money(a.kurus, a.currency), icon: 'wallet', run: () => openAccount(a) })),
            ...(users || []).map(u => ({ group: 'Kişiler', label: u.fullName, note: u.email, icon: 'user', run: () => openUser(u) }))
        ] : [])
    ].sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group));
}
const ORDER = ['İşlemler', 'Sayfalar', 'Daireler', 'Hesaplar', 'Kişiler'];

// ================= Başlangıç =================
/** Bildirime dokununca açılan adres: /?bina=1#duyurular */
function openFromNotice(address) {
    const url = new URL(address, location.origin);
    const building = Number(url.searchParams.get('bina'));
    if (building && building !== store.building?.id) localStorage.setItem('ays_building', building);
    if (current && (!building || building === store.building.id)) go(url.hash.slice(1) || 'genel');
    else {
        history.replaceState(null, '', `/${url.hash}`);
        if (current) location.reload();
    }
}

async function start() {
    applyPrefs();
    initForms();
    startWorker(openFromNotice);
    if (location.search.includes('bina=')) openFromNotice(location.href);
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
        else if (!current) return;
        else if (resetting()) location.reload();
        else navigate();
    });
    addEventListener('online', drawOffline);
    addEventListener('offline', drawOffline);
    addEventListener('keydown', event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && current) {
            event.preventDefault();
            openSearch();
        }
    });
    // Sekmeye dönünce başkasının yaptığı değişiklikler görünsün
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && store.user && current && !hasOpenPanel()) load(listsOf(current.page));
    });

    if (store.user) return enter();
    let failure;
    try {
        store.config = await api('GET', '/api/auth/config');
    } catch (error) {
        failure = error.message;
    }
    auth = mountAuth($('#root'), { onSession: startSession, notice: failure || notice });
}

start();
