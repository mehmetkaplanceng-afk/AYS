import { html, setHtml, $, debounce } from '../core/html.js';
import { apartments, dueState, find, groupState, homeKind, isAdmin, isFresh, isOverdue, isPaid, lateDays, mutate, myUnit, peopleOf, store } from '../core/store.js';
import { byText, date, daysBetween, fold, money, monthName, monthOf, shortMoney, sum, thisMonth, today } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { empty, windowArt } from '../ui/art.js';
import { ask, openPanel, toast } from '../ui/overlay.js';
import { accountField, bindBalancePreview, field, openForm } from '../ui/forms.js';
import { bindMonthPicker, monthPicker, notReady, pageHead, segments, stateBadge, STATES } from '../ui/parts.js';
import { Table } from '../ui/table.js';
import { createAccount } from './accounts.js';
import { go } from '../router.js';

// Filtreler sayfadan çıkıp dönünce korunur
const filters = { q: '', status: 'all', month: '', from: '', to: '' };
let year = Number(thisMonth().slice(0, 4));
let unitMonth = thisMonth();
let zoom = 1;

const STATUS = {
    all: () => true, unpaid: d => !isPaid(d), overdue: isOverdue,
    soon: d => !isPaid(d) && !isOverdue(d) && daysBetween(today(), d.dueDate) <= 7, paid: isPaid
};

export function setDuesFilter(next) {
    Object.assign(filters, { q: '', status: 'all', month: '', from: '', to: '' }, next);
}

const inPeriod = due => (!filters.month || due.dueDate.startsWith(filters.month))
    && (!filters.from || due.dueDate >= filters.from) && (!filters.to || due.dueDate <= filters.to)
    && fold(due.apartmentNo).includes(fold(filters.q));

const HOME = { own: ['Siz', 'Sizin daireniz'], admin: ['Yönetici', 'Yönetici dairesi'] };
/** Yöneticinin dairesini diğerlerinden ayıran etiket. */
const homeTag = unit => {
    const kind = homeKind(unit);
    return kind && html`<em class="home-tag" title="${HOME[kind][1]}">${icon('home')}${HOME[kind][0]}</em>`;
};
const homeLabel = unit => homeKind(unit) ? `, ${HOME[homeKind(unit)][1].toLocaleLowerCase('tr-TR')}` : '';

export const duesView = {
    lists: ['dues', 'users'],
    residentLists: ['dues', 'me'],
    mount(root, sub) {
        const tabs = [['tablo', 'Tablo', 'table'], ['cizelge', 'Yıllık çizelge', 'calendar'], ...(isAdmin() ? [['daireler', 'Daireler', 'grid']] : [])];
        const mode = tabs.some(([id]) => id === sub) ? sub : 'tablo';
        setHtml(root, html`
            ${pageHead({
                title: isAdmin() ? 'Aidatlar' : 'Aidatlarım',
                text: isAdmin() ? '' : 'Yalnızca kendi dairenizin kayıtlarını görürsünüz.',
                actions: html`
                    <a class="btn" href="#raporlar/${mode === 'cizelge' ? 'cizelge' : 'aidat'}">${icon('print')}<span>Yazdır</span></a>
                    ${isAdmin() && html`<button type="button" class="btn btn-primary" data-new>${icon('plus')}<span>Aidat ekle</span></button>`}`
            })}
            <div class="tabs" role="group" aria-label="Görünüm">
                ${tabs.map(([id, label, name]) => html`
                    <a href="#aidatlar/${id}" ${mode === id ? 'aria-current=page' : ''}>${icon(name)}${label}</a>`)}
            </div>
            <div data-mode></div>`);
        $('[data-new]', root)?.addEventListener('click', createDues);
        return { tablo: mountTable, cizelge: mountMatrix, daireler: mountUnits }[mode]($('[data-mode]', root));
    }
};

