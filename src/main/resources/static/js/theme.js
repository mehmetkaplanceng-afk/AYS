// Sayfa çizilmeden önce çalışır; koyu temada açık renkli bir an görünmesini önler.
(function () {
    let prefs = {};
    try {
        prefs = JSON.parse(localStorage.getItem('ays_prefs')) || {};
    } catch (_) {
        // Bozuk kayıt: varsayılan görünüm kullanılır
    }
    const dark = prefs.theme === 'dark' || (prefs.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    const root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.motion = prefs.motion === 'off' ? 'off' : 'on';
    root.dataset.density = prefs.density === 'compact' ? 'compact' : 'comfortable';
    root.dataset.sidebar = prefs.sidebar === 'narrow' ? 'narrow' : 'wide';
})();
