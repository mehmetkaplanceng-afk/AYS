import { html, setHtml, $ } from '../core/html.js';
import { api } from '../core/api.js';
import { allUnits, homeKind, isChief, isManager, mutate, store } from '../core/store.js';
import { icon, logo } from '../ui/icons.js';
import { empty, scene, windowArt } from '../ui/art.js';
import { ask, openMenu, openPanel, toast } from '../ui/overlay.js';
import { checkField, field, openForm } from '../ui/forms.js';
import { notReady, pageHead } from '../ui/parts.js';
import { homeLabel, homeTag } from './dues.js';
import { joinFields } from './auth.js';

// ================= Apartman seçimi =================
/** Sayfa yeniden yüklenir; böylece önceki apartmanın kayıtları ekranda kalmaz. */
function switchTo(id) {
    localStorage.setItem('ays_building', id);
    location.reload();
}

export function openBuildingMenu(anchor) {
    const items = store.lists.me.buildings.map(b => b.approved
        ? [b.name, b.id === store.building.id ? 'check' : 'dues', () => b.id !== store.building.id && switchTo(b.id)]
        : [`${b.name}, onay bekliyor`, 'clock', () => toast(`${b.name} yöneticisi isteğinizi henüz onaylamadı.`, 'info')]);
    openMenu(anchor, [...items, isChief() ? ['Apartman ekle', 'plus', createBuilding] : ['Başka apartmana katıl', 'plus', joinBuilding]],
        html`<p class="menu-head">Apartmanlar</p>`);
}

export async function joinBuilding() {
    const { buildings } = await api('GET', '/api/auth/config').catch(error => {
        toast(error.message, 'bad');
        return {};
    });
    if (!buildings) return;
    const rest = buildings.filter(b => !store.lists.me.buildings.some(own => own.id === b.id));
    if (!rest.length) return toast('Katılabileceğiniz başka apartman yok.', 'info');
    openForm({
        kind: 'modal', title: 'Apartmana katıl', submitLabel: 'İstek gönder', fields: joinFields(rest),
        async onSubmit({ buildingId, apartmentNo }) {
            await mutate('POST', `/api/buildings/${buildingId}/join`, { apartmentNo }, ['me']);
            toast('İsteğiniz apartman yöneticisine iletildi.');
        }
    });
}

/** Onaylı apartmanı olmayan kişinin gördüğü ekran. */
export function mountWaiting(root, { onRefresh, onLogout }) {
    const waiting = store.lists.me.buildings;
    setHtml(root, html`
        <main class="waiting"><div class="brand">${logo()}<span><strong>AYS</strong><small>Apartman Yönetim Sistemi</small></span></div>
            ${scene(waiting.length ? 'letter' : 'building')}
            <h1 tabindex="-1">${waiting.length ? 'Yönetici onayı bekleniyor' : 'Bir apartmana kayıtlı değilsiniz'}</h1>
            <p>${waiting.length ? 'Apartman yöneticisi isteğinizi onayladığında aidatlarınızı ve duyuruları görebilirsiniz.' : 'Oturduğunuz apartmanı seçin; yönetici onayladığında bilgileri görebilirsiniz.'}</p>
            ${waiting.length > 0 && html`<dl class="facts">${waiting.map(b => html`<div><dt>${b.name}</dt><dd>${b.apartmentNo}</dd></div>`)}</dl>`}
            <div class="waiting-actions">
                ${waiting.length > 0 && html`<button type="button" class="btn btn-primary" data-refresh>Durumu yenile</button>`}
                <button type="button" class="btn ${waiting.length ? '' : 'btn-primary'}" data-join>${waiting.length ? 'Başka apartmana katıl' : 'Apartman seç'}</button>
                <button type="button" class="btn btn-quiet" data-out>Çıkış yap</button></div></main>`);
    $('[data-refresh]', root)?.addEventListener('click', onRefresh);
    $('[data-join]', root).addEventListener('click', joinBuilding);
    $('[data-out]', root).addEventListener('click', onLogout);
}

// ================= Daire planı =================
/**
 * Katta kaç daire olduğu biliniyorsa daireleri kat kat dizer; ilk kat en altta kalır.
 * Eksik kalan üst kat boş hücrelerle tamamlanır, yoksa alttaki katın daireleri yukarı kayar.
 */
