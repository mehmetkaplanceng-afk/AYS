import { html, setHtml, $, $$ } from '../core/html.js';
import { icon } from './icons.js';
import { motionOff } from '../core/store.js';

const panels = [];

/**
 * Sağdan açılan çekmece ve ortadaki pencere. İkisi de <dialog> olduğu için odak içeride kalır, Esc kapatır,
 * kapanınca odak açan düğmeye döner. Dar ekranda ikisi de alttan açılır.
 */
export function openPanel({ kind = 'drawer', size = 'md', title, eyebrow, body, footer, prev, next, expandable = false, onMount, onClose }) {
    const element = document.createElement('dialog');
    element.className = `panel panel-${kind} panel-${size}`;
    element.setAttribute('aria-labelledby', `panel-title-${panels.length}`);
    setHtml(element, html`
        <div class="panel-box">
            <div class="panel-grip" aria-hidden="true"></div>
            <header class="panel-head">
                <div class="panel-heading">
                    ${eyebrow && html`<p class="eyebrow">${eyebrow}</p>`}
                    <h2 id="panel-title-${panels.length}">${title}</h2>
                </div>
                ${(prev || next) && html`
                    <button type="button" class="icon-btn" data-step="prev" aria-label="Önceki kayıt" ${prev ? '' : 'disabled'}>${icon('left')}</button>
                    <button type="button" class="icon-btn" data-step="next" aria-label="Sonraki kayıt" ${next ? '' : 'disabled'}>${icon('right')}</button>`}
                ${expandable && html`<button type="button" class="icon-btn wide-only" data-expand aria-label="Paneli genişlet" aria-pressed="false">${icon('expand')}</button>`}
                <button type="button" class="icon-btn" data-close aria-label="Kapat">${icon('close')}</button>
            </header>
            <div class="panel-body">${body}</div>
            ${footer && html`<footer class="panel-foot">${footer}</footer>`}
        </div>`);
    document.body.append(element);

    const panel = {
        element,
        dirty: false,
        busy: false,
        /** Kaydedilmemiş veri varsa önce sorar. */
        async requestClose() {
            if (panel.busy) return false;
            if (panel.dirty && !await ask({
                title: 'Yazdıklarınız silinsin mi?', text: 'Bu formdaki bilgiler henüz kaydedilmedi.',
                submitLabel: 'Kaydetmeden kapat', cancelLabel: 'Forma dön', danger: true
            })) return false;
            panel.close();
            return true;
        },
        close() {
            if (!panels.includes(panel)) return;
            panels.splice(panels.indexOf(panel), 1);
            const finish = () => {
                element.close();
                element.remove();
                onClose?.();
            };
            if (motionOff()) return finish();
            element.classList.add('closing');
            setTimeout(finish, 200);
        }
    };
    panels.push(panel);

    element.addEventListener('cancel', event => {
        event.preventDefault();
        panel.requestClose();
    });
    element.addEventListener('mousedown', event => {
        if (event.target === element) panel.requestClose();
    });
    element.addEventListener('click', async event => {
        if (event.target.closest('[data-close]')) panel.requestClose();
        const step = event.target.closest('[data-step]')?.dataset.step;
        if (step && await panel.requestClose()) (step === 'prev' ? prev : next)();
        const expand = event.target.closest('[data-expand]');
        if (expand) expand.setAttribute('aria-pressed', element.classList.toggle('expanded'));
    });
    dragToClose(panel);

    element.showModal();
    raiseToast();
    onMount?.(element, panel);
    return panel;
}

export const closeAllPanels = () => [...panels].reverse().forEach(panel => panel.close());
export const hasOpenPanel = () => panels.length > 0;

/** Dar ekranda tutamaç: yukarı çekince büyür, aşağı çekince kapanır, dokununca büyür veya küçülür. */
function dragToClose(panel) {
    const box = $('.panel-box', panel.element);
    const grip = $('.panel-grip', panel.element);
    let start = null;
    grip.addEventListener('pointerdown', event => {
        start = event.clientY;
        grip.setPointerCapture(event.pointerId);
        box.style.transition = 'none';
    });
    grip.addEventListener('pointermove', event => {
        if (start !== null) box.style.transform = `translateY(${Math.max(0, event.clientY - start)}px)`;
    });
    const end = event => {
        if (start === null) return;
        const distance = event.clientY - start;
        start = null;
        box.style.transition = '';
        box.style.transform = '';
        if (distance > 90) panel.requestClose();
        else if (distance < -30) panel.element.classList.add('expanded');
        else if (Math.abs(distance) < 5) panel.element.classList.toggle('expanded');
    };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
}

