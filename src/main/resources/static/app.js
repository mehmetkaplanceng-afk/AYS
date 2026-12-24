let currentUser = null;
// Yönetici ekranında en son yüklenen listeler; diyaloglar bunları kullanır. Yüklenemeyen liste null olur.
let adminData = {};

// ================= Toast & Notifications =================
function showToast(message, isError = false) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast show ${isError ? 'toast-error' : 'toast-success'}`;
    setTimeout(() => {
        toast.className = 'toast';
    }, 3500);
}

// ================= Cookie Helpers =================
function setCookie(name, value, days) {
    let expires = "";
    if (days) {
        let date = new Date();
        date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));
        expires = "; expires=" + date.toUTCString();
    }
    document.cookie = name + "=" + encodeURIComponent(value || "") + expires + "; path=/; SameSite=Lax";
}

function getCookie(name) {
    let nameEQ = name + "=";
    let ca = document.cookie.split(';');
    for (let i = 0; i < ca.length; i++) {
        let c = ca[i];
        while (c.charAt(0) === ' ') c = c.substring(1, c.length);
        if (c.indexOf(nameEQ) === 0) return decodeURIComponent(c.substring(nameEQ.length, c.length));
    }
    return null;
}

function eraseCookie(name) {
    document.cookie = name + '=; Max-Age=-99999999; path=/;';
}

// ================= Tab Switchers =================
function switchAuthTab(type) {
    const loginBtn = document.getElementById('tabLoginBtn');
    const registerBtn = document.getElementById('tabRegisterBtn');
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');

    if (type === 'login') {
        loginBtn.classList.add('active');
        registerBtn.classList.remove('active');
        loginForm.classList.remove('hidden');
        registerForm.classList.add('hidden');
    } else {
        registerBtn.classList.add('active');
        loginBtn.classList.remove('active');
        registerForm.classList.remove('hidden');
        loginForm.classList.add('hidden');
    }
}

function switchAdminTab(paneId, btn) {
    document.querySelectorAll('#adminPanel .tab-pane').forEach(p => p.classList.add('hidden'));
    document.querySelectorAll('#adminPanel .tab-btn').forEach(b => b.classList.remove('active'));

    const activePane = document.getElementById(paneId);
    if (activePane) activePane.classList.remove('hidden');
    if (btn) btn.classList.add('active');
}

function switchUserTab(paneId, btn) {
    // Only toggle within userReadonlySection context
    const section = document.getElementById('userReadonlySection');
    section.querySelectorAll('.tab-pane').forEach(p => p.classList.add('hidden'));
    section.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));

    const activePane = document.getElementById(paneId);
    if (activePane) activePane.classList.remove('hidden');
    if (btn) btn.classList.add('active');
}

// ================= Session =================
function startSession(user) {
    currentUser = user;
    localStorage.setItem('ays_user', JSON.stringify(user));
    setCookie('ays_token', user.token, 7);
    renderApp();
}

// Sayfa yeniden yüklenir; böylece önceki kullanıcının verileri ekranda kalmaz.
function endSession(message) {
    currentUser = null;
    localStorage.removeItem('ays_user');
    eraseCookie('ays_token');
    sessionStorage.setItem('ays_message', message);
    location.reload();
}

// ================= Unified API Fetcher =================
async function apiCall(endpoint, options = {}) {
    options.headers = options.headers || {};
    if (currentUser && currentUser.token) {
        options.headers['Authorization'] = 'Bearer ' + currentUser.token;
    }
    if (!(options.body instanceof FormData) && !options.headers['Content-Type']) {
        options.headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(endpoint, options);
    const text = await res.text();
    let data = {};
    try {
        data = text ? JSON.parse(text) : {};
    } catch (_) {
        // JSON olmayan yanıt; hata durumunda aşağıdaki genel mesaj gösterilir.
    }

    if (!res.ok) {
        if (res.status === 401 && currentUser) {
            endSession('Oturumunuz sona erdi. Lütfen tekrar giriş yapın.');
        }
        throw new Error(data.message || 'İşlem gerçekleştirilemedi.');
    }
    return data;
}

// ================= Formatting =================
// Kullanıcıların yazdığı metinler innerHTML'e eklenmeden önce buradan geçmelidir; aksi halde
// içlerindeki HTML, sayfayı açan kişinin tarayıcısında çalışır.
function esc(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, c => entities[c]);
}

function formatMoney(num) {
    if (num == null) return '0.00 ₺';
    return Number(num).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺';
}

function formatDate(dateStr) {
    if (!dateStr) return '-';
    const options = { day: '2-digit', month: '2-digit', year: 'numeric' };
    // "2026-12-31" gibi saatsiz tarihler UTC sayılır ve "03:00" olarak görünür; yerel saatle okuyoruz.
    const dateOnly = dateStr.length === 10;
    if (!dateOnly) {
        options.hour = '2-digit';
        options.minute = '2-digit';
    }
    const d = new Date(dateOnly ? `${dateStr}T00:00` : dateStr);
    return isNaN(d) ? esc(dateStr) : d.toLocaleDateString('tr-TR', options);
}

function renderStatusBadge(status) {
    const badgeClasses = { 'Onaylandı': 'badge-approved', 'Reddedildi': 'badge-rejected' };
    return `<span class="badge ${badgeClasses[status] || 'badge-pending'}">${esc(status || 'Bekliyor')}</span>`;
}

// ================= App Shell Rendering =================
function renderApp() {
    const authScreen = document.getElementById('authScreen');
    const appShell = document.getElementById('appShell');

    if (!currentUser) {
        authScreen.classList.remove('hidden');
        appShell.classList.add('hidden');
        return;
    }

    authScreen.classList.add('hidden');
    appShell.classList.remove('hidden');

    // Header User Profile
    const userNameEl = document.getElementById('userName');
    const userRoleEl = document.getElementById('userRoleBadge');
    const userAvatarEl = document.getElementById('userAvatar');
    const swaggerLink = document.getElementById('swaggerLink');
    const welcomeTitle = document.getElementById('welcomeTitle');
    const welcomeSubtitle = document.getElementById('welcomeSubtitle');

    userNameEl.textContent = currentUser.fullName || currentUser.email;
    userAvatarEl.textContent = (currentUser.fullName || currentUser.email || 'A').charAt(0).toUpperCase();

    const isAdmin = currentUser.role === 'ADMIN';
    document.getElementById('balanceCard').classList.toggle('hidden', !isAdmin);

    if (isAdmin) {
        userRoleEl.textContent = 'Site Yönetimi';
        swaggerLink.classList.remove('hidden');
        welcomeTitle.textContent = `Yönetici Paneli - Hoş Geldiniz, ${currentUser.fullName}`;
        welcomeSubtitle.textContent = 'Kasa hesapları, sakin bildirimleri ve aidatları bu ekrandan yönetebilirsiniz.';

        document.getElementById('adminPanel').classList.remove('hidden');
        document.getElementById('userPanel').classList.add('hidden');
        document.getElementById('userReadonlySection').classList.add('hidden');

        loadAdminData();
    } else {
        userRoleEl.textContent = 'Site Sakini';
        swaggerLink.classList.add('hidden');
        welcomeTitle.textContent = `Hoş Geldiniz, ${currentUser.fullName}`;
        welcomeSubtitle.textContent = 'Apartman aidat ve ödemelerinizi buradan yöneticiye bildirebilir ve onay durumunu takip edebilirsiniz.';

        document.getElementById('userPanel').classList.remove('hidden');
        document.getElementById('adminPanel').classList.add('hidden');
        document.getElementById('userReadonlySection').classList.remove('hidden');

        loadUserData();
    }
}

// ================= Shared List Rendering =================
// Bir liste yüklenemezse diğerleri yine gösterilir; yüklenemeyen liste için null döner.
async function loadList(title, endpoint, render) {
    try {
        const list = await apiCall(endpoint);
        render(list);
        return list;
    } catch (err) {
        console.error(`${title} yüklenemedi:`, err);
        showToast(`${title} yüklenemedi: ${err.message}`, true);
        return null;
    }
}

function renderRows(tbodyId, list, emptyText, cellsOf) {
    const tbody = document.getElementById(tbodyId);
    const columnCount = tbody.closest('table').querySelectorAll('thead th').length;
    tbody.innerHTML = list.length === 0
        ? `<tr><td colspan="${columnCount}" class="empty-state">${emptyText}</td></tr>`
        : list.map(item => `<tr>${cellsOf(item)}</tr>`).join('');
}

function duesCells(d) {
    return `
        <td><strong>${esc(d.apartmentNo)}</strong></td>
        <td><strong>${formatMoney(d.amount)}</strong></td>
        <td>${formatDate(d.dueDate)}</td>
        <td>${d.status === 'PAID' ? '<span class="badge badge-approved">Ödendi</span>' : '<span class="badge badge-pending">Bekliyor</span>'}</td>
    `;
}

function expenseCells(e) {
    return `
        <td><strong>${esc(e.category)}</strong></td>
        <td>${esc(e.description)}</td>
        <td><strong style="color: var(--danger);">${formatMoney(e.amount)}</strong></td>
        <td>${formatDate(e.expenseDate)}</td>
    `;
}

function isPending(notification) {
    return notification.status === 'Bekliyor';
}

function sumOf(list, field) {
    return list.reduce((sum, item) => sum + (Number(item[field]) || 0), 0);
}

// Yüklenemeyen listede sıfır yerine "-" gösterilir; aksi halde kasa boş sanılabilir.
function renderMetrics({ notifications, accounts, dues, expenses }) {
    const setMetric = (id, list, valueOf) => {
        document.getElementById(id).textContent = list ? valueOf(list) : '-';
    };
    setMetric('metricTotalBalance', accounts, list => formatMoney(sumOf(list, 'balance')));
    setMetric('metricPendingCount', notifications, list => list.filter(isPending).length);
    setMetric('metricTotalDues', dues, list => formatMoney(sumOf(list, 'amount')));
    setMetric('metricTotalExpenses', expenses, list => formatMoney(sumOf(list, 'amount')));
}

// ================= Load Admin Data =================
async function loadAdminData() {
    const [notifications, accounts, dues, expenses, users] = await Promise.all([
        loadList('Ödeme bildirimleri', '/api/notifications', renderAdminNotifications),
        loadList('Banka hesapları', '/api/bank-accounts', renderBankAccounts),
        loadList('Aidatlar', '/api/dues', renderDues),
        loadList('Giderler', '/api/expenses', renderExpenses),
        loadList('Kullanıcılar', '/api/users', renderUsers)
    ]);
    adminData = { notifications, accounts, dues, expenses, users };
    renderMetrics(adminData);
}

function actionButton(label, style, onclick) {
    return `<button type="button" onclick="${onclick}" class="btn ${style} btn-sm">${label}</button>`;
}

function actionsCell(...buttons) {
    return `<td><div class="table-actions" style="justify-content: flex-end;">${buttons.join('')}</div></td>`;
}

function renderAdminNotifications(list) {
    renderRows('adminNotificationsTable', list, 'Henüz bekleyen veya onaylanmış bir bildirim bulunmuyor.', n => `
        <td><strong>${n.user ? `${esc(n.user.fullName)} (${esc(n.user.email)})` : 'Bilinmeyen Kullanıcı'}</strong></td>
        <td><span style="font-weight: 700; color: var(--primary);">${formatMoney(n.amount)}</span></td>
        <td>${esc(n.description || '-')}</td>
        <td>${formatDate(n.notificationDate)}</td>
        <td>${renderStatusBadge(n.status)}</td>
        ${isPending(n)
            ? actionsCell(
                actionButton('Onayla', 'btn-success', `approveNotification(${n.id})`),
                actionButton('Reddet', 'btn-danger', `rejectNotification(${n.id})`))
            : actionsCell('<span style="font-size: 12px; color: var(--text-muted);">İşlem tamamlandı</span>')}
    `);
}

function renderBankAccounts(list) {
    renderRows('bankTableBody', list, 'Kayıtlı banka hesabı veya kasa bulunmuyor.', acc => `
        <td><strong>${esc(acc.accountName)}</strong></td>
        <td><code style="font-size: 13px; color: var(--text-secondary);">${esc(acc.iban)}</code></td>
        <td><strong style="color: var(--success);">${formatMoney(acc.balance)}</strong></td>
        ${actionsCell(
            actionButton('Düzenle', 'btn-secondary', `editAccount(${acc.id})`),
            actionButton('Sil', 'btn-danger', `deleteAccount(${acc.id})`))}
    `);
    document.getElementById('expenseAccountSelect').innerHTML = accountOptions(list);
}

function accountOptions(accounts) {
    if (accounts.length === 0) return '<option value="">Önce bir hesap ekleyiniz</option>';
    return accounts.map(acc => `<option value="${acc.id}">${esc(acc.accountName)} (${formatMoney(acc.balance)})</option>`).join('');
}

function renderDues(list) {
    renderRows('duesTableBody', list, 'Kayıtlı aidat çizelgesi bulunmuyor.', d => duesCells(d) + actionsCell(
        d.status === 'PAID' ? '' : actionButton('Ödeme Al', 'btn-success', `payDues(${d.id})`),
        actionButton('Sil', 'btn-danger', `deleteDues(${d.id})`)
    ));
}

function renderExpenses(list) {
    renderRows('expensesTableBody', list, 'Kayıtlı gider bulunmuyor.', e => expenseCells(e) + actionsCell(
        actionButton('Sil', 'btn-danger', `deleteExpense(${e.id})`)
    ));
}

function renderUsers(list) {
    renderRows('usersTableBody', list, 'Kayıtlı kullanıcı bulunmuyor.', u => {
        const isAdmin = u.role === 'ADMIN';
        const actions = u.id === currentUser.userId
            ? actionsCell('<span style="font-size: 12px; color: var(--text-muted);">Bu hesap</span>')
            : actionsCell(
                actionButton(isAdmin ? 'Yöneticiliği Kaldır' : 'Yönetici Yap', 'btn-secondary', `changeRole(${u.id}, '${isAdmin ? 'USER' : 'ADMIN'}')`),
                actionButton('Şifre Belirle', 'btn-secondary', `resetPassword(${u.id})`));
        return `
            <td><strong>${esc(u.fullName)}</strong></td>
            <td>${esc(u.email)}</td>
            <td><span class="badge badge-role">${isAdmin ? 'Yönetici' : 'Site Sakini'}</span></td>
            ${actions}
        `;
    });
}

// ================= Form Dialog =================
// onSubmit hata fırlatırsa mesaj diyaloğun içinde gösterilir ve diyalog açık kalır.
let onDialogSubmit = null;

function openDialog({ title, text, fields, submitLabel, onSubmit }) {
    document.getElementById('dialogTitle').textContent = title;
    document.getElementById('dialogText').textContent = text;
    document.getElementById('dialogFields').innerHTML = fields;
    document.getElementById('dialogSubmit').textContent = submitLabel;
    document.getElementById('dialogError').textContent = '';
    onDialogSubmit = onSubmit;
    document.getElementById('formDialog').showModal();
}

// Onay sorar, isteği gönderir, sonucu bildirir ve listeleri yeniler.
async function confirmAndRun(question, endpoint, options, successMessage) {
    if (!confirm(question)) return;
    try {
        await apiCall(endpoint, options);
        showToast(successMessage);
        loadAdminData();
    } catch (err) {
        showToast('Hata: ' + err.message, true);
    }
}

// ================= Payment Actions =================
function hasAccount() {
    if (adminData.accounts?.length) return true;
    showToast('Önce "Banka Hesapları & Kasalar" sekmesinden bir hesap ekleyin.', true);
    return false;
}

function accountField() {
    return `
        <div class="form-group">
            <label for="dialogAccount">Paranın girdiği hesap</label>
            <select name="bankAccountId" id="dialogAccount" required>${accountOptions(adminData.accounts)}</select>
        </div>
    `;
}

function payDues(id) {
    if (!hasAccount()) return;
    const due = adminData.dues.find(d => d.id === id);
    openDialog({
        title: 'Aidat Ödemesi Al',
        text: `${due.apartmentNo} - ${formatMoney(due.amount)}`,
        fields: accountField(),
        submitLabel: 'Ödemeyi Kaydet',
        onSubmit: async form => {
            await apiCall(`/api/dues/${id}/pay`, {
                method: 'POST',
                body: JSON.stringify({ bankAccountId: form.get('bankAccountId') })
            });
            showToast('Aidat ödendi olarak kaydedildi.');
            loadAdminData();
        }
    });
}

function approveNotification(id) {
    if (!hasAccount()) return;
    const notification = adminData.notifications.find(n => n.id === id);
    const unpaidDues = (adminData.dues || []).filter(d => d.status !== 'PAID');
    openDialog({
        title: 'Ödeme Bildirimini Onayla',
        text: `${formatMoney(notification.amount)} - ${notification.description}`,
        fields: `
            ${accountField()}
            <div class="form-group">
                <span class="form-label">Bu ödemeyle kapanan aidatlar</span>
                <div class="check-list">
                    ${unpaidDues.map(d => `
                        <label>
                            <input type="checkbox" name="duesIds" value="${d.id}">
                            ${esc(d.apartmentNo)} - ${formatMoney(d.amount)} (${formatDate(d.dueDate)})
                        </label>
                    `).join('') || '<span class="card-subtitle">Ödenmemiş aidat yok.</span>'}
                </div>
                <p class="card-subtitle">Seçilen aidatların toplamı bildirilen tutara eşit olmalıdır. Hiçbirini seçmezseniz tutar hesaba genel gelir olarak girer.</p>
            </div>
        `,
        submitLabel: 'Onayla',
        onSubmit: async form => {
            await apiCall(`/api/notifications/${id}/approve`, {
                method: 'POST',
                body: JSON.stringify({ bankAccountId: form.get('bankAccountId'), duesIds: form.getAll('duesIds') })
            });
            showToast('Bildirim onaylandı, tutar hesaba işlendi.');
            loadAdminData();
        }
    });
}

function rejectNotification(id) {
    confirmAndRun('Bu ödeme bildirimi reddedilsin mi?',
        `/api/notifications/${id}/reject`, { method: 'POST' }, 'Bildirim reddedildi.');
}

// ================= Record Corrections =================
function deleteDues(id) {
    const due = adminData.dues.find(d => d.id === id);
    const question = due.status === 'PAID'
        ? `${due.apartmentNo} aidatı ödenmiş. Silinirse ${formatMoney(due.amount)} hesaptan geri düşülecek. Silinsin mi?`
        : `${due.apartmentNo} için ${formatMoney(due.amount)} tutarındaki aidat silinsin mi?`;
    confirmAndRun(question, `/api/dues/${id}`, { method: 'DELETE' }, 'Aidat silindi.');
}

function deleteExpense(id) {
    const expense = adminData.expenses.find(e => e.id === id);
    confirmAndRun(`"${expense.description}" gideri silinsin mi? ${formatMoney(expense.amount)} hesaba geri eklenecek.`,
        `/api/expenses/${id}`, { method: 'DELETE' }, 'Gider silindi, tutar hesaba geri eklendi.');
}

function deleteAccount(id) {
    const account = adminData.accounts.find(a => a.id === id);
    confirmAndRun(`${account.accountName} hesabı silinsin mi?`,
        `/api/bank-accounts/${id}`, { method: 'DELETE' }, 'Hesap silindi.');
}

function editAccount(id) {
    const account = adminData.accounts.find(a => a.id === id);
    openDialog({
        title: 'Hesabı Düzenle',
        text: 'Bakiye yalnızca aidat, bildirim ve gider kayıtlarıyla değişir.',
        fields: `
            <div class="form-group">
                <label for="dialogAccountName">Hesap Adı</label>
                <input id="dialogAccountName" name="accountName" maxlength="255" value="${esc(account.accountName)}" required>
            </div>
            <div class="form-group">
                <label for="dialogIban">IBAN Numarası</label>
                <input id="dialogIban" name="iban" maxlength="255" value="${esc(account.iban)}" required>
            </div>
        `,
        submitLabel: 'Kaydet',
        onSubmit: async form => {
            await apiCall(`/api/bank-accounts/${id}`, { method: 'PUT', body: JSON.stringify(Object.fromEntries(form)) });
            showToast('Hesap güncellendi.');
            loadAdminData();
        }
    });
}

// ================= User Management =================
function changeRole(id, role) {
    const user = adminData.users.find(u => u.id === id);
    const question = role === 'ADMIN'
        ? `${user.fullName} yönetici olsun mu? Kasa, aidat, gider ve kullanıcı işlemlerinin tamamını yapabilir.`
        : `${user.fullName} kullanıcısının yöneticiliği kaldırılsın mı?`;
    confirmAndRun(question, `/api/users/${id}/role`, { method: 'POST', body: JSON.stringify({ role }) },
        'Kullanıcının rolü güncellendi. Tekrar giriş yaptığında geçerli olacak.');
}

function resetPassword(id) {
    const user = adminData.users.find(u => u.id === id);
    openDialog({
        title: 'Yeni Şifre Belirle',
        text: `${user.fullName} (${user.email}) bu şifreyle giriş yapacak. Açık oturumları kapanır.`,
        // Yönetici şifreyi kullanıcıya ileteceği için yazdığını görebilmeli
        fields: `
            <div class="form-group">
                <label for="dialogNewPassword">Yeni Şifre (En az 6 karakter)</label>
                <input id="dialogNewPassword" name="newPassword" minlength="6" maxlength="72" autocomplete="off" required>
            </div>
        `,
        submitLabel: 'Şifreyi Kaydet',
        onSubmit: async form => {
            await apiCall(`/api/users/${id}/password`, { method: 'POST', body: JSON.stringify(Object.fromEntries(form)) });
            showToast('Kullanıcının şifresi değiştirildi.');
        }
    });
}

function changeOwnPassword() {
    const passwordField = (name, label, attributes) => `
        <div class="form-group">
            <label for="dialog-${name}">${label}</label>
            <input id="dialog-${name}" name="${name}" type="password" ${attributes} required>
        </div>
    `;
    openDialog({
        title: 'Şifremi Değiştir',
        text: 'Diğer cihazlardaki oturumlarınız kapanır.',
        fields: passwordField('currentPassword', 'Mevcut Şifre', 'autocomplete="current-password"')
            + passwordField('newPassword', 'Yeni Şifre (En az 6 karakter)', 'minlength="6" maxlength="72" autocomplete="new-password"')
            + passwordField('newPasswordAgain', 'Yeni Şifre (Tekrar)', 'autocomplete="new-password"'),
        submitLabel: 'Şifreyi Değiştir',
        onSubmit: async form => {
            const { newPasswordAgain, ...data } = Object.fromEntries(form);
            if (data.newPassword !== newPasswordAgain) throw new Error('Yeni şifreler birbiriyle aynı değil.');
            startSession(await apiCall('/api/auth/password', { method: 'POST', body: JSON.stringify(data) }));
            showToast('Şifreniz değiştirildi.');
        }
    });
}

// ================= Load User Data =================
async function loadUserData() {
    const [notifications, dues, expenses] = await Promise.all([
        loadList('Ödeme bildirimleri', '/api/notifications', renderMyNotifications),
        loadList('Aidat çizelgesi', '/api/dues', list =>
            renderRows('userDuesTable', list, 'Aidat çizelgesi henüz oluşturulmamış.', duesCells)),
        loadList('Giderler', '/api/expenses', list =>
            renderRows('userExpensesTable', list, 'Kayıtlı gider bulunmuyor.', expenseCells))
    ]);
    renderMetrics({ notifications, dues, expenses });
}

function renderMyNotifications(list) {
    renderRows('myNotificationsTable', list, 'Daha önce gönderdiğiniz bir ödeme bildirimi bulunmuyor.', n => `
        <td>${formatDate(n.notificationDate)}</td>
        <td>${esc(n.description)}</td>
        <td><strong>${formatMoney(n.amount)}</strong></td>
        <td>${renderStatusBadge(n.status)}</td>
    `);
}

// ================= Event Listeners =================
document.addEventListener('DOMContentLoaded', () => {
    // 1. Login Form
    document.getElementById('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.target));
        try {
            startSession(await apiCall('/api/auth/login', { method: 'POST', body: JSON.stringify(data) }));
            showToast('Giriş başarılı.');
        } catch (err) {
            showToast('Giriş yapılamadı: ' + err.message, true);
        }
    });

    // 2. Register Form
    document.getElementById('registerForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.target));
        try {
            startSession(await apiCall('/api/auth/register', { method: 'POST', body: JSON.stringify(data) }));
            showToast('Hesap başarıyla oluşturuldu.');
        } catch (err) {
            showToast('Kayıt yapılamadı: ' + err.message, true);
        }
    });

    // 3. Logout
    document.getElementById('logoutButton').addEventListener('click', async () => {
        try {
            await apiCall('/api/auth/logout', { method: 'POST' });
        } catch (_) {
            // Sunucuya ulaşılamasa da bu tarayıcıdaki oturum kapatılır.
        }
        if (currentUser) endSession('Çıkış yapıldı.');
    });

    // 4. Resident: Payment Notification Submit
    document.getElementById('paymentNotificationForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.target));
        try {
            await apiCall('/api/notifications', { method: 'POST', body: JSON.stringify(data) });
            showToast('Ödeme bildiriminiz yöneticiye iletildi.');
            e.target.reset();
            loadUserData();
        } catch (err) {
            showToast('Bildirim gönderilemedi: ' + err.message, true);
        }
    });

    // 5. Admin: Bank Account Create
    const bankForm = document.getElementById('bankAccountForm');
    if (bankForm) {
        bankForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target));
            try {
                await apiCall('/api/bank-accounts', { method: 'POST', body: JSON.stringify(data) });
                showToast('Banka hesabı kaydedildi.');
                e.target.reset();
                loadAdminData();
            } catch (err) {
                showToast('Hata: ' + err.message, true);
            }
        });
    }

    // 6. Admin: Dues Create
    const duesForm = document.getElementById('duesForm');
    if (duesForm) {
        duesForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target));
            try {
                await apiCall('/api/dues', { method: 'POST', body: JSON.stringify(data) });
                showToast('Aidat kaydı oluşturuldu.');
                e.target.reset();
                loadAdminData();
            } catch (err) {
                showToast('Hata: ' + err.message, true);
            }
        });
    }

    // 7. Admin: Expense Create
    const expenseForm = document.getElementById('expenseForm');
    if (expenseForm) {
        expenseForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.target));
            try {
                await apiCall('/api/expenses', { method: 'POST', body: JSON.stringify(data) });
                showToast('Gider başarıyla düşüldü.');
                e.target.reset();
                loadAdminData();
            } catch (err) {
                showToast('Hata: ' + err.message, true);
            }
        });
    }

    // 8. Change Password
    document.getElementById('changePasswordButton').addEventListener('click', changeOwnPassword);

    // 9. Form Dialog
    const dialog = document.getElementById('formDialog');
    document.getElementById('dialogCancel').addEventListener('click', () => dialog.close());
    document.getElementById('dialogForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitButton = document.getElementById('dialogSubmit');
        submitButton.disabled = true;
        try {
            await onDialogSubmit(new FormData(e.target));
            dialog.close();
        } catch (err) {
            document.getElementById('dialogError').textContent = err.message;
        } finally {
            submitButton.disabled = false;
        }
    });

    // Oturum kapanırken sayfa yenilendiği için mesajı burada gösteriyoruz
    const message = sessionStorage.getItem('ays_message');
    if (message) {
        sessionStorage.removeItem('ays_message');
        showToast(message);
    }

    // Auto-restore session from localStorage if available
    const saved = localStorage.getItem('ays_user');
    if (saved) {
        try {
            currentUser = JSON.parse(saved);
            setCookie('ays_token', currentUser.token, 7);
        } catch (_) {
            localStorage.removeItem('ays_user');
        }
    }

    renderApp();
});
