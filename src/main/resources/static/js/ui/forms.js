import { html, setHtml, $, $$ } from '../core/html.js';
import { icon } from './icons.js';
import { openPanel, setBusy } from './overlay.js';
import { store } from '../core/store.js';
import { amountText, currencyOf, money, parseMoney, toDecimal } from '../core/format.js';
import { successMark } from './art.js';

const LABELS = { bankAccountId: 'Hesap', duesIds: 'Aidatlar', role: 'Rol', currency: 'Para birimi' };

export function field({ name, label, type = 'text', value = '', hint = '', required = true, attrs = html``, id = `f-${name}` }) {
    const input = type === 'password'
        ? html`<span class="input-wrap">
            <input id="${id}" name="${name}" type="password" value="" aria-describedby="${id}-hint ${id}-error" ${required ? 'required' : ''} ${attrs}>
            <button type="button" class="icon-btn" data-reveal aria-label="Şifreyi göster" aria-pressed="false">${icon('eye')}</button></span>`
        : type === 'money'
            ? html`<span class="input-wrap"><input id="${id}" name="${name}" type="text" inputmode="decimal" autocomplete="off" data-money
                placeholder="0,00" value="${value}" aria-describedby="${id}-hint ${id}-error" ${required ? 'required' : ''} ${attrs}><span class="input-unit">₺</span></span>`
            : type === 'textarea'
                ? html`<textarea id="${id}" name="${name}" rows="5" aria-describedby="${id}-hint ${id}-error" ${required ? 'required' : ''} ${attrs}>${value}</textarea>`
            : html`<input id="${id}" name="${name}" type="${type}" value="${value}" aria-describedby="${id}-hint ${id}-error" ${required ? 'required' : ''} ${attrs}>`;
    return html`
        <div class="field">
            <label for="${id}">${label}${!required && html` <span class="optional">isteğe bağlı</span>`}</label>
            ${input}
            <p class="hint" id="${id}-hint">${hint}</p>
            <p class="field-error" id="${id}-error"></p>
        </div>`;
}

/** İşaretlenirse valuesOf sonucunda 'on' olur. */
export const checkField = ({ name, label, hint, checked = false }) => html`
    <label class="check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span>${label}${hint && html`<small>${hint}</small>`}</span></label>`;

/** options: [değer, etiket] */
export const selectField = ({ name, label, options, value = '', placeholder }) => html`
    <div class="field"><label for="f-${name}">${label}</label>
        <select id="f-${name}" name="${name}" required aria-describedby="f-${name}-error">${placeholder && html`<option value="">${placeholder}</option>`}
            ${options.map(([key, text]) => html`<option value="${key}" ${String(key) === String(value) ? 'selected' : ''}>${text}</option>`)}</select>
        <p class="field-error" id="f-${name}-error"></p></div>`;

/** Aidat ve giderler TL tutulur; döviz hesabına kur olmadan işlenmemeleri için o hesaplar seçilemez. */
export const isTry = account => currencyOf(account.currency) === 'TRY';

export function accountField(label) {
    const usable = store.lists.accounts.filter(isTry);
    return html`
        <div class="field">
            <label for="f-bankAccountId">${label}</label>
            <select id="f-bankAccountId" name="bankAccountId" required aria-describedby="f-bankAccountId-error">
                ${usable.length !== 1 && html`<option value="">Hesap seçin</option>`}
                ${store.lists.accounts.map(a => html`<option value="${a.id}" ${isTry(a) ? '' : 'disabled'}>${a.accountName} · ${isTry(a) ? money(a.kurus) : `${currencyOf(a.currency)} hesabı, TL işlenemez`}</option>`)}
            </select>
            <p class="field-error" id="f-bankAccountId-error"></p>
            <dl class="after" data-after hidden></dl>
        </div>`;
}

/** Seçilen hesabın işlemden önceki ve sonraki bakiyesini gösterir. */
export function bindBalancePreview(form, amountOf, direction) {
    const box = $('[data-after]', form);
    const update = () => {
        const account = store.lists.accounts?.find(a => a.id === Number(form.elements.bankAccountId.value));
        const amount = amountOf();
        box.hidden = !account;
        if (!account) return;
        const after = amount === null ? null : account.kurus + direction * amount;
        setHtml(box, html`
            <div><dt>Şu anki bakiye</dt><dd>${money(account.kurus)}</dd></div>
            <div class="${after !== null && after < 0 ? 'is-bad' : ''}"><dt>İşlemden sonra</dt><dd>${after === null ? '-' : money(after)}</dd></div>
            ${after !== null && after < 0 && html`<p class="after-warning">Bakiye yetersiz. ${money(-after)} eksik kalıyor.</p>`}`);
    };
    form.addEventListener('input', update);
    form.addEventListener('focusout', update);
    update();
    return update;
}

// ---------- Doğrulama ----------
export function setFieldError(input, message) {
    const box = input.closest('.field')?.querySelector('.field-error');
    if (!box) return false;
    box.textContent = message;
    input.toggleAttribute('aria-invalid', false);
    if (message) input.setAttribute('aria-invalid', 'true');
    return true;
}

