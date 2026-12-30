import { html, setHtml, $ } from '../core/html.js';
import { dueState, find, groupState, isManager, isOverdue, isPaid, isPending, lateDays, myUnit, store } from '../core/store.js';
import { byText, date, daysBetween, fold, money, monthName, shiftMonth, sum, sumByCurrency, thisMonth, today } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { scene, windowArt } from '../ui/art.js';
import { badge, bindMonthPicker, categoryBars, groupByCategory, monthColumns, monthlyTotals, monthPicker, notReady, noticeBadge, pageHead, shareBar, STATES } from '../ui/parts.js';
import { accountIcon, balanceText, openAccount } from './accounts.js';
import { collect, createDues, createDuesForAll, openDue, openGroup, setDuesFilter, showOverdue, unitsOf, unitWindow } from './dues.js';
import { comparison, createExpense, openExpense, showExpenses } from './expenses.js';
import { openNotification, reportPayment, showPending } from './notifications.js';
import { prefs } from '../core/store.js';
import { isOpenRequest, openRequest } from './requests.js';
import { openUser } from './users.js';
import { go } from '../router.js';

let month = thisMonth();

export const dashboardView = {
    lists: ['notifications', 'dues', 'expenses', 'accounts', 'users', 'units', 'requests'],
    residentLists: ['notifications', 'dues', 'expenses', 'me', 'announcements'],
    mount(root) {
        let lit = false;
        const update = () => {
            setHtml(root, isManager() ? adminPage(lit) : residentPage(lit));
            lit ||= !!store.lists.dues;
        };
        bindMonthPicker(root, next => {
            month = next;
            lit = false;
            update();
        });
        root.addEventListener('click', event => {
            const on = name => event.target.closest(`[data-${name}]`);
            const id = name => Number(on(name).dataset[name]);
            if (on('do')) ACTIONS[on('do').dataset.do]();
            else if (on('collect')) collect(find('dues', id('collect')));
            else if (on('due')) openDue(find('dues', id('due')));
            else if (on('notice')) openNotification(find('notifications', id('notice')));
            else if (on('member')) openUser(find('users', id('member')));
            else if (on('request')) openRequest(find('requests', id('request')));
            else if (on('expense')) openExpense(find('expenses', id('expense')));
            else if (on('account')) openAccount(find('accounts', id('account')));
            else if (on('unit')) openGroup(on('unit').dataset.unit, on('unit').dataset.cell);
            else if (on('category')) showExpenses({ month, category: on('category').dataset.category });
        });
        update();
        return { update };
    }
};

const ACTIONS = {
    dues: createDues, allDues: createDuesForAll, expense: createExpense, report: reportPayment, pending: showPending, overdue: showOverdue,
    unpaid() {
        setDuesFilter({ status: 'unpaid' });
        go('aidatlar/tablo');
    },
    monthDues() {
        setDuesFilter({ month });
        go('aidatlar/tablo');
    },
    monthExpenses: () => showExpenses({ month })
};

const section = (title, content, link) => html`
    <section class="block"><div class="block-head"><h2 class="section-title">${title}</h2>${link}</div>${content}</section>`;
const more = (label, action) => html`<button type="button" class="link" data-do="${action}">${label}${icon('right')}</button>`;

// ================= Ortak parçalar =================
function facadeStrip(lit) {
    const { dues } = store.lists;
    if (!dues) return html`<div class="strip">${notReady(dues, 3)}</div>`;
    const units = unitsOf(dues);
    const inMonth = dues.filter(d => d.dueDate.startsWith(month));
    const paid = inMonth.filter(isPaid).length;
    return html`<div class="strip">
        <p class="strip-title"><strong>${monthName(month)}</strong><span>${inMonth.length ? `${inMonth.length} aidattan ${paid} tanesi ödendi` : dues.length ? 'Bu ay için aidat yok' : 'Henüz aidat eklenmedi'}</span></p>
        ${units.length > 0 && html`<div class="strip-windows ${lit ? '' : 'lighting'}">${units.map(unitWindow(dues, month))}</div>`}
        ${!dues.length && html`<button type="button" class="btn btn-on-deep" data-do="allDues">${units.length ? 'Bütün dairelere aidat ekle' : 'Daireleri ekle'}</button>`}
    </div>`;
}

