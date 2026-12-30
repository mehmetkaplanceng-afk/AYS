import { html } from '../core/html.js';

// 24'lük ızgara, tek çizgi kalınlığı. Çizimler AYS için hazırlandı.
const PATHS = {
    home: html`<path d="M4 20.5V9.8L12 4l8 5.8v10.7M4 20.5h16M9.5 20.5v-6h5v6"/>`,
    inbox: html`<path d="M4 13.5 6.2 5h11.6L20 13.5V19H4zM4 13.5h4.5l1 2.5h5l1-2.5H20"/>`,
    dues: html`<path d="M5 20.5v-16h14v16M3 20.5h18M8.5 8h2M13.5 8h2M8.5 12h2M13.5 12h2M10 20.5V16h4v4.5"/>`,
    expense: html`<path d="M6 3.5h12v17l-2.4-1.6-2.4 1.6-2.4-1.6-2.4 1.6L6 19zM9 8.5h6M9 12.5h4"/>`,
    wallet: html`<path d="M4 7.5h16v12H4zM4 7.5l11.5-3v3M15 13.5h5"/>`,
    bank: html`<path d="M4 9.5 12 4l8 5.5zM6 9.5v8M10 9.5v8M14 9.5v8M18 9.5v8M3.5 20h17"/>`,
    safe: html`<path d="M4 4.5h16v13H4zM6.5 17.5v2.5M17.5 17.5V20M15 11a3 3 0 1 1-6 0 3 3 0 0 1 6 0M12 8V6.8M12 15.2V14M4 9h1.5M4 13h1.5"/>`,
    people: html`<path d="M3.5 19.5c0-3 2.3-5 5.5-5s5.5 2 5.5 5M12 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0M15.5 5.2a3 3 0 0 1 0 5.6M17 14.9c2.2.5 3.5 2.2 3.5 4.6"/>`,
    settings: html`<path d="M4 7.5h8M17 7.5h3M4 16.5h3M12 16.5h8M17 7.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M12 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0"/>`,
    report: html`<path d="M6 3.5h8.5L18 7v13.5H6zM14 3.5V7.5h4M9 17v-3M12 17v-5.5M15 17v-2"/>`,
    user: html`<path d="M5 20c0-3.6 2.9-5.8 7-5.8s7 2.2 7 5.8M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0"/>`,
    megaphone: html`<path d="M4 10v4h3l9 4.5v-13L7 10zM8.5 14.5l1 5h2.5l-1-4M19 9.5c1 1.4 1 3.6 0 5"/>`,
    wrench: html`<path d="M19.5 7.5 16.5 10.5l-3-3 3-3a5 5 0 0 0-6.3 6.3L4.5 16.5l3 3 5.7-5.7a5 5 0 0 0 6.3-6.3"/>`,
    folder: html`<path d="M4 6h5.5l2 2.5H20V19H4zM4 11h16"/>`,
    plus: html`<path d="M12 5v14M5 12h14"/>`,
    minus: html`<path d="M5 12h14"/>`,
    close: html`<path d="m6 6 12 12M18 6 6 18"/>`,
    search: html`<path d="m20 20-4.6-4.6M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0"/>`,
    bell: html`<path d="M6 16.5c1.2-1.4 1.5-3 1.5-6a4.5 4.5 0 0 1 9 0c0 3 .3 4.6 1.5 6zM10 19.5h4"/>`,
    left: html`<path d="m14.5 6-6 6 6 6"/>`,
    right: html`<path d="m9.5 6 6 6-6 6"/>`,
    down: html`<path d="m6 9.5 6 6 6-6"/>`,
    arrow: html`<path d="M5 12h14M13 6l6 6-6 6"/>`,
    in: html`<path d="M12 4.5v11M7 11l5 5 5-5M5 20h14"/>`,
    out: html`<path d="M12 16V5M7 9.5l5-5 5 5M5 20h14"/>`,
    undo: html`<path d="M8.5 5 4 9.5 8.5 14M4 9.5h10a5 5 0 0 1 0 10H9"/>`,
    check: html`<path d="m5 12.5 4.5 4.5L19 7.5"/>`,
    clock: html`<path d="M12 7.5V12l3 2M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0"/>`,
    alert: html`<path d="M12 7.5v5.5M12 16.3v.2M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0"/>`,
    mixed: html`<path d="M12 4v16M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 8h3.5M12 12h7M12 16h3.5"/>`,
    copy: html`<path d="M9 9h10.5v10.5H9zM15 9V4.5H4.5V15H9"/>`,
    eye: html`<path d="M3 12s3.2-5.5 9-5.5S21 12 21 12s-3.2 5.5-9 5.5S3 12 3 12M14.3 12a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0"/>`,
    eyeOff: html`<path d="M4 4l16 16M9.5 6.8A10 10 0 0 1 12 6.5c5.8 0 9 5.5 9 5.5a15 15 0 0 1-2.7 3.2M6 8.3A15 15 0 0 0 3 12s3.2 5.5 9 5.5c1.5 0 2.8-.4 4-.9"/>`,
    sun: html`<path d="M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>`,
    moon: html`<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10"/>`,
    sidebar: html`<path d="M4 5h16v14H4zM9.5 5v14"/>`,
    expand: html`<path d="M13.5 5H19v5.5M19 5l-6 6M10.5 19H5v-5.5M5 19l6-6"/>`,
    trash: html`<path d="M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10.5 10.5v5.5M13.5 10.5v5.5"/>`,
    edit: html`<path d="M5 19l.8-3.8L16 5l3 3L8.8 18.2zM14 7l3 3"/>`,
    print: html`<path d="M7.5 9V4.5h9V9M7.5 16H4.5V9h15v7h-3M7.5 13.5h9v6h-9z"/>`,
    phone: html`<path d="M7.5 3.5h9v17h-9zM10.8 17.7h2.4"/>`,
    download: html`<path d="M12 4.5v10M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>`,
    columns: html`<path d="M4 5h16v14H4zM9.3 5v14M14.7 5v14"/>`,
    table: html`<path d="M4 5h16v14H4zM4 9.7h16M4 14.3h16M9.5 9.7V19"/>`,
    grid: html`<path d="M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z"/>`,
    calendar: html`<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7"/>`,
    menu: html`<path d="M4 7h16M4 12h16M4 17h16"/>`,
    logout: html`<path d="M10 4.5H5v15h5M9.5 12H20M16 8l4 4-4 4"/>`,
    key: html`<path d="M13 11 20 4M17 7l2.5 2.5M14 14.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0"/>`,
    mail: html`<path d="M4 6h16v12.5H4zM4 7l8 6.5L20 7"/>`,
    shield: html`<path d="M12 3.5 19 6v5.5c0 4.3-2.8 7.3-7 9-4.2-1.7-7-4.7-7-9V6zM9 12l2.2 2.2L15.2 10"/>`,
    code: html`<path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5"/>`,
    sort: html`<path d="m8 10 4-4 4 4M8 14l4 4 4-4"/>`,
    asc: html`<path d="m7 14 5-5 5 5"/>`,
    desc: html`<path d="m7 10 5 5 5-5"/>`
};

export const icon = (name, style = '') =>
    html`<svg class="icon ${style}" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;

/** Marka işareti: iki duvar ve çatıdan oluşan A harfi, ışığı yanan bir kapı. */
export const logo = () => html`
    <svg class="logo" viewBox="0 0 32 32" aria-hidden="true">
        <path class="logo-line" d="M7 27V13L16 5l9 8v14M7 18.5h18"/><path class="logo-door" d="M13.5 22h5v5h-5z"/>
    </svg>`;
