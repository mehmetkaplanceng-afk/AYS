import { html, setHtml, $, $$ } from '../core/html.js';
import { api } from '../core/api.js';
import { isChief, isManager, load, mutate, prefs, setPref, store } from '../core/store.js';
import { disablePush, enablePush, isInstalled, pushState, renewPush } from '../core/device.js';
import { icon } from '../ui/icons.js';
import { installApp } from '../ui/install.js';
import { ask, setBusy, toast } from '../ui/overlay.js';
import { field, openForm, showError, validate, valuesOf } from '../ui/forms.js';
import { badge, notReady, pageHead } from '../ui/parts.js';
import { Recaptcha } from '../ui/recaptcha.js';
import { avatar } from './users.js';

const link = (href, text) => html`<a href="${href}" target="_blank" rel="noopener">${text}</a>`;

export const settingsView = {
    get lists() { return isChief() ? ['settings'] : []; },
    mount(root, sub) {
        const tab = isChief() && ['eposta', 'robot'].includes(sub) ? sub : 'kisisel';
        setHtml(root, html`
            ${pageHead({ title: isManager() ? 'Ayarlar' : 'Hesabım' })}
            ${isChief() && html`<div class="tabs" role="group" aria-label="Ayar grubu">
                ${[['kisisel', 'Kişisel', 'user'], ['eposta', 'E-posta gönderimi', 'mail'], ['robot', 'Robot doğrulaması', 'shield']].map(([id, label, name]) => html`
                    <a href="#ayarlar/${id}" ${tab === id ? 'aria-current=page' : ''}>${icon(name)}${label}</a>`)}</div>`}
            <div data-tab></div>`);
        const box = $('[data-tab]', root);
        if (tab === 'kisisel') return mountPersonal(box);
        let drawn;
        const update = () => {
            const settings = store.lists.settings;
            // Yazılmakta olan form, arka plandaki yenilemede silinmemeli
            if (drawn && JSON.stringify(settings) === drawn) return;
            drawn = settings && JSON.stringify(settings);
            const wait = notReady(settings, 4);
            if (wait) return setHtml(box, wait);
            (tab === 'eposta' ? drawMail : drawRobot)(box, settings);
        };
        update();
        return { update };
    }
};

// ================= Kişisel =================
const choice = (name, label, options) => html`
    <div class="setting"><span id="s-${name}">${label}</span><div class="segments" role="group" aria-labelledby="s-${name}">
        ${options.map(([value, text]) => html`<button type="button" data-pref="${name}" data-value="${value}" aria-pressed="${prefs[name] === value}">${text}</button>`)}</div></div>`;

const PUSH_TEXT = {
    on: 'Bu cihaz bildirim alıyor.',
    off: 'Duyuru, ödeme ve talep haberleri uygulama kapalıyken de gelir.',
    blocked: 'Bildirim izni kapatılmış. Telefonunuzun veya tarayıcınızın ayarlarından AYS\'ye izin verin.',
    install: 'iPhone\'da bildirim için önce AYS\'yi ana ekrana ekleyin ve oradan açın.',
    insecure: 'Bildirimler yalnızca güvenli bağlantıda (https) çalışır.',
    none: 'Bu tarayıcı bildirimleri desteklemiyor.'
};

async function drawPush(box) {
    const state = await pushState();
    setHtml($('[data-push]', box), html`<span>Bildirimler<small>${PUSH_TEXT[state]}</small></span>
        <span class="setting-actions">${state === 'on' && html`<button type="button" class="btn" data-push-do="test">Deneme gönder</button><button type="button" class="btn" data-push-do="off">Kapat</button>`}
            ${state === 'off' && html`<button type="button" class="btn btn-primary" data-push-do="on">${icon('bell')}<span>Bildirimleri aç</span></button>`}
            ${state === 'install' && html`<button type="button" class="btn" data-install>Nasıl eklenir?</button>`}</span>`);
}

async function changePush(box, button) {
    const { pushDo } = button.dataset;
    setBusy(null, button, true);
    try {
        if (pushDo === 'test') {
            await api('POST', '/api/push/test');
            toast('Deneme bildirimi gönderildi.');
        } else if (pushDo === 'off') {
            await disablePush();
            toast('Bu cihaz artık bildirim almayacak.');
        } else if (await enablePush()) toast('Bildirimler açıldı.');
        else toast('Bildirim izni verilmedi.', 'info');
    } catch (error) {
        toast(error.status === undefined ? 'Bildirimler açılamadı. Tarayıcınız bildirim servisine ulaşamıyor.' : error.message, 'bad');
    } finally {
        setBusy(null, button, false);
    }
    if (pushDo !== 'test' && box.isConnected) drawPush(box);
}

