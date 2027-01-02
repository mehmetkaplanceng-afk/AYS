import { html, setHtml, $, $$, debounce } from '../core/html.js';
import { dueState, find, isManager, isFresh, isPaid, isPending, isReported, load, mutate, myUnit, store } from '../core/store.js';
import { byText, date, fold, ibanText, isIban, money, monthName, monthOf, sum, toDecimal } from '../core/format.js';
import { ApiError } from '../core/api.js';
import { icon } from '../ui/icons.js';
import { empty } from '../ui/art.js';
import { ask, openPanel, setBusy, toast } from '../ui/overlay.js';
import { accountField, bindBalancePreview, field, openForm, showError, showSuccess, validate } from '../ui/forms.js';
import { notReady, noticeBadge, pageHead, segments, stateBadge } from '../ui/parts.js';
import { Table } from '../ui/table.js';
import { copyIban } from './accounts.js';
import { hasAccount } from './dues.js';
import { go } from '../router.js';

let tab = null;
let query = '';
const TABS = [['all', 'Tümü'], ['Bekliyor', 'Bekleyenler'], ['Onaylandı', 'Onaylananlar'], ['Reddedildi', 'Reddedilenler']];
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
                    <span>${done ? (approved ? 'Tutar apartman hesabına işlendi.' : notification.rejectReason ? `Neden: ${notification.rejectReason}` : 'Tutar hesaba işlenmedi. Nedenini yönetime sorabilirsiniz.') : 'Yönetim ödemeyi kontrol ettiğinde sonuç burada görünür.'}</span></div></li>
            </ol>`,
        footer: !done && !isManager() && html`<button type="button" class="btn btn-quiet-danger" data-withdraw>${icon('undo')}<span>Bildirimi geri çek</span></button>`,
        onMount: (element, panel) => $('[data-withdraw]', element)?.addEventListener('click', async () => {
            const withdrawn = await ask({
                title: 'Bildirim geri çekilsin mi?', danger: true, submitLabel: 'Geri çek',
                text: `${money(notification.kurus)} tutarındaki bildirim silinir. Doğru bilgilerle yeniden bildirebilirsiniz.`,
                onConfirm: () => mutate('DELETE', `/api/notifications/${notification.id}`, undefined, ['notifications'])
            });
            if (!withdrawn) return;
            panel.close();
            toast('Bildirim geri çekildi.');
        })
    });
}

// ================= Yönetici incelemesi =================
function review(notification, rows) {
    if (!hasAccount()) return;
    const index = rows.findIndex(n => n.id === notification.id);
    const step = offset => index >= 0 && rows[index + offset] ? () => openNotification(rows[index + offset], rows) : null;
    // Gönderenin kendi dairesi ve bildirilen tutara eşit aidatlar üstte görünür
    const home = find('users', notification.user?.id)?.apartmentNo;
    const reported = d => notification.duesIds?.includes(d.id);
    const own = d => !!home && fold(d.apartmentNo) === fold(home);
    const unpaid = (store.lists.dues || []).filter(d => !isPaid(d))
        .sort((a, b) => reported(b) - reported(a) || own(b) - own(a) || (b.kurus === notification.kurus) - (a.kurus === notification.kurus) || byText(a.dueDate, b.dueDate) || byText(a.apartmentNo, b.apartmentNo));
    const months = [...new Set(unpaid.map(d => monthOf(d.dueDate)))].sort();
    // Sakinin seçtiği aidatlar işaretli gelir; yönetici yalnızca parayı kontrol edip onaylar
    const chosen = new Set(unpaid.filter(reported).map(d => d.id));
    let mode = chosen.size ? 'match' : null;

    openPanel({
        size: 'lg', expandable: true, title: senderOf(notification), eyebrow: 'Ödeme incelemesi', prev: step(-1), next: step(1),
        body: html`<form id="review-form" novalidate>
            <div class="figure"><strong>${money(notification.kurus)}</strong>${noticeBadge(notification.status)}</div>
            <blockquote class="quote">${notification.description}<footer>${date(notification.notificationDate, 'time')} tarihinde bildirildi. Banka tarafından doğrulanmadı.</footer></blockquote>
            ${accountField('Paranın girdiği hesap')}
            <fieldset class="choice"><legend>Bu ödeme nasıl işlensin?</legend>
                <label><input type="radio" name="mode" value="match" ${unpaid.length ? '' : 'disabled'} ${mode ? 'checked' : ''}><span><strong>Aidatlarla eşleştir</strong><small>${unpaid.length ? 'Seçtiğiniz aidatlar ödendi olur.' : 'Ödenmemiş aidat yok.'}</small></span></label>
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
                        <span><strong>${d.apartmentNo}</strong><small>${date(d.dueDate)}${reported(d) ? ', gönderenin seçtiği' : own(d) && ', gönderenin dairesi'}${d.kurus === notification.kurus && ', tutar bildirimle aynı'}</small></span>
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

            if (mode) {
                $('[data-match]', form).hidden = false;
                drawList();
                drawSummary();
            }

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
                    extra: field({ name: 'rejectReason', label: 'Neden', required: false, hint: 'Gönderene gösterilir.', attrs: html`maxlength="200" placeholder="Örn. para hesaba geçmedi"` }),
                    onConfirm: box => mutate('POST', `/api/notifications/${notification.id}/reject`, { reason: $('[name=rejectReason]', box).value }, ['notifications'], `notifications:${notification.id}`)
                });
                if (!done) return;
                panel.close();
                toast('Bildirim reddedildi.');
            });
        }
    });
}

