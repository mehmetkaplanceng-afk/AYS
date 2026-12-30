import { html, setHtml, $, $$, debounce } from '../core/html.js';
import { dueState, find, isManager, isFresh, isPaid, isPending, load, mutate, myUnit, store } from '../core/store.js';
import { byText, date, fold, money, monthName, monthOf, sum, thisMonth } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { empty } from '../ui/art.js';
import { ask, openPanel, setBusy, toast } from '../ui/overlay.js';
import { accountField, bindBalancePreview, field, openForm, showError, showSuccess, validate } from '../ui/forms.js';
import { notReady, noticeBadge, pageHead, segments, stateBadge } from '../ui/parts.js';
import { Table } from '../ui/table.js';
import { hasAccount } from './dues.js';
import { go } from '../router.js';

let tab = null;
let query = '';
const TABS = [['Bekliyor', 'Bekleyenler'], ['Onaylandı', 'Onaylananlar'], ['Reddedildi', 'Reddedilenler'], ['all', 'Tümü']];
const senderOf = n => n.user?.fullName || 'Bilinmeyen kullanıcı';

export const notificationsView = {
    lists: ['notifications', 'dues', 'accounts', 'users'],
    residentLists: ['notifications'],
    mount(root) {
        tab ??= isManager() ? 'Bekliyor' : 'all';
        setHtml(root, html`
            ${pageHead({
                title: isManager() ? 'Ödeme bildirimleri' : 'Ödemelerim',
                text: isManager() ? 'Bildirimler sakinlerin beyanıdır. Onaylamadan önce paranın hesaba girdiğini kontrol edin.' : 'Bildirdiğiniz ödemeler ve yönetimin yanıtı.',
                actions: isManager()
                    ? html`<a class="btn" href="#raporlar/bildirimler">${icon('print')}<span>Yazdır</span></a>`
                    : html`<button type="button" class="btn btn-primary" data-new>${icon('plus')}<span>Ödeme bildir</span></button>`
            })}
            <div class="toolbar"><div data-tabs></div>
                <label class="search push">${icon('search')}<input type="search" placeholder="${isManager() ? 'Kişi veya açıklama ara' : 'Açıklama ara'}" aria-label="Bildirimlerde ara" value="${query}"></label></div>
            <div data-table></div>`);
        const table = new Table($('[data-table]', root), {
            id: 'notifications', unit: 'bildirim',
            columns: [
                ...(isManager() ? [{ key: 'sender', label: 'Gönderen', cell: n => html`<strong>${senderOf(n)}</strong><small>${n.user?.email}</small>`, sort: senderOf, main: true }] : []),
                { key: 'text', label: 'Açıklama', cell: n => html`<span class="clip">${n.description}</span>`, main: !isManager(), optional: isManager() },
                { key: 'date', label: 'Bildirim tarihi', cell: n => date(n.notificationDate, 'time'), sort: n => n.notificationDate },
                { key: 'status', label: 'Durum', cell: n => noticeBadge(n.status), sort: n => n.status },
                { key: 'amount', label: 'Bildirilen tutar', cell: n => money(n.kurus), sort: n => n.kurus, align: 'end', foot: rows => money(sum(rows)) }
            ],
            onRow: openNotification, rowLabel: n => `${isManager() ? senderOf(n) : n.description} bildirimini aç`,
            rowClass: n => isFresh('notifications', n.id) ? 'fresh' : ''
        });
        const update = (resetPage = false) => {
            const list = store.lists.notifications;
            const wait = notReady(list);
            if (wait) return setHtml($('[data-table]', root), wait);
            const matches = n => fold(`${isManager() ? senderOf(n) : ''} ${n.description}`).includes(fold(query));
            setHtml($('[data-tabs]', root), segments('tab', TABS.map(([id, label]) =>
                [id, label, list.filter(n => matches(n) && (id === 'all' || n.status === id)).length]), tab, 'Bildirim durumu'));
            table.update(list.filter(n => matches(n) && (tab === 'all' || n.status === tab)), {
                resetPage,
                emptyState: query ? empty({ art: 'search', title: 'Eşleşen bildirim yok', text: 'Aramayı değiştirin veya başka bir sekmeye geçin.' })
                    : !list.length ? (isManager()
                        ? empty({ art: 'letter', title: 'Henüz bildirim yok', text: 'Sakinler ödeme bildirdiğinde burada görünür.' })
                        : empty({ art: 'letter', title: 'Henüz ödeme bildirmediniz', text: 'Aidatınızı yatırdıktan sonra tutarı ve hangi ayın ödemesi olduğunu yönetime iletin.', action: html`<button type="button" class="btn btn-primary" data-new>Ödeme bildir</button>` }))
                        : empty({ art: 'letter', title: tab === 'Bekliyor' ? 'Bekleyen bildirim yok' : 'Bu sekmede bildirim yok', text: tab === 'Bekliyor' && isManager() ? 'Bütün ödeme bildirimleri sonuçlandı.' : '' })
            });
        };
        root.addEventListener('click', event => {
            if (event.target.closest('[data-new]')) reportPayment();
            const next = event.target.closest('[data-tab]');
            if (!next) return;
            tab = next.dataset.tab;
            update(true);
            $(`[data-tab="${tab}"]`, root).focus();
        });
        $('[type=search]', root).addEventListener('input', debounce(event => {
            query = event.target.value;
            update(true);
        }));
        update();
        return { update: () => update() };
    }
};

