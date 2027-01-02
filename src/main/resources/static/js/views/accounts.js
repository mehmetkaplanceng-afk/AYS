import { html, setHtml, $, $$ } from '../core/html.js';
import { api } from '../core/api.js';
import { isFresh, mutate, prefs, setPref, store } from '../core/store.js';
import { currencyOf, date, ibanText, isIban, money, parseMoney, sum, sumByCurrency, toKurus } from '../core/format.js';
import { icon } from '../ui/icons.js';
import { empty } from '../ui/art.js';
import { ask, openMenu, openPanel, toast } from '../ui/overlay.js';
import { checkField, field, openForm } from '../ui/forms.js';
import { failed, notReady, pageHead, segments, skeleton } from '../ui/parts.js';

/** Türü ayrı tutulmuyor; IBAN alanında gerçek bir IBAN varsa banka, yoksa kasa olarak gösterilir. */
export const accountIcon = account => icon(isIban(account.iban) ? 'bank' : 'safe');
export const balanceText = account => prefs.hideBalances ? '••••••' : money(account.kurus, account.currency);

export const accountsView = {
    lists: ['accounts'],
    mount(root) {
        const update = () => {
            const list = store.lists.accounts;
            const wait = notReady(list, 3);
            setHtml(root, html`
                ${pageHead({
                    title: 'Kasa ve banka hesapları', text: 'Bakiyeler buraya kaydettiğiniz işlemlerle değişir; bankanızla bağlantı kurulmaz.',
                    actions: html`<button type="button" class="btn" data-hide aria-pressed="${prefs.hideBalances}">${icon(prefs.hideBalances ? 'eye' : 'eyeOff')}<span>${prefs.hideBalances ? 'Bakiyeleri göster' : 'Bakiyeleri gizle'}</span></button>
                        <button type="button" class="btn btn-primary" data-new>${icon('plus')}<span>Hesap ekle</span></button>`
                })}
                ${wait || (!list.length
                    ? empty({ art: 'safe', title: 'Henüz hesap yok', text: 'Ödeme ve gider kaydedebilmek için önce paranın durduğu kasa veya banka hesabını ekleyin.', action: html`<button type="button" class="btn btn-primary" data-new>Hesap ekle</button>` })
                    : html`<div class="totals">${sumByCurrency(list).map(([code, kurus]) => html`<div><span>Toplam ${code}</span><strong>${prefs.hideBalances ? '••••••' : money(kurus, code)}</strong></div>`)}</div>
                    <ul class="accounts">${list.map(a => html`
                        <li class="${isFresh('accounts', a.id) ? 'fresh' : ''}">
                            <span class="account-icon">${accountIcon(a)}</span>
                            <button type="button" class="account-main" data-open="${a.id}"><strong>${a.accountName}</strong><small class="${isIban(a.iban) ? 'mono' : ''}">${ibanText(a.iban)}</small>${a.shownToResidents && html`<small>Sakinlere gösteriliyor</small>`}</button>
                            ${isIban(a.iban) ? html`<button type="button" class="icon-btn" data-copy="${a.id}" aria-label="${a.accountName} IBAN'ını kopyala">${icon('copy')}</button>` : html`<span></span>`}
                            <strong class="account-balance">${balanceText(a)}</strong>
                            <button type="button" class="icon-btn" data-more="${a.id}" aria-label="${a.accountName} işlemleri" aria-haspopup="menu">${icon('menu')}</button>
                        </li>`)}</ul>`)}`);
        };
        root.addEventListener('click', event => {
            const on = name => event.target.closest(`[data-${name}]`);
            const account = name => store.lists.accounts.find(a => a.id === Number(on(name).dataset[name]));
            if (on('new')) createAccount();
            else if (on('hide')) {
                setPref('hideBalances', !prefs.hideBalances);
                update();
                $('[data-hide]', root).focus();
            } else if (on('copy')) copyIban(on('copy'), account('copy'));
            else if (on('more')) {
                const a = account('more');
                openMenu(on('more'), [
                    ['Hesap hareketleri', 'table', () => openAccount(a)], ['Düzenle', 'edit', () => editAccount(a)], ['Sil', 'trash', () => deleteAccount(a), 'danger']
                ]);
            } else if (on('open')) openAccount(account('open'));
        });
        update();
        return { update };
    }
};