function collection() {
    const { dues } = store.lists;
    const wait = notReady(dues, 3);
    if (wait) return section('Tahsilat', wait);
    const inMonth = dues.filter(d => d.dueDate.startsWith(month));
    const groups = [['paid', 'ok'], ['pending', 'warn'], ['overdue', 'bad']].map(([state, tone]) => {
        const list = inMonth.filter(d => dueState(d) === state);
        return { state, tone, label: STATES[state][0], kurus: sum(list), count: list.length };
    });
    const total = sum(inMonth);
    return section(`${monthName(month)} tahsilatı`, html`
        ${total ? html`<p class="big-number">%${Math.floor(groups[0].kurus / total * 100)} <small>${money(groups[0].kurus)} / ${money(total)}</small></p>` : html`<p class="note">Son ödeme tarihi bu aya denk gelen aidat yok.</p>`}
        ${total > 0 && html`${shareBar(groups)}<dl class="key">${groups.map(g => html`<div class="l-${g.state}"><dt>${icon(STATES[g.state][2])}${g.label}<small>${g.count} aidat</small></dt><dd>${money(g.kurus)}</dd></div>`)}</dl>
        <p class="note">Oran, son ödeme tarihi bu ayda olan aidatlardan hesaplanır.</p>`}`,
    total > 0 && more('Kayıtlar', 'monthDues'));
}

function monthExpenses() {
    const { expenses } = store.lists;
    const wait = notReady(expenses, 3);
    if (wait) return section('Giderler', wait);
    const inMonth = expenses.filter(e => e.expenseDate.startsWith(month));
    const total = sum(inMonth);
    return section(`${monthName(month)} giderleri`, html`
            <p class="big-number">${money(total)}</p><p class="sub">${comparison(total, sum(expenses.filter(e => e.expenseDate.startsWith(shiftMonth(month, -1)))), month)}</p>
            ${inMonth.length > 0 && categoryBars(groupByCategory(inMonth), 5)}`, inMonth.length > 0 && more('Kayıtlar', 'monthExpenses'));
}

function yearExpenses() {
    const { expenses } = store.lists;
    return expenses && section('Son 12 ayın giderleri', expenses.length
        ? monthColumns(monthlyTotals(expenses, month > thisMonth() ? month : thisMonth()), month)
        : html`<p class="note">Gider eklendikçe aylık toplamlar burada görünür.</p>`);
}

const lastExpenses = () => store.lists.expenses?.length > 0 && section('Son giderler', html`<ul class="rows">${
    [...store.lists.expenses].sort((a, b) => byText(b.expenseDate, a.expenseDate) || b.id - a.id).slice(0, 5).map(e => html`
    <li><button type="button" data-expense="${e.id}"><span><strong>${e.category}</strong><small class="clip">${e.description}</small></span><small>${date(e.expenseDate, 'short')}</small><b>${money(e.kurus)}</b></button></li>`)}</ul>`);