function mountPersonal(box) {
    const { fullName, email } = store.user;
    const update = () => setHtml(box, html`
        <section class="settings-group"><h2 class="section-title">Hesap</h2>
            <div class="setting"><span class="person">${avatar(fullName || email)}<span><strong>${fullName}</strong><small>${email}</small></span></span>${badge([isChief() ? 'Genel yönetici' : isManager() ? 'Yönetici' : 'Site sakini', 'plain'])}</div>
            <div class="setting"><span>Şifre<small>Değiştirdiğinizde diğer cihazlardaki oturumlarınız kapanır.</small></span><button type="button" class="btn" data-password>${icon('key')}<span>Şifremi değiştir</span></button></div>
        </section>
        <section class="settings-group"><h2 class="section-title">Telefon</h2>
            ${!isInstalled() && html`<div class="setting"><span>Uygulamayı yükle<small>AYS ana ekranınızdan, tarayıcı çubuğu olmadan açılır.</small></span><button type="button" class="btn" data-install>${icon('phone')}<span>Telefona yükle</span></button></div>`}
            <div class="setting" data-push></div>
        </section>
        <section class="settings-group"><h2 class="section-title">Görünüm</h2>
            ${choice('theme', 'Tema', [['light', 'Açık'], ['dark', 'Koyu'], ['system', 'Sistem']])}
            ${choice('density', 'Tablo satırları', [['comfortable', 'Rahat'], ['compact', 'Sık']])}
            ${choice('motion', 'Animasyonlar', [['on', 'Açık'], ['off', 'Kapalı']])}
            <p class="note">Bu tercihler yalnızca bu tarayıcıda geçerlidir.</p></section>
        <p class="note"><a href="/gizlilik.html">Gizlilik ve kişisel veriler</a></p>`);
    box.addEventListener('click', event => {
        const button = event.target.closest('[data-pref]');
        if (button) {
            setPref(button.dataset.pref, button.dataset.value);
            $$(`[data-pref="${button.dataset.pref}"]`, box).forEach(b => b.setAttribute('aria-pressed', b === button));
        }
        if (event.target.closest('[data-password]')) changePassword();
        if (event.target.closest('[data-install]')) installApp();
        const push = event.target.closest('[data-push-do]');
        if (push) changePush(box, push);
    });
    update();
    drawPush(box);
    return { update() {} };
}

export function changePassword() {
    openForm({
        kind: 'modal', title: 'Şifremi değiştir', submitLabel: 'Şifreyi değiştir', text: 'Diğer cihazlardaki oturumlarınız kapanır.',
        fields: html`${field({ name: 'currentPassword', label: 'Mevcut şifre', type: 'password', attrs: html`autocomplete="current-password"` })}
            ${field({ name: 'newPassword', label: 'Yeni şifre', type: 'password', hint: 'En az 8 karakter', attrs: html`minlength="8" maxlength="72" autocomplete="new-password"` })}`,
        async onSubmit(values) {
            await api('POST', '/api/auth/password', { ...values, remember: store.user.remember });
            toast('Şifreniz değişti.');
            renewPush();
        }
    });
}

// ================= Yönetici ayarları =================
const head = (title, enabled) => html`<div class="settings-head"><h2 class="section-title">${title}</h2>${badge(enabled ? ['Açık', 'ok', 'check'] : ['Kapalı', 'plain'])}</div>`;
const actions = (label, enabled) => html`<p class="form-error" role="alert"></p><div class="form-actions">
    <button type="submit" class="btn btn-primary"><span>${label}</span></button>${enabled && html`<button type="button" class="btn btn-quiet-danger" data-remove>Kapat</button>`}</div>`;

function bindSettingsForm(box, { save, remove }) {
    const form = $('form', box);
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const button = $('[type=submit]', form);
        $('.form-error', form).textContent = '';
        if (button.disabled || !validate(form)) return;
        setBusy(null, button, true);
        try {
            await save(valuesOf(form));
            await load(['settings'], { force: true });
        } catch (error) {
            showError(form, error);
        } finally {
            setBusy(null, button, false);
        }
    });
    $('[data-remove]', form)?.addEventListener('click', remove);
}