/** Dairesi atanmamış sakine, boş listenin nedenini söyler. */
const noUnit = () => empty({
    title: 'Daireniz henüz tanımlanmadı',
    text: 'Aidatlarınızı görebilmeniz için yönetimin hesabınızı dairenize bağlaması gerekiyor.'
});
const noDues = () => !isAdmin() && myUnit() === '' ? noUnit() : empty({
    title: 'Henüz aidat yok',
    text: isAdmin() ? 'Dairenin tutarını ve son ödeme tarihini girerek ilk aidatı ekleyin.' : 'Yönetim aidat eklediğinde burada görünür.',
    action: isAdmin() && html`<button type="button" class="btn btn-primary" data-create>Aidat ekle</button>`
});
const bindCreate = box => box.addEventListener('click', event => {
    if (event.target.closest('[data-create]')) createDues();
});

// ================= Tablo =================
function mountTable(box) {
    setHtml(box, html`
        <div class="toolbar">
            ${isAdmin() && html`<label class="search">${icon('search')}<input type="search" placeholder="Daire ara" aria-label="Daire ara" value="${filters.q}"></label>`}
            <div data-picker></div>
            <details class="popout"><summary class="btn">${icon('calendar')}<span>Tarih aralığı</span></summary><div class="popout-box">
                <div class="field"><label for="due-from">Başlangıç</label><input type="date" id="due-from" name="from" value="${filters.from}"></div>
                <div class="field"><label for="due-to">Bitiş</label><input type="date" id="due-to" name="to" value="${filters.to}"></div></div></details>
            <button type="button" class="btn btn-quiet" data-clear>Filtreleri temizle</button>
            <button type="button" class="icon-btn push" data-options aria-label="Tablo görünümü" aria-haspopup="menu">${icon('columns')}</button>
        </div>
        <div data-status></div><div data-table></div>`);
    bindCreate(box);

    const table = new Table($('[data-table]', box), {
        id: 'dues', unit: 'aidat', sort: { key: 'date', desc: true },
        columns: [
            { key: 'unit', label: 'Daire', cell: d => html`<strong>${d.apartmentNo}</strong>${homeTag(d.apartmentNo)}`, sort: d => d.apartmentNo, main: true },
            { key: 'date', label: 'Son ödeme', cell: d => date(d.dueDate), sort: d => d.dueDate },
            { key: 'status', label: 'Durum', cell: d => stateBadge(dueState(d)), sort: d => STATES[dueState(d)][0] },
            { key: 'late', label: 'Gecikme', cell: d => isOverdue(d) ? `${lateDays(d)} gün` : '', sort: d => isOverdue(d) ? lateDays(d) : 0, optional: true },
            { key: 'amount', label: 'Tutar', cell: d => money(d.kurus), sort: d => d.kurus, align: 'end', foot: rows => money(sum(rows)) }
        ],
        onRow: (due, rows) => openDue(due, rows), rowLabel: d => `${d.apartmentNo} aidatını aç`,
        rowClass: d => `${isFresh('dues', d.id) ? 'fresh' : ''} ${homeKind(d.apartmentNo) ? 'is-home' : ''}`,
        action: isAdmin() ? { label: 'Ödeme al', when: d => !isPaid(d), run: collect } : null
    });

    const update = (resetPage = false) => {
        const list = store.lists.dues;
        setHtml($('[data-picker]', box), monthPicker(filters.month, { allowAll: true }));
        $('[data-clear]', box).hidden = !(filters.q || filters.month || filters.from || filters.to || filters.status !== 'all');
        const wait = notReady(list);
        setHtml($('[data-status]', box), wait || !list.length ? html`` : segments('status', [
            ['all', 'Tümü'], ['unpaid', 'Ödenmemiş'], ['overdue', 'Geciken'], ['soon', '7 gün içinde'], ['paid', 'Ödenen']
        ].map(([id, label]) => [id, label, list.filter(d => inPeriod(d) && STATUS[id](d)).length]), filters.status, 'Ödeme durumu'));
        if (wait) return setHtml($('[data-table]', box), wait);
        table.update(list.filter(d => inPeriod(d) && STATUS[filters.status](d)), {
            resetPage,
            emptyState: list.length ? empty({ art: 'search', title: 'Eşleşen aidat yok', text: 'Filtreleri değiştirin veya temizleyin.' }) : noDues()
        });
    };

    const set = next => {
        Object.assign(filters, next);
        update(true);
    };
    const search = $('[type=search]', box);
    search?.addEventListener('input', debounce(() => set({ q: search.value })));
    bindMonthPicker(box, month => {
        clearRange();
        set({ month, from: '', to: '' });
    });
    const clearRange = () => box.querySelectorAll('.popout input').forEach(input => { input.value = ''; });
    box.addEventListener('change', event => {
        if (event.target.matches('.popout input')) set({ [event.target.name]: event.target.value, month: '' });
    });
    box.addEventListener('click', event => {
        const status = event.target.closest('[data-status][aria-pressed]');
        if (status) {
            set({ status: status.dataset.status });
            $(`[data-status="${filters.status}"]`, box).focus();
        }
        if (event.target.closest('[data-clear]')) {
            if (search) search.value = '';
            clearRange();
            set({ q: '', status: 'all', month: '', from: '', to: '' });
            search?.focus();
        }
        const options = event.target.closest('[data-options]');
        if (options) table.openOptions(options);
    });
    update();
    return { update: () => update() };
}

