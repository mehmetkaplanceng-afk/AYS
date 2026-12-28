import { html, setHtml, $, $$ } from '../core/html.js';
import { icon } from './icons.js';
import { fold } from '../core/format.js';

let open = null;

/** Ctrl+K arama. entries(): { group, label, note, icon, run } listesi; yalnızca kullanıcının yetkisi olanlar. */
export function openPalette(entries) {
    if (open) return;
    const all = entries().map(entry => ({ ...entry, text: fold(`${entry.label} ${entry.note || ''}`) }));
    const element = open = document.createElement('dialog');
    element.className = 'palette';
    element.setAttribute('aria-label', 'Ara veya işlem yap');
    setHtml(element, html`
        <div class="palette-box"><label class="palette-input">${icon('search')}<input type="text" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list"
            placeholder="Sayfa, daire, kişi veya işlem ara" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></label>
        <div id="palette-list" role="listbox" aria-label="Sonuçlar"></div></div>`);
    document.body.append(element);
    const input = $('input', element);
    let shown = [];
    let active = 0;

    const mark = () => $$('[role=option]', element).forEach((option, i) => {
        option.setAttribute('aria-selected', i === active);
        if (i !== active) return;
        input.setAttribute('aria-activedescendant', option.id);
        option.scrollIntoView({ block: 'nearest' });
    });
    const draw = () => {
        const words = fold(input.value).split(/\s+/).filter(Boolean);
        // Arama yokken yalnızca sayfa ve işlemler listelenir
        shown = all.filter(e => words.length ? words.every(word => e.text.includes(word)) : e.always).slice(0, 40);
        active = 0;
        let group = '';
        setHtml($('#palette-list', element), shown.length ? shown.map((e, i) => {
            const title = e.group === group ? '' : html`<p class="palette-group" role="presentation">${group = e.group}</p>`;
            return html`${title}<div role="option" id="palette-${i}" data-i="${i}">${icon(e.icon)}<span>${e.label}</span>${e.note && html`<small>${e.note}</small>`}</div>`;
        }) : html`<p class="palette-empty">Sonuç yok. Daire adı, kişi veya "aidat ekle" gibi bir işlem deneyin.</p>`);
        mark();
    };
    const run = i => {
        const entry = shown[i];
        if (!entry) return;
        element.close();
        entry.run();
    };
    input.addEventListener('input', draw);
    input.addEventListener('keydown', event => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (step && shown.length) {
            event.preventDefault();
            active = (active + step + shown.length) % shown.length;
            mark();
        }
        if (event.key === 'Enter') {
            event.preventDefault();
            run(active);
        }
    });
    element.addEventListener('click', event => {
        if (event.target === element) element.close();
        const option = event.target.closest('[data-i]');
        if (option) run(Number(option.dataset.i));
    });
    element.addEventListener('close', () => {
        open = null;
        element.remove();
    });
    draw();
    element.showModal();
}
