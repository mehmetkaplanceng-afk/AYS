/** Sayfa adresi: #bolum/alt-sayfa */
export function go(path) {
    // Aynı sayfadayken değişen filtreler de uygulanmalı
    if (location.hash === `#${path}`) dispatchEvent(new HashChangeEvent('hashchange'));
    else location.hash = path;
}

export function route() {
    const [page, sub = ''] = location.hash.slice(1).split('/');
    return { page, sub };
}