export async function copyIban(button, account) {
    try {
        await navigator.clipboard.writeText(ibanText(account.iban).replaceAll(' ', ''));
        setHtml(button, icon('check'));
        button.classList.add('copied');
        toast('IBAN kopyalandı.');
        setTimeout(() => {
            setHtml(button, icon('copy'));
            button.classList.remove('copied');
        }, 1600);
    } catch (_) {
        toast('Kopyalanamadı. IBAN\'ı seçip elle kopyalayın.', 'bad');
    }
}

export function openAccount(account) {
    let kind = 'all';
    let transactions = null;
    const KINDS = { all: () => true, in: t => t.type === 'INCOME' && !t.reversal, out: t => t.type === 'EXPENSE' && !t.reversal, reversal: t => t.reversal };
    const panel = openPanel({
        size: 'lg', expandable: true, title: account.accountName, eyebrow: isIban(account.iban) ? 'Banka hesabı' : 'Kasa',
        body: html`
            <div class="figure"><strong>${balanceText(account)}</strong></div>
            <dl class="facts"><div><dt>${isIban(account.iban) ? 'IBAN' : 'Tanım'}</dt><dd class="${isIban(account.iban) ? 'mono' : ''}">${ibanText(account.iban)}</dd></div>
                <div><dt>Para birimi</dt><dd>${currencyOf(account.currency)}</dd></div><div><dt>Eklenme tarihi</dt><dd>${date(account.createdAt, 'long')}</dd></div></dl>
            <h3 class="section-title">Hesap hareketleri</h3>
            <div class="toolbar"><div data-kinds></div>
                <details class="popout push"><summary class="btn">${icon('settings')}<span>Tarih ve tutar</span></summary><div class="popout-box">
                    <div class="field"><label for="t-from">Başlangıç</label><input type="date" id="t-from"></div><div class="field"><label for="t-to">Bitiş</label><input type="date" id="t-to"></div>
                    <div class="field"><label for="t-min">En az tutar</label><input id="t-min" inputmode="decimal" data-money></div><div class="field"><label for="t-max">En çok tutar</label><input id="t-max" inputmode="decimal" data-money></div>
                </div></details></div>
            <div data-list>${skeleton(4)}</div>`,
        footer: html`<button type="button" class="btn btn-quiet-danger" data-delete>${icon('trash')}<span>Sil</span></button><button type="button" class="btn" data-edit>${icon('edit')}<span>Düzenle</span></button>`,
        onMount(element) {
            const box = $('[data-list]', element);
            const draw = () => {
                if (!transactions) return;
                const value = id => $(`#${id}`, element).value;
                const [from, to, min, max] = [value('t-from'), value('t-to'), parseMoney(value('t-min')), parseMoney(value('t-max'))];
                const base = transactions.filter(t => (!from || t.transactionDate.slice(0, 10) >= from) && (!to || t.transactionDate.slice(0, 10) <= to)
                    && (min === null || t.kurus >= min) && (max === null || t.kurus <= max));
                setHtml($('[data-kinds]', element), segments('kind', [['all', 'Tümü'], ['in', 'Girişler'], ['out', 'Çıkışlar'], ['reversal', 'İptaller']]
                    .map(([id, label]) => [id, label, base.filter(KINDS[id]).length]), kind, 'Hareket türü'));
                const shown = base.filter(KINDS[kind]);
                const total = type => sum(shown.filter(t => t.type === type));
                const opening = account.kurus - sum(transactions, t => t.type === 'INCOME' ? t.kurus : -t.kurus);
                const show = kurus => prefs.hideBalances ? '••••' : money(kurus, account.currency);
                setHtml(box, !transactions.length
                    ? html`<p class="note">Bu hesapta henüz hareket yok. Açılış bakiyesi ${show(opening)}.</p>`
                    : !shown.length ? empty({ art: 'search', title: 'Bu seçimde hareket yok' }) : html`
                    <div class="totals small"><div><span>Giren</span><strong class="is-in">${show(total('INCOME'))}</strong></div><div><span>Çıkan</span><strong>${show(total('EXPENSE'))}</strong></div></div>
                    <ul class="moves">${shown.slice(0, 300).map(t => html`
                        <li class="${t.type === 'INCOME' ? 'in' : 'out'}">${icon(t.reversal ? 'undo' : t.type === 'INCOME' ? 'in' : 'out')}
                            <div><strong>${t.description}</strong><small>${date(t.transactionDate, 'time')}${t.reversal && ', iptal kaydı'}</small></div>
                            <b>${t.type === 'INCOME' ? '+' : '−'}${show(t.kurus)}</b></li>`)}
                    ${kind === 'all' && base.length === transactions.length && html`<li>${icon('safe')}<div><strong>Açılış bakiyesi</strong><small>İlk hareketten önce</small></div><b>${show(opening)}</b></li>`}</ul>
                    ${shown.length > 300 && html`<p class="note">Son 300 hareket gösteriliyor. Eskileri görmek için tarih aralığı seçin.</p>`}`);
            };
            const fetchList = async () => {
                try {
                    transactions = (await api('GET', `/api/bank-accounts/${account.id}/transactions`)).map(t => ({ ...t, kurus: toKurus(t.amount) }));
                    draw();
                } catch (_) {
                    setHtml(box, failed());
                }
            };
            element.addEventListener('click', event => {
                const next = event.target.closest('[data-kind]');
                if (next) {
                    kind = next.dataset.kind;
                    draw();
                    $(`[data-kind="${kind}"]`, element).focus();
                }
                if (event.target.closest('[data-retry]')) fetchList();
            });
            $$('.popout input', element).forEach(input => input.addEventListener('change', draw));
            $('[data-edit]', element).addEventListener('click', () => {
                panel.close();
                editAccount(account);
            });
            $('[data-delete]', element).addEventListener('click', async () => {
                if (await deleteAccount(account)) panel.close();
            });
            fetchList();
        }
    });
}

