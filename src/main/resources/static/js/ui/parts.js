import { html } from '../core/html.js';
import { icon } from './icons.js';
import { empty } from './art.js';
import { money, monthName, shiftMonth, sum } from '../core/format.js';

export const STATES = {
    paid: ['Ödendi', 'ok', 'check'], pending: ['Bekliyor', 'warn', 'clock'], overdue: ['Gecikti', 'bad', 'alert'],
    mixed: ['Karma', 'info', 'mixed'], none: ['Kayıt yok', 'plain', 'minus']
};
export const NOTICE_STATES = {
    'Bekliyor': ['Onay bekliyor', 'warn', 'clock'], 'Onaylandı': ['Onaylandı', 'ok', 'check'], 'Reddedildi': ['Reddedildi', 'bad', 'close']
};

export const badge = ([label, tone, iconName]) => html`<span class="badge badge-${tone}">${iconName && icon(iconName)}${label}</span>`;
export const stateBadge = state => badge(STATES[state]);
export const noticeBadge = status => badge(NOTICE_STATES[status] || NOTICE_STATES['Bekliyor']);

export const skeleton = (rows = 5) => html`
    <div class="skeleton" role="status"><span class="sr">Yükleniyor</span>${Array.from({ length: rows }, () => html`<i></i>`)}</div>`;

export const failed = () => empty({
    art: 'offline', title: 'Bilgiler yüklenemedi', text: 'Bağlantınızı kontrol edip tekrar deneyin.',
    action: html`<button type="button" class="btn" data-retry>Tekrar dene</button>`
});

/** Yüklenmemiş ve yüklenememiş listeler için ortak durum; liste hazırsa null döner. */
export const notReady = (list, rows) => list === undefined ? skeleton(rows) : list === null ? failed() : null;

export const pageHead = ({ title, text, actions }) => html`
    <header class="page-head"><div><h1 tabindex="-1">${title}</h1>${text && html`<p>${text}</p>`}</div>${actions && html`<div class="page-actions">${actions}</div>`}</header>`;

/** options: [değer, etiket, sayı?] */
export const segments = (name, options, active, label) => html`
    <div class="segments" role="group" aria-label="${label}">${options.map(([value, text, count]) => html`
        <button type="button" data-${name}="${value}" aria-pressed="${value === active}">${text}${count !== undefined && html`<span>${count}</span>`}</button>`)}</div>`;

export const monthPicker = (month, { allowAll = false } = {}) => html`
    <div class="month-picker" role="group" aria-label="Dönem">
        <button type="button" class="icon-btn" data-month="${month ? shiftMonth(month, -1) : ''}" aria-label="Önceki ay" ${month ? '' : 'disabled'}>${icon('left')}</button>
        <label><span>${month ? monthName(month) : 'Tüm dönemler'}</span><input type="month" value="${month}" aria-label="Ay seçin" ${allowAll ? '' : 'required'}></label>
        <button type="button" class="icon-btn" data-month="${month ? shiftMonth(month, 1) : ''}" aria-label="Sonraki ay" ${month ? '' : 'disabled'}>${icon('right')}</button>
    </div>`;

/** Ay seçiciyi bağlar; ok düğmeleri ve takvim aynı işlevi çağırır. */
export function bindMonthPicker(root, onPick) {
    root.addEventListener('click', event => {
        const button = event.target.closest('[data-month]');
        if (button) return onPick(button.dataset.month);
        const input = event.target.closest('.month-picker input');
        if (input?.showPicker) {
            try {
                input.showPicker();
            } catch (_) {
                // Tarayıcı takvimi açamıyorsa alan klavyeyle doldurulur
            }
        }
    });
    root.addEventListener('change', event => {
        if (event.target.matches('.month-picker input') && event.target.value) onPick(event.target.value);
    });
}

// ---------- Grafikler ----------
/** Tek çubukta ödenen, bekleyen ve geciken payı. */
export function shareBar(groups) {
    const total = sum(groups, g => g.kurus);
    return html`
        <div class="share" role="img" aria-label="${groups.map(g => `${g.label} ${money(g.kurus)}`).join(', ')}">
            ${total ? groups.filter(g => g.kurus).map(g => html`<i class="fill-${g.tone}" style="flex-grow:${g.kurus / total}"></i>`) : html`<i class="fill-none"></i>`}
        </div>`;
}

/** Kategori karşılaştırması. items: { label, kurus }; satıra basmak ilgili kayıtları açar. */
export function categoryBars(items, limit = 6) {
    const shown = items.slice(0, limit);
    const total = sum(items);
    const top = Math.max(...items.map(item => item.kurus), 1);
    return html`<ul class="bars">${shown.map(item => html`
        <li><button type="button" data-category="${item.label}">
            <span class="bar-label">${item.label}</span><span class="bar-value">${money(item.kurus)}</span>
            <span class="bar-track"><i style="--w:${item.kurus / top}"></i></span>
            <span class="bar-share">%${Math.round(item.kurus / total * 100)}</span></button></li>`)}
        ${items.length > limit && html`<li class="bars-rest">${items.length - limit} kategori daha: ${money(sum(items.slice(limit)))}</li>`}</ul>`;
}

/** Aylık sütunlar. items: { month, kurus } */
export function monthColumns(items, active) {
    const top = Math.max(...items.map(item => item.kurus), 1);
    return html`<div class="cols"><div class="cols-grid" aria-hidden="true"><span>${money(top)}</span><span>${money(Math.round(top / 2))}</span><span>0</span></div>
        <div class="cols-bars">${items.map(item => html`
        <button type="button" data-month="${item.month}" class="${item.month === active ? 'active' : ''}" data-tip="${monthName(item.month)}: ${money(item.kurus)}"
            aria-label="${monthName(item.month)}: ${money(item.kurus)}"><i style="--h:${item.kurus / top}"></i><span>${monthName(item.month, 'short')}</span></button>`)}</div></div>`;
}

export const groupByCategory = expenses => {
    const groups = new Map();
    for (const expense of expenses) {
        const key = expense.category.trim();
        groups.set(key, (groups.get(key) || 0) + expense.kurus);
    }
    return [...groups].map(([label, kurus]) => ({ label, kurus })).sort((a, b) => b.kurus - a.kurus);
};

export const monthlyTotals = (expenses, lastMonth, count = 12) => Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(lastMonth, i - count + 1);
    return { month, kurus: sum(expenses.filter(e => e.expenseDate.startsWith(month))) };
});