// ================= Yıllık çizelge =================
const months = () => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);

export function matrixTable(list, { interactive = true } = {}) {
    const columns = months();
    const rows = apartments(list.filter(d => d.dueDate.startsWith(String(year))));
    const cell = (dues, row, month) => {
        if (!dues.length) return html`<td class="m-cell"><span class="m-none" aria-label="Kayıt yok"></span></td>`;
        const state = groupState(dues);
        const content = html`${icon(STATES[state][2])}<span>${shortMoney(sum(dues))}</span>${dues.length > 1 && html`<small>${dues.length} kayıt</small>`}`;
        return html`<td class="m-cell">${interactive
            ? html`<button type="button" class="m-${state} ${dues.some(d => isFresh('dues', d.id)) ? 'fresh' : ''}" data-unit="${row.key}" data-cell="${month}"
                aria-label="${row.name}${homeLabel(row.name)}, ${monthName(month)}: ${STATES[state][0]}, ${money(sum(dues))}">${content}</button>`
            : html`<span class="m-${state}">${content}</span>`}</td>`;
    };
    return html`
        <div class="matrix-wrap" ${interactive ? 'tabindex=0' : ''} role="region" aria-label="${year} aidat çizelgesi">
        <table class="matrix"><thead><tr><th scope="col">Daire</th>${columns.map(m => html`<th scope="col" class="${m === thisMonth() ? 'now' : ''}">${monthName(m, 'short')}</th>`)}<th scope="col" class="end">Ödenen / toplam</th></tr></thead>
        <tbody>${rows.map(row => html`<tr class="${interactive && homeKind(row.name) ? 'is-home' : ''}"><th scope="row">${row.name}${interactive && homeTag(row.name)}</th>${columns.map(m => cell(row.dues.filter(d => d.dueDate.startsWith(m)), row, m))}
            <td class="end m-total"><strong>${shortMoney(sum(row.dues.filter(isPaid)))}</strong><span>${shortMoney(sum(row.dues))}</span></td></tr>`)}</tbody>
        <tfoot><tr><th scope="row">Ödenen / toplam</th>${columns.map(m => {
            const dues = list.filter(d => d.dueDate.startsWith(m));
            return html`<td class="m-total">${dues.length ? html`<strong>${shortMoney(sum(dues.filter(isPaid)))}</strong><span>${shortMoney(sum(dues))}</span>` : ''}</td>`;
        })}<td class="end m-total"><strong>${shortMoney(sum(rows.flatMap(r => r.dues).filter(isPaid)))}</strong><span>${shortMoney(sum(rows.flatMap(r => r.dues)))}</span></td></tr></tfoot>
        </table></div>`;
}

export const setMatrixYear = value => { year = value; };

export const legend = states => html`<ul class="legend">${states.map(s => html`<li class="l-${s}">${icon(STATES[s][2])}${STATES[s][0]}</li>`)}</ul>`;