export function planGrid(units, draw) {
    const perFloor = store.building.unitsPerFloor;
    if (!perFloor) return html`<div class="facade-grid">${units.map(draw)}</div>`;
    const floors = [];
    for (let i = 0; i < units.length; i += perFloor) floors.push(units.slice(i, i + perFloor));
    return html`<div class="facade-grid" style="grid-template-columns:repeat(${perFloor},minmax(var(--cell),1fr))">${floors.reverse().map(floor =>
        html`${floor.map(draw)}${Array.from({ length: perFloor - floor.length }, () => html`<i class="win-gap"></i>`)}`)}</div>`;
}

export const planNote = () => store.building.unitsPerFloor
    ? 'En alt sıra ilk kattır. Daireler numara sırasına göre yerleştirilir.'
    : isManager() ? 'Katlara göre dizilmesi için apartman bilgilerine bir kattaki daire sayısını yazın.' : 'Daireler numara sırasına göre dizilir.';

export const buildingView = {
    lists: ['units', 'me'],
    mount(root) {
        const update = () => {
            const building = store.building;
            const wait = notReady(store.lists.units, 6);
            const units = allUnits();
            setHtml(root, html`
                ${pageHead({
                    title: building.name, text: building.address,
                    actions: isManager() && html`<button type="button" class="btn" data-edit>${icon('edit')}<span>Bilgileri düzenle</span></button>
                        <button type="button" class="btn btn-primary" data-add>${icon('plus')}<span>Daire ekle</span></button>`
                })}
                ${wait || (units.length ? html`
                    <div class="facade facade-full"><div class="facade-roof" aria-hidden="true"></div>
                        <div class="facade-sign"><strong>Daire planı</strong><span>${units.length} daire</span></div>
                        ${planGrid(units, u => html`<div class="win w-plan ${homeKind(u.name) ? 'win-home' : ''}" role="img" aria-label="${u.name}${homeLabel(u.name)}">
                            ${windowArt('none')}<span>${u.name}</span>${homeTag(u.name)}</div>`)}
                        <div class="facade-base" aria-hidden="true"><i></i></div></div>
                    <p class="note">${planNote()}${!isManager() && ' Diğer dairelerin aidat durumu burada gösterilmez.'}</p>`
                    : empty({ title: 'Henüz daire eklenmedi', text: isManager() ? 'Daireleri ekleyince hepsine tek seferde aidat yazabilirsiniz.' : 'Yönetim daireleri eklediğinde plan burada görünür.' }))}
                ${isManager() && html`<section class="settings-group plan-settings">
                    <div class="setting"><span>Aidat hatırlatması<small>Son ödemeye 3 gün kala, gecikince de haftada bir gönderilir.</small></span><strong>${building.remindersEnabled ? 'Açık' : 'Kapalı'}</strong></div>
                    ${units.length > 0 && html`<div class="setting"><span>Yanlış eklenen daireler<small>Aidatı veya kayıtlı kişisi olmayan daireler silinebilir.</small></span><button type="button" class="btn" data-units>Daireleri düzenle</button></div>`}
                    ${isChief() && store.lists.me.buildings.length > 1 && html`<div class="setting"><span>Apartmanı sil<small>Yalnızca kaydı ve üyesi olmayan apartman silinebilir.</small></span><button type="button" class="btn btn-quiet-danger" data-remove>${icon('trash')}<span>Apartmanı sil</span></button></div>`}</section>`}`);
        };
        root.addEventListener('click', event => {
            const on = name => event.target.closest(`[data-${name}]`);
            if (on('edit')) editBuilding();
            else if (on('add')) addUnits();
            else if (on('units')) manageUnits();
            else if (on('remove')) removeBuilding();
        });
        update();
        return { update };
    }
};

const buildingFields = (building = {}) => html`
    ${field({ name: 'name', label: 'Apartman adı', value: building.name || '', attrs: html`maxlength="100" autocomplete="off" placeholder="Örn. Çınar Apartmanı"` })}
    ${field({ name: 'address', label: 'Adres', value: building.address || '', required: false, attrs: html`maxlength="255" autocomplete="off"` })}
    ${field({ name: 'unitsPerFloor', label: 'Bir kattaki daire sayısı', type: 'number', value: building.unitsPerFloor || '', required: false, hint: 'Daire planı katlara göre dizilir.', attrs: html`min="1" max="50" inputmode="numeric"` })}`;
const buildingBody = values => ({
    name: values.name, address: values.address, unitsPerFloor: values.unitsPerFloor ? Number(values.unitsPerFloor) : null, remindersEnabled: values.remindersEnabled === 'on'
});

