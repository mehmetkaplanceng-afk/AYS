import { html, setHtml, $, debounce } from '../core/html.js';
import { apartments, isFresh, load, mutate, store } from '../core/store.js';
import { fold, initials } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { empty } from '../ui/art.js';
import { ask, openPanel, toast } from '../ui/overlay.js';
import { field, openForm } from '../ui/forms.js';
import { badge, notReady, pageHead, segments } from '../ui/parts.js';
import { Table } from '../ui/table.js';

const isSelf = user => user.id === store.user.userId;
const roleBadge = user => badge(user.role === 'ADMIN' ? ['Yönetici', 'ok', 'shield'] : ['Site sakini', 'plain', 'user']);
export const avatar = name => html`<span class="avatar" aria-hidden="true">${initials(name)}</span>`;

export const usersView = {
    lists: ['users'],
    mount(root) {
        let role = 'all';
        let query = '';
        setHtml(root, html`
            ${pageHead({ title: 'Kişiler', text: 'Kişiler giriş ekranından kendileri kayıt olur. Sakinler aidatlarını, siz dairelerini belirledikten sonra görür.' })}
            <div class="toolbar"><div data-roles></div><label class="search push">${icon('search')}<input type="search" placeholder="Ad, e-posta veya daire ara" aria-label="Kişilerde ara"></label></div>
            <div data-table></div>`);
        const table = new Table($('[data-table]', root), {
            id: 'users', unit: 'kişi',
            columns: [
                { key: 'name', label: 'Kişi', cell: u => html`<span class="person">${avatar(u.fullName)}<span><strong>${u.fullName}${isSelf(u) && html` <em>siz</em>`}</strong><small>${u.email}</small></span></span>`, sort: u => u.fullName, main: true },
                { key: 'unit', label: 'Daire', cell: u => u.apartmentNo || html`<small>Belirlenmedi</small>`, sort: u => u.apartmentNo || '' },
                { key: 'role', label: 'Rol', cell: roleBadge, sort: u => u.role }
            ],
            onRow: openUser, rowLabel: u => `${u.fullName} bilgilerini aç`, rowClass: u => isFresh('users', u.id) ? 'fresh' : ''
        });
        const update = (resetPage = false) => {
            const list = store.lists.users;
            const wait = notReady(list);
            if (wait) return setHtml($('[data-table]', root), wait);
            const found = list.filter(u => fold(`${u.fullName} ${u.email} ${u.apartmentNo || ''}`).includes(fold(query)));
            setHtml($('[data-roles]', root), segments('role', [['all', 'Tümü'], ['ADMIN', 'Yöneticiler'], ['USER', 'Sakinler']]
                .map(([id, label]) => [id, label, found.filter(u => id === 'all' || u.role === id).length]), role, 'Rol'));
            table.update(found.filter(u => role === 'all' || u.role === role), { resetPage, emptyState: empty({ art: 'search', title: 'Eşleşen kişi yok', text: 'Aramayı veya rolü değiştirin.' }) });
        };
        root.addEventListener('click', event => {
            const next = event.target.closest('[data-role]');
            if (!next) return;
            role = next.dataset.role;
            update(true);
            $(`[data-role="${role}"]`, root).focus();
        });
        $('[type=search]', root).addEventListener('input', debounce(event => {
            query = event.target.value;
            update(true);
        }));
        update();
        return { update: () => update() };
    }
};

const POWERS = {
    ADMIN: ['Aidat, gider ve hesap ekleyip silebilir', 'Ödeme bildirimlerini onaylayıp reddedebilir', 'Kişilerin rolünü ve şifresini değiştirebilir', 'E-posta ve robot doğrulaması ayarlarını değiştirebilir'],
    USER: ['Yalnızca kendi dairesinin aidatlarını görür', 'Ortak giderleri görebilir', 'Ödeme bildirebilir ve kendi bildirimlerini görür']
};

