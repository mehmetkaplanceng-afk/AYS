import { html } from '../core/html.js';
import { install, isApple } from '../core/device.js';
import { openPanel, toast } from './overlay.js';

const APPLE = ['Bu sayfayı Safari\'de açın.', html`Alttaki <b>Paylaş</b> düğmesine dokunun.`, html`Listeden <b>Ana Ekrana Ekle</b>'yi seçin.`, html`Sağ üstteki <b>Ekle</b>'ye dokunun.`];
const OTHER = ['Bu sayfayı Chrome\'da açın.', html`Sağ üstteki <b>⋮</b> menüsüne dokunun.`, html`<b>Uygulamayı yükle</b> veya <b>Ana ekrana ekle</b>'yi seçin.`];

export async function installApp() {
    const accepted = await install();
    if (accepted) toast('AYS yükleniyor. Birazdan ana ekranınızda görünür.');
    if (accepted !== null) return;
    openPanel({
        size: 'sm', title: 'AYS\'yi telefona yükle',
        body: html`<ol class="how-to">${(isApple() ? APPLE : OTHER).map(step => html`<li><span>${step}</span></li>`)}</ol>
            ${!window.isSecureContext && html`<p class="note">Bu adres güvenli bağlantı (https) kullanmadığı için tarayıcı yalnızca kısayol ekler. Bildirimler çalışmaz.</p>`}`
    });
}
