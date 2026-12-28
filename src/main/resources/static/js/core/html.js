// Kullanıcıların yazdığı metinler sayfaya yalnızca html`...` ile yazılır. Araya giren her değer kaçışlanır;
// kaçışlanmayan tek şey yine html`...` ile üretilmiş parçalardır.
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

class Markup {
    constructor(text) {
        this.text = text;
    }
}

function render(value) {
    if (value instanceof Markup) return value.text;
    if (Array.isArray(value)) return value.map(render).join('');
    if (value === null || value === undefined || typeof value === 'boolean') return '';
    return String(value).replace(/[&<>"']/g, c => ENTITIES[c]);
}

// aria-pressed="${false}" gibi öznitelik değerlerinde doğru/yanlış yazıya çevrilir; diğer yerlerde hiçbir şey yazılmaz.
const inAttribute = (value, before) => typeof value === 'boolean' && before.endsWith('="') ? String(value) : value;

export const html = (strings, ...values) =>
    new Markup(strings.reduce((text, part, i) => text + render(inAttribute(values[i - 1], strings[i - 1])) + part));

export function setHtml(element, content) {
    element.innerHTML = render(content);
}

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export function debounce(fn, delay = 180) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}
