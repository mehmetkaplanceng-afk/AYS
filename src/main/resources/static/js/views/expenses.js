import { html, setHtml, $, debounce } from '../core/html.js';
import { isManager, isFresh, mutate, store } from '../core/store.js';
import { date, fold, money, monthName, shiftMonth, sum, thisMonth, today, parseMoney } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { empty } from '../ui/art.js';
import { ask, openPanel, toast } from '../ui/overlay.js';
import { accountField, bindBalancePreview, field, openForm } from '../ui/forms.js';
import { bindMonthPicker, categoryBars, groupByCategory, monthColumns, monthlyTotals, monthPicker, notReady, pageHead } from '../ui/parts.js';
import { Table } from '../ui/table.js';
import { hasAccount } from './dues.js';
import { go } from '../router.js';

const SUGGESTED = ['Elektrik', 'Su', 'Doğalgaz', 'Temizlik', 'Asansör', 'Bakım ve onarım', 'Personel', 'Ortak alan', 'Güvenlik', 'Sigorta', 'Diğer'];
const filters = { month: thisMonth(), category: '', q: '', from: '', to: '' };

export function showExpenses(next) {
    Object.assign(filters, { category: '', q: '', from: '', to: '' }, next);
    go('giderler');
}

export const expensesView = {
    lists: ['expenses'],
    mount(root) {
        setHtml(root, html`
            ${pageHead({
                title: isManager() ? 'Giderler' : 'Ortak giderler',
                actions: html`<a class="btn" href="#raporlar/gider">${icon('print')}<span>Yazdır</span></a>
                    ${isManager() && html`<button type="button" class="btn btn-primary" data-new>${icon('plus')}<span>Gider ekle</span></button>`}`
            })}
            <div class="toolbar">
                <div data-picker></div>
                <label class="search">${icon('search')}<input type="search" placeholder="Açıklama ara" aria-label="Giderlerde ara" value="${filters.q}"></label>
                <select aria-label="Kategori" data-category-filter></select>
                <details class="popout"><summary class="btn">${icon('calendar')}<span>Tarih aralığı</span></summary><div class="popout-box">
                    <div class="field"><label for="exp-from">Başlangıç</label><input type="date" id="exp-from" name="from" value="${filters.from}"></div>
                    <div class="field"><label for="exp-to">Bitiş</label><input type="date" id="exp-to" name="to" value="${filters.to}"></div></div></details>
                <button type="button" class="btn btn-quiet" data-clear>Tüm dönemleri göster</button>
                <button type="button" class="icon-btn push" data-options aria-label="Tablo görünümü" aria-haspopup="menu">${icon('columns')}</button>
            </div>
            <div data-analysis></div><div data-table></div>`);
        const table = new Table($('[data-table]', root), {
            id: 'expenses', unit: 'gider', sort: { key: 'date', desc: true },
            columns: [
                { key: 'text', label: 'Gider', cell: e => html`<strong>${e.category}</strong><small class="clip">${e.description}</small>`, sort: e => e.category, main: true },
                { key: 'date', label: 'Tarih', cell: e => date(e.expenseDate), sort: e => e.expenseDate },
                { key: 'amount', label: 'Tutar', cell: e => money(e.kurus), sort: e => e.kurus, align: 'end', foot: rows => money(sum(rows)) }
            ],
            onRow: openExpense, rowLabel: e => `${e.category} giderini aç`, rowClass: e => isFresh('expenses', e.id) ? 'fresh' : ''
        });

        const inPeriod = e => e.expenseDate.startsWith(filters.month) && (!filters.from || e.expenseDate >= filters.from) && (!filters.to || e.expenseDate <= filters.to);
        const update = (resetPage = false) => {
            const list = store.lists.expenses;
            const wait = notReady(list);
            setHtml($('[data-picker]', root), monthPicker(filters.month, { allowAll: true }));
            $('[data-clear]', root).hidden = !(filters.month || filters.q || filters.category || filters.from || filters.to);
            setHtml($('[data-analysis]', root), html``);
            if (wait) return setHtml($('[data-table]', root), wait);
            const categories = groupByCategory(list).map(c => c.label);
            setHtml($('[data-category-filter]', root), html`<option value="">Tüm kategoriler</option>${categories.map(c => html`<option ${c === filters.category ? 'selected' : ''}>${c}</option>`)}`);

            const period = list.filter(inPeriod);
            const shown = period.filter(e => (!filters.category || e.category.trim() === filters.category) && fold(`${e.category} ${e.description}`).includes(fold(filters.q)));
            if (list.length) setHtml($('[data-analysis]', root), analysis(list, period));
            table.update(shown, {
                resetPage,
                emptyState: !list.length
                    ? empty({ art: 'receipt', title: 'Henüz gider yok', text: isManager() ? 'Apartman için yaptığınız ilk harcamayı kaydedin.' : 'Yönetim gider eklediğinde burada görünür.', action: isManager() && html`<button type="button" class="btn btn-primary" data-new>Gider ekle</button>` })
                    : empty({ art: 'search', title: 'Bu seçimde gider yok', text: 'Başka bir dönem veya kategori seçin.' })
            });
        };
        const set = next => {
            Object.assign(filters, next);
            update(true);
        };
        const clearRange = () => root.querySelectorAll('.popout input').forEach(input => { input.value = ''; });
        bindMonthPicker(root, month => {
            clearRange();
            set({ month, from: '', to: '' });
        });
        const search = $('[type=search]', root);
        search.addEventListener('input', debounce(() => set({ q: search.value })));
        root.addEventListener('change', event => {
            if (event.target.matches('[data-category-filter]')) set({ category: event.target.value });
            if (event.target.matches('.popout input')) set({ [event.target.name]: event.target.value, month: '' });
        });
        root.addEventListener('click', event => {
            const on = selector => event.target.closest(selector);
            if (on('[data-new]')) createExpense();
            if (on('[data-options]')) table.openOptions(on('[data-options]'));
            if (on('[data-category]')) set({ category: on('[data-category]').dataset.category });
            if (on('[data-clear]')) {
                search.value = '';
                clearRange();
                set({ month: '', category: '', q: '', from: '', to: '' });
            }
        });
        update();
        return { update: () => update() };
    }
};