export function createAccount(reason) {
    openForm({
        title: 'Hesap ekle', text: typeof reason === 'string' ? reason : '', submitLabel: 'Hesabı ekle',
        fields: html`
            ${field({ name: 'accountName', label: 'Hesap adı', attrs: html`maxlength="255" placeholder="Örn. Nakit kasa"` })}
            ${field({ name: 'iban', label: 'IBAN', hint: 'Nakit kasa için "Kasa 1" gibi ayırt edici bir ad yazın.', attrs: html`maxlength="255" autocomplete="off" spellcheck="false"` })}
            <div class="field-row">
                ${field({ name: 'balance', label: 'Açılış bakiyesi', type: 'money', value: '0,00', attrs: html`data-min="0"` })}
                ${field({ name: 'currency', label: 'Para birimi', value: 'TRY', hint: 'Aidat ve giderler yalnızca TRY hesaplara işlenir.', attrs: html`minlength="3" maxlength="3"` })}
            </div>
            ${shownField(false)}`,
        async onSubmit(values) {
            await mutate('POST', '/api/bank-accounts', cleanIban({ ...values, currency: currencyOf(values.currency) }), ['accounts'], 'accounts');
            toast('Hesap eklendi.');
        }
    });
}

const shownField = checked => checkField({
    name: 'shownToResidents', label: 'Sakinler aidatı bu hesaba yatırsın', checked,
    hint: 'Hesap adı ve IBAN, ödeme bildirirken sakinlere gösterilir. Bakiye gösterilmez.'
});

/** Boşluklu yazılan IBAN boşluksuz saklanır; aynı IBAN iki farklı yazımla iki kez eklenemez. */
const cleanIban = values => ({ ...values, shownToResidents: values.shownToResidents === 'on', iban: isIban(values.iban) ? values.iban.replace(/\s/g, '').toUpperCase() : values.iban });

function editAccount(account) {
    openForm({
        title: 'Hesabı düzenle', submitLabel: 'Kaydet',
        fields: html`${field({ name: 'accountName', label: 'Hesap adı', value: account.accountName, attrs: html`maxlength="255"` })}
            ${field({ name: 'iban', label: 'IBAN', value: account.iban, attrs: html`maxlength="255" autocomplete="off" spellcheck="false"` })}
            ${shownField(account.shownToResidents)}`,
        async onSubmit(values) {
            await mutate('PUT', `/api/bank-accounts/${account.id}`, cleanIban(values), ['accounts'], `accounts:${account.id}`);
            toast('Hesap güncellendi.');
        }
    });
}

async function deleteAccount(account) {
    const done = await ask({
        title: 'Hesap silinsin mi?', danger: true, submitLabel: 'Hesabı sil',
        text: `${account.accountName}, bakiyesi ${balanceText(account)}. Hareket görmüş hesaplar silinemez.`,
        onConfirm: () => mutate('DELETE', `/api/bank-accounts/${account.id}`, undefined, ['accounts'])
    });
    if (done) toast('Hesap silindi.');
    return done;
}