function editBuilding() {
    const { building } = store;
    openForm({
        title: 'Apartman bilgileri', submitLabel: 'Kaydet',
        fields: html`${buildingFields(building)}${checkField({
            name: 'remindersEnabled', label: 'Aidat hatırlatması gönder', checked: building.remindersEnabled,
            hint: 'Telefon bildirimi açık olanlara bildirim gider. E-posta için genel yöneticinin Ayarlar sayfasından gönderimi açması gerekir.'
        })}`,
        async onSubmit(values) {
            await mutate('PUT', `/api/buildings/${building.id}`, buildingBody(values), ['me']);
            toast('Apartman bilgileri kaydedildi.');
        }
    });
}

const unitNames = ({ prefix, from, to }) => Array.from({ length: Number(to) - Number(from) + 1 }, (_, i) => `${prefix.trim()} ${Number(from) + i}`.trim());

export function createBuilding() {
    openForm({
        title: 'Apartman ekle', submitLabel: 'Apartmanı ekle',
        fields: html`${buildingFields()}${field({ name: 'count', label: 'Toplam daire sayısı', type: 'number', required: false, hint: '"Daire 1"den başlayarak eklenir. Sonra da ekleyebilirsiniz.', attrs: html`min="1" max="300" inputmode="numeric"` })}`,
        async onSubmit(values) {
            const building = await api('POST', '/api/buildings', buildingBody(values));
            if (values.count) {
                try {
                    await api('POST', '/api/apartments', { names: unitNames({ prefix: 'Daire', from: 1, to: values.count }) }, { buildingId: building.id });
                } catch (_) {
                    // Apartman eklendi; daireler Apartman sayfasından yeniden eklenebilir
                }
            }
            location.hash = 'apartman';
            switchTo(building.id);
        }
    });
}

export function addUnits() {
    const last = Math.max(0, ...allUnits().map(u => Number(/(\d+)\D*$/.exec(u.name)?.[1] || 0)));
    openForm({
        kind: 'modal', title: 'Daire ekle', submitLabel: 'Daireleri ekle',
        text: 'Kayıtlı daireler tekrar eklenmez.',
        fields: html`${field({ name: 'prefix', label: 'Adın başı', value: 'Daire', required: false, attrs: html`maxlength="30" autocomplete="off"` })}
            <div class="field-row">${field({ name: 'from', label: 'İlk numara', type: 'number', value: last + 1, attrs: html`min="1" max="9999" inputmode="numeric"` })}
            ${field({ name: 'to', label: 'Son numara', type: 'number', attrs: html`min="1" max="9999" inputmode="numeric"` })}</div>`,
        check(values) {
            const count = values.to - values.from + 1;
            if (count < 1) throw new Error('Son numara, ilk numaradan küçük olamaz.');
            if (count > 300) throw new Error('Bir seferde en çok 300 daire eklenebilir.');
        },
        async onSubmit(values) {
            const before = allUnits().length;
            await mutate('POST', '/api/apartments', { names: unitNames(values) }, ['units']);
            toast(`${allUnits().length - before} daire eklendi.`);
        }
    });
}

function manageUnits() {
    const draw = element => setHtml($('.panel-body', element), html`<ul class="rows">${allUnits().map(u => html`
        <li><span class="grow"><strong>${u.name}</strong>${homeTag(u.name)}</span><button type="button" class="icon-btn" data-drop="${u.id}" aria-label="${u.name} dairesini sil">${icon('trash')}</button></li>`)}</ul>`);
    openPanel({
        size: 'sm', title: 'Daireler', body: '',
        onMount(element) {
            draw(element);
            element.addEventListener('click', async event => {
                const button = event.target.closest('[data-drop]');
                if (!button) return;
                button.disabled = true;
                try {
                    await mutate('DELETE', `/api/apartments/${button.dataset.drop}`, undefined, ['units']);
                    toast('Daire silindi.');
                } catch (error) {
                    toast(error.message, 'bad');
                }
                draw(element);
            });
        }
    });
}

async function removeBuilding() {
    const { id, name } = store.building;
    const done = await ask({
        title: 'Apartman silinsin mi?', danger: true, submitLabel: 'Apartmanı sil', text: `${name}, daireleri ve duyurularıyla birlikte silinir. Geri alınamaz.`,
        onConfirm: () => api('DELETE', `/api/buildings/${id}`)
    });
    if (!done) return;
    localStorage.removeItem('ays_building');
    location.hash = 'genel';
    location.reload();
}
