let currentUser = null;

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
    const [notifications, accounts, dues, expenses] = await Promise.all([
        loadList('Ödeme bildirimleri', '/api/notifications', renderAdminNotifications),
        loadList('Banka hesapları', '/api/bank-accounts', renderBankAccounts),
        loadList('Aidatlar', '/api/dues', renderDues),
        loadList('Giderler', '/api/expenses', renderExpenses)
    ]);
    renderMetrics({ notifications, accounts, dues, expenses });
}

function renderAdminNotifications(list) {
    renderRows('adminNotificationsTable', list, 'Henüz bekleyen veya onaylanmış bir bildirim bulunmuyor.', n => `
        <td><strong>${n.user ? `${esc(n.user.fullName)} (${esc(n.user.email)})` : 'Bilinmeyen Kullanıcı'}</strong></td>
        <td><span style="font-weight: 700; color: var(--primary);">${formatMoney(n.amount)}</span></td>
        <td>${esc(n.description || '-')}</td>
        <td>${formatDate(n.notificationDate)}</td>
        <td>${renderStatusBadge(n.status)}</td>
        <td style="text-align: right;">
            ${isPending(n) ? `
                <div class="table-actions" style="justify-content: flex-end;">
                    <button onclick="updateNotificationStatus(${n.id}, 'Onaylandı')" class="btn btn-success btn-sm">Onayla</button>
                    <button onclick="updateNotificationStatus(${n.id}, 'Reddedildi')" class="btn btn-danger btn-sm">Reddet</button>
                </div>
            ` : `<span style="font-size: 12px; color: var(--text-muted);">İşlem tamamlandı</span>`}
        </td>
    `);
}

function renderBankAccounts(list) {
    renderRows('bankTableBody', list, 'Kayıtlı banka hesabı veya kasa bulunmuyor.', acc => `
        <td><strong>${esc(acc.accountName)}</strong></td>
        <td><code style="font-size: 13px; color: var(--text-secondary);">${esc(acc.iban)}</code></td>
        <td><strong style="color: var(--success);">${formatMoney(acc.balance)}</strong></td>
    `);
    document.getElementById('expenseAccountSelect').innerHTML = accountOptions(list);
}

function accountOptions(accounts) {
    if (accounts.length === 0) return '<option value="">Önce bir hesap ekleyiniz</option>';
    return accounts.map(acc => `<option value="${acc.id}">${esc(acc.accountName)} (${formatMoney(acc.balance)})</option>`).join('');
}

function renderDues(list) {
    renderRows('duesTableBody', list, 'Kayıtlı aidat çizelgesi bulunmuyor.', duesCells);
}

function renderExpenses(list) {
    renderRows('expensesTableBody', list, 'Kayıtlı gider bulunmuyor.', expenseCells);
}

// ================= Notification Status Action =================
async function updateNotificationStatus(id, newStatus) {
    try {
        await apiCall(`/api/notifications/${id}/status?status=${encodeURIComponent(newStatus)}`, { method: 'POST' });
        showToast(`Bildirim başarıyla '${newStatus}' durumuna getirildi.`);
        loadAdminData();
    } catch (err) {
        showToast('Hata: ' + err.message, true);
    }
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