export const showPending = () => {
    tab = 'Bekliyor';
    query = '';
    go('bildirimler');
};

export function openNotification(shown, rows = []) {
    // Liste bu sırada yenilenmiş olabilir; her zaman güncel kayıt açılır
    const notification = find('notifications', shown.id) || shown;
    if (isManager() && isPending(notification)) return review(notification, rows);
    const index = rows.findIndex(n => n.id === notification.id);
    const step = offset => index >= 0 && rows[index + offset] ? () => openNotification(rows[index + offset], rows) : null;
    const done = !isPending(notification);
    const approved = notification.status === 'Onaylandı';
    openPanel({
        title: isManager() ? senderOf(notification) : 'Ödeme bildirimi', eyebrow: date(notification.notificationDate, 'time'), prev: step(-1), next: step(1),
        body: html`
            <div class="figure"><strong>${money(notification.kurus)}</strong>${noticeBadge(notification.status)}</div>
            <blockquote class="quote">${notification.description}</blockquote>
            <ol class="steps">
                <li class="done">${icon('check')}<div><strong>Bildirim gönderildi</strong><span>${date(notification.notificationDate, 'time')}</span></div></li>
                <li class="${done ? (approved ? 'done' : 'bad') : 'now'}">${icon(done ? (approved ? 'check' : 'close') : 'clock')}<div>
                    <strong>${done ? (approved ? 'Yönetim onayladı' : 'Yönetim reddetti') : 'Yönetim onayı bekleniyor'}</strong>
                    <span>${done ? (approved ? 'Tutar apartman hesabına işlendi.' : 'Tutar hesaba işlenmedi. Nedenini yönetime sorabilirsiniz.') : 'Yönetim ödemeyi kontrol ettiğinde sonuç burada görünür.'}</span></div></li>
            </ol>`
    });
}