function analysis(list, period) {
    const total = sum(period);
    const last = filters.month && filters.month > thisMonth() ? filters.month : thisMonth();
    const previous = filters.month && sum(list.filter(e => e.expenseDate.startsWith(shiftMonth(filters.month, -1))));
    const categories = groupByCategory(period);
    return html`
        <section class="split" aria-label="Gider özeti">
            <div>
                <h2 class="section-title">${filters.month ? monthName(filters.month) : filters.from || filters.to ? 'Seçilen aralık' : 'Tüm dönemler'}</h2>
                <p class="big-number">${money(total)}</p>
                ${filters.month && html`<p class="sub">${comparison(total, previous, filters.month)}</p>`}
                ${categories.length > 0 && categoryBars(categories)}
            </div>
            <div><h2 class="section-title">Son 12 ay</h2>${monthColumns(monthlyTotals(list, last), filters.month)}</div>
        </section>`;
}

/** Yalnızca kayıtlı iki ayın gerçek farkı. */
export function comparison(total, previous, month) {
    const name = monthName(shiftMonth(month, -1));
    if (!previous) return `${name} için gider kaydı yok`;
    const difference = total - previous;
    return difference === 0 ? `${name} ile aynı` : `${name} ayından ${money(Math.abs(difference))} ${difference > 0 ? 'fazla' : 'az'}`;
}

export function openExpense(expense, rows = []) {
    const index = rows.indexOf(expense);
    const step = offset => index >= 0 && rows[index + offset] ? () => openExpense(rows[index + offset], rows) : null;
    const panel = openPanel({
        title: expense.category, eyebrow: 'Gider', prev: step(-1), next: step(1),
        body: html`
            <div class="figure"><strong>${money(expense.kurus)}</strong></div>
            <dl class="facts"><div><dt>Tarih</dt><dd>${date(expense.expenseDate, 'long')}</dd></div><div><dt>Açıklama</dt><dd>${expense.description}</dd></div></dl>`,
        footer: isManager() && html`<button type="button" class="btn btn-quiet-danger" data-delete>${icon('trash')}<span>Sil</span></button>`,
        onMount: element => $('[data-delete]', element)?.addEventListener('click', async () => {
            const done = await ask({
                title: 'Gider silinsin mi?', danger: true, submitLabel: 'Gideri sil',
                text: `${money(expense.kurus)} çıktığı hesaba geri eklenir ve hesap hareketlerine iptal kaydı düşülür.`,
                onConfirm: () => mutate('DELETE', `/api/expenses/${expense.id}`, undefined, ['expenses', 'accounts'])
            });
            if (!done) return;
            panel.close();
            toast('Gider silindi, tutar hesaba geri eklendi.');
        })
    });
}

export function createExpense() {
    if (!hasAccount()) return;
    const used = groupByCategory(store.lists.expenses || []).map(c => c.label);
    openForm({
        title: 'Gider ekle', submitLabel: 'Gideri kaydet',
        fields: html`
            ${field({ name: 'category', label: 'Kategori', attrs: html`maxlength="255" list="categories" autocomplete="off" placeholder="Seçin veya yazın"` })}
            <datalist id="categories">${[...new Set([...used, ...SUGGESTED])].map(c => html`<option value="${c}"></option>`)}</datalist>
            ${field({ name: 'description', label: 'Açıklama', attrs: html`maxlength="255"` })}
            <div class="field-row">
                ${field({ name: 'amount', label: 'Tutar', type: 'money' })}
                ${field({ name: 'expenseDate', label: 'Tarih', type: 'date', value: today() })}
            </div>
            ${accountField('Ödemenin çıktığı hesap')}`,
        onMount: form => bindBalancePreview(form, () => parseMoney(form.elements.amount.value), -1),
        async onSubmit(values) {
            await mutate('POST', '/api/expenses', values, ['expenses', 'accounts'], 'expenses');
            toast('Gider kaydedildi, tutar hesaptan düşüldü.');
        }
    });
}
