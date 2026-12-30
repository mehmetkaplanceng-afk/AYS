import { html, setHtml, $ } from '../core/html.js';
import { downloadFile } from '../core/api.js';
import { isFresh, isManager, mutate, store } from '../core/store.js';
import { date } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { empty } from '../ui/art.js';
import { ask, openPanel, toast } from '../ui/overlay.js';
import { checkField, field, openForm, selectField } from '../ui/forms.js';
import { badge, notReady, pageHead } from '../ui/parts.js';
import { Table } from '../ui/table.js';

const CATEGORIES = ['Toplantı kararı', 'Sözleşme', 'Fatura', 'Yönetim planı', 'Diğer'];
const MAX_BYTES = 10 * 1024 * 1024;
const sizeText = bytes => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;
const visibility = d => badge(d.visibleToResidents ? ['Herkes', 'ok', 'people'] : ['Yalnızca yönetim', 'plain', 'shield']);
const get = d => downloadFile(`/api/documents/${d.id}/file`, d.fileName).catch(error => toast(error.message, 'bad'));

export const documentsView = {
    lists: ['documents'],
    mount(root) {
        setHtml(root, html`
            ${pageHead({
                title: 'Belgeler', text: isManager() ? 'Sakinler yalnızca herkese açık belgeleri görür.' : 'Yönetimin paylaştığı kararlar ve belgeler.',
                actions: isManager() && html`<button type="button" class="btn btn-primary" data-new>${icon('plus')}<span>Belge yükle</span></button>`
            })}<div data-table></div>`);
        const table = new Table($('[data-table]', root), {
            id: 'documents', unit: 'belge', sort: { key: 'date', desc: true },
            columns: [
                { key: 'title', label: 'Belge', cell: d => html`<strong>${d.title}</strong><small>${d.fileName}, ${sizeText(d.fileSize)}</small>`, sort: d => d.title, main: true },
                { key: 'category', label: 'Tür', cell: d => d.category, sort: d => d.category },
                ...(isManager() ? [{ key: 'visible', label: 'Kim görür', cell: visibility, sort: d => Number(d.visibleToResidents) }] : []),
                { key: 'date', label: 'Yüklenme', cell: d => date(d.uploadedAt), sort: d => d.uploadedAt }
            ],
            onRow: isManager() ? openDocument : null, rowLabel: d => `${d.title} belgesini aç`, rowClass: d => isFresh('documents', d.id) ? 'fresh' : '',
            action: { label: 'İndir', when: () => true, run: get }
        });
        const update = () => {
            const wait = notReady(store.lists.documents);
            if (wait) return setHtml($('[data-table]', root), wait);
            table.update(store.lists.documents, {
                emptyState: empty({ art: 'receipt', title: 'Henüz belge yok', text: isManager() ? 'Toplantı kararlarını, sözleşmeleri ve faturaları burada saklayın.' : 'Yönetim belge paylaştığında burada görünür.' })
            });
        };
        root.addEventListener('click', event => event.target.closest('[data-new]') && upload());
        update();
        return { update };
    }
};

const fields = (d = {}) => html`
    ${field({ name: 'title', label: 'Belge adı', value: d.title || '', attrs: html`maxlength="150" autocomplete="off" placeholder="Örn. 2026 genel kurul kararı"` })}
    ${selectField({ name: 'category', label: 'Tür', options: [...new Set([...CATEGORIES, d.category].filter(Boolean))].map(c => [c, c]), value: d.category || CATEGORIES[0] })}
    ${checkField({ name: 'visibleToResidents', label: 'Sakinler de görsün', hint: 'İşaretlemezseniz yalnızca yöneticiler görür.', checked: d.visibleToResidents })}`;

function upload() {
    openForm({
        title: 'Belge yükle', submitLabel: 'Yükle',
        fields: html`${field({ name: 'file', label: 'Dosya', type: 'file', hint: 'PDF, resim, Word, Excel veya metin; en çok 10 MB.', attrs: html`accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.odt,.ods,.txt"` })}${fields()}`,
        check({ file }) {
            if (file.size > MAX_BYTES) throw new Error(`Dosya ${sizeText(file.size)}. En çok 10 MB yüklenebilir.`);
        },
        async onSubmit(values) {
            const body = new FormData();
            body.set('file', values.file);
            body.set('title', values.title);
            body.set('category', values.category);
            body.set('visibleToResidents', values.visibleToResidents === 'on');
            await mutate('POST', '/api/documents', body, ['documents'], 'documents');
            toast('Belge yüklendi.');
        }
    });
}

function openDocument(d) {
    const panel = openPanel({
        title: d.title, eyebrow: d.category,
        body: html`<div class="figure">${visibility(d)}</div><dl class="facts"><div><dt>Dosya</dt><dd>${d.fileName}</dd></div><div><dt>Boyut</dt><dd>${sizeText(d.fileSize)}</dd></div><div><dt>Yüklenme</dt><dd>${date(d.uploadedAt, 'time')}</dd></div></dl>
            <button type="button" class="btn" data-edit>${icon('edit')}<span>Bilgileri düzenle</span></button>`,
        footer: html`<button type="button" class="btn btn-quiet-danger" data-drop>${icon('trash')}<span>Sil</span></button>
            <button type="button" class="btn btn-primary" data-get>${icon('download')}<span>İndir</span></button>`,
        onMount(element) {
            $('[data-get]', element).addEventListener('click', () => get(d));
            $('[data-edit]', element).addEventListener('click', () => {
                panel.close();
                edit(d);
            });
            $('[data-drop]', element).addEventListener('click', async () => {
                const done = await ask({
                    title: 'Belge silinsin mi?', danger: true, submitLabel: 'Belgeyi sil', text: `${d.title} arşivden kalıcı olarak silinir.`,
                    onConfirm: () => mutate('DELETE', `/api/documents/${d.id}`, undefined, ['documents'])
                });
                if (!done) return;
                panel.close();
                toast('Belge silindi.');
            });
        }
    });
}

function edit(d) {
    openForm({
        title: 'Belge bilgileri', submitLabel: 'Kaydet', fields: fields(d),
        async onSubmit(values) {
            await mutate('PUT', `/api/documents/${d.id}`, { ...values, visibleToResidents: values.visibleToResidents === 'on' }, ['documents'], `documents:${d.id}`);
            toast('Belge güncellendi.');
        }
    });
}
