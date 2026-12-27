const $ = id => document.getElementById(id);

// Oturum anahtarı sunucunun verdiği HttpOnly çerezdedir; burada yalnızca ekranda gösterilecek bilgiler durur.
let currentUser = null;
let authConfig = { recaptchaSiteKey: null, passwordResetEnabled: true };
// En son yüklenen listeler. Henüz yüklenmeyen liste undefined, yüklenemeyen null olur.
let lists = {};
let duesFilter = 'all';

// ================= Biçimlendirme =================
// Kullanıcıların yazdığı metinler innerHTML'e eklenmeden önce buradan geçmelidir; aksi halde
// içlerindeki HTML, sayfayı açan kişinin tarayıcısında çalışır.
function esc(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, c => entities[c]);
}

function formatMoney(num) {
    return Number(num || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺';
}

// "2026-12-31" gibi saatsiz tarihler UTC sayılır ve "03:00" olarak görünürdü; yerel saatle okuyoruz.
function parseDate(text) {
    return new Date(text.length === 10 ? `${text}T00:00` : text);
}

function formatDate(text) {
    if (!text) return '-';
    const date = parseDate(text);
    if (isNaN(date)) return esc(text);
    const options = { day: 'numeric', month: 'short', year: 'numeric' };
    if (text.length > 10) Object.assign(options, { hour: '2-digit', minute: '2-digit' });
    return date.toLocaleDateString('tr-TR', options);
}

function badge(text, style) {
    return `<span class="badge badge-${style}">${esc(text)}</span>`;
}

function today() {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
}

function sumOf(list, field) {
    return list.reduce((sum, item) => sum + (Number(item[field]) || 0), 0);
}

const isAdmin = () => currentUser?.role === 'ADMIN';
const isPending = notification => notification.status === 'Bekliyor';
const isUnpaid = due => due.status !== 'PAID';
const isOverdue = due => isUnpaid(due) && parseDate(due.dueDate) < today();

let toastTimer;
function showToast(message, isError = false) {
    const toast = $('toast');
    toast.textContent = message;
    toast.className = `toast show ${isError ? 'error' : ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), isError ? 6000 : 3500);
}

// ================= Sunucu istekleri =================
const FIELD_NAMES = {
    fullName: 'Ad soyad', email: 'E-posta', password: 'Şifre', newPassword: 'Yeni şifre', currentPassword: 'Mevcut şifre',
    accountName: 'Hesap adı', iban: 'IBAN', balance: 'Açılış bakiyesi', currency: 'Para birimi', apartmentNo: 'Daire',
    amount: 'Tutar', dueDate: 'Son ödeme tarihi', category: 'Kategori', description: 'Açıklama', expenseDate: 'Tarih',
    bankAccountId: 'Hesap', mailAddress: 'E-posta adresi', mailPassword: 'Uygulama şifresi', mailHost: 'Sunucu',
    mailPort: 'Port', baseUrl: 'Uygulamanın adresi', recaptchaSiteKey: 'Site anahtarı', recaptchaSecretKey: 'Gizli anahtar'
};

async function api(method, endpoint, body) {
    let response;
    try {
        response = await fetch(endpoint, {
            method,
            headers: body ? { 'Content-Type': 'application/json' } : {},
            body: body && JSON.stringify(body)
        });
    } catch (_) {
        throw new Error('Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.');
    }

    let data = {};
    try {
        data = JSON.parse(await response.text() || '{}');
    } catch (_) {
        // JSON olmayan yanıt; hata durumunda aşağıdaki genel mesaj gösterilir.
    }
    if (response.ok) return data;

    if (response.status === 401 && currentUser) {
        endSession('Oturumunuz sona erdi. Lütfen tekrar giriş yapın.');
    }
    if (data.fields) {
        throw new Error(Object.entries(data.fields)
            .map(([field, message]) => `${FIELD_NAMES[field] || field}: ${message}`).join('. '));
    }
    throw new Error(data.message || 'İşlem gerçekleştirilemedi. Lütfen tekrar deneyin.');
}

// ================= Oturum =================
function startSession({ token, ...user }) {
    currentUser = user;
    localStorage.setItem('ays_user', JSON.stringify(user));
    history.replaceState(null, '', location.pathname);
    render();
}

// Sayfa yeniden yüklenir; böylece önceki kullanıcının verileri ekranda kalmaz.
function endSession(message) {
    currentUser = null;
    localStorage.removeItem('ays_user');
    sessionStorage.setItem('ays_message', message);
    history.replaceState(null, '', location.pathname);
    location.reload();
}

async function logout() {
    try {
        await api('POST', '/api/auth/logout');
        endSession('Çıkış yapıldı.');
    } catch (err) {
        // Çerezi yalnızca sunucu silebilir; istek ulaşmadıysa oturum hâlâ açıktır.
        if (currentUser) showToast('Çıkış yapılamadı. ' + err.message, true);
    }
}

// ================= reCAPTCHA =================
let recaptchaReady = null;

function loadRecaptcha() {
    recaptchaReady ??= new Promise((resolve, reject) => {
        window.onRecaptchaLoad = resolve;
        const script = document.createElement('script');
        script.src = 'https://www.google.com/recaptcha/api.js?onload=onRecaptchaLoad&render=explicit&hl=tr';
        script.onerror = () => {
            recaptchaReady = null;
            reject(new Error());
        };
        document.head.append(script);
    });
    return recaptchaReady;
}

async function showRecaptcha(form) {
    const box = form.querySelector('.recaptcha');
    if (!box || !authConfig.recaptchaSiteKey || form.recaptchaId !== undefined) return;
    try {
        await loadRecaptcha();
        form.recaptchaId ??= grecaptcha.render(box, { sitekey: authConfig.recaptchaSiteKey });
    } catch (_) {
        setFormError(form, 'Robot doğrulaması yüklenemedi. İnternet bağlantınızı ve reklam engelleyicinizi kontrol edip sayfayı yenileyin.');
    }
}

// ================= Giriş ekranı =================
function setFormError(form, message) {
    form.querySelector('.form-error').textContent = message;
}

function authRoute() {
    const [view, token] = location.hash.slice(1).split('=');
    const form = document.querySelector(`.auth-view[data-view="${CSS.escape(view)}"]`);
    return { form: form || $('loginForm'), token };
}

function renderAuth() {
    const { form } = authRoute();
    document.querySelectorAll('.auth-view').forEach(view => view.classList.toggle('hidden', view !== form));
    setFormError(form, '');
    if (form === $('forgotForm')) {
        $('forgotFields').classList.toggle('hidden', !authConfig.passwordResetEnabled);
        $('forgotText').textContent = authConfig.passwordResetEnabled
            ? 'Hesabınızın e-posta adresini yazın, size yeni şifre belirleme bağlantısı gönderelim.'
            : 'E-posta gönderimi henüz ayarlanmamış. Yeni şifre için site yöneticinize başvurun.';
    }
    form.querySelector('input').focus();
    if (form !== $('forgotForm') || authConfig.passwordResetEnabled) showRecaptcha(form);
}

// Gönderim sırasında düğmeyi kilitler, hatayı formun içinde gösterir.
function handleAuthForm(form, submit) {
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const button = form.querySelector('[type=submit]');
        const data = Object.fromEntries(new FormData(form));
        delete data['g-recaptcha-response'];
        setFormError(form, '');
        if (form.querySelector('.recaptcha') && authConfig.recaptchaSiteKey) {
            data.recaptchaToken = form.recaptchaId === undefined ? '' : grecaptcha.getResponse(form.recaptchaId);
            if (!data.recaptchaToken) {
                setFormError(form, 'Lütfen "Ben robot değilim" kutusunu işaretleyin.');
                return;
            }
        }
        button.disabled = true;
        try {
            await submit(data);
        } catch (err) {
            setFormError(form, err.message);
        } finally {
            button.disabled = false;
            // Google her doğrulamayı bir kez kabul eder
            if (form.recaptchaId !== undefined) grecaptcha.reset(form.recaptchaId);
        }
    });
}

function addPasswordToggles(container) {
    container.querySelectorAll('input[type=password]').forEach(input => {
        const box = document.createElement('div');
        box.className = 'password-box';
        input.replaceWith(box);
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Göster';
        button.setAttribute('aria-label', 'Şifreyi göster');
        button.addEventListener('click', () => {
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            button.textContent = show ? 'Gizle' : 'Göster';
            button.setAttribute('aria-label', show ? 'Şifreyi gizle' : 'Şifreyi göster');
        });
        box.append(input, button);
    });
}

// ================= Bölümler =================
// Menü, başlık, tablo ve düğmelerin tamamı buradan üretilir. Sütun: [başlık, hücre içeriği, sınıf]
const VIEWS = {
    bildirimler: {
        list: 'notifications', icon: 'bell',
        nav: () => isAdmin() ? 'Bildirimler' : 'Ödemelerim',
        title: () => isAdmin() ? 'Ödeme bildirimleri' : 'Ödeme bildirimlerim',
        text: () => isAdmin()
            ? 'Sakinlerin bildirdiği ödemeleri onaylayın; tutar seçtiğiniz hesaba işlenir.'
            : 'Yaptığınız ödemeyi yönetime bildirin, onay durumunu buradan izleyin.',
        action: () => isAdmin() ? null : ['Ödeme bildir', createNotification],
        empty: () => isAdmin()
            ? ['Henüz bildirim yok', 'Sakinler ödeme bildirdiğinde burada görünür.']
            : ['Henüz ödeme bildirmediniz', 'Aidatınızı yatırdıktan sonra "Ödeme bildir" düğmesini kullanın.'],
        columns: () => [
            isAdmin()
                ? ['Gönderen', n => n.user ? `<strong>${esc(n.user.fullName)}</strong><small>${esc(n.user.email)}</small>` : 'Bilinmeyen kullanıcı']
                : ['Açıklama', n => `<strong>${esc(n.description || '-')}</strong>`],
            ...(isAdmin() ? [['Açıklama', n => esc(n.description || '-')]] : []),
            ['Tarih', n => formatDate(n.notificationDate)],
            ['Tutar', n => formatMoney(n.amount), 'amount'],
            ['Durum', n => badge(n.status || 'Bekliyor', { 'Onaylandı': 'ok', 'Reddedildi': 'bad' }[n.status] || 'wait')]
        ],
        actions: n => isPending(n)
            ? [['Onayla', 'approveNotification', 'btn-primary'], ['Reddet', 'rejectNotification', 'btn-quiet-danger']] : []
    },
    aidatlar: {
        list: 'dues', icon: 'calendar',
        nav: () => 'Aidatlar',
        title: () => 'Aidatlar',
        text: () => isAdmin() ? 'Dairelerin aidatlarını ekleyin, gelen ödemeleri kaydedin.' : 'Dairelere belirlenen aidatlar ve ödeme durumları.',
        action: () => ['Aidat ekle', createDues],
        empty: () => duesFilter === 'all'
            ? ['Henüz aidat yok', isAdmin() ? 'İlk aidatı "Aidat ekle" düğmesiyle oluşturun.' : 'Yönetim aidat eklediğinde burada görünür.']
            : ['Bu durumda aidat yok', 'Diğer kayıtlar için "Tümü" seçeneğine geçin.'],
        filter: list => list.filter({ all: () => true, unpaid: isUnpaid, overdue: isOverdue, paid: d => !isUnpaid(d) }[duesFilter]),
        columns: () => [
            ['Daire', d => `<strong>${esc(d.apartmentNo)}</strong>`],
            ['Son ödeme', d => formatDate(d.dueDate), 'nowrap'],
            ['Tutar', d => formatMoney(d.amount), 'amount'],
            ['Durum', d => !isUnpaid(d) ? badge('Ödendi', 'ok') : isOverdue(d) ? badge('Gecikti', 'bad') : badge('Bekliyor', 'wait')]
        ],
        actions: d => [...(isUnpaid(d) ? [['Ödeme al', 'payDues', 'btn-primary']] : []), ['Sil', 'deleteDues', 'btn-quiet-danger']]
    },
    giderler: {
        list: 'expenses', icon: 'receipt',
        nav: () => 'Giderler',
        title: () => 'Giderler',
        text: () => isAdmin() ? 'Harcamaları kaydedin; tutar seçtiğiniz hesaptan düşer.' : 'Apartman için yapılan harcamalar.',
        action: () => ['Gider ekle', createExpense],
        empty: () => ['Henüz gider yok', isAdmin() ? 'İlk harcamayı "Gider ekle" düğmesiyle kaydedin.' : 'Yönetim gider eklediğinde burada görünür.'],
        columns: () => [
            ['Gider', e => `<strong>${esc(e.category)}</strong><small>${esc(e.description)}</small>`],
            ['Tarih', e => formatDate(e.expenseDate), 'nowrap'],
            ['Tutar', e => formatMoney(e.amount), 'amount']
        ],
        actions: () => [['Sil', 'deleteExpense', 'btn-quiet-danger']]
    },
    hesaplar: {
        list: 'accounts', icon: 'wallet', adminOnly: true,
        nav: () => 'Hesaplar',
        title: () => 'Kasa ve banka hesapları',
        text: () => 'Apartmanın parasının durduğu hesaplar. Bakiye; aidat, bildirim ve giderlerle kendiliğinden değişir.',
        action: () => ['Hesap ekle', createAccount],
        empty: () => ['Henüz hesap yok', 'Ödeme alabilmek için önce bir kasa veya banka hesabı ekleyin.'],
        columns: () => [
            ['Hesap', a => `<strong>${esc(a.accountName)}</strong>`],
            ['IBAN', a => esc(a.iban)],
            ['Bakiye', a => formatMoney(a.balance), 'amount']
        ],
        actions: () => [['Düzenle', 'editAccount', ''], ['Sil', 'deleteAccount', 'btn-quiet-danger']]
    },
    kullanicilar: {
        list: 'users', icon: 'users', adminOnly: true,
        nav: () => 'Kişiler',
        title: () => 'Kişiler',
        text: () => 'Yönetici yetkisi verin veya şifresini unutan birine yeni şifre belirleyin.',
        action: () => null,
        empty: () => ['Kayıtlı kişi yok', ''],
        columns: () => [
            ['Kişi', u => `<strong>${esc(u.fullName)}</strong>${u.id === currentUser.userId ? ' (siz)' : ''}<small>${esc(u.email)}</small>`],
            ['Rol', u => u.role === 'ADMIN' ? badge('Yönetici', 'ok') : badge('Site sakini', 'plain')]
        ],
        actions: u => u.id === currentUser.userId ? [] : [
            [u.role === 'ADMIN' ? 'Yöneticiliği kaldır' : 'Yönetici yap', 'changeRole', ''],
            ['Şifre belirle', 'resetPassword', '']]
    },
    ayarlar: {
        list: 'settings', icon: 'settings', adminOnly: true,
        nav: () => 'Ayarlar',
        title: () => 'Ayarlar',
        text: () => 'Şifre yenileme e-postası ve robot doğrulaması. Girdikleriniz önce denenir, çalışırsa kaydedilir.',
        action: () => null,
        html: settingsHtml
    }
};

const ENDPOINTS = {
    notifications: '/api/notifications', dues: '/api/dues', expenses: '/api/expenses',
    accounts: '/api/bank-accounts', users: '/api/users', settings: '/api/settings'
};

const visibleViews = () => Object.entries(VIEWS).filter(([, view]) => isAdmin() || !view.adminOnly);

function currentView() {
    const id = location.hash.slice(1);
    return visibleViews().find(([viewId]) => viewId === id) || visibleViews()[0];
}

// ================= Ekranı çizme =================
function render() {
    $('authScreen').classList.toggle('hidden', !!currentUser);
    $('appShell').classList.toggle('hidden', !currentUser);
    if (!currentUser) {
        renderAuth();
        return;
    }
    const name = currentUser.fullName || currentUser.email;
    $('userName').textContent = name;
    $('userAvatar').textContent = name.charAt(0).toLocaleUpperCase('tr-TR');
    $('userInfo').textContent = `${isAdmin() ? 'Yönetici' : 'Site sakini'} · ${currentUser.email}`;
    $('swaggerLink').classList.toggle('hidden', !isAdmin());
    $('settingsLink').classList.toggle('hidden', !isAdmin());
    renderView();
    loadData();
}

async function loadData() {
    const names = visibleViews().map(([, view]) => view.list);
    const failures = [];
    await Promise.all(names.map(async name => {
        try {
            lists[name] = await api('GET', ENDPOINTS[name]);
        } catch (err) {
            // Bir liste yüklenemezse diğerleri yine gösterilir
            lists[name] = null;
            failures.push(err.message);
        }
    }));
    if (!currentUser) return;
    if (failures.length) showToast('Bazı bilgiler yüklenemedi. ' + failures[0], true);
    renderView();
}

function renderView() {
    const [id, view] = currentView();
    renderNav(id);
    renderMetrics();

    $('viewTitle').textContent = view.title();
    $('viewText').textContent = view.text();
    const action = isAdmin() || id === 'bildirimler' ? view.action() : null;
    $('viewAction').classList.toggle('hidden', !action);
    $('viewAction').onclick = action?.[1];
    $('viewActionLabel').textContent = action?.[0] || '';

    const list = lists[view.list];
    renderDuesFilters(id === 'aidatlar' && list?.length ? list : null);
    $('viewList').innerHTML = list && view.html ? view.html(list) : list ? listHtml(view, view.filter ? view.filter(list) : list)
        : list === null ? emptyHtml('Bu liste yüklenemedi', 'Sayfayı yenileyip tekrar deneyin.')
        : emptyHtml('Yükleniyor…', '');
    if (list && view.html) addPasswordToggles($('viewList'));
}

function renderNav(activeId) {
    const pending = (lists.notifications || []).filter(isPending).length;
    $('nav').innerHTML = visibleViews().map(([id, view]) => `
        <a href="#${id}" ${id === activeId ? 'aria-current="page"' : ''}>
            <svg class="icon" aria-hidden="true"><use href="#i-${view.icon}"/></svg>
            <span>${view.nav()}</span>
            ${isAdmin() && id === 'bildirimler' && pending ? `<span class="count" title="Onay bekleyen">${pending}</span>` : ''}
        </a>
    `).join('');
}

// Yüklenemeyen listede sıfır yerine "-" gösterilir; aksi halde kasa boş sanılabilir.
function renderMetrics() {
    const metric = (label, list, valueOf) =>
        `<div class="metric"><span>${label}</span><strong>${list ? valueOf(list) : '-'}</strong></div>`;
    $('metrics').innerHTML = [
        isAdmin() ? metric('Kasa ve banka', lists.accounts, list => formatMoney(sumOf(list, 'balance'))) : '',
        metric('Bekleyen bildirim', lists.notifications, list => list.filter(isPending).length),
        metric(isAdmin() ? 'Ödenmemiş aidat' : 'Apartmanın ödenmemiş aidatı', lists.dues, list => formatMoney(sumOf(list.filter(isUnpaid), 'amount'))),
        metric('Toplam gider', lists.expenses, list => formatMoney(sumOf(list, 'amount')))
    ].join('');
}

function renderDuesFilters(dues) {
    const option = (value, label, matches) => `
        <button type="button" data-filter="${value}" aria-pressed="${duesFilter === value}">${label} (${dues.filter(matches).length})</button>`;
    $('viewFilters').innerHTML = !dues ? '' : [
        option('all', 'Tümü', () => true),
        option('unpaid', 'Ödenmemiş', isUnpaid),
        option('overdue', 'Geciken', isOverdue),
        option('paid', 'Ödenen', d => !isUnpaid(d))
    ].join('');
}

function emptyHtml(title, text) {
    return `<div class="empty"><strong>${title}</strong>${text}</div>`;
}

function listHtml(view, list) {
    if (!list.length) return emptyHtml(...view.empty());
    const columns = view.columns();
    const actionsOf = item => view.actions(item).map(([label, action, style]) =>
        `<button type="button" class="btn btn-small ${style}" data-action="${action}" data-id="${item.id}">${label}</button>`).join('');
    return `
        <table>
            <thead><tr>
                ${columns.map(([label, , style]) => `<th class="${style || ''}">${label}</th>`).join('')}
                ${isAdmin() ? '<th aria-label="İşlemler"></th>' : ''}
            </tr></thead>
            <tbody>${list.map(item => `<tr>
                ${columns.map(([label, cell, style]) => `<td class="${style || ''}" data-label="${label}"><div>${cell(item)}</div></td>`).join('')}
                ${isAdmin() ? `<td class="actions"><div>${actionsOf(item)}</div></td>` : ''}
            </tr>`).join('')}</tbody>
        </table>`;
}

// ================= Form penceresi =================
// onSubmit hata fırlatırsa mesaj pencerenin içinde gösterilir ve pencere açık kalır.
let onDialogSubmit = null;

function openDialog({ title, text = '', fields = '', submitLabel, danger = false, onSubmit }) {
    $('dialogTitle').textContent = title;
    $('dialogText').textContent = text;
    $('dialogFields').innerHTML = fields;
    addPasswordToggles($('dialogFields'));
    $('dialogSubmit').textContent = submitLabel;
    $('dialogSubmit').className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
    $('dialogError').textContent = '';
    onDialogSubmit = onSubmit;
    $('formDialog').showModal();
    // Silme sorularında Enter'a yanlışlıkla basmak kaydı silmemeli
    if (danger) $('dialogCancel').focus();
    else $('dialogFields').querySelector('input, select, textarea')?.focus();
}

// Penceredeki formu gönderir, sonucu bildirir ve listeleri yeniler.
function saver(method, endpoint, successMessage, bodyOf = form => Object.fromEntries(form)) {
    return async form => {
        await api(method, endpoint, bodyOf(form));
        showToast(successMessage);
        loadData();
    };
}

function field(name, label, attributes = '', hint = '', required = true) {
    return `
        <div class="field">
            <label for="d-${name}">${label}</label>
            <input id="d-${name}" name="${name}" ${attributes} ${required ? 'required' : ''}>
            ${hint && `<p class="hint">${hint}</p>`}
        </div>`;
}

const moneyField = (name, label, attributes = 'min="0.01"') =>
    field(name, label, `type="number" inputmode="decimal" step="0.01" ${attributes}`);

function accountField(label) {
    return `
        <div class="field">
            <label for="d-account">${label}</label>
            <select id="d-account" name="bankAccountId" required>
                ${lists.accounts.map(a => `<option value="${a.id}">${esc(a.accountName)} (${formatMoney(a.balance)})</option>`).join('')}
            </select>
        </div>`;
}

// Hesap gerektiren işlemlerde, hesap yoksa doğrudan hesap ekleme penceresini açar.
function hasAccount() {
    if (lists.accounts?.length) return true;
    if (lists.accounts) createAccount('Bu işlem için önce paranın duracağı bir kasa veya banka hesabı gerekiyor.');
    else showToast('Hesaplar yüklenemedi. Sayfayı yenileyip tekrar deneyin.', true);
    return false;
}

const findIn = (name, id) => lists[name].find(item => item.id === id);

function localDateText() {
    const now = new Date();
    return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// ================= Ayarlar =================
// Google'ın açtığı görsel soru, modal pencerenin arkasında kalırdı; bu yüzden formlar sayfanın içindedir.
function settingsHtml(settings) {
    const head = (title, enabled) => `
        <div class="settings-head"><h2>${title}</h2>${enabled ? badge('Açık', 'ok') : badge('Kapalı', 'plain')}</div>`;
    const actions = (label, enabled, removeAction) => `
        <p class="form-error" role="alert"></p>
        <div class="settings-actions">
            <button type="submit" class="btn btn-primary">${label}</button>
            ${enabled ? `<button type="button" class="btn btn-quiet-danger" data-action="${removeAction}">Kapat</button>` : ''}
        </div>`;
    const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
    return `
        <form class="settings" data-settings="mail">
            ${head('Şifre yenileme e-postası', settings.mailEnabled)}
            <p class="hint">Gmail için normal şifreniz çalışmaz. 2 Adımlı Doğrulama açıkken
                ${link('https://myaccount.google.com/apppasswords', 'uygulama şifresi')} oluşturup onu yazın.</p>
            ${field('mailAddress', 'Gönderen e-posta adresi', `type="email" maxlength="255" autocomplete="off" value="${esc(settings.mailAddress)}"`)}
            ${field('mailPassword', 'Uygulama şifresi', 'type="password" maxlength="255" autocomplete="new-password"',
                settings.mailEnabled ? 'Kayıtlı. Yalnızca değiştirecekseniz yazın.' : '', !settings.mailEnabled)}
            <div class="field-row">
                ${field('mailHost', 'Sunucu', `maxlength="255" value="${esc(settings.mailHost || 'smtp.gmail.com')}"`)}
                ${field('mailPort', 'Port', `type="number" min="1" max="65535" value="${esc(settings.mailPort || 587)}"`)}
            </div>
            ${field('baseUrl', 'Uygulamanın adresi', `type="url" maxlength="255" value="${esc(settings.baseUrl || location.origin)}"`,
                'E-postadaki bağlantı buraya gider. "localhost" yalnızca bu bilgisayarda açılır.')}
            ${actions('Deneme e-postası gönder ve kaydet', settings.mailEnabled, 'removeMail')}
        </form>
        <form class="settings" data-settings="recaptcha">
            ${head('Robot doğrulaması (reCAPTCHA)', settings.recaptchaEnabled)}
            <ol>
                <li>${link('https://www.google.com/recaptcha/admin', 'Google reCAPTCHA')} sayfasında "v2, Ben robot değilim" türünde anahtar alın.</li>
                <li>Alan adlarına <strong>${esc(location.hostname)}</strong> ekleyin.</li>
                <li>İki anahtarı yazın ve çıkan kutuyu işaretleyin.</li>
            </ol>
            ${field('recaptchaSiteKey', 'Site anahtarı', `maxlength="255" autocomplete="off" value="${esc(settings.recaptchaSiteKey)}"`)}
            ${field('recaptchaSecretKey', 'Gizli anahtar', 'type="password" maxlength="255" autocomplete="new-password"',
                settings.recaptchaEnabled ? 'Kayıtlı ve gizli. Değişiklik için yeniden yazın.' : 'Kaydedildikten sonra bir daha gösterilmez.')}
            <div class="recaptcha"></div>
            ${actions('Doğrula ve kaydet', settings.recaptchaEnabled, 'removeRecaptcha')}
        </form>`;
}

// Kutu bir anahtarla bir kez çizilebilir; anahtar değişince yeni bir kutu gerekir.
async function previewRecaptcha(form) {
    const siteKey = form.elements.recaptchaSiteKey.value.trim();
    if (siteKey === form.previewKey) return;
    form.previewKey = siteKey;
    form.recaptchaId = undefined;
    const box = form.querySelector('.recaptcha');
    box.replaceChildren();
    setFormError(form, '');
    if (!siteKey) return;
    try {
        await loadRecaptcha();
        if (form.previewKey !== siteKey) return;
        const target = document.createElement('div');
        box.append(target);
        form.recaptchaId = grecaptcha.render(target, { sitekey: siteKey });
    } catch (_) {
        form.previewKey = null;
        setFormError(form, 'Kutu gösterilemedi. Site anahtarını, internet bağlantınızı ve reklam engelleyicinizi kontrol edin.');
    }
}

async function saveSettings(form) {
    const kind = form.dataset.settings;
    const data = Object.fromEntries(new FormData(form));
    delete data['g-recaptcha-response'];
    setFormError(form, '');
    if (kind === 'recaptcha') {
        await previewRecaptcha(form);
        data.recaptchaToken = form.recaptchaId === undefined ? '' : grecaptcha.getResponse(form.recaptchaId);
        if (!data.recaptchaToken) {
            if (form.recaptchaId !== undefined) setFormError(form, 'Kaydetmeden önce "Ben robot değilim" kutusunu işaretleyin.');
            return;
        }
    }
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    try {
        lists.settings = await api('PUT', `/api/settings/${kind}`, data);
        showToast(kind === 'mail' ? `Kaydedildi. Deneme e-postası ${currentUser.email} adresine gönderildi.` : 'Robot doğrulaması açıldı.');
        renderView();
    } catch (err) {
        setFormError(form, err.message);
        if (form.recaptchaId !== undefined) grecaptcha.reset(form.recaptchaId);
    } finally {
        button.disabled = false;
    }
}

// ================= Kayıt ekleme =================
function createNotification() {
    openDialog({
        title: 'Ödeme bildir',
        text: 'Ödemeyi yaptıktan sonra doldurun. Yönetim onayladığında durumu değişir.',
        fields: moneyField('amount', 'Ödediğiniz tutar (₺)') + `
            <div class="field">
                <label for="d-description">Açıklama</label>
                <textarea id="d-description" name="description" rows="3" maxlength="255" aria-describedby="d-description-hint" required></textarea>
                <p class="hint" id="d-description-hint">Daire numaranızı ve hangi ayın ödemesi olduğunu yazın.</p>
            </div>`,
        submitLabel: 'Bildirimi gönder',
        onSubmit: saver('POST', '/api/notifications', 'Ödeme bildiriminiz yönetime iletildi.')
    });
}

function createAccount(reason) {
    openDialog({
        title: 'Hesap ekle',
        text: typeof reason === 'string' ? reason : '',
        fields: field('accountName', 'Hesap adı', 'maxlength="255" placeholder="Örn. Nakit kasa"')
            + field('iban', 'IBAN', 'maxlength="255"', 'Nakit kasa için ayırt edici bir ad yazabilirsiniz.')
            + `<div class="field-row">
                ${moneyField('balance', 'Açılış bakiyesi', 'min="0" value="0"')}
                ${field('currency', 'Para birimi', 'maxlength="3" value="TRY"')}
            </div>`,
        submitLabel: 'Hesabı ekle',
        onSubmit: saver('POST', '/api/bank-accounts', 'Hesap eklendi.')
    });
}

function createDues() {
    openDialog({
        title: 'Aidat ekle',
        fields: field('apartmentNo', 'Daire', 'maxlength="255" placeholder="Örn. Daire 12"')
            + `<div class="field-row">
                ${moneyField('amount', 'Tutar (₺)')}
                ${field('dueDate', 'Son ödeme tarihi', 'type="date"')}
            </div>`,
        submitLabel: 'Aidatı ekle',
        onSubmit: saver('POST', '/api/dues', 'Aidat eklendi.')
    });
}

function createExpense() {
    if (!hasAccount()) return;
    openDialog({
        title: 'Gider ekle',
        fields: accountField('Ödemenin çıktığı hesap')
            + field('category', 'Kategori', 'maxlength="255" placeholder="Örn. Temizlik"')
            + field('description', 'Açıklama', 'maxlength="255"')
            + `<div class="field-row">
                ${moneyField('amount', 'Tutar (₺)')}
                ${field('expenseDate', 'Tarih', `type="date" value="${localDateText()}"`)}
            </div>`,
        submitLabel: 'Gideri ekle',
        onSubmit: saver('POST', '/api/expenses', 'Gider kaydedildi, tutar hesaptan düşüldü.')
    });
}

// ================= Satır işlemleri =================
const ACTIONS = {
    removeMail() {
        openDialog({
            title: 'E-posta gönderimi kapatılsın mı?',
            text: 'Kayıtlı e-posta bilgileri silinir. Şifresini unutanlara yeni şifreyi yalnızca yönetici belirleyebilir.',
            submitLabel: 'Kapat',
            danger: true,
            onSubmit: saver('DELETE', '/api/settings/mail', 'E-posta gönderimi kapatıldı.', () => undefined)
        });
    },

    removeRecaptcha() {
        openDialog({
            title: 'Robot doğrulaması kapatılsın mı?',
            text: 'Kayıtlı anahtarlar silinir ve formlarda kutu görünmez.',
            submitLabel: 'Kapat',
            danger: true,
            onSubmit: saver('DELETE', '/api/settings/recaptcha', 'Robot doğrulaması kapatıldı.', () => undefined)
        });
    },

    payDues(id) {
        if (!hasAccount()) return;
        const due = findIn('dues', id);
        openDialog({
            title: 'Aidat ödemesi al',
            text: `${due.apartmentNo}, ${formatMoney(due.amount)}`,
            fields: accountField('Paranın girdiği hesap'),
            submitLabel: 'Ödemeyi kaydet',
            onSubmit: saver('POST', `/api/dues/${id}/pay`, 'Aidat ödendi olarak kaydedildi.')
        });
    },

    approveNotification(id) {
        if (!hasAccount()) return;
        const notification = findIn('notifications', id);
        const unpaid = (lists.dues || []).filter(isUnpaid);
        openDialog({
            title: 'Bildirimi onayla',
            text: `${formatMoney(notification.amount)} · ${notification.description || ''}`,
            fields: `
                ${accountField('Paranın girdiği hesap')}
                <div class="field" role="group" aria-labelledby="d-dues-label">
                    <span class="field-label" id="d-dues-label">Bu ödemeyle kapanan aidatlar</span>
                    <div class="check-list">${unpaid.map(d => `
                        <label>
                            <input type="checkbox" name="duesIds" value="${d.id}">
                            <span>${esc(d.apartmentNo)}, ${formatDate(d.dueDate)}</span>
                            <span>${formatMoney(d.amount)}</span>
                        </label>`).join('')}</div>
                    <p class="hint">${unpaid.length
                        ? 'Seçtiklerinizin toplamı bildirilen tutara eşit olmalı. Hiçbirini seçmezseniz tutar genel gelir olarak işlenir ve bu geri alınamaz.'
                        : 'Ödenmemiş aidat yok; tutar genel gelir olarak işlenir ve bu geri alınamaz.'}</p>
                </div>`,
            submitLabel: 'Onayla',
            onSubmit: saver('POST', `/api/notifications/${id}/approve`, 'Bildirim onaylandı, tutar hesaba işlendi.',
                form => ({ bankAccountId: form.get('bankAccountId'), duesIds: form.getAll('duesIds') }))
        });
    },

    rejectNotification(id) {
        const notification = findIn('notifications', id);
        openDialog({
            title: 'Bildirim reddedilsin mi?',
            text: `${notification.user?.fullName || 'Kullanıcı'}, ${formatMoney(notification.amount)}`,
            submitLabel: 'Reddet',
            danger: true,
            onSubmit: saver('POST', `/api/notifications/${id}/reject`, 'Bildirim reddedildi.', () => undefined)
        });
    },

    deleteDues(id) {
        const due = findIn('dues', id);
        openDialog({
            title: 'Aidat silinsin mi?',
            text: isUnpaid(due)
                ? `${due.apartmentNo}, ${formatMoney(due.amount)}`
                : `${due.apartmentNo} bu aidatı ödemiş. Silerseniz ${formatMoney(due.amount)} hesaptan geri düşülür.`,
            submitLabel: 'Aidatı sil',
            danger: true,
            onSubmit: saver('DELETE', `/api/dues/${id}`, 'Aidat silindi.', () => undefined)
        });
    },

    deleteExpense(id) {
        const expense = findIn('expenses', id);
        openDialog({
            title: 'Gider silinsin mi?',
            text: `"${expense.description}" silinir, ${formatMoney(expense.amount)} hesaba geri eklenir.`,
            submitLabel: 'Gideri sil',
            danger: true,
            onSubmit: saver('DELETE', `/api/expenses/${id}`, 'Gider silindi, tutar hesaba geri eklendi.', () => undefined)
        });
    },

    editAccount(id) {
        const account = findIn('accounts', id);
        openDialog({
            title: 'Hesabı düzenle',
            fields: field('accountName', 'Hesap adı', `maxlength="255" value="${esc(account.accountName)}"`)
                + field('iban', 'IBAN', `maxlength="255" value="${esc(account.iban)}"`),
            submitLabel: 'Kaydet',
            onSubmit: saver('PUT', `/api/bank-accounts/${id}`, 'Hesap güncellendi.')
        });
    },

    deleteAccount(id) {
        openDialog({
            title: 'Hesap silinsin mi?',
            text: findIn('accounts', id).accountName,
            submitLabel: 'Hesabı sil',
            danger: true,
            onSubmit: saver('DELETE', `/api/bank-accounts/${id}`, 'Hesap silindi.', () => undefined)
        });
    },

    changeRole(id) {
        const user = findIn('users', id);
        const promote = user.role !== 'ADMIN';
        openDialog({
            title: promote ? 'Yönetici yapılsın mı?' : 'Yöneticiliği kaldırılsın mı?',
            text: promote
                ? `${user.fullName} kasa, aidat, gider ve kişi işlemlerinin tamamını yapabilir.`
                : `${user.fullName} yalnızca aidat ve giderleri görebilir, ödeme bildirebilir.`,
            submitLabel: promote ? 'Yönetici yap' : 'Yöneticiliği kaldır',
            danger: !promote,
            onSubmit: saver('POST', `/api/users/${id}/role`, 'Rol değişti. Kişi tekrar giriş yaptığında geçerli olur.',
                () => ({ role: promote ? 'ADMIN' : 'USER' }))
        });
    },

    resetPassword(id) {
        const user = findIn('users', id);
        openDialog({
            title: 'Yeni şifre belirle',
            text: `${user.fullName} (${user.email}) bu şifreyle giriş yapacak. Açık oturumları kapanır.`,
            // Yönetici şifreyi kişiye ileteceği için yazdığını görebilmeli
            fields: field('newPassword', 'Yeni şifre', 'minlength="8" maxlength="72" autocomplete="off"', 'En az 8 karakter'),
            submitLabel: 'Şifreyi kaydet',
            onSubmit: saver('POST', `/api/users/${id}/password`, 'Kişinin şifresi değişti.')
        });
    }
};

function changeOwnPassword() {
    openDialog({
        title: 'Şifremi değiştir',
        text: 'Diğer cihazlardaki oturumlarınız kapanır.',
        fields: field('currentPassword', 'Mevcut şifre', 'type="password" autocomplete="current-password"')
            + field('newPassword', 'Yeni şifre', 'type="password" minlength="8" maxlength="72" autocomplete="new-password"', 'En az 8 karakter'),
        submitLabel: 'Şifreyi değiştir',
        onSubmit: async form => {
            await api('POST', '/api/auth/password', Object.fromEntries(form));
            showToast('Şifreniz değişti.');
        }
    });
}

// ================= Olaylar =================
document.addEventListener('DOMContentLoaded', async () => {
    addPasswordToggles($('authScreen'));

    handleAuthForm($('loginForm'), async data => startSession(await api('POST', '/api/auth/login', data)));
    handleAuthForm($('registerForm'), async data => startSession(await api('POST', '/api/auth/register', data)));
    handleAuthForm($('forgotForm'), async data => {
        await api('POST', '/api/auth/forgot-password', data);
        $('forgotFields').classList.add('hidden');
        $('forgotText').textContent = `${data.email} kayıtlıysa bağlantıyı gönderdik. Birkaç dakika içinde gelmezse istenmeyen posta klasörüne bakın.`;
    });
    handleAuthForm($('resetForm'), async data => {
        startSession(await api('POST', '/api/auth/reset-password', { ...data, token: authRoute().token }));
        showToast('Yeni şifreniz kaydedildi.');
    });

    $('viewList').addEventListener('click', event => {
        const button = event.target.closest('[data-action]');
        if (button) ACTIONS[button.dataset.action](Number(button.dataset.id));
    });
    $('viewList').addEventListener('submit', event => {
        event.preventDefault();
        saveSettings(event.target);
    });
    $('viewList').addEventListener('change', event => {
        if (event.target.name === 'recaptchaSiteKey') previewRecaptcha(event.target.form);
    });
    $('viewFilters').addEventListener('click', event => {
        const button = event.target.closest('[data-filter]');
        if (!button) return;
        duesFilter = button.dataset.filter;
        renderView();
        document.querySelector(`[data-filter="${duesFilter}"]`).focus();
    });

    const menu = $('accountMenu');
    document.addEventListener('click', event => {
        if (!menu.contains(event.target) || event.target.closest('.account-panel button, .account-panel a')) menu.open = false;
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') menu.open = false;
    });
    $('changePasswordButton').addEventListener('click', changeOwnPassword);
    $('logoutButton').addEventListener('click', logout);

    const dialog = $('formDialog');
    $('dialogCancel').addEventListener('click', () => dialog.close());
    $('dialogForm').addEventListener('submit', async event => {
        event.preventDefault();
        $('dialogSubmit').disabled = true;
        $('dialogError').textContent = '';
        try {
            await onDialogSubmit(new FormData(event.target));
            dialog.close();
        } catch (err) {
            $('dialogError').textContent = err.message;
        } finally {
            $('dialogSubmit').disabled = false;
        }
    });

    window.addEventListener('hashchange', () => {
        if (currentUser && location.hash.startsWith('#sifre-yenile=')) location.reload();
        else if (currentUser) renderView();
        else renderAuth();
    });

    // Oturum kapanırken sayfa yenilendiği için mesajı burada gösteriyoruz
    const message = sessionStorage.getItem('ays_message');
    if (message) {
        sessionStorage.removeItem('ays_message');
        showToast(message);
    }

    // E-postadaki bağlantı, bu tarayıcıda oturum açık olsa da yeni şifre ekranını açmalı
    if (!location.hash.startsWith('#sifre-yenile=')) {
        try {
            currentUser = JSON.parse(localStorage.getItem('ays_user'));
        } catch (_) {
            localStorage.removeItem('ays_user');
        }
    }

    if (!currentUser) {
        try {
            authConfig = await api('GET', '/api/auth/config');
        } catch (err) {
            showToast(err.message, true);
        }
    }
    render();
});