function drawMail(box, s) {
    setHtml(box, html`<form class="settings-form" novalidate>
        ${head('Şifre yenileme e-postası', s.mailEnabled)}
        <p class="lead">Şifresini unutanlara yenileme bağlantısı bu adresten gider. Gmail için normal şifreniz çalışmaz; 2 Adımlı Doğrulama açıkken ${link('https://myaccount.google.com/apppasswords', 'uygulama şifresi')} oluşturun.</p>
        ${field({ name: 'mailAddress', label: 'Gönderen e-posta adresi', type: 'email', value: s.mailAddress ?? '', attrs: html`maxlength="255" autocomplete="off"` })}
        ${field({ name: 'mailPassword', label: 'Uygulama şifresi', type: 'password', hint: s.mailEnabled ? 'Kayıtlı. Yalnızca değiştirecekseniz yazın.' : '', required: !s.mailEnabled, attrs: html`maxlength="255" autocomplete="new-password"` })}
        <div class="field-row">
            ${field({ name: 'mailHost', label: 'Sunucu', value: s.mailHost || 'smtp.gmail.com', attrs: html`maxlength="255"` })}
            ${field({ name: 'mailPort', label: 'Port', type: 'number', value: s.mailPort || 587, attrs: html`min="1" max="65535"` })}</div>
        ${field({ name: 'baseUrl', label: 'Uygulamanın adresi', type: 'url', value: s.baseUrl || location.origin, hint: 'E-postadaki bağlantı buraya gider. "localhost" yalnızca bu bilgisayarda açılır.', attrs: html`maxlength="255"` })}
        ${actions('Deneme e-postası gönder ve kaydet', s.mailEnabled)}</form>`);
    bindSettingsForm(box, {
        async save(values) {
            await api('PUT', '/api/settings/mail', values);
            toast(`Kaydedildi. Deneme e-postası ${store.user.email} adresine gönderildi.`);
        },
        async remove() {
            if (await ask({
                title: 'E-posta gönderimi kapatılsın mı?', danger: true, submitLabel: 'Kapat',
                text: 'Kayıtlı e-posta bilgileri silinir. Şifresini unutanlara yeni şifreyi yalnızca yönetici belirleyebilir.',
                onConfirm: () => mutate('DELETE', '/api/settings/mail', undefined, ['settings'])
            })) toast('E-posta gönderimi kapatıldı.');
        }
    });
}

// Google'ın açtığı görsel soru pencerenin arkasında kalırdı; bu yüzden form sayfanın içindedir.
function drawRobot(box, s) {
    setHtml(box, html`<form class="settings-form" novalidate>
        ${head('Robot doğrulaması (reCAPTCHA)', s.recaptchaEnabled)}
        <ol class="guide"><li>${link('https://www.google.com/recaptcha/admin', 'Google reCAPTCHA')} sayfasında "v2, Ben robot değilim" türünde anahtar alın.</li>
            <li>Alan adlarına <strong>${location.hostname}</strong> ekleyin.</li><li>İki anahtarı yazın ve çıkan kutuyu işaretleyin.</li></ol>
        ${field({ name: 'recaptchaSiteKey', label: 'Site anahtarı', value: s.recaptchaSiteKey ?? '', attrs: html`maxlength="255" autocomplete="off" spellcheck="false"` })}
        ${field({ name: 'recaptchaSecretKey', label: 'Gizli anahtar', type: 'password', hint: s.recaptchaEnabled ? 'Kayıtlı ve gizli. Değişiklik için yeniden yazın.' : 'Kaydedildikten sonra bir daha gösterilmez.', attrs: html`maxlength="255" autocomplete="new-password"` })}
        <div class="recaptcha"></div>${actions('Doğrula ve kaydet', s.recaptchaEnabled)}</form>`);
    const form = $('form', box);
    const captcha = new Recaptcha($('.recaptcha', form));
    const preview = () => captcha.show(form.elements.recaptchaSiteKey.value.trim());
    form.elements.recaptchaSiteKey.addEventListener('change', () => preview().catch(error => showError(form, error)));
    bindSettingsForm(box, {
        async save(values) {
            await preview();
            if (!captcha.token) throw new Error('Kaydetmeden önce "Ben robot değilim" kutusunu işaretleyin.');
            try {
                await api('PUT', '/api/settings/recaptcha', { ...values, recaptchaToken: captcha.token });
            } catch (error) {
                captcha.reset();
                throw error;
            }
            toast('Robot doğrulaması açıldı.');
        },
        async remove() {
            if (await ask({
                title: 'Robot doğrulaması kapatılsın mı?', danger: true, submitLabel: 'Kapat', text: 'Kayıtlı anahtarlar silinir ve formlarda kutu görünmez.',
                onConfirm: () => mutate('DELETE', '/api/settings/recaptcha', undefined, ['settings'])
            })) toast('Robot doğrulaması kapatıldı.');
        }
    });
}