function mountMatrix(box) {
    bindCreate(box);
    const update = () => {
        const list = store.lists.dues;
        const wait = notReady(list, 8);
        if (wait) return setHtml(box, wait);
        const scroll = $('.matrix-wrap', box)?.scrollLeft;
        const yearDues = list.filter(d => d.dueDate.startsWith(String(year)));
        setHtml(box, html`
            <div class="toolbar">
                <div class="month-picker" role="group" aria-label="Yıl">
                    <button type="button" class="icon-btn" data-year="-1" aria-label="Önceki yıl">${icon('left')}</button><strong>${year}</strong>
                    <button type="button" class="icon-btn" data-year="1" aria-label="Sonraki yıl">${icon('right')}</button></div>
                ${legend(['paid', 'pending', 'overdue', 'mixed'])}
            </div>
            ${!list.length ? noDues() : yearDues.length ? matrixTable(list) : empty({ title: `${year} yılında aidat yok`, text: 'Başka bir yıl seçin.' })}
            <p class="note">Aidatlar son ödeme tarihinin ayına göre yerleştirilir. Ödemenin yapıldığı tarih bu çizelgede yer almaz.</p>`);
        const wrap = $('.matrix-wrap', box);
        if (!wrap) return;
        const now = $('th.now', wrap);
        wrap.scrollLeft = scroll ?? (now ? now.offsetLeft - wrap.clientWidth / 2 : 0);
    };
    box.addEventListener('click', event => {
        const step = event.target.closest('[data-year]');
        if (step) {
            year += Number(step.dataset.year);
            update();
            $(`[data-year="${step.dataset.year}"]`, box).focus();
        }
        const cell = event.target.closest('[data-cell]');
        if (cell) openGroup(cell.dataset.unit, cell.dataset.cell);
    });
    update();
    return { update };
}

// ================= Daireler =================
export function unitGrid(list, month) {
    const inMonth = list.filter(d => d.dueDate.startsWith(month));
    return apartments(list).map((unit, i) => {
        const dues = inMonth.filter(d => fold(d.apartmentNo) === unit.key);
        const state = groupState(dues);
        return html`<button type="button" class="win w-${state} ${homeKind(unit.name) ? 'win-home' : ''} ${dues.some(d => isFresh('dues', d.id)) ? 'fresh' : ''}" style="--i:${Math.min(i, 24)}"
            data-unit="${unit.key}" data-cell="${month}" aria-label="${unit.name}${homeLabel(unit.name)}, ${monthName(month)}: ${STATES[state][0]}">
            ${windowArt(state)}<span>${unit.name}</span>${homeTag(unit.name)}</button>`;
    });
}

function mountUnits(box) {
    bindCreate(box);
    let animated = false;
    const update = () => {
        const list = store.lists.dues;
        const wait = notReady(list, 8);
        if (wait) return setHtml(box, wait);
        if (!list.length) return setHtml(box, noDues());
        const dues = list.filter(d => d.dueDate.startsWith(unitMonth));
        const paid = sum(dues.filter(isPaid));
        setHtml(box, html`
            <div class="toolbar">${monthPicker(unitMonth)}${legend(['paid', 'pending', 'overdue', 'mixed', 'none'])}
                <div class="zoom push" role="group" aria-label="Yakınlaştırma">
                    <button type="button" class="icon-btn" data-zoom="-1" aria-label="Uzaklaştır" ${zoom > 0 ? '' : 'disabled'}>${icon('minus')}</button>
                    <button type="button" class="icon-btn" data-zoom="1" aria-label="Yakınlaştır" ${zoom < 2 ? '' : 'disabled'}>${icon('plus')}</button></div></div>
            <div class="facade zoom-${zoom} ${animated ? '' : 'lighting'}">
                <div class="facade-roof" aria-hidden="true"></div>
                <div class="facade-sign"><strong>${monthName(unitMonth)}</strong><span>${dues.length ? `${money(paid)} ödendi, ${money(sum(dues) - paid)} bekliyor` : 'Bu ay için aidat yok'}</span></div>
                <div class="facade-grid">${unitGrid(list, unitMonth)}</div>
                <div class="facade-base" aria-hidden="true"><i></i></div>
            </div>
            <p class="note">Pencereler daire numarasına göre dizilir; gerçek kat planını göstermez.</p>`);
        animated = true;
    };
    bindMonthPicker(box, month => {
        unitMonth = month;
        animated = false;
        update();
    });
    box.addEventListener('click', event => {
        const step = event.target.closest('[data-zoom]');
        if (step) {
            zoom += Number(step.dataset.zoom);
            update();
        }
        const unit = event.target.closest('[data-unit]');
        if (unit) openGroup(unit.dataset.unit, unit.dataset.cell);
    });
    update();
    return { update };
}

