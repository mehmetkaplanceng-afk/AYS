import { html, setHtml, $ } from '../core/html.js';
import { find, isFresh, isManager, mutate, store } from '../core/store.js';
import { date } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { empty } from '../ui/art.js';
import { openPanel, toast } from '../ui/overlay.js';
import { field, openForm, selectField } from '../ui/forms.js';
import { badge, notReady, pageHead, segments } from '../ui/parts.js';
import { Table } from '../ui/table.js';

const STATUS = { OPEN: ['Yeni', 'warn', 'clock'], IN_PROGRESS: ['Üzerinde çalışılıyor', 'info', 'wrench'], DONE: ['Çözüldü', 'ok', 'check'] };
export const isOpenRequest = request => request.status === 'OPEN';
const senderOf = r => [r.senderName, r.apartmentNo].filter(Boolean).join(', ');
let tab = 'active';

export const requestsView = {
    lists: ['requests'],
    mount(root) {
        setHtml(root, html`
            ${pageHead({
                title: isManager() ? 'Arıza ve talepler' : 'Taleplerim', text: isManager() ? '' : 'Bildirdiğiniz sorunları yalnızca siz ve yönetim görür.',
                actions: html`<button type="button" class="btn btn-primary" data-new>${icon('plus')}<span>Talep oluştur</span></button>`
            })}
            <div class="toolbar"><div data-tabs></div></div><div data-table></div>`);
        const table = new Table($('[data-table]', root), {
            id: 'requests', unit: 'talep', sort: { key: 'date', desc: true },
            columns: [
                { key: 'title', label: 'Konu', cell: r => html`<strong>${r.title}</strong>`, sort: r => r.title, main: true },
                ...(isManager() ? [{ key: 'sender', label: 'Gönderen', cell: senderOf, sort: senderOf }] : []),
                { key: 'date', label: 'Tarih', cell: r => date(r.createdAt), sort: r => r.createdAt },
                { key: 'status', label: 'Durum', cell: r => badge(STATUS[r.status]), sort: r => STATUS[r.status][0] }
            ],
            onRow: openRequest, rowLabel: r => `${r.title} talebini aç`, rowClass: r => isFresh('requests', r.id) ? 'fresh' : ''
        });
        const inTab = (request, id) => id === 'all' || (request.status === 'DONE') === (id === 'done');
        const update = (resetPage = false) => {
            const list = store.lists.requests;
            const wait = notReady(list);
            if (wait) return setHtml($('[data-table]', root), wait);
            setHtml($('[data-tabs]', root), list.length ? segments('tab', [['active', 'Açık'], ['done', 'Çözülen'], ['all', 'Tümü']]
                .map(([id, label]) => [id, label, list.filter(r => inTab(r, id)).length]), tab, 'Durum') : '');
            table.update(list.filter(r => inTab(r, tab)), {
                resetPage, emptyState: list.length ? empty({ title: 'Bu sekmede talep yok' })
                    : empty({ title: 'Henüz talep yok', text: isManager() ? 'Sakinlerin bildirdiği arıza ve istekler burada görünür.' : 'Asansör arızası veya su kaçağı gibi sorunları yönetime buradan bildirin.' })
            });
        };
        root.addEventListener('click', event => {
            if (event.target.closest('[data-new]')) createRequest();
            const next = event.target.closest('[data-tab]');
            if (!next) return;
            tab = next.dataset.tab;
            update(true);
            $(`[data-tab="${tab}"]`, root).focus();
        });
        update();
        return { update: () => update() };
    }
};

export function createRequest() {
    openForm({
        title: 'Talep oluştur', submitLabel: 'Yönetime gönder',
        fields: html`${field({ name: 'title', label: 'Konu', attrs: html`maxlength="150" autocomplete="off" placeholder="Örn. Asansör çalışmıyor"` })}
            ${field({ name: 'description', label: 'Açıklama', type: 'textarea', hint: 'Yerini ve ne zaman fark ettiğinizi yazın.', attrs: html`maxlength="2000"` })}`,
        async onSubmit(values) {
            await mutate('POST', '/api/requests', values, ['requests'], 'requests');
            toast('Talebiniz yönetime iletildi.');
        }
    });
}

export function openRequest(shown, rows = []) {
    const request = find('requests', shown.id) || shown;
    const index = rows.findIndex(r => r.id === request.id);
    const step = offset => index >= 0 && rows[index + offset] ? () => openRequest(rows[index + offset], rows) : null;
    const details = html`
        <div class="figure">${badge(STATUS[request.status])}<small>${date(request.createdAt, 'time')}</small></div>
        <p class="post-body">${request.description}</p>`;
    if (!isManager()) {
        return openPanel({
            title: request.title, eyebrow: 'Talep', prev: step(-1), next: step(1),
            body: html`${details}<h3 class="section-title">Yönetimin yanıtı</h3>${request.reply
                ? html`<blockquote class="quote">${request.reply}</blockquote><p class="note">${date(request.updatedAt, 'time')}</p>` : html`<p class="note">Henüz yanıt yazılmadı.</p>`}`
        });
    }
    openForm({
        title: request.title, eyebrow: senderOf(request), submitLabel: 'Kaydet',
        fields: html`${details}
            ${selectField({ name: 'status', label: 'Durum', options: Object.entries(STATUS).map(([id, [label]]) => [id, label]), value: request.status })}
            ${field({ name: 'reply', label: 'Sakine yanıt', type: 'textarea', value: request.reply || '', required: false, attrs: html`maxlength="1000"` })}`,
        async onSubmit(values) {
            await mutate('PUT', `/api/requests/${request.id}`, values, ['requests'], `requests:${request.id}`);
            toast('Talep güncellendi.');
        }
    });
}
