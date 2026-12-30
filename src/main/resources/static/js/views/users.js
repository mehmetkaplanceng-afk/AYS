import { html, setHtml, $, debounce } from '../core/html.js';
import { allUnits, isChief, isFresh, load, mutate, store } from '../core/store.js';
import { fold, initials } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { empty } from '../ui/art.js';
import { ask, openPanel, toast } from '../ui/overlay.js';
import { field, openForm } from '../ui/forms.js';
import { badge, notReady, pageHead, segments } from '../ui/parts.js';
import { Table } from '../ui/table.js';

const isSelf = user => user.id === store.user.userId;
const ROLES = { ADMIN: ['Genel yönetici', 'ok', 'shield'], MANAGER: ['Yönetici', 'ok', 'shield'], RESIDENT: ['Site sakini', 'plain', 'user'] };
const roleBadge = user => badge(user.approved ? ROLES[user.role] : ['Onay bekliyor', 'warn', 'clock']);
export const isWaiting = user => !user.approved;
export const avatar = name => html`<span class="avatar" aria-hidden="true">${initials(name)}</span>`;

const GROUPS = {
    all: ['Tümü', () => true], waiting: ['Onay bekleyen', isWaiting],
    managers: ['Yöneticiler', u => u.approved && u.role !== 'RESIDENT'], residents: ['Sakinler', u => u.approved && u.role === 'RESIDENT']
};