// ================= Yönetici incelemesi =================
function review(notification, rows) {
    if (!hasAccount()) return;
    const index = rows.findIndex(n => n.id === notification.id);
    const step = offset => index >= 0 && rows[index + offset] ? () => openNotification(rows[index + offset], rows) : null;
    // Gönderenin kendi dairesi ve bildirilen tutara eşit aidatlar üstte görünür
    const home = find('users', notification.user?.id)?.apartmentNo;
    const own = d => !!home && fold(d.apartmentNo) === fold(home);
    const unpaid = (store.lists.dues || []).filter(d => !isPaid(d))
        .sort((a, b) => own(b) - own(a) || (b.kurus === notification.kurus) - (a.kurus === notification.kurus) || byText(a.dueDate, b.dueDate) || byText(a.apartmentNo, b.apartmentNo));
    const months = [...new Set(unpaid.map(d => monthOf(d.dueDate)))].sort();
    const chosen = new Set();
    let mode = null;

    openPanel({
        size: 'lg', expandable: true, title: senderOf(notification), eyebrow: 'Ödeme incelemesi', prev: step(-1), next: step(1),
        body: html`<form id="review-form" novalidate>
            <div class="figure"><strong>${money(notification.kurus)}</strong>${noticeBadge(notification.status)}</div>
            <blockquote class="quote">${notification.description}<footer>${date(notification.notificationDate, 'time')} tarihinde bildirildi. Banka tarafından doğrulanmadı.</footer></blockquote>
            ${accountField('Paranın girdiği hesap')}
            <fieldset class="choice"><legend>Bu ödeme nasıl işlensin?</legend>
                <label><input type="radio" name="mode" value="match" ${unpaid.length ? '' : 'disabled'}><span><strong>Aidatlarla eşleştir</strong><small>${unpaid.length ? 'Seçtiğiniz aidatlar ödendi olur.' : 'Ödenmemiş aidat yok.'}</small></span></label>
                <label><input type="radio" name="mode" value="income"><span><strong>Genel gelir olarak kaydet</strong><small>Hiçbir aidat kapanmaz. Geri alınamaz.</small></span></label>
            </fieldset>
            <section data-match hidden>
                <div class="toolbar"><label class="search">${icon('search')}<input type="search" placeholder="Daire ara" aria-label="Daire ara" data-q></label>
                    <select aria-label="Dönem" data-period><option value="">Tüm dönemler</option>${months.map(m => html`<option value="${m}">${monthName(m)}</option>`)}</select></div>
                <div class="check-list" data-dues></div>
            </section>
            <p class="form-error" role="alert"></p></form>`,
        footer: html`
            <div class="match" data-summary aria-live="polite" hidden></div>
            <button type="button" class="btn btn-quiet-danger" data-reject>Reddet</button>
            <button type="submit" form="review-form" class="btn btn-primary" disabled><span>Onayla</span></button>`,
        onMount(element, panel) {
            const form = $('form', element);
            const submit = $('[type=submit]', element);
            const total = () => sum(unpaid.filter(d => chosen.has(d.id)));
            bindBalancePreview(form, () => notification.kurus, 1);

            const drawList = () => {
                const q = fold($('[data-q]', form).value);
                const month = $('[data-period]', form).value;
                const shown = unpaid.filter(d => chosen.has(d.id) || (fold(d.apartmentNo).includes(q) && d.dueDate.startsWith(month)));
                setHtml($('[data-dues]', form), shown.length ? shown.slice(0, 200).map(d => html`
                    <label class="check"><input type="checkbox" value="${d.id}" ${chosen.has(d.id) ? 'checked' : ''}>
                        <span><strong>${d.apartmentNo}</strong><small>${date(d.dueDate)}${own(d) && ', gönderenin dairesi'}${d.kurus === notification.kurus && ', tutar bildirimle aynı'}</small></span>
                        ${stateBadge(dueState(d))}<b>${money(d.kurus)}</b></label>`) : html`<p class="note">Aramaya uyan aidat yok.</p>`);
            };
            const drawSummary = () => {
                const difference = notification.kurus - total();
                const matched = difference === 0;
                submit.disabled = !(mode === 'income' || (mode === 'match' && matched));
                $('span', submit).textContent = mode === 'income' ? 'Genel gelir olarak kaydet' : 'Eşleştir ve onayla';
                const box = $('[data-summary]', element);
                box.hidden = mode !== 'match';
                box.className = `match ${matched ? 'is-ok' : difference < 0 ? 'is-bad' : ''}`;
                setHtml(box, html`
                    <div class="match-bar"><i style="--w:${Math.min(1, total() / notification.kurus)}"></i></div>
                    <dl><div><dt>Bildirilen</dt><dd>${money(notification.kurus)}</dd></div><div><dt>Seçilen</dt><dd>${money(total())}</dd></div>
                    <div class="match-result"><dt>${matched ? 'Tutarlar eşit' : difference > 0 ? 'Kalan fark' : 'Fazla seçildi'}</dt><dd>${matched ? icon('check') : money(Math.abs(difference))}</dd></div></dl>`);
            };

            $('[data-q]', form).addEventListener('input', debounce(drawList));
            form.addEventListener('change', event => {
                if (event.target.name === 'mode') {
                    mode = event.target.value;
                    $('[data-match]', form).hidden = mode !== 'match';
                    if (mode === 'match') drawList();
                } else if (event.target.type === 'checkbox') {
                    chosen[event.target.checked ? 'add' : 'delete'](Number(event.target.value));
                } else if (event.target.matches('[data-period]')) drawList();
                panel.dirty = chosen.size > 0;
                drawSummary();
            });

            const approve = async () => {
                const affected = ['notifications', 'accounts', ...(mode === 'match' ? ['dues'] : [])];
                await mutate('POST', `/api/notifications/${notification.id}/approve`,
                    { bankAccountId: form.elements.bankAccountId.value, duesIds: mode === 'match' ? [...chosen] : [] }, affected, `notifications:${notification.id}`);
            };
            form.addEventListener('submit', async event => {
                event.preventDefault();
                if (panel.busy || submit.disabled || !validate(form)) return;
                const account = find('accounts', Number(form.elements.bankAccountId.value));
                try {
                    if (mode === 'income') {
                        const done = await ask({
                            title: 'Genel gelir olarak kaydedilsin mi?', submitLabel: 'Genel gelir olarak kaydet',
                            text: `${money(notification.kurus)}, ${account.accountName} hesabına eklenir. Hiçbir aidat ödenmiş sayılmaz ve bu işlem geri alınamaz.`, onConfirm: approve
                        });
                        if (!done) return;
                    } else {
                        setBusy(panel, submit, true);
                        await approve();
                    }
                    panel.busy = false;
                    panel.dirty = false;
                    const waiting = store.lists.notifications?.find(isPending);
                    showSuccess(element, {
                        title: 'Bildirim onaylandı',
                        text: mode === 'income' ? `${money(notification.kurus)} genel gelir olarak işlendi.` : `${chosen.size} aidat ödendi olarak işlendi, toplam ${money(notification.kurus)}.`,
                        action: waiting && ['Sıradakini incele', () => openNotification(waiting)]
                    });
                } catch (error) {
                    setBusy(panel, submit, false);
                    showError(form, error);
                }
            });
            $('[data-reject]', element).addEventListener('click', async () => {
                const done = await ask({
                    title: 'Bildirim reddedilsin mi?', danger: true, submitLabel: 'Reddet',
                    text: `${senderOf(notification)}, ${money(notification.kurus)}. Tutar hesaba işlenmez ve bu bildirim yeniden açılamaz.`,
                    onConfirm: () => mutate('POST', `/api/notifications/${notification.id}/reject`, undefined, ['notifications'], `notifications:${notification.id}`)
                });
                if (!done) return;
                panel.close();
                toast('Bildirim reddedildi.');
            });
        }
    });
}

