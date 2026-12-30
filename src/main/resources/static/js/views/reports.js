import { html, setHtml, $ } from '../core/html.js';
import { dueState, isManager, isOverdue, isPaid, lateDays, store } from '../core/store.js';
import { amountText, byText, currencyOf, date, ibanText, money, monthName, sum, sumByCurrency, thisMonth, toDecimal, today } from '../core/format.js';
import { icon, logo } from '../ui/icons.js';
import { bindMonthPicker, groupByCategory, monthPicker, notReady, pageHead, STATES } from '../ui/parts.js';
import { legend, matrixTable, setMatrixYear } from './dues.js';
import { go } from '../router.js';

let month = thisMonth();

const col = (label, value, end = false, raw = value, money = false) => ({ label, value, end, raw, money });
const amount = (label = 'Tutar (₺)') => col(label, r => amountText(r.kurus), true, r => toDecimal(r.kurus), true);
const inMonth = field => r => r[field].startsWith(month);

/** rows ve columns hem baskıyı hem CSV dosyasını besler. */
const REPORTS = {
    gider: {
        title: 'Gider raporu', list: 'expenses', period: true,
        rows: list => list.filter(inMonth('expenseDate')).sort((a, b) => byText(a.expenseDate, b.expenseDate)),
        columns: [col('Tarih', r => date(r.expenseDate), false, r => r.expenseDate), col('Kategori', r => r.category), col('Açıklama', r => r.description), amount()],
        total: rows => [['Toplam gider', money(sum(rows))]]
    },
    kategori: {
        title: 'Kategori bazlı gider raporu', list: 'expenses', period: true,
        rows: list => groupByCategory(list.filter(inMonth('expenseDate'))),
        columns: [col('Kategori', r => r.label), amount()], total: rows => [['Toplam gider', money(sum(rows))]]
    },
    aidat: {
        title: 'Aidat durum raporu', list: 'dues', period: true,
        rows: list => list.filter(inMonth('dueDate')).sort((a, b) => byText(a.apartmentNo, b.apartmentNo) || byText(a.dueDate, b.dueDate)),
        columns: [col('Daire', r => r.apartmentNo), col('Son ödeme', r => date(r.dueDate), false, r => r.dueDate), col('Durum', r => STATES[dueState(r)][0]), amount()],
        total: rows => [['Ödenen', money(sum(rows.filter(isPaid)))], ['Ödenmemiş', money(sum(rows.filter(d => !isPaid(d))))], ['Toplam', money(sum(rows))]]
    },
    geciken: {
        title: 'Gecikmiş aidat raporu', list: 'dues',
        rows: list => list.filter(isOverdue).sort((a, b) => byText(a.dueDate, b.dueDate)),
        columns: [col('Daire', r => r.apartmentNo), col('Son ödeme', r => date(r.dueDate), false, r => r.dueDate), col('Gecikme (gün)', r => lateDays(r), true), amount()],
        total: rows => [['Toplam geciken', money(sum(rows))]]
    },
    cizelge: {
        title: 'Yıllık aidat çizelgesi', list: 'dues', year: true, wide: true,
        rows: list => list.filter(d => d.dueDate.startsWith(month.slice(0, 4))).sort((a, b) => byText(a.apartmentNo, b.apartmentNo) || byText(a.dueDate, b.dueDate)),
        columns: [col('Daire', r => r.apartmentNo), col('Son ödeme', r => r.dueDate), col('Durum', r => STATES[dueState(r)][0]), amount()],
        body: rows => {
            setMatrixYear(Number(month.slice(0, 4)));
            return html`${legend(['paid', 'pending', 'overdue', 'mixed'])}${matrixTable(rows, { interactive: false })}`;
        },
        total: rows => [['Ödenen', money(sum(rows.filter(isPaid)))], ['Toplam', money(sum(rows))]]
    },
    hesaplar: {
        title: 'Kasa ve banka özeti', list: 'accounts', adminOnly: true, rows: list => list,
        columns: [col('Hesap', r => r.accountName), col('IBAN', r => ibanText(r.iban)), col('Para birimi', r => currencyOf(r.currency)), amount('Bakiye')],
        total: rows => sumByCurrency(rows).map(([code, kurus]) => [`Toplam ${code}`, money(kurus, code)])
    },
    bildirimler: {
        title: 'Ödeme bildirimleri raporu', list: 'notifications', period: true,
        rows: list => list.filter(inMonth('notificationDate')),
        columns: [col('Tarih', r => date(r.notificationDate, 'time'), false, r => r.notificationDate.slice(0, 16).replace('T', ' ')), col('Gönderen', r => r.user?.fullName || ''), col('Açıklama', r => r.description), col('Durum', r => r.status), amount()],
        total: rows => ['Onaylandı', 'Bekliyor', 'Reddedildi'].map(s => [s, money(sum(rows.filter(r => r.status === s)))])
    }
};