function messageFor(input) {
    const { validity } = input;
    if (input.dataset.money !== undefined && input.value.trim()) {
        const kurus = parseMoney(input.value);
        if (kurus === null) return /-/.test(input.value) ? 'Tutar eksi olamaz.' : 'Tutarı 1.250,50 biçiminde yazın.';
        if (kurus < Number(input.dataset.min ?? 1)) return 'Sıfırdan büyük bir tutar yazın.';
    }
    if (validity.valueMissing || (input.required && !input.value.trim())) return input.tagName === 'SELECT' ? 'Bir seçim yapın.' : 'Bu alanı doldurun.';
    if (validity.typeMismatch) return input.type === 'email' ? 'E-posta adresini ad@site.com biçiminde yazın.' : 'Adresi http:// ile başlayacak biçimde yazın.';
    // validity.tooShort, tarayıcının veya şifre yöneticisinin doldurduğu değerlerde çalışmaz
    if (input.minLength > 0 && input.value && input.value.length < input.minLength) return `En az ${input.minLength} karakter yazın.`;
    if (validity.badInput) return 'Geçerli bir değer yazın.';
    if (validity.rangeUnderflow || validity.rangeOverflow) return `${input.min} ile ${input.max} arasında bir değer yazın.`;
    return '';
}

const inputsOf = form => $$('input[name], select[name], textarea[name]', form).filter(input => input.closest('.field') && !input.disabled);

/** Hatalı alanların altına mesaj yazar ve ilkine odaklanır. */
export function validate(form) {
    const wrong = inputsOf(form).filter(input => {
        const message = messageFor(input);
        setFieldError(input, message);
        return message;
    });
    wrong[0]?.focus();
    return !wrong.length;
}

/** Alanların değerleri; tutarlar sunucunun beklediği "1250.50" biçimine çevrilir. */
export function valuesOf(form) {
    const values = Object.fromEntries(new FormData(form));
    delete values['g-recaptcha-response'];
    $$('[data-money]', form).forEach(input => {
        if (input.name) values[input.name] = toDecimal(parseMoney(input.value));
    });
    return values;
}

export function showError(form, error) {
    const rest = Object.entries(error.fields || {}).filter(([name, message]) => {
        const input = form.elements[name];
        return !(input?.closest && setFieldError(input, message));
    });
    const general = error.fields ? rest.map(([name, message]) => `${LABELS[name] || name}: ${message}`).join('. ') : error.message;
    $('.form-error', form).textContent = general;
    form.querySelector('[aria-invalid=true]')?.focus();
}

/** Bütün formlarda ortak: şifreyi göster, tutarı biçimlendir, düzeltilen alanın hatasını kaldır. */
export function initForms() {
    document.addEventListener('click', event => {
        const button = event.target.closest('[data-reveal]');
        if (!button) return;
        const input = button.previousElementSibling;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        button.setAttribute('aria-pressed', show);
        button.setAttribute('aria-label', show ? 'Şifreyi gizle' : 'Şifreyi göster');
        setHtml(button, icon(show ? 'eyeOff' : 'eye'));
    });
    document.addEventListener('focusout', event => {
        const input = event.target;
        if (input.dataset?.money === undefined) return;
        const kurus = input.value.trim() ? parseMoney(input.value) : null;
        if (kurus !== null) input.value = amountText(kurus);
    });
    document.addEventListener('input', event => {
        if (event.target.getAttribute?.('aria-invalid')) setFieldError(event.target, messageFor(event.target));
    });
}

/**
 * Form içeren panel. onSubmit(values, form) hata fırlatırsa form dolu kalır ve hata gösterilir.
 * { title, text } dönerse sonuç ekranı gösterilir, false dönerse form açık kalır, dönmezse panel kapanır.
 */
export function openForm({ title, eyebrow, text, fields, submitLabel, kind = 'drawer', size = 'md', check, onMount, onSubmit }) {
    return openPanel({
        kind, size, title, eyebrow,
        body: html`<form id="panel-form" novalidate>
            ${text && html`<p class="lead">${text}</p>`}${fields}<p class="form-error" role="alert"></p></form>`,
        footer: html`
            <button type="button" class="btn" data-close>Vazgeç</button>
            <button type="submit" form="panel-form" class="btn btn-primary"><span>${submitLabel}</span></button>`,
        onMount(element, panel) {
            const form = $('form', element);
            $$('input, select, textarea', form).find(input => !input.value && !input.disabled && input.type !== 'radio')?.focus();
            form.addEventListener('input', () => { panel.dirty = true; });
            onMount?.(form, panel);
            form.addEventListener('submit', async event => {
                event.preventDefault();
                if (panel.busy || !validate(form)) return;
                const button = $('[type=submit]', element);
                $('.form-error', form).textContent = '';
                try {
                    const values = valuesOf(form);
                    check?.(values);
                    setBusy(panel, button, true);
                    const result = await onSubmit(values, form);
                    setBusy(panel, button, false);
                    if (result === false) return;
                    panel.dirty = false;
                    if (result) showSuccess(element, result);
                    else panel.close();
                } catch (error) {
                    setBusy(panel, button, false);
                    showError(form, error);
                }
            });
        }
    });
}

/** Sunucu işlemi onayladıktan sonra panelin içinde gösterilen sonuç. */
export function showSuccess(element, { title, text, action }) {
    setHtml($('.panel-body', element), html`
        <div class="success" role="status">${successMark()}<h3>${title}</h3><p>${text}</p></div>`);
    const foot = $('.panel-foot', element);
    setHtml(foot, html`
        ${action && html`<button type="button" class="btn" data-next>${action[0]}</button>`}
        <button type="button" class="btn btn-primary" data-close>Tamam</button>`);
    $('[data-next]', foot)?.addEventListener('click', () => {
        $('[data-close]', foot).click();
        action[1]();
    });
    $('[data-close]', foot).focus();
}
