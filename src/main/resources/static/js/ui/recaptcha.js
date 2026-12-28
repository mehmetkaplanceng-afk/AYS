let ready = null;

function loadScript() {
    ready ??= new Promise((resolve, reject) => {
        window.onRecaptchaLoad = resolve;
        const script = document.createElement('script');
        script.src = 'https://www.google.com/recaptcha/api.js?onload=onRecaptchaLoad&render=explicit&hl=tr';
        script.onerror = () => {
            ready = null;
            reject(new Error());
        };
        document.head.append(script);
    });
    return ready;
}

/** Google kutusu. Bir kutu tek anahtarla çizilir; anahtar değişirse yenisi çizilir. */
export class Recaptcha {
    constructor(box) {
        this.box = box;
        this.key = null;
        this.id = null;
    }

    async show(siteKey) {
        if (siteKey === this.key) return;
        this.key = siteKey;
        this.id = null;
        this.box.replaceChildren();
        if (!siteKey) return;
        try {
            await loadScript();
            if (this.key !== siteKey) return;
            const target = document.createElement('div');
            this.box.append(target);
            this.id = grecaptcha.render(target, { sitekey: siteKey, theme: document.documentElement.dataset.theme });
        } catch (_) {
            this.key = null;
            throw new Error('Robot doğrulaması yüklenemedi. Anahtarı, internet bağlantınızı ve reklam engelleyicinizi kontrol edin.');
        }
    }

    get token() {
        return this.id === null ? '' : grecaptcha.getResponse(this.id);
    }

    /** Google her doğrulamayı bir kez kabul eder. */
    reset() {
        if (this.id !== null) grecaptcha.reset(this.id);
    }
}