// ================= Sakin: ödeme bildirme =================
const targetBox = targets => targets?.length ? html`
    <h3 class="section-title">Nereye ödenecek</h3>
    <ul class="pay-to">${targets.map(t => html`<li><div><strong>${t.accountName}</strong><small class="${isIban(t.iban) ? 'mono' : ''}">${ibanText(t.iban)}</small></div>
        ${isIban(t.iban) && html`<button type="button" class="icon-btn" data-copy="${t.id}" aria-label="${t.accountName} IBAN'ını kopyala">${icon('copy')}</button>`}</li>`)}</ul>`
    : html`<p class="note">Yönetim henüz ödeme hesabı paylaşmadı. Nereye ödeyeceğinizi yönetime sorun.</p>`;

/** Sakin ödediği aidatları seçer, tutar kendiliğinden hesaplanır. due: önceden seçili gelecek aidat. */
export async function reportPayment(due) {
    await load(['me', 'dues', 'targets', 'notifications']);
    const { dues, targets } = store.lists;
    if (!dues) return toast('Aidatlarınız yüklenemedi. Tekrar deneyin.', 'bad');
    const open = dues.filter(d => !isPaid(d) && !isReported(d)).sort((a, b) => byText(a.dueDate, b.dueDate)).slice(0, 24);
    const first = open.find(d => d.id === due?.id) || (open.length === 1 ? open[0] : null);
    openForm({
        title: 'Ödeme bildir', submitLabel: 'Bildirimi gönder',
        fields: html`
            ${targetBox(targets)}
            <h3 class="section-title">Hangi aidatları ödediniz</h3>
            <div class="check-list">
                ${open.map(d => html`<label class="check"><input type="checkbox" name="due" value="${d.id}" ${d === first ? 'checked' : ''}>
                    <span><strong>${monthName(monthOf(d.dueDate))}</strong><small>Son ödeme ${date(d.dueDate, 'short')}</small></span>${stateBadge(dueState(d))}<b>${money(d.kurus)}</b></label>`)}
                <label class="check"><input type="checkbox" name="other" ${open.length ? '' : 'checked'}><span><strong>Başka bir ödeme</strong><small>Listede olmayan veya tutarı farklı bir ödeme</small></span></label>
            </div>
            <div data-other hidden>
                ${field({ name: 'amount', label: 'Ödediğiniz tutar', type: 'money' })}
                ${field({ name: 'reason', label: 'Ne için ödediniz', attrs: html`maxlength="90" placeholder="Örn. Mart aidatının yarısı"` })}
            </div>
            <dl class="after" data-total><div><dt>Bildirilecek tutar</dt><dd></dd></div></dl>
            ${field({ name: 'note', label: 'Not', required: false, attrs: html`maxlength="120" placeholder="Örn. havaleyi eşim yaptı"` })}`,
        onMount(form) {
            const other = form.elements.other;
            const update = event => {
                // Farklı tutar, aidat seçimiyle birlikte gönderilemez
                if (event?.target === other && other.checked) $$('[name=due]', form).forEach(box => { box.checked = false; });
                if (event?.target.name === 'due' && event.target.checked) other.checked = false;
                $('[data-other]', form).hidden = !other.checked;
                for (const name of ['amount', 'reason']) form.elements[name].disabled = !other.checked;
                $('[data-total]', form).hidden = other.checked;
                $('[data-total] dd', form).textContent = money(sum(chosenDues(form, open)));
                $('.form-error', form).textContent = '';
            };
            form.addEventListener('change', update);
            form.addEventListener('click', event => {
                const button = event.target.closest('[data-copy]');
                if (button) copyIban(button, targets.find(t => t.id === Number(button.dataset.copy)));
            });
            update();
        },
        async onSubmit(values, form) {
            const chosen = chosenDues(form, open);
            if (!values.other && !chosen.length) throw new ApiError('Ödediğiniz aidatı seçin.');
            const what = values.other ? values.reason.trim() : `${chosen.map(d => monthName(monthOf(d.dueDate))).join(', ')} aidatı`;
            const description = [[myUnit(), what].filter(Boolean).join(', '), values.note.trim()].filter(Boolean).join('. ');
            await mutate('POST', '/api/notifications', {
                amount: values.other ? values.amount : toDecimal(sum(chosen)), duesIds: chosen.map(d => d.id),
                description: description.length > 255 ? `${description.slice(0, 254)}…` : description
            }, ['notifications'], 'notifications');
            return { title: 'Bildiriminiz iletildi', text: 'Yönetim onayı bekleniyor. Sonucu Ödemelerim sayfasından izleyebilirsiniz.', action: ['Ödemelerime git', () => go('bildirimler')] };
        }
    });
}

const chosenDues = (form, open) => {
    const ids = new Set($$('[name=due]:checked', form).map(box => Number(box.value)));
    return open.filter(d => ids.has(d.id));
};