/** Excel, = + - @ ile başlayan hücreyi formül sayar; başına kesme işareti konur. */
export function csvCell(value) {
    const text = String(value ?? '');
    const safe = /^[\s]*[=+\-@]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
}

function download(id, report, rows) {
    const line = cells => cells.map(csvCell).join(';');
    const value = (column, row) => {
        const raw = column.raw(row);
        return column.money ? raw.replace('.', ',') : raw;
    };
    const text = [line(report.columns.map(c => c.label)), ...rows.map(row => line(report.columns.map(c => value(c, row))))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `ays-${id}-${report.period && month ? month : report.year ? month.slice(0, 4) : today()}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const reportsView = {
    lists: ['expenses', 'dues', 'accounts', 'notifications'],
    residentLists: ['expenses', 'dues', 'notifications'],
    mount(root, sub) {
        const available = Object.entries(REPORTS).filter(([, r]) => isManager() || !r.adminOnly);
        const [id, report] = available.find(([key]) => key === sub) || available[0];
        if (report.year && !month) month = thisMonth();
        const update = () => {
            const list = store.lists[report.list];
            const wait = notReady(list, 8);
            const rows = wait ? [] : report.rows(list);
            const period = report.year ? month.slice(0, 4) : report.period ? (month ? monthName(month) : 'Tüm dönemler') : `${date(today(), 'long')} itibarıyla`;
            setHtml(root, html`
                ${pageHead({
                    title: 'Raporlar', actions: html`
                        ${isManager() && html`<button type="button" class="btn" data-csv ${rows.length ? '' : 'disabled'}>${icon('download')}<span>CSV indir</span></button>`}
                        <button type="button" class="btn btn-primary" data-print ${rows.length ? '' : 'disabled'}>${icon('print')}<span>Yazdır veya PDF kaydet</span></button>`
                })}
                <div class="toolbar no-print">
                    <select aria-label="Rapor" data-report>${available.map(([key, r]) => html`<option value="${key}" ${key === id ? 'selected' : ''}>${r.title}</option>`)}</select>
                    ${(report.period || report.year) && monthPicker(month, { allowAll: true })}
                    ${report.period && html`<button type="button" class="btn btn-quiet" data-all ${month ? '' : 'hidden'}>Tüm dönemleri göster</button>`}
                </div>
                ${wait || html`<article class="paper ${report.wide ? 'paper-wide' : ''}">
                    <header><span class="paper-brand">${logo()}<span><strong>${store.building.name}</strong><small>AYS, Apartman Yönetim Sistemi</small></span></span>
                        <dl><div><dt>Dönem</dt><dd>${period}</dd></div><div><dt>Oluşturulma</dt><dd>${date(localNow(), 'time')}</dd></div></dl></header>
                    <h2>${report.title}</h2>
                    ${!rows.length ? html`<p class="note">Bu dönemde kayıt yok.</p>` : html`
                        ${report.body ? report.body(rows) : html`<table><thead><tr>${report.columns.map(c => html`<th class="${c.end ? 'end' : ''}">${c.label}</th>`)}</tr></thead>
                            <tbody>${rows.map(row => html`<tr>${report.columns.map(c => html`<td class="${c.end ? 'end' : ''}">${c.value(row)}</td>`)}</tr>`)}</tbody></table>`}
                        <dl class="paper-totals">${report.total(rows).map(([label, value]) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`)}</dl>`}
                    <footer>${rows.length} kayıt${report.wide && html`. Aidatlar son ödeme tarihinin ayına göre yerleştirilir.`}</footer>
                </article>`}`);
        };
        bindMonthPicker(root, next => {
            month = next;
            update();
        });
        root.addEventListener('change', event => {
            if (event.target.matches('[data-report]')) go(`raporlar/${event.target.value}`);
        });
        root.addEventListener('click', event => {
            if (event.target.closest('[data-print]')) print();
            if (event.target.closest('[data-csv]')) download(id, report, report.rows(store.lists[report.list]));
            if (event.target.closest('[data-all]')) {
                month = '';
                update();
            }
        });
        update();
        return { update };
    }
};

function localNow() {
    const now = new Date();
    return `${today()}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}