// ================= Sakin: ödeme bildirme =================
export async function reportPayment() {
    await load(['me']);
    let preview = false;
    openForm({
        title: 'Ödeme bildir', submitLabel: 'Devam et',
        fields: html`
            <div data-step="1">
                <p class="lead">Ödemeyi bankadan veya elden yaptıktan sonra doldurun.</p>
                ${field({ name: 'amount', label: 'Ödediğiniz tutar', type: 'money', attrs: html`class="input-big"` })}
                <div class="field-row">
                    ${field({ name: 'unit', label: 'Daire', value: myUnit() || '', attrs: html`maxlength="40" placeholder="Örn. Daire 12"` })}
                    ${field({ name: 'period', label: 'Hangi ayın aidatı', type: 'month', value: thisMonth() })}
                </div>
                ${field({ name: 'note', label: 'Not', required: false, attrs: html`maxlength="160" placeholder="Örn. havaleyi eşim yaptı"` })}
            </div>
            <div data-step="2" hidden></div>`,
        onMount(form, panel) {
            form.addEventListener('click', event => {
                if (!event.target.closest('[data-back]')) return;
                preview = false;
                $('[data-step="1"]', form).hidden = false;
                $('[data-step="2"]', form).hidden = true;
                $('[type=submit] span', panel.element).textContent = 'Devam et';
                form.elements.amount.focus();
            });
        },
        async onSubmit(values, form) {
            const period = /^\d{4}-\d{2}$/.test(values.period) ? monthName(values.period) : values.period;
            const description = [`${values.unit.trim()}, ${period} aidatı`, values.note.trim()].filter(Boolean).join('. ');
            if (!preview) {
                preview = true;
                const step = $('[data-step="2"]', form);
                setHtml(step, html`
                    <p class="lead">Yönetime şu bilgiler gidecek:</p>
                    <div class="figure"><strong>${form.elements.amount.value} ₺</strong></div>
                    <blockquote class="quote">${description}</blockquote>
                    <p class="note">Ödemeniz, yönetim onayladıktan sonra hesaba işlenir.</p>
                    <button type="button" class="btn btn-quiet" data-back>${icon('left')}<span>Bilgileri düzelt</span></button>`);
                $('[data-step="1"]', form).hidden = true;
                step.hidden = false;
                $('[data-back]', step).focus();
                $('button[type=submit][form=panel-form] span').textContent = 'Bildirimi gönder';
                return false;
            }
            await mutate('POST', '/api/notifications', { amount: values.amount, description }, ['notifications'], 'notifications');
            return { title: 'Bildiriminiz iletildi', text: 'Yönetim onayı bekleniyor. Sonucu Ödemelerim sayfasından izleyebilirsiniz.', action: ['Ödemelerime git', () => go('bildirimler')] };
        }
    });
}
