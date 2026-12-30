import { html, setHtml } from '../core/html.js';
import { api } from '../core/api.js';
import { find, isFresh, isManager, load, mutate, store } from '../core/store.js';
import { date } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { empty } from '../ui/art.js';
import { ask, toast } from '../ui/overlay.js';
import { checkField, field, openForm } from '../ui/forms.js';
import { badge, notReady, pageHead } from '../ui/parts.js';

export const announcementsView = {
    lists: ['announcements'],
    mount(root) {
        // Sayfa açılınca okundu sayılır; "Yeni" etiketi sayfadan çıkana kadar kalır
        const news = new Set();
        const update = () => {
            const list = store.lists.announcements;
            const unread = (list || []).filter(a => a.unread);
            unread.forEach(a => news.add(a.id));
            if (unread.length) api('POST', '/api/announcements/seen').then(() => load(['announcements'], { force: true })).catch(() => {});
            setHtml(root, html`
                ${pageHead({ title: 'Duyurular', actions: isManager() && html`<button type="button" class="btn btn-primary" data-new>${icon('plus')}<span>Duyuru yayınla</span></button>` })}
                ${notReady(list, 4) || (list.length ? html`<div class="posts">${list.map(a => html`
                    <article class="post ${a.pinned ? 'is-pinned' : ''} ${isFresh('announcements', a.id) ? 'fresh' : ''}">
                        <header><h2>${a.title}</h2>${a.pinned && badge(['Önemli', 'warn', 'alert'])}${news.has(a.id) && badge(['Yeni', 'info'])}</header>
                        <p class="post-body">${a.body}</p>
                        <footer><span>${a.authorName}, ${date(a.createdAt, 'time')}</span>${isManager() && html`
                            <button type="button" class="icon-btn" data-edit="${a.id}" aria-label="${a.title} duyurusunu düzenle">${icon('edit')}</button>
                            <button type="button" class="icon-btn" data-drop="${a.id}" aria-label="${a.title} duyurusunu sil">${icon('trash')}</button>`}</footer>
                    </article>`)}</div>`
                    : empty({ art: 'letter', title: 'Henüz duyuru yok', text: isManager() ? 'Su kesintisi, toplantı veya bakım gibi haberleri buradan bütün apartmana duyurun.' : 'Yönetimin duyuruları burada görünür.' }))}`);
        };
        root.addEventListener('click', event => {
            const on = name => event.target.closest(`[data-${name}]`);
            if (on('new')) editAnnouncement();
            else if (on('edit')) editAnnouncement(find('announcements', Number(on('edit').dataset.edit)));
            else if (on('drop')) remove(find('announcements', Number(on('drop').dataset.drop)));
        });
        update();
        return { update };
    }
};

export function editAnnouncement(item) {
    openForm({
        title: item ? 'Duyuruyu düzenle' : 'Duyuru yayınla', submitLabel: item ? 'Kaydet' : 'Yayınla',
        fields: html`
            ${field({ name: 'title', label: 'Başlık', value: item?.title || '', attrs: html`maxlength="150" autocomplete="off" placeholder="Örn. Yarın su kesintisi var"` })}
            ${field({ name: 'body', label: 'Metin', type: 'textarea', value: item?.body || '', attrs: html`maxlength="4000"` })}
            ${checkField({ name: 'pinned', label: 'Önemli', hint: 'Listenin en üstünde durur.', checked: item?.pinned })}
            ${!item && checkField({ name: 'sendEmail', label: 'E-postayla da gönder', hint: 'Apartmanda kayıtlı herkese gider.' })}`,
        async onSubmit(values) {
            const body = { title: values.title, body: values.body, pinned: values.pinned === 'on', sendEmail: values.sendEmail === 'on' };
            await mutate(item ? 'PUT' : 'POST', `/api/announcements${item ? `/${item.id}` : ''}`, body, ['announcements'], item ? `announcements:${item.id}` : 'announcements');
            toast(item ? 'Duyuru güncellendi.' : 'Duyuru yayınlandı.');
        }
    });
}

async function remove(item) {
    const done = await ask({
        title: 'Duyuru silinsin mi?', danger: true, submitLabel: 'Duyuruyu sil', text: `"${item.title}" sakinlerin ekranından da kalkar.`,
        onConfirm: () => mutate('DELETE', `/api/announcements/${item.id}`, undefined, ['announcements'])
    });
    if (done) toast('Duyuru silindi.');
}