// ================= Detay =================
/** Bir dairenin bir aydaki kayıtları; tek kayıt varsa doğrudan onu açar. */
export function openGroup(key, month) {
    const ofUnit = store.lists.dues.filter(d => fold(d.apartmentNo) === key).sort((a, b) => byText(a.dueDate, b.dueDate));
    const dues = ofUnit.filter(d => d.dueDate.startsWith(month));
    if (dues.length === 1) return openDue(dues[0]);
    const panel = openPanel({
        title: ofUnit[0]?.apartmentNo || '', eyebrow: monthName(month),
        body: dues.length
            ? html`<p class="lead">Bu ay ${dues.length} aidat kaydı var, toplam ${money(sum(dues))}.</p>${dueList(dues)}`
            : html`${empty({ title: 'Bu ay kayıt yok', text: 'Dairenin diğer aidatları aşağıda.' })}${dueList(ofUnit)}`,
        onMount: element => bindDueList(element, () => panel)
    });
}

const dueList = dues => html`<ul class="rows">${dues.map(d => html`
    <li><button type="button" data-due="${d.id}"><span><strong>${date(d.dueDate, 'long')}</strong></span>${stateBadge(dueState(d))}<b>${money(d.kurus)}</b></button></li>`)}</ul>`;

const bindDueList = (element, panelOf) => element.addEventListener('click', event => {
    const row = event.target.closest('[data-due]');
    if (!row) return;
    panelOf().close();
    openDue(find('dues', Number(row.dataset.due)));
});

export function openDue(shown, rows = []) {
    const due = find('dues', shown.id) || shown;
    const index = rows.findIndex(d => d.id === due.id);
    const step = offset => index >= 0 && rows[index + offset] ? () => openDue(rows[index + offset], rows) : null;
    const others = store.lists.dues.filter(d => d.id !== due.id && fold(d.apartmentNo) === fold(due.apartmentNo))
        .sort((a, b) => byText(b.dueDate, a.dueDate));
    const left = daysBetween(today(), due.dueDate);
    const people = peopleOf(due.apartmentNo);
    const panel = openPanel({
        title: due.apartmentNo, eyebrow: `${monthName(monthOf(due.dueDate))} aidatı`, prev: step(-1), next: step(1),
        body: html`
            <div class="figure"><strong>${money(due.kurus)}</strong>${stateBadge(dueState(due))}</div>
            <dl class="facts">
                ${people.length > 0 && html`<div><dt>Kayıtlı kişiler</dt><dd>${people.map(u => u.role === 'ADMIN' ? `${u.fullName} (yönetici)` : u.fullName).join(', ')}</dd></div>`}
                <div><dt>Son ödeme tarihi</dt><dd>${date(due.dueDate, 'long')}</dd></div>
                ${!isPaid(due) && html`<div><dt>${left < 0 ? 'Gecikme' : 'Kalan süre'}</dt><dd>${left < 0 ? `${-left} gün` : left === 0 ? 'Bugün son gün' : `${left} gün`}</dd></div>`}
            </dl>
            ${others.length > 0 && html`<h3 class="section-title">Dairenin diğer aidatları</h3>${dueList(others.slice(0, 12))}`}`,
        footer: isAdmin() && html`
            <button type="button" class="btn btn-quiet-danger" data-delete>${icon('trash')}<span>Sil</span></button>
            ${!isPaid(due) && html`<button type="button" class="btn btn-primary" data-collect>Ödeme al</button>`}`,
        onMount(element) {
            bindDueList(element, () => panel);
            $('[data-collect]', element)?.addEventListener('click', () => {
                panel.close();
                collect(due);
            });
            $('[data-delete]', element)?.addEventListener('click', async () => {
                const done = await ask({
                    title: 'Aidat silinsin mi?', danger: true, submitLabel: 'Aidatı sil',
                    text: isPaid(due)
                        ? `${due.apartmentNo} bu aidatı ödemiş. Silerseniz ${money(due.kurus)} hesaptan geri düşülür ve hesap hareketlerine iptal kaydı eklenir.`
                        : `${due.apartmentNo}, ${date(due.dueDate, 'long')}, ${money(due.kurus)}`,
                    onConfirm: () => mutate('DELETE', `/api/dues/${due.id}`, undefined, isPaid(due) ? ['dues', 'accounts'] : ['dues'])
                });
                if (!done) return;
                panel.close();
                toast('Aidat silindi.');
            });
        }
    });
}