export function openUser(user, rows = []) {
    const index = rows.indexOf(user);
    const step = offset => index >= 0 && rows[index + offset] ? () => openUser(rows[index + offset], rows) : null;
    const promote = user.role !== 'ADMIN';
    const panel = openPanel({
        title: user.fullName, eyebrow: 'Kişi', prev: step(-1), next: step(1),
        body: html`
            <div class="person person-big">${avatar(user.fullName)}<span>${roleBadge(user)}<small>${user.email}</small></span></div>
            <dl class="facts"><div><dt>Daire</dt><dd>${user.apartmentNo || 'Belirlenmedi'}</dd></div></dl>
            <button type="button" class="btn" data-unit>${icon('home')}<span>${user.apartmentNo ? 'Daireyi değiştir' : 'Daire belirle'}</span></button>
            <h3 class="section-title">Yapabildikleri</h3><ul class="ticks">${POWERS[user.role].map(p => html`<li>${icon('check')}${p}</li>`)}</ul>
            ${isSelf(user) && html`<p class="note">Kendi rolünüzü buradan değiştiremezsiniz. Şifrenizi Ayarlar sayfasından değiştirin.</p>`}`,
        footer: !isSelf(user) && html`
            <button type="button" class="btn" data-password>${icon('key')}<span>Şifre belirle</span></button>
            <button type="button" class="btn ${promote ? 'btn-primary' : 'btn-quiet-danger'}" data-change>${promote ? 'Yönetici yap' : 'Yöneticiliği kaldır'}</button>`,
        onMount(element) {
            $('[data-unit]', element).addEventListener('click', () => {
                panel.close();
                setUnit(user);
            });
            $('[data-password]', element)?.addEventListener('click', () => {
                panel.close();
                setPassword(user);
            });
            $('[data-change]', element)?.addEventListener('click', async () => {
                const done = await ask({
                    title: promote ? 'Yönetici yapılsın mı?' : 'Yöneticiliği kaldırılsın mı?', danger: !promote,
                    submitLabel: promote ? 'Yönetici yap' : 'Yöneticiliği kaldır',
                    text: promote
                        ? `${user.fullName}, aidat ve giderlerin yanı sıra hesapları, ödeme onaylarını, kişileri ve ayarları yönetebilir. Size ait yetkileri de değiştirebilir.`
                        : `${user.fullName} artık kayıt ekleyemez, ödeme onaylayamaz, hesapları ve kişileri göremez.`,
                    onConfirm: () => mutate('POST', `/api/users/${user.id}/role`, { role: promote ? 'ADMIN' : 'USER' }, ['users'], `users:${user.id}`)
                });
                if (!done) return;
                panel.close();
                toast('Rol değişti. Kişinin ekranı, tekrar giriş yaptığında yenilenir.');
            });
        }
    });
}

async function setUnit(user) {
    await load(['dues']);
    const units = apartments(store.lists.dues || []);
    openForm({
        kind: 'modal', title: 'Daire belirle', submitLabel: 'Kaydet',
        text: user.role === 'ADMIN' ? `${user.fullName} yönetici olduğu için dairesi listelerde işaretli görünür.` : `${user.fullName} yalnızca bu dairenin aidatlarını görür.`,
        fields: html`${field({ name: 'apartmentNo', label: 'Daire', value: user.apartmentNo || '', required: false, hint: 'Aidatlardaki adıyla aynı yazın. Bağlantıyı kaldırmak için boş bırakın.', attrs: html`maxlength="255" list="user-units" autocomplete="off" placeholder="Örn. Daire 12"` })}
            <datalist id="user-units">${units.map(u => html`<option value="${u.name}"></option>`)}</datalist>`,
        async onSubmit(values) {
            const name = values.apartmentNo.trim();
            await mutate('POST', `/api/users/${user.id}/apartment`, { apartmentNo: name }, ['users'], `users:${user.id}`);
            toast(!name ? 'Kişinin daire bağlantısı kaldırıldı.' : units.some(u => u.key === fold(name)) ? `Kişi ${name} ile eşleşti.` : `${name} kaydedildi. Bu adla henüz aidat yok.`);
        }
    });
}

function setPassword(user) {
    openForm({
        kind: 'modal', title: 'Yeni şifre belirle', submitLabel: 'Şifreyi kaydet',
        text: `${user.fullName} (${user.email}) bu şifreyle giriş yapacak. Açık oturumları kapanır.`,
        // Yönetici şifreyi kişiye ileteceği için yazdığını görebilmeli
        fields: field({ name: 'newPassword', label: 'Yeni şifre', hint: 'En az 8 karakter', attrs: html`minlength="8" maxlength="72" autocomplete="off" spellcheck="false"` }),
        async onSubmit(values) {
            await mutate('POST', `/api/users/${user.id}/password`, values, []);
            toast('Kişinin şifresi değişti.');
        }
    });
}