// ================= Yönetici =================
function adminPage(lit) {
    const { accounts, dues, notifications } = store.lists;
    const pending = notifications?.filter(isPending);
    const unpaid = dues?.filter(d => !isPaid(d));
    const overdue = dues?.filter(isOverdue);
    const totals = accounts && sumByCurrency(accounts);
    const figure = (label, value, note, action, tone = '') => html`
        <button type="button" data-do="${action}" class="${tone}"><span>${label}</span><strong>${value}</strong><small>${note}</small></button>`;

    return html`
        ${pageHead({ title: 'Genel bakış', actions: html`${monthPicker(month)}
            <button type="button" class="btn" data-do="expense">Gider ekle</button><button type="button" class="btn btn-primary" data-do="dues">${icon('plus')}<span>Aidat ekle</span></button>` })}
        <section class="slab" aria-label="Kasa ve daireler">
            <div class="slab-main">
                <p class="slab-label">Kasa ve banka</p>
                ${!accounts ? html`<p class="slab-total">${accounts === null ? 'Yüklenemedi' : '…'}</p>` : accounts.length ? html`
                    <p class="slab-total">${prefs.hideBalances ? '••••••' : money(totals[0][1], totals[0][0])}</p>
                    ${totals.slice(1).map(([code, kurus]) => html`<p class="slab-other">${prefs.hideBalances ? '••••' : money(kurus, code)}</p>`)}
                    <ul>${accounts.slice(0, 4).map(a => html`<li><button type="button" data-account="${a.id}">${accountIcon(a)}<span>${a.accountName}</span><b>${balanceText(a)}</b></button></li>`)}</ul>
                    ${accounts.length > 4 && html`<a href="#hesaplar">${accounts.length - 4} hesap daha</a>`}`
                    : html`<p class="slab-text">Ödeme ve gider kaydetmek için önce bir kasa veya banka hesabı gerekir.</p><a class="btn btn-on-deep" href="#hesaplar">Hesap ekle</a>`}
            </div>
            ${facadeStrip(lit)}
        </section>
        <div class="figures">
            ${figure('Onay bekleyen bildirim', pending ? pending.length : '-', pending?.length ? `Toplam ${money(sum(pending))}` : pending ? 'Bekleyen yok' : 'Yüklenemedi', 'pending', pending?.length ? 'is-warn' : '')}
            ${figure('Gecikmiş aidat', overdue ? money(sum(overdue)) : '-', overdue?.length ? `${overdue.length} kayıt` : overdue ? 'Geciken yok' : 'Yüklenemedi', 'overdue', overdue?.length ? 'is-bad' : '')}
            ${figure('Ödenmemiş toplam aidat', unpaid ? money(sum(unpaid)) : '-', unpaid ? `Gecikenler dahil ${unpaid.length} kayıt` : 'Yüklenemedi', 'unpaid')}
        </div>
        <div class="grid-2"><div>${todo(pending, unpaid)}${monthExpenses()}</div><div>${collection()}${yearExpenses()}${lastExpenses()}</div></div>`;
}

function todo(pending, unpaid) {
    if (!pending || !unpaid) return section('Sırada ne var', notReady(pending && unpaid, 4) || notReady(null));
    const late = unpaid.filter(isOverdue).sort((a, b) => byText(a.dueDate, b.dueDate));
    const soon = unpaid.filter(d => !isOverdue(d) && daysBetween(today(), d.dueDate) <= 7).sort((a, b) => byText(a.dueDate, b.dueDate));
    const row = d => html`<li>
        <button type="button" data-due="${d.id}"><span><strong>${d.apartmentNo}</strong><small class="${isOverdue(d) ? 'is-bad' : ''}">${isOverdue(d) ? `${lateDays(d)} gün gecikti` : `Son ödeme ${date(d.dueDate, 'short')}`}</small></span><b>${money(d.kurus)}</b></button>
        <button type="button" class="btn btn-small" data-collect="${d.id}">Ödeme al</button></li>`;
    const members = (store.lists.users || []).filter(u => !u.approved);
    const requests = (store.lists.requests || []).filter(isOpenRequest);
    const items = [
        ...members.slice(0, 3).map(u => html`<li>
            <button type="button" data-member="${u.id}"><span><strong>${u.fullName}</strong><small>Apartmana katılmak istiyor. Yazdığı daire: ${u.apartmentNo}</small></span></button>
            <button type="button" class="btn btn-small btn-primary" data-member="${u.id}">İncele</button></li>`),
        ...requests.slice(0, 3).map(r => html`<li>
            <button type="button" data-request="${r.id}"><span><strong>${r.title}</strong><small class="clip">${[r.senderName, r.apartmentNo].filter(Boolean).join(', ')}</small></span></button>
            <button type="button" class="btn btn-small" data-request="${r.id}">Aç</button></li>`),
        ...pending.slice(0, 4).map(n => html`<li>
            <button type="button" data-notice="${n.id}"><span><strong>${n.user?.fullName}</strong><small class="clip">${n.description}</small></span><b>${money(n.kurus)}</b></button>
            <button type="button" class="btn btn-small btn-primary" data-notice="${n.id}">İncele</button></li>`),
        ...late.slice(0, 4).map(row), ...soon.slice(0, 3).map(row)
    ];
    return section('Sırada ne var', items.length ? html`<ul class="rows with-action">${items}</ul>`
        : html`<div class="calm">${scene('building')}<p>Onay bekleyen bildirim, yeni talep, geciken veya 7 gün içinde dolacak aidat yok.</p></div>`);
}

