// Tutarlar arayüzde tam sayı kuruş olarak tutulur; ondalık sayılarla toplama hatası oluşmaz.
export const toKurus = value => Math.round(Number(value || 0) * 100);
export const toDecimal = kurus => {
    const digits = String(Math.abs(kurus)).padStart(3, '0');
    return `${kurus < 0 ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`;
};

const MAX_KURUS = 999_999_999_999_999;
const SYMBOLS = { TRY: '₺', USD: '$', EUR: '€', GBP: '£' };

export function currencyOf(code) {
    const text = String(code || 'TRY').trim().toUpperCase();
    return text === 'TL' || text === '₺' ? 'TRY' : text;
}

export function amountText(kurus) {
    return (kurus / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const money = (kurus, currency = 'TRY') => `${amountText(kurus)} ${SYMBOLS[currencyOf(currency)] || currencyOf(currency)}`;

/** Dar yerler için kuruşsuz tutar; kuruş varsa gösterilir. */
export const shortMoney = kurus =>
    `${(kurus / 100).toLocaleString('tr-TR', { minimumFractionDigits: kurus % 100 ? 2 : 0, maximumFractionDigits: 2 })} ₺`;

/** "1.250,50", "1250,5" ve "1250.50" yazımlarını kuruşa çevirir. Anlaşılmayan metinde null döner. */
export function parseMoney(text) {
    let value = String(text).replace(/[\s₺]/g, '');
    if (value.includes(',')) {
        if (!/^(\d+|\d{1,3}(\.\d{3})+),\d{1,2}$/.test(value)) return null;
        value = value.replaceAll('.', '').replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(value)) {
        value = value.replaceAll('.', '');
    }
    if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
    const [whole, fraction = ''] = value.split('.');
    const kurus = Number(whole + fraction.padEnd(2, '0'));
    return kurus <= MAX_KURUS ? kurus : null;
}

export const sum = (list, valueOf = item => item.kurus) => list.reduce((total, item) => total + valueOf(item), 0);

/** Para birimi farklı tutarlar kur olmadan toplanamaz; her birim ayrı toplanır. TRY hep öndedir. */
export function sumByCurrency(accounts) {
    const totals = new Map();
    for (const account of accounts) {
        const code = currencyOf(account.currency);
        totals.set(code, (totals.get(code) || 0) + account.kurus);
    }
    return [...totals].sort(([a], [b]) => (b === 'TRY') - (a === 'TRY') || a.localeCompare(b));
}

// "2026-12-31" gibi saatsiz tarihler UTC sayılırdı; yerel saatle okuyoruz.
export const parseDate = text => new Date(text.length === 10 ? `${text}T00:00` : text);

export function date(text, style = 'medium') {
    if (!text) return '-';
    const value = parseDate(text);
    if (isNaN(value)) return text;
    const options = {
        medium: { day: 'numeric', month: 'short', year: 'numeric' },
        long: { day: 'numeric', month: 'long', year: 'numeric' },
        short: { day: 'numeric', month: 'short' },
        time: { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    }[style];
    return value.toLocaleDateString('tr-TR', options);
}

export function today() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export const thisMonth = () => today().slice(0, 7);
export const monthOf = text => (text || '').slice(0, 7);

export function shiftMonth(month, step) {
    const [year, number] = month.split('-').map(Number);
    const total = year * 12 + number - 1 + step;
    return `${Math.floor(total / 12)}-${String(total % 12 + 1).padStart(2, '0')}`;
}

export const monthName = (month, style = 'long') =>
    parseDate(`${month}-01`).toLocaleDateString('tr-TR', style === 'long' ? { month: 'long', year: 'numeric' } : { month: 'short' });

export const daysBetween = (from, to) => Math.round((parseDate(to) - parseDate(from)) / 86_400_000);

export const fold = text => String(text ?? '').toLocaleLowerCase('tr-TR').trim();
export const byText = (a, b) => String(a).localeCompare(String(b), 'tr', { numeric: true });

export const isIban = text => /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/i.test(String(text).replace(/\s/g, ''));
export const ibanText = text => isIban(text) ? String(text).replace(/\s/g, '').toUpperCase().replace(/(.{4})(?=.)/g, '$1 ') : String(text);

export const initials = name => String(name || '?').trim().split(/\s+/).filter((_, i, all) => i === 0 || i === all.length - 1)
    .map(word => word[0]).join('').toLocaleUpperCase('tr-TR');
