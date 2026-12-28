import { html } from '../core/html.js';

/** Sabit tohumlu üreteç: çizim her açılışta aynı görünür. */
function sequence(seed) {
    let value = seed;
    return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

/** Cephe: kat ve sütun ızgarası. Bazı pencereler ışıklıdır, ışıklar sırayla yanar. */
function facade({ x, base, floors, bays, bay = 26, floor = 34, seed, tone, lit = .35, balcony = 0, roof = 'flat' }) {
    const random = sequence(seed);
    const width = bays * bay + 16;
    const height = floors * floor + 30;
    const top = base - height;
    const cells = [];
    for (let row = 0; row < floors; row++) {
        for (let column = 0; column < bays; column++) {
            const left = x + 8 + column * bay + 5;
            const y = top + 16 + row * floor;
            const on = random() < lit;
            const isBalcony = balcony && column % balcony === 0;
            cells.push(html`<path class="pane" d="M${left} ${y}h${bay - 10}v18h-${bay - 10}z"/>
                ${on && html`<path class="light" style="--i:${Math.round(random() * 22)}" d="M${left} ${y}h${bay - 10}v18h-${bay - 10}z"/>`}
                <path class="frame" d="M${left} ${y}h${bay - 10}v18h-${bay - 10}zM${left + (bay - 10) / 2} ${y}v18"/>
                ${isBalcony && html`<path class="rail" d="M${left - 4} ${y + 12}h${bay - 2}v10h-${bay - 2}zM${left} ${y + 12}v10M${left + 4} ${y + 12}v10M${left + 8} ${y + 12}v10M${left + 12} ${y + 12}v10M${left + 16} ${y + 12}v10"/>`}`);
        }
        cells.push(html`<path class="ledge" d="M${x} ${top + 16 + row * floor + 25}h${width}"/>`);
    }
    const roofLine = roof === 'pitch'
        ? html`<path class="wall ${tone}" d="M${x - 5} ${top}l${width / 2 + 5}-26 ${width / 2 + 5} 26z"/><path class="ledge" d="M${x - 5} ${top}l${width / 2 + 5}-26 ${width / 2 + 5} 26"/>`
        : html`<path class="wall ${tone}" d="M${x - 4} ${top - 6}h${width + 8}v6h-${width + 8}z"/><path class="ledge" d="M${x + width * .62} ${top - 6}v-14h16v14M${x + width * .2} ${top - 6}v-26"/>`;
    return html`<g>${roofLine}<path class="wall ${tone}" d="M${x} ${top}h${width}v${height}h-${width}z"/>${cells}
        <path class="door" d="M${x + width / 2 - 9} ${base}v-22h18v22z"/></g>`;
}

const tree = (x, base, size) => html`<g class="tree"><path d="M${x} ${base}v-${size * 1.5}M${x} ${base - size * .7}l${size * .3}-${size * .35}M${x} ${base - size}l-${size * .3}-${size * .35}"/>
    <ellipse cx="${x}" cy="${base - size * 1.55}" rx="${size * .52}" ry="${size * .8}"/></g>`;

/** Giriş ekranındaki akşam sokağı. */
export const street = () => html`
    <svg class="street" viewBox="0 0 640 470" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <circle class="moon" cx="505" cy="78" r="21"/>
        <path class="far" d="M0 440V262h44v-30h52v52h38v-88h20l12-18 12 18h20v110h48V206h70v62h36v-96h64v70h40v-34h54v64h34v-88h46v256z"/>
        ${facade({ x: 32, base: 440, floors: 5, bays: 4, seed: 71, tone: 'tone-b', roof: 'pitch' })}
        ${facade({ x: 192, base: 440, floors: 9, bays: 6, seed: 29, tone: 'tone-a', balcony: 3, lit: .4 })}
        ${facade({ x: 396, base: 440, floors: 6, bays: 7, bay: 28, seed: 47, tone: 'tone-c', balcony: 2 })}
        ${tree(178, 440, 34)}${tree(384, 440, 27)}${tree(618, 440, 38)}${tree(16, 440, 26)}
        <path class="ground" d="M0 440h640"/><path class="ground faint" d="M0 452h640"/>
    </svg>`;

/** Boş durum çizimleri; hepsi aynı teknik çizim dilinden. */
const SCENES = {
    building: html`<path class="a-fill" d="M42 74V26h36v48z"/><path d="M42 74V26h36v48M38 26h44M30 74h60M50 35h6v8h-6zM64 35h6v8h-6zM50 50h6v8h-6zM64 50h6v8h-6zM56 74v-9h8v9"/><path class="a-accent" d="M64 50h6v8h-6z"/>`,
    letter: html`<path class="a-fill" d="M34 34h52v36H34z"/><path d="M34 34h52v36H34zM34 35l26 20 26-20M34 70l18-19M86 70 68 51"/><path class="a-accent" d="M80 24a8 8 0 1 1 0 16 8 8 0 0 1 0-16"/>`,
    receipt: html`<path class="a-fill" d="M44 20h32v54l-5.3-4-5.3 4-5.4-4-5.3 4-5.3-4-5.4 4z"/><path d="M44 20h32v54l-5.3-4-5.3 4-5.4-4-5.3 4-5.3-4-5.4 4zM51 32h18M51 40h18M51 48h9"/><path class="a-accent" d="M62 53h8v6h-8z"/>`,
    safe: html`<path class="a-fill" d="M34 24h52v44H34z"/><path d="M34 24h52v44H34zM40 30h40v32H40zM42 68v6M78 68v6M60 38v-3M60 57v-3M52 46h-3M71 46h-3"/><path class="a-accent" d="M60 39a7 7 0 1 1 0 14 7 7 0 0 1 0-14"/>`,
    search: html`<path class="a-fill" d="M40 74V34h30v40z"/><path d="M40 74V34h30v40M32 74h50M47 42h5v7h-5zM58 42h5v7h-5zM47 56h5v7h-5zM58 56h5v7h-5zM85 44l10 10"/><path class="a-accent" d="M79 28a10 10 0 1 1 0 20 10 10 0 0 1 0-20"/>`,
    offline: html`<path class="a-fill" d="M38 74V30h30v44z"/><path d="M38 74V30h30v44M30 74h60M46 38h5v7h-5zM56 38h5v7h-5zM46 52h5v7h-5zM56 52h5v7h-5zM68 36c8 0 8 8 14 8M90 44c4 0 4 6 4 10"/><path class="a-accent" d="m80 38 8 12M88 38l-8 12"/>`
};

export const scene = name => html`<svg class="scene" viewBox="0 0 120 88" aria-hidden="true">${SCENES[name]}</svg>`;

export const empty = ({ art = 'building', title, text, action }) => html`
    <div class="empty">${scene(art)}<h3>${title}</h3>${text && html`<p>${text}</p>`}${action}</div>`;

export const successMark = () => html`
    <svg class="success-mark" viewBox="0 0 72 72" aria-hidden="true">
        <path class="mark-house" d="M14 60V31L36 13l22 18v29z"/><path class="mark-check" d="m25 40 8 8 15-17"/>
    </svg>`;

const PANES = {
    paid: html`<path class="glyph" d="m17 24.5 5 5 9.5-10.5"/>`,
    pending: html`<path class="glyph" d="M24 17.5V25l4.5 3"/>`,
    overdue: html`<path class="glyph" d="M24 16.5v9.5M24 30.8v.4"/>`,
    mixed: html`<path class="pane-half" d="M24 9h13v30H24z"/>`,
    none: html``
};

/** Daire penceresi: çerçeve, denizlik ve ödeme durumuna göre cam. */
export const windowArt = state => html`
    <svg class="win-art" viewBox="0 0 48 48" aria-hidden="true">
        <path class="pane-glass" d="M11 9h26v30H11z"/>${PANES[state]}
        <path class="win-frame" d="M11 9h26v30H11zM8 41.5h32"/>
    </svg>`;