/** Kısa onay sorusu. onConfirm verilirse sonucu bekler, hata olursa pencere açık kalır. */
/** extra: sorunun altına eklenen alanlar; onConfirm panelin öğesini alır. */
export function ask({ title, text, extra, submitLabel, cancelLabel = 'Vazgeç', danger = false, onConfirm }) {
    return new Promise(resolve => {
        let answer = false;
        openPanel({
            kind: 'modal', title,
            body: html`<p class="lead">${text}</p>${extra}<p class="form-error" role="alert"></p>`,
            footer: html`
                <button type="button" class="btn" data-close>${cancelLabel}</button>
                <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok><span>${submitLabel}</span></button>`,
            onClose: () => resolve(answer),
            onMount(element, panel) {
                // Silme sorusunda Enter'a yanlışlıkla basmak kaydı silmemeli
                $(danger ? '.panel-foot [data-close]' : '[data-ok]', element).focus();
                $('[data-ok]', element).addEventListener('click', async event => {
                    const button = event.currentTarget;
                    if (panel.busy) return;
                    setBusy(panel, button, true);
                    try {
                        await onConfirm?.(element);
                        answer = true;
                        panel.busy = false;
                        panel.close();
                    } catch (error) {
                        $('.form-error', element).textContent = error.message;
                    } finally {
                        setBusy(panel, button, false);
                    }
                });
            }
        });
    });
}

export function setBusy(panel, button, busy) {
    if (panel) panel.busy = busy;
    button.setAttribute('aria-busy', busy);
    button.disabled = busy;
}

// ---------- Kısa bildirim ----------
let toastTimer;
export function toast(message, type = 'ok') {
    const box = $('#toast');
    setHtml(box, html`${icon({ ok: 'check', bad: 'alert', info: 'bell' }[type])}<span>${message}</span>`);
    box.className = `toast toast-${type}`;
    raiseToast(true);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.matches(':popover-open') && box.hidePopover(), type === 'bad' ? 7000 : 3800);
}

/** Bildirim, sonradan açılan pencerenin arkasında kalmasın diye yeniden en üste alınır. */
function raiseToast(show = false) {
    const box = $('#toast');
    const open = box.matches(':popover-open');
    if (open) box.hidePopover();
    if (open || show) box.showPopover();
}

// ---------- Açılır menü ----------
/** items: [etiket, simge, işlev, 'danger' | ''] */
export function openMenu(anchor, items, header) {
    if (anchor.getAttribute('aria-expanded') === 'true') return;
    const menu = document.createElement('div');
    menu.className = 'menu';
    menu.setAttribute('popover', 'auto');
    menu.setAttribute('role', 'menu');
    setHtml(menu, html`${header}${items.map(([label, iconName, , style], i) =>
        html`<button type="button" role="menuitem" class="${style || ''}" data-i="${i}">${icon(iconName)}<span>${label}</span></button>`)}`);
    (anchor.closest('dialog') || document.body).append(menu);
    anchor.setAttribute('aria-expanded', 'true');
    menu.showPopover();

    const at = anchor.getBoundingClientRect();
    const size = menu.getBoundingClientRect();
    const below = at.bottom + size.height + 12 < innerHeight;
    menu.style.top = `${below ? at.bottom + 6 : Math.max(8, at.top - size.height - 6)}px`;
    menu.style.left = `${Math.min(Math.max(8, at.right - size.width), innerWidth - size.width - 8)}px`;

    const buttons = $$('[role=menuitem]', menu);
    buttons[0]?.focus();
    menu.addEventListener('keydown', event => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        buttons[(buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length].focus();
    });
    menu.addEventListener('click', event => {
        const button = event.target.closest('[data-i]');
        if (!button) return;
        menu.hidePopover();
        items[button.dataset.i][2]();
    });
    menu.addEventListener('toggle', event => {
        if (event.newState !== 'closed') return;
        // Açan düğmeye basılarak kapatıldıysa aynı tıklama menüyü yeniden açmasın
        setTimeout(() => anchor.setAttribute('aria-expanded', 'false'));
        menu.remove();
    });
}
