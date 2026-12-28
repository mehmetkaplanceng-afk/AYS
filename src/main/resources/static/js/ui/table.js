import { html, setHtml, $ } from '../core/html.js';
import { icon } from './icons.js';
import { openMenu, openPanel } from './overlay.js';
import { prefs, setPref } from '../core/store.js';
import { byText } from '../core/format.js';

const PAGE_SIZE = 25;

/**
 * columns: { key, label, cell(row), sort(row), align: 'end', main: true, optional: true, foot }
 * Tablo yalnızca görünen sayfayı çizer. Dar ekranda satırlar listeye döner; "main" sütunu satırın başlığı olur.
 */
export class Table {
    constructor(element, { id, columns, onRow, rowLabel, sort, unit = 'kayıt', rowClass, action }) {
        Object.assign(this, { element, id, columns, onRow, rowLabel, unit, rowClass, action });
        this.sort = sort || null;
        this.page = 0;
        this.rows = [];
        element.addEventListener('click', event => this.click(event));
    }

    get visible() {
        const hidden = prefs.hiddenColumns[this.id] || [];
        return this.columns.filter(column => !hidden.includes(column.key));
    }

    click(event) {
        const target = selector => event.target.closest(selector);
        if (target('[data-sort]')) {
            const key = target('[data-sort]').dataset.sort;
            this.sort = { key, desc: this.sort?.key === key ? !this.sort.desc : false };
            this.page = 0;
            this.draw();
            $(`[data-sort="${key}"]`, this.element)?.focus();
        } else if (target('[data-page]')) {
            this.page += Number(target('[data-page]').dataset.page);
            this.draw();
            this.element.scrollIntoView({ block: 'nearest' });
        } else if (target('[data-action]')) {
            this.action.run(this.rowOf(target('[data-row]')));
        } else if (target('[data-row]') && this.onRow && !String(getSelection())) {
            this.onRow(this.rowOf(target('[data-row]')), this.sorted);
        }
    }

    rowOf(element) {
        return this.sorted[Number(element.dataset.row)];
    }

    /** resetPage: filtre değişince ilk sayfaya döner; veri yenilenince kullanıcı bulunduğu sayfada kalır. */
    update(rows, { emptyState, resetPage = false } = {}) {
        this.rows = rows;
        if (emptyState) this.emptyState = emptyState;
        if (resetPage) this.page = 0;
        this.draw();
    }

    draw() {
        const column = this.columns.find(c => c.key === this.sort?.key);
        this.sorted = [...this.rows];
        if (column) {
            const direction = this.sort.desc ? -1 : 1;
            this.sorted.sort((a, b) => {
                const [x, y] = [column.sort(a), column.sort(b)];
                return direction * (typeof x === 'number' ? x - y : byText(x, y));
            });
        }
        if (!this.rows.length) return setHtml(this.element, this.emptyState);

        const pages = Math.ceil(this.sorted.length / PAGE_SIZE);
        this.page = Math.min(Math.max(0, this.page), pages - 1);
        const first = this.page * PAGE_SIZE;
        const columns = this.visible;
        const hasFoot = columns.some(c => c.foot);
        const arrow = c => this.sort?.key === c.key ? (this.sort.desc ? 'desc' : 'asc') : 'sort';
        const cellClass = c => `${c.align === 'end' ? 'end' : ''} ${c.main ? 'main' : ''}`;

        setHtml(this.element, html`
            <div class="table-wrap"><table class="table">
                <thead><tr>
                    ${columns.map(c => html`<th scope="col" class="${cellClass(c)}" ${this.sort?.key === c.key ? html`aria-sort="${this.sort.desc ? 'descending' : 'ascending'}"` : ''}>
                        ${c.sort ? html`<button type="button" data-sort="${c.key}">${c.label}${icon(arrow(c))}</button>` : c.label}</th>`)}
                    ${(this.onRow || this.action) && html`<th class="go"><span class="sr">İşlem</span></th>`}
                </tr></thead>
                <tbody>${this.sorted.slice(first, first + PAGE_SIZE).map((row, i) => html`
                    <tr data-row="${first + i}" class="${this.onRow ? 'clickable' : ''} ${this.rowClass?.(row) || ''}">
                        ${columns.map(c => html`<td class="${cellClass(c)}" data-label="${c.label}">${c.cell(row)}</td>`)}
                        ${(this.onRow || this.action) && html`<td class="go">
                            ${this.action?.when(row) && html`<button type="button" class="btn btn-small" data-action>${this.action.label}</button>`}
                            ${this.onRow && html`<button type="button" class="icon-btn" aria-label="${this.rowLabel(row)}">${icon('right')}</button>`}</td>`}
                    </tr>`)}</tbody>
                ${hasFoot && html`<tfoot><tr>${columns.map((c, i) => html`<td class="${cellClass(c)}">${c.foot ? c.foot(this.rows) : i === 0 ? 'Toplam' : ''}</td>`)}
                    ${(this.onRow || this.action) && html`<td class="go"></td>`}</tr></tfoot>`}
            </table></div>
            <div class="table-foot">
                <span>${pages > 1 ? `${first + 1}-${Math.min(first + PAGE_SIZE, this.rows.length)} / ` : ''}${this.rows.length.toLocaleString('tr-TR')} ${this.unit}</span>
                ${pages > 1 && html`<span class="pager">
                    <button type="button" class="icon-btn" data-page="-1" aria-label="Önceki sayfa" ${this.page ? '' : 'disabled'}>${icon('left')}</button>
                    <span>Sayfa ${this.page + 1} / ${pages}</span>
                    <button type="button" class="icon-btn" data-page="1" aria-label="Sonraki sayfa" ${this.page < pages - 1 ? '' : 'disabled'}>${icon('right')}</button></span>`}
            </div>`);
    }

    /** Görünüm menüsü: satır sıklığı ve sütunlar, dar ekranda sıralama. */
    openOptions(anchor) {
        const compact = prefs.density === 'compact';
        // Dar ekranda sütun başlıkları görünmez; sıralama bu menüden yapılır
        const sorts = matchMedia('(max-width: 767px)').matches ? this.columns.filter(c => c.sort).flatMap(c => [false, true].map(desc =>
            [`${c.label}, ${desc ? 'azalan' : 'artan'}`, desc ? 'desc' : 'asc', () => {
                this.sort = { key: c.key, desc };
                this.page = 0;
                this.draw();
            }])) : [];
        openMenu(anchor, sorts.length ? sorts : [
            [compact ? 'Rahat satırlar' : 'Sık satırlar', 'table', () => setPref('density', compact ? 'comfortable' : 'compact')],
            ['Sütunları seç', 'columns', () => this.chooseColumns()]
        ]);
    }

    chooseColumns() {
        const hidden = new Set(prefs.hiddenColumns[this.id] || []);
        openPanel({
            kind: 'modal', title: 'Görünen sütunlar',
            body: html`<div class="check-list">${this.columns.map(c => html`
                <label class="check"><input type="checkbox" value="${c.key}" ${hidden.has(c.key) ? '' : 'checked'} ${c.optional ? '' : 'disabled'}><span>${c.label}</span></label>`)}</div>`,
            footer: html`<button type="button" class="btn btn-primary" data-close>Tamam</button>`,
            onMount: element => element.addEventListener('change', event => {
                hidden[event.target.checked ? 'delete' : 'add'](event.target.value);
                setPref('hiddenColumns', { ...prefs.hiddenColumns, [this.id]: [...hidden] });
                this.draw();
            })
        });
    }
}