// ================= İşlemler =================
/** Hesap gerektiren işlemlerden önce çağrılır; hesap yoksa hesap ekleme formunu açar. */
export function hasAccount() {
    if (store.lists.accounts?.length) return true;
    if (store.lists.accounts) createAccount('Bu işlem için önce paranın duracağı bir kasa veya banka hesabı ekleyin.');
    else toast('Hesaplar yüklenemedi. Sayfayı yenileyip tekrar deneyin.', 'bad');
    return false;
}

export function collect(due) {
    if (!hasAccount()) return;
    openForm({
        title: 'Ödeme al', eyebrow: `${due.apartmentNo}, ${monthName(monthOf(due.dueDate))} aidatı`, submitLabel: `${money(due.kurus)} tahsil et`,
        fields: html`
            <div class="figure"><strong>${money(due.kurus)}</strong>${stateBadge(dueState(due))}</div>
            <dl class="facts"><div><dt>Son ödeme tarihi</dt><dd>${date(due.dueDate, 'long')}</dd></div></dl>
            ${accountField('Paranın girdiği hesap')}
            <p class="note">Kaydettiğinizde aidat ödendi olur ve tutar hesaba eklenir.</p>`,
        onMount: form => bindBalancePreview(form, () => due.kurus, 1),
        async onSubmit(values) {
            await mutate('POST', `/api/dues/${due.id}/pay`, values, ['dues', 'accounts'], `dues:${due.id}`);
            const account = find('accounts', Number(values.bankAccountId));
            return { title: 'Ödeme kaydedildi', text: `${due.apartmentNo} için ${money(due.kurus)} işlendi.${account ? ` ${account.accountName} bakiyesi ${money(account.kurus)}.` : ''}` };
        }
    });
}

export function createDues() {
    openForm({
        title: 'Aidat ekle', submitLabel: 'Aidatı ekle',
        fields: html`
            ${field({ name: 'apartmentNo', label: 'Daire', hint: 'Kayıtlı bir daireyse aynı adla yazın; kayıtlar birlikte görünür.', attrs: html`maxlength="255" list="units" autocomplete="off" placeholder="Örn. Daire 12"` })}
            <datalist id="units">${apartments(store.lists.dues || []).map(u => html`<option value="${u.name}"></option>`)}</datalist>
            <div class="field-row">
                ${field({ name: 'amount', label: 'Tutar', type: 'money' })}
                ${field({ name: 'dueDate', label: 'Son ödeme tarihi', type: 'date' })}
            </div>`,
        async onSubmit(values) {
            await mutate('POST', '/api/dues', values, ['dues'], 'dues');
            return {
                title: 'Aidat eklendi', text: `${values.apartmentNo}, son ödeme ${date(values.dueDate, 'long')}.`,
                action: ['Bir aidat daha ekle', createDues]
            };
        }
    });
}

export const showOverdue = () => {
    setDuesFilter({ status: 'overdue' });
    go('aidatlar/tablo');
};
