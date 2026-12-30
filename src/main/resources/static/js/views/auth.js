import { html, setHtml, $ } from '../core/html.js';
import { api } from '../core/api.js';
import { store } from '../core/store.js';
import { icon, logo } from '../ui/icons.js';
import { scene, street } from '../ui/art.js';
import { checkField, field, selectField, showError, validate, valuesOf } from '../ui/forms.js';
import { setBusy } from '../ui/overlay.js';
import { Recaptcha } from '../ui/recaptcha.js';

const email = () => field({ name: 'email', label: 'E-posta adresi', type: 'email', attrs: html`maxlength="255" autocomplete="username"` });
const newPassword = (name, hint) => field({ name, label: name === 'password' ? 'Şifre' : 'Yeni şifre', type: 'password', hint, attrs: html`minlength="8" maxlength="72" autocomplete="new-password"` });

/** Apartman ve daire seçimi. İlk kayıtta apartman bulunmadığı için sorulmaz. */
export const joinFields = buildings => buildings.length > 0 && html`
    ${selectField({ name: 'buildingId', label: 'Apartman', options: buildings.map(b => [b.id, b.name]), value: buildings.length === 1 ? buildings[0].id : '', placeholder: 'Apartmanınızı seçin' })}
    ${field({ name: 'apartmentNo', label: 'Daire', hint: 'Apartman yöneticisi onayladıktan sonra bilgileri görebilirsiniz.', attrs: html`maxlength="50" autocomplete="off" placeholder="Örn. Daire 12"` })}`;

const FORMS = {
    giris: {
        title: 'Giriş yapın', submit: 'Giriş yap', captcha: true, endpoint: '/api/auth/login',
        fields: () => html`${email()}${field({ name: 'password', label: 'Şifre', type: 'password', attrs: html`autocomplete="current-password"` })}
            <div class="auth-aside">${checkField({ name: 'remember', label: 'Beni hatırla', checked: true })}<a href="#sifremi-unuttum">Şifremi unuttum</a></div>`,
        after: html`Hesabınız yok mu? <a href="#kayit">Hesap oluşturun</a>`
    },
    kayit: {
        title: 'Hesap oluşturun', submit: 'Hesap oluştur', captcha: true, endpoint: '/api/auth/register',
        fields: () => html`${field({ name: 'fullName', label: 'Ad soyad', attrs: html`maxlength="255" autocomplete="name"` })}${email()}${newPassword('password', 'En az 8 karakter')}${joinFields(store.config.buildings || [])}`,
        after: html`Hesabınız var mı? <a href="#giris">Giriş yapın</a>`
    },
    'sifremi-unuttum': {
        title: 'Şifrenizi mi unuttunuz?', submit: 'Bağlantı gönder', captcha: true, endpoint: '/api/auth/forgot-password',
        text: 'Hesabınızın e-posta adresini yazın, size yeni şifre belirleme bağlantısı gönderelim.', fields: email,
        after: html`<a href="#giris">Giriş ekranına dön</a>`
    },
    'sifre-yenile': {
        title: 'Yeni şifre belirleyin', submit: 'Şifreyi kaydet ve giriş yap', endpoint: '/api/auth/reset-password',
        fields: () => newPassword('newPassword', 'En az 8 karakter. Diğer cihazlardaki oturumlarınız kapanır.'),
        after: html`<a href="#sifremi-unuttum">Yeni bağlantı iste</a>`
    }
};

const result = (art, title, text, action) => html`<div class="auth-result">${scene(art)}<h1 tabindex="-1">${title}</h1><p>${text}</p>${action}</div>`;

export function mountAuth(root, { onSession, notice }) {
    setHtml(root, html`
        <div class="auth">
            <aside class="auth-art"><div class="brand">${logo()}<span><strong>AYS</strong><small>Apartman Yönetim Sistemi</small></span></div>${street()}</aside>
            <main class="auth-main"><div class="auth-box"><div class="brand auth-brand">${logo()}<span><strong>AYS</strong><small>Apartman Yönetim Sistemi</small></span></div>
                <div data-notice></div><div data-form></div>
                <p class="auth-links"><a href="/tanitim.html">AYS nedir?</a><a href="/gizlilik.html">Gizlilik</a></p></div></main>
        </div>`);
    if (notice) setHtml($('[data-notice]', root), html`<p class="banner" role="status">${icon('clock')}${notice}</p>`);
    const box = $('[data-form]', root);

    const show = () => {
        const [name, token] = location.hash.slice(1).split('=');
        const id = FORMS[name] ? name : 'giris';
        const form = FORMS[id];
        box.classList.remove('enter');
        void box.offsetWidth;
        box.classList.add('enter');

        if (id === 'sifremi-unuttum' && !store.config.passwordResetEnabled) {
            setHtml(box, result('letter', 'Şifrenizi mi unuttunuz?', 'E-posta gönderimi henüz ayarlanmamış. Yeni şifre için site yöneticinize başvurun.', html`<a class="btn" href="#giris">Giriş ekranına dön</a>`));
            return;
        }
        setHtml(box, html`<form novalidate><h1>${form.title}</h1>${form.text && html`<p class="lead">${form.text}</p>`}
            ${form.fields()}<div class="recaptcha"></div><p class="form-error" role="alert"></p>
            <button type="submit" class="btn btn-primary btn-wide"><span>${form.submit}</span></button><p class="auth-switch">${form.after}</p></form>`);
        const element = $('form', box);
        $('input', element).focus();
        const captcha = form.captcha && store.config.recaptchaSiteKey ? new Recaptcha($('.recaptcha', element)) : null;
        const showCaptcha = () => captcha?.show(store.config.recaptchaSiteKey);
        showCaptcha()?.catch(error => showError(element, error));

        element.addEventListener('submit', async event => {
            event.preventDefault();
            const button = $('[type=submit]', element);
            $('.form-error', element).textContent = '';
            if (button.disabled || !validate(element)) return;
            const values = valuesOf(element);
            if (id === 'giris') values.remember = element.elements.remember.checked;
            setBusy(null, button, true);
            try {
                if (captcha) {
                    await showCaptcha();
                    values.recaptchaToken = captcha.token;
                    if (!values.recaptchaToken) throw new Error('Lütfen "Ben robot değilim" kutusunu işaretleyin.');
                }
                const data = await api('POST', form.endpoint, id === 'sifre-yenile' ? { ...values, token } : values);
                if (id === 'sifremi-unuttum') {
                    setHtml(box, result('letter', 'E-postanıza bakın', `${values.email} kayıtlıysa bağlantıyı gönderdik. Birkaç dakika içinde gelmezse istenmeyen posta klasörüne bakın.`, html`<a class="btn" href="#giris">Giriş ekranına dön</a>`));
                    $('h1', box).focus();
                    return;
                }
                onSession({ ...data, remember: values.remember }, id === 'sifre-yenile' ? 'Yeni şifreniz kaydedildi.' : '');
            } catch (error) {
                if (id === 'sifre-yenile' && error.status === 400 && !error.fields) {
                    setHtml(box, result('offline', 'Bağlantı artık geçerli değil', error.message, html`<a class="btn btn-primary" href="#sifremi-unuttum">Yeni bağlantı iste</a>`));
                    $('h1', box).focus();
                    return;
                }
                showError(element, error);
                captcha?.reset();
            } finally {
                setBusy(null, button, false);
            }
        });
    };
    show();
    return { show };
}