export const usersView = {
    lists: ['users', 'units'],
    mount(root) {
        let role = 'all';
        let query = '';
        setHtml(root, html`
            ${pageHead({ title: 'Kişiler', text: 'Kişiler giriş ekranından kayıt olurken apartmanı seçer. Siz onaylayana kadar hiçbir bilgiyi göremezler.' })}
            <div class="toolbar"><div data-roles></div><label class="search push">${icon('search')}<input type="search" placeholder="Ad, e-posta veya daire ara" aria-label="Kişilerde ara"></label></div>
            <div data-table></div>`);
        const table = new Table($('[data-table]', root), {
            id: 'users', unit: 'kişi',
            columns: [
                { key: 'name', label: 'Kişi', cell: u => html`<span class="person">${avatar(u.fullName)}<span><strong>${u.fullName}${isSelf(u) && html` <em>siz</em>`}</strong><small>${u.email}</small></span></span>`, sort: u => u.fullName, main: true },
                { key: 'unit', label: 'Daire', cell: u => u.apartmentNo || html`<small>Belirlenmedi</small>`, sort: u => u.apartmentNo || '' },
                { key: 'role', label: 'Rol', cell: roleBadge, sort: u => u.role }
            ],
            onRow: openUser, rowLabel: u => `${u.fullName} bilgilerini aç`, rowClass: u => isFresh('users', u.id) ? 'fresh' : '',
            action: { label: 'Onayla', when: isWaiting, run: approve }
        });
        const update = (resetPage = false) => {
            const list = store.lists.users;
            const wait = notReady(list);
            if (wait) return setHtml($('[data-table]', root), wait);
            const found = list.filter(u => fold(`${u.fullName} ${u.email} ${u.apartmentNo || ''}`).includes(fold(query)));
            setHtml($('[data-roles]', root), segments('role', Object.entries(GROUPS)
                .map(([id, [label, test]]) => [id, label, found.filter(test).length]), role, 'Rol'));
            table.update(found.filter(GROUPS[role][1]).sort((a, b) => a.approved - b.approved), { resetPage, emptyState: empty({ art: 'search', title: 'Eşleşen kişi yok', text: 'Aramayı veya rolü değiştirin.' }) });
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
    ADMIN: ['Bütün apartmanları yönetir, yeni apartman ekler', 'Yöneticileri ve rolleri değiştirebilir', 'E-posta ve robot doğrulaması ayarlarını değiştirebilir'],
    MANAGER: ['Bu apartmanın aidat, gider ve hesaplarını yönetir', 'Ödeme bildirimlerini ve katılma isteklerini onaylar', 'Duyuru ve belge yayınlar, talepleri yanıtlar', 'Diğer apartmanları göremez'],
    RESIDENT: ['Yalnızca kendi dairesinin aidatlarını görür', 'Daire planını, duyuruları, ortak giderleri ve paylaşılan belgeleri görür', 'Ödeme ve arıza bildirebilir']
};

export function openUser(user, rows = []) {
    if (isWaiting(user)) return approve(user);
    const index = rows.indexOf(user);
    const step = offset => index >= 0 && rows[index + offset] ? () => openUser(rows[index + offset], rows) : null;
    const editable = user.role !== 'ADMIN' || isChief();
    const others = editable && !isSelf(user);
    const promote = user.role === 'RESIDENT';
    const action = (name, iconName, label, style = '') => html`<button type="button" class="btn ${style}" data-act="${name}">${icon(iconName)}<span>${label}</span></button>`;
    const actions = {
        unit: () => setUnit(user),
        password: () => setPassword(user),
        role: () => changeRole(user, promote ? 'MANAGER' : user.role === 'ADMIN' ? 'MANAGER' : 'RESIDENT'),
        chief: () => changeRole(user, 'ADMIN'),
        remove: () => removeMember(user)
    };
    const panel = openPanel({
        title: user.fullName, eyebrow: 'Kişi', prev: step(-1), next: step(1),
        body: html`
            <div class="person person-big">${avatar(user.fullName)}<span>${roleBadge(user)}<small>${user.email}</small></span></div>
            <dl class="facts"><div><dt>Daire</dt><dd>${user.apartmentNo || 'Belirlenmedi'}</dd></div></dl>
            <div class="stack">
                ${editable && action('unit', 'home', user.apartmentNo ? 'Daireyi değiştir' : 'Daire belirle')}
                ${others && user.passwordResettable && action('password', 'key', 'Yeni şifre belirle')}
                ${others && user.role !== 'ADMIN' && isChief() && action('chief', 'shield', 'Genel yönetici yap')}</div>
            <h3 class="section-title">Yapabildikleri</h3><ul class="ticks">${POWERS[user.role].map(p => html`<li>${icon('check')}${p}</li>`)}</ul>
            ${isSelf(user) && html`<p class="note">Kendi rolünüzü buradan değiştiremezsiniz. Şifrenizi Ayarlar sayfasından değiştirin.</p>`}`,
        footer: others && html`
            ${user.role !== 'ADMIN' && action('remove', 'logout', 'Apartmandan çıkar', 'btn-quiet-danger')}
            <button type="button" class="btn ${promote ? 'btn-primary' : ''}" data-act="role">${promote ? 'Yönetici yap' : user.role === 'ADMIN' ? 'Genel yöneticiliği kaldır' : 'Yöneticiliği kaldır'}</button>`,
        onMount: element => element.addEventListener('click', event => {
            const button = event.target.closest('[data-act]');
            if (!button) return;
            panel.close();
            actions[button.dataset.act]();
        })
    });
}

async function changeRole(user, role) {
    const raise = role === 'ADMIN' || (role === 'MANAGER' && user.role === 'RESIDENT');
    const name = ROLES[role][0].toLocaleLowerCase('tr-TR');
    const done = await ask({
        title: raise ? `${ROLES[role][0]} yapılsın mı?` : 'Yetkisi azaltılsın mı?', danger: !raise, submitLabel: raise ? `${ROLES[role][0]} yap` : 'Yetkisini azalt',
        text: role === 'ADMIN' ? `${user.fullName} bütün apartmanları, kişileri ve ayarları yönetebilir. Sizin yetkinizi de değiştirebilir.`
            : raise ? `${user.fullName} bu apartmanın aidat, gider, hesap ve kişilerini yönetebilir. Diğer apartmanlara erişemez.`
                : `${user.fullName} bu apartmanda ${name} olarak devam eder.`,
        onConfirm: () => mutate('POST', `/api/users/${user.id}/role`, { role }, ['users', 'units'], `users:${user.id}`)
    });
    if (done) toast('Rol değişti. Kişi yeni yetkisiyle tekrar giriş yapacak.');
}

async function removeMember(user) {
    const done = await ask({
        title: 'Apartmandan çıkarılsın mı?', danger: true, submitLabel: 'Apartmandan çıkar',
        text: `${user.fullName} artık ${store.building.name} bilgilerini göremez. Hesabı ve geçmiş kayıtları silinmez.`,
        onConfirm: () => mutate('DELETE', `/api/users/${user.id}`, undefined, ['users', 'units'])
    });
    if (done) toast('Kişi apartmandan çıkarıldı.');
}

const unitField = (value, hint, required) => html`
    ${field({ name: 'apartmentNo', label: 'Daire', value, required, hint, attrs: html`maxlength="50" list="user-units" autocomplete="off" placeholder="Örn. Daire 12"` })}
    <datalist id="user-units">${allUnits().map(u => html`<option value="${u.name}"></option>`)}</datalist>`;

/** Kişi "12" yazdıysa ve bu numarayla biten tek daire varsa onun adını önerir. */
function matchUnit(typed = '') {
    const units = allUnits();
    const exact = units.find(u => u.key === fold(typed));
    if (exact) return exact.name;
    const number = /(\d+)\D*$/.exec(typed)?.[1];
    const near = units.filter(u => number && /(\d+)\D*$/.exec(u.name)?.[1] === number);
    return near.length === 1 ? near[0].name : typed;
}

/** Katılma isteği: daireyi kontrol edip onaylar veya reddeder. */
export async function approve(user) {
    await load(['units']);
    const guess = matchUnit(user.apartmentNo || '');
    openForm({
        title: user.fullName, eyebrow: 'Katılma isteği', submitLabel: 'Onayla',
        fields: html`
            <div class="person person-big">${avatar(user.fullName)}<span>${roleBadge(user)}<small>${user.email}</small></span></div>
            <p class="lead">Onaylarsanız bu dairenin aidatlarını ve apartman duyurularını görebilir. Tanımadığınız kişileri onaylamayın.</p>
            ${unitField(guess, guess === user.apartmentNo ? 'Kişinin kayıt olurken yazdığı daire.' : `Kişi "${user.apartmentNo}" yazdı.`, true)}
            <button type="button" class="btn btn-quiet-danger" data-reject>${icon('close')}<span>İsteği reddet</span></button>`,
        onMount(form, panel) {
            $('[data-reject]', form).addEventListener('click', async () => {
                const done = await ask({
                    title: 'İstek reddedilsin mi?', danger: true, submitLabel: 'Reddet', text: `${user.fullName} apartman bilgilerini göremez. İsterse yeniden istek gönderebilir.`,
                    onConfirm: () => mutate('DELETE', `/api/users/${user.id}`, undefined, ['users'])
                });
                if (!done) return;
                panel.dirty = false;
                panel.close();
                toast('Katılma isteği reddedildi.');
            });
        },
        async onSubmit(values) {
            await mutate('POST', `/api/users/${user.id}/approve`, values, ['users', 'units'], `users:${user.id}`);
            toast(`${user.fullName} apartmana eklendi.`);
        }
    });
}

async function setUnit(user) {
    await load(['units']);
    openForm({
        kind: 'modal', title: 'Daire belirle', submitLabel: 'Kaydet',
        text: user.role !== 'RESIDENT' ? `${user.fullName} yönetici olduğu için dairesi listelerde işaretli görünür.` : `${user.fullName} yalnızca bu dairenin aidatlarını görür.`,
        fields: unitField(user.apartmentNo || '', 'Listede yoksa yeni daire olarak eklenir. Bağlantıyı kaldırmak için boş bırakın.', false),
        async onSubmit(values) {
            const saved = await mutate('POST', `/api/users/${user.id}/apartment`, values, ['users', 'units', 'me'], `users:${user.id}`);
            toast(saved.apartmentNo ? `Kişi ${saved.apartmentNo} ile eşleşti.` : 'Kişinin daire bağlantısı kaldırıldı.');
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