// ================= Site sakini =================
/** Sakinin kendi dairesi: seçili yılın her ayı için bir pencere. */
function ownYear(lit) {
    const { dues } = store.lists;
    const unit = myUnit();
    if (!dues) return html`<div class="strip">${notReady(dues, 3)}</div>`;
    const year = month.slice(0, 4);
    const inYear = dues.filter(d => d.dueDate.startsWith(year));
    return html`<div class="strip">
        <p class="strip-title"><strong>${unit ? `${unit}, ${year}` : year}</strong><span>${inYear.length ? `${inYear.length} aidattan ${inYear.filter(isPaid).length} tanesi ödendi` : unit ? 'Bu yıl için aidat yok' : ''}</span></p>
        ${unit ? html`<div class="strip-windows strip-year ${lit ? '' : 'lighting'}">${Array.from({ length: 12 }, (_, i) => {
            const key = `${year}-${String(i + 1).padStart(2, '0')}`;
            const state = groupState(inYear.filter(d => d.dueDate.startsWith(key)));
            const content = html`${windowArt(state)}<span>${monthName(key, 'short')}</span>`;
            return state === 'none'
                ? html`<div class="win w-none" role="img" aria-label="${monthName(key)}: ${STATES.none[0]}">${content}</div>`
                : html`<button type="button" class="win w-${state}" style="--i:${i}" data-unit="${fold(unit)}" data-cell="${key}" aria-label="${monthName(key)}: ${STATES[state][0]}">${content}</button>`;
        })}</div>` : html`<p class="slab-text">Daireniz henüz tanımlanmadı. Aidatlarınızı görebilmeniz için yönetimin hesabınızı dairenize bağlaması gerekiyor.</p>`}
    </div>`;
}

function residentPage(lit) {
    const { dues } = store.lists;
    const unpaid = dues?.filter(d => !isPaid(d)) || [];
    const late = unpaid.filter(isOverdue);
    const { notifications } = store.lists;
    const wait = notReady(notifications, 3);
    const pending = notifications?.filter(isPending) || [];
    return html`
        ${pageHead({ title: 'Genel bakış', actions: monthPicker(month) })}
        <section class="slab" aria-label="Dairem">
            <div class="slab-main">
                <p class="slab-label">${myUnit() ? `${myUnit()}, ödenmemiş aidat` : 'Ödeme bildirimi'}</p>
                ${dues && myUnit() && html`<p class="slab-total">${money(sum(unpaid))}</p>
                    <p class="slab-other">${late.length ? `${late.length} aidat gecikti, toplam ${money(sum(late))}` : unpaid.length ? 'Gecikmiş aidatınız yok.' : 'Ödenmemiş aidatınız yok.'}</p>`}
                <p class="slab-text">${pending.length ? `${pending.length} bildiriminiz yönetim onayı bekliyor.` : 'Aidatınızı yatırdıysanız yönetime bildirin.'}</p>
                <button type="button" class="btn btn-accent" data-do="report">Ödeme bildir</button>
            </div>
            ${ownYear(lit)}
        </section>
        ${store.lists.announcements?.length > 0 && section('Duyurular', html`<ul class="rows">${store.lists.announcements.slice(0, 3).map(a => html`
            <li><a href="#duyurular"><span><strong>${a.title}</strong><small class="clip">${a.body}</small></span>${a.unread && badge(['Yeni', 'info'])}<small>${date(a.createdAt, 'short')}</small></a></li>`)}</ul>`,
            html`<a class="link" href="#duyurular">Tümü${icon('right')}</a>`)}
        ${section('Son bildirimlerim', wait || (notifications.length ? html`<ul class="rows">${notifications.slice(0, 5).map(n => html`
            <li><button type="button" data-notice="${n.id}"><span><strong>${n.description}</strong><small>${date(n.notificationDate, 'time')}</small></span>${noticeBadge(n.status)}<b>${money(n.kurus)}</b></button></li>`)}</ul>`
            : html`<p class="note">Bildirdiğiniz ödemeler ve sonuçları burada görünür.</p>`), notifications?.length > 5 && html`<a class="link" href="#bildirimler">Tümü${icon('right')}</a>`)}
        <div class="grid-2"><div>${monthExpenses()}</div><div>${yearExpenses()}</div></div>`;
}
