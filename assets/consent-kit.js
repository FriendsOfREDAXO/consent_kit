/*!
 * Consent Kit – <consent-kit> und <consent-embed>
 * Friends Of REDAXO, MIT License – entwickelt von KLXM Crossmedia GmbH
 */
const configElement = document.getElementById('consent-kit-config');
const cfg = configElement ? JSON.parse(configElement.textContent || '{}') : null;

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = (url) => (/^(https?:)?\/\//i.test(url) || /^[/?#.]/.test(url) ? url : '#');
const fill = (text, values) => String(text ?? '').replace(/\{(\w+)\}/g, (m, key) => (key in values ? values[key] : m));
/**
 * Wie fill(), aber als HTML: Der Text wird maskiert, Platzhalter aus links werden zu <a>
 * ({label, url, external}). Ohne url bleibt nur die Beschriftung stehen.
 */
const fillHtml = (text, values, links) => String(text ?? '').split(/(\{\w+\})/).map((part) => {
    const link = /^\{\w+\}$/.test(part) ? links[part.slice(1, -1)] : null;
    if (!link) return esc(fill(part, values));
    if (!link.url) return esc(link.label);
    const target = link.external ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${esc(safeUrl(link.url))}"${target}>${esc(link.label)}</a>`;
}).join('');
const wildcard = (pattern) => new RegExp('^' + pattern.split('*').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');

/* ---------------------------------------------------------------- Kern --- */

const core = {
    cfg,
    services: new Map(),
    optional: [],
    loaded: new Set(),
    state: null,
    gpc: false,

    init() {
        for (const group of cfg.groups) {
            for (const service of group.services) {
                service.required = group.required;
                service.group = group.key;
                this.services.set(service.key, service);
                if (!group.required) this.optional.push(service);
            }
        }
        this.gpc = cfg.gpc !== 'ignore' && navigator.globalPrivacyControl === true;
        this.state = this.readCookie();
        if (this.state && this.state.e !== cfg.epoch) this.state = null;
    },

    readCookie() {
        const match = document.cookie.match(new RegExp('(?:^|; )' + cfg.cookie + '=([^;]*)'));
        if (!match) return null;
        try {
            const data = JSON.parse(decodeURIComponent(match[1]));
            return data && typeof data.id === 'string' ? { a: {}, r: {}, ...data } : null;
        } catch (e) {
            return null;
        }
    },

    has(key) {
        const service = this.services.get(key);
        if (!service) return false;
        if (service.required) return true;
        return !!this.state && this.state.a[key] === service.h;
    },

    accepted() {
        return this.optional.filter((s) => this.has(s.key)).map((s) => s.key);
    },

    /** Gibt es optionale Dienste, zu denen (in ihrer aktuellen Fassung) noch keine Entscheidung vorliegt? */
    needsDecision() {
        return this.optional.some((s) => !this.state || (this.state.a[s.key] !== s.h && this.state.r[s.key] !== s.h));
    },

    decide(keys, action) {
        const before = new Set(this.accepted());
        const accepted = {};
        const rejected = {};
        for (const service of this.optional) {
            (keys.includes(service.key) ? accepted : rejected)[service.key] = service.h;
        }
        this.state = {
            // Einwilligungs-ID nur mit Einstellung „Einwilligungs-ID im Cookie“ (DSK OH Digitale Dienste Rn. 84)
            id: cfg.withId ? (this.state?.id || uuid()) : '',
            e: cfg.epoch,
            rev: cfg.rev,
            ts: Math.floor(Date.now() / 1000),
            a: accepted,
            r: rejected,
        };

        if (cfg.preview) {
            this.emit('change', action);
            return;
        }
        const secure = location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = cfg.cookie + '=' + encodeURIComponent(JSON.stringify(this.state))
            + '; Max-Age=' + cfg.days * 86400 + '; Path=/; SameSite=Lax' + secure;

        const request = this.send({ id: this.state.id, action, accepted: Object.keys(accepted), gpc: this.gpc, lang: cfg.lang });

        const revoked = [...before].filter((key) => !accepted[key]);
        let needsReload = false;
        for (const key of revoked) {
            const service = this.services.get(key);
            run(service.jsRevoke, key + ' js_revoke');
            clearItems(service);
            needsReload = needsReload || this.loaded.has(key);
        }
        this.apply();
        this.emit('change', action);

        if (needsReload && cfg.reload) {
            Promise.race([request, new Promise((resolve) => setTimeout(resolve, 1500))]).then(() => location.reload());
        }
    },

    /**
     * Widerruf: alle Dienste stoppen, Cookie loeschen, protokollieren. Danach gilt
     * "keine Entscheidung" – der Hinweis erscheint beim naechsten Aufruf erneut.
     */
    withdraw() {
        const accepted = this.accepted();
        const had = this.state;
        for (const key of accepted) {
            const service = this.services.get(key);
            run(service.jsRevoke, key + ' js_revoke');
            clearItems(service);
        }
        this.state = null;
        document.cookie = cfg.cookie + '=; Max-Age=0; Path=/';
        try { sessionStorage.removeItem('consent_kit_dismissed'); } catch (e) { /* Storage gesperrt */ }
        const request = cfg.preview || !had ? Promise.resolve() : this.send({ id: had.id || '', action: 'withdraw', accepted: [], gpc: this.gpc, lang: cfg.lang });
        this.emit('change', 'withdraw');
        if (cfg.preview) return;
        Promise.race([request, new Promise((resolve) => setTimeout(resolve, 1500))]).then(() => location.reload());
    },

    /**
     * Schickt einen Eintrag ins Protokoll. Scheitert das (Netz, Server), kommt er in eine Warteschlange im
     * Local Storage und wird beim naechsten Seitenaufruf nachgereicht – der Nachweis bleibt lueckenlos.
     * Die Warteschlange haelt hoechstens 10 Eintraege und entsteht nur nach einer Handlung des Besuchers.
     */
    send(body) {
        return fetch(cfg.endpoint, {
            method: 'POST',
            credentials: 'same-origin',
            keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        }).then((response) => {
            // Nur nachreichen, was am Netz oder am Server scheiterte – eine abgelehnte Anfrage (4xx) bliebe abgelehnt.
            if (response.status >= 500) throw new Error(String(response.status));
            return response.ok ? response : null;
        }).catch(() => {
            try {
                const queue = JSON.parse(localStorage.getItem(PENDING) || '[]');
                queue.push(body);
                localStorage.setItem(PENDING, JSON.stringify(queue.slice(-10)));
            } catch (e) { /* Storage gesperrt */ }
            return null;
        });
    },

    /** Nachreichen, was beim letzten Mal nicht gespeichert werden konnte (Server setzt dabei keinen Cookie). */
    flushPending() {
        let queue = [];
        try {
            queue = JSON.parse(localStorage.getItem(PENDING) || '[]');
            if (!Array.isArray(queue) || !queue.length) return;
            localStorage.removeItem(PENDING);
        } catch (e) {
            return;
        }
        for (const body of queue) this.send({ ...body, replay: true });
    },

    /** Laedt alles, wofuer eine Einwilligung vorliegt. Mehrfach aufrufbar. */
    apply() {
        // Ohne Entscheidung gelten die Defaults aus dem <head>; ein verfruehtes update wuerde wait_for_update beenden.
        if (cfg.gcm && this.state && typeof window.gtag === 'function') {
            const update = {};
            for (const service of this.optional) {
                for (const signal of service.gcm) {
                    if (this.has(service.key)) update[signal] = 'granted';
                    else if (!(signal in update)) update[signal] = 'denied';
                }
            }
            if (Object.keys(update).length) window.gtag('consent', 'update', update);
        }
        for (const service of this.services.values()) {
            if (!this.has(service.key)) continue;
            if (!this.loaded.has(service.key)) {
                this.loaded.add(service.key);
                inject(service.head, document.head);
                inject(service.body, document.body);
                run(service.jsEvents, service.key + ' events');
            }
            run(service.jsAccept, service.key + ' js_accept');
        }
        this.activateScripts();
    },

    /** <script type="text/plain" data-consent="dienst"> im Seitenquelltext. */
    activateScripts(root = document) {
        for (const blocked of root.querySelectorAll('script[type="text/plain"][data-consent]')) {
            if (!this.has(blocked.dataset.consent)) continue;
            // Die Nonce der Seite nur fuer Scripts, die sie schon tragen (aus Template/Modul) – nicht fuer eingeschleuste.
            const script = cloneScript(blocked, nonce() !== '' && blocked.nonce === nonce());
            script.type = blocked.dataset.type || 'text/javascript';
            if (blocked.dataset.src) script.src = blocked.dataset.src;
            script.removeAttribute('data-consent');
            blocked.replaceWith(script);
        }
    },

    emit(name, action = null) {
        const detail = { accepted: this.accepted(), rejected: this.optional.filter((s) => !this.has(s.key)).map((s) => s.key), action };
        document.dispatchEvent(new CustomEvent('consentkit:' + name, { detail }));
        if (cfg.gcm && Array.isArray(window.dataLayer)) {
            window.dataLayer.push({ event: 'consentkit_' + name, consentkit: detail });
        }
    },
};

const PENDING = 'consent_kit_pending';

function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const nonce = () => document.querySelector('script[nonce]')?.nonce || '';
/** Nonce fuer das <style> im Shadow DOM, sonst sperrt style-src ohne 'unsafe-inline' das ganze CSS. */
const styleNonce = () => (nonce() ? ` nonce="${esc(nonce())}"` : '');

/*
 * CSS im Shadow DOM als Constructable Stylesheet: gilt auch bei style-src 'self' ohne Nonce (kein <style>).
 * Das Basis-CSS liegt in einer Ebene (@layer), damit das eigene Stylesheet (<link>, cssUrl) weiter gewinnt –
 * adoptierte Sheets stehen in der Kaskade sonst hinter dem <link>. Ohne Unterstuetzung: <style> mit Nonce wie bisher.
 */
const adoptedSheets = new Map();
const canAdopt = typeof CSSStyleSheet === 'function' && 'replaceSync' in CSSStyleSheet.prototype && 'adoptedStyleSheets' in Document.prototype;
function shadowCss(root, css) {
    if (canAdopt) {
        let sheet = adoptedSheets.get(css);
        try {
            if (!sheet) {
                sheet = new CSSStyleSheet();
                sheet.replaceSync(`@layer consent-kit {\n${css}\n}`);
                adoptedSheets.set(css, sheet);
            }
            root.adoptedStyleSheets = [sheet];
            return '';
        } catch { /* Rueckfall unten */ }
    }
    return `<style${styleNonce()}>${css}</style>`;
}

function run(code, label) {
    if (!code) return;
    // Als Inline-Script mit Nonce: laeuft auch unter CSP ohne 'unsafe-eval', gleicher Funktions-Scope wie new Function
    const marker = '__ck_run_' + Math.random().toString(36).slice(2);
    const script = document.createElement('script');
    if (nonce()) script.nonce = nonce();
    script.textContent = 'window[' + JSON.stringify(marker) + ']=1;try{(function(){\n' + code
        + '\n})()}catch(e){console.error(' + JSON.stringify('[consent-kit] ' + label) + ',e)}';
    document.head.append(script);
    script.remove();
    if (window[marker]) {
        delete window[marker];
        return;
    }
    // Inline-Script blockiert (CSP ohne passende Nonce): wie bisher
    try {
        new Function(code)();
    } catch (error) {
        console.error('[consent-kit] ' + label, error);
    }
}

function cloneScript(source, trusted = true) {
    const script = document.createElement('script');
    for (const attr of source.attributes) {
        if (attr.name !== 'nonce') script.setAttribute(attr.name, attr.value);
    }
    if (trusted && nonce()) script.nonce = nonce();
    script.textContent = source.textContent;
    // Dynamisch eingefuegte externe Scripts sind sonst async und verlieren ihre Reihenfolge.
    if (script.src && !source.hasAttribute('async')) script.async = false;
    return script;
}

function inject(html, target) {
    if (!html) return;
    const template = document.createElement('template');
    template.innerHTML = html;
    for (const script of template.content.querySelectorAll('script')) script.replaceWith(cloneScript(script));
    target.append(template.content);
}

function clearItems(service) {
    const host = location.hostname;
    const domains = ['', host, '.' + host];
    const parts = host.split('.');
    for (let i = 1; i < parts.length - 1; i++) domains.push('.' + parts.slice(i).join('.'));
    const cookieNames = document.cookie.split('; ').map((c) => c.split('=')[0]).filter(Boolean);

    for (const item of service.items) {
        const pattern = wildcard(item.name);
        // Namen ohne * treffen beim Loeschen auch angehaengte Kennungen: _pk_id → _pk_id.3.ab12 (Matomo), _ga → _ga_XYZ
        const variant = item.name.includes('*') ? null : new RegExp('^' + item.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[._-]');
        const matches = (name) => pattern.test(name) || (variant !== null && variant.test(name));
        if (item.type === 'cookie') {
            for (const name of cookieNames.filter((n) => matches(decodeURIComponent(n)))) {
                for (const domain of domains) {
                    document.cookie = name + '=; Max-Age=0; Path=/' + (domain ? '; Domain=' + domain : '');
                }
            }
        } else if (item.type === 'local_storage' || item.type === 'session_storage') {
            try {
                const storage = item.type === 'local_storage' ? localStorage : sessionStorage;
                Object.keys(storage).filter((k) => matches(k)).forEach((k) => storage.removeItem(k));
            } catch (e) { /* Storage gesperrt */ }
        }
    }
}

/* ----------------------------------------------------------------- CSS --- */

const baseCss = `
:host {
    /* Masseinheit fuer alle Groessen. Seiten mit html { font-size: 62.5% } setzen --ck-rem: 1.6rem,
       sonst schrumpft alles auf 62,5 % - auch die Mindest-Trefferflaeche. */
    --_rem: var(--ck-rem, 1rem);
    --_font: var(--ck-font, inherit);
    --_size: var(--ck-font-size, var(--_rem));
    --_line-height: var(--ck-line-height, 1.5);
    --_heading-size: var(--ck-heading-size, 1.2em);
    --_heading-weight: var(--ck-heading-weight, 700);
    --_small-size: var(--ck-small-size, .875em);
    --_bg: var(--ck-bg, #ffffff);
    --_text: var(--ck-text, #1a1a1a);
    --_muted: var(--ck-muted, #595959);
    --_border: var(--ck-border, #8c8c8c);
    --_line: var(--ck-line, #d9d9d9);
    --_scrollbar: var(--ck-scrollbar, var(--_border));
    --_accent: var(--ck-accent, #1d4ed8);
    --_btn-bg: var(--ck-button-bg, #1f2937);
    --_btn-text: var(--ck-button-text, #ffffff);
    --_btn-border: var(--ck-button-border, #1f2937);
    --_radius: var(--ck-radius, 12px);
    --_btn-radius: var(--ck-button-radius, 8px);
    --_shadow: var(--ck-shadow, 0 12px 40px rgba(0, 0, 0, .22));
    --_backdrop: var(--ck-backdrop, rgba(0, 0, 0, .55));
    /* Abstandsraster: eine Basis, alles andere leitet sich daraus ab. */
    --_space: var(--ck-space, calc(1.25 * var(--_rem)));
    --_gap: var(--ck-gap, calc(.6 * var(--_rem)));
    --_border-width: var(--ck-border-width, 1px);
    --_btn-padding: var(--ck-button-padding, calc(.55 * var(--_rem)) var(--_rem));
    --_btn-weight: var(--ck-button-weight, 600);
    --_btn-border-width: var(--ck-button-border-width, 2px);
    --_btn-transform: var(--ck-button-transform, none);
    --_btn-letter-spacing: var(--ck-button-letter-spacing, normal);
    /* Ohne eigene Hover-Werte bleibt es bei der Helligkeitsaenderung, siehe .btn:hover und syncHoverFilter(). */
    --_btn-hover-bg: var(--ck-button-hover-bg, var(--_btn-bg));
    --_btn-hover-text: var(--ck-button-hover-text, var(--_btn-text));
    --_btn-hover-border: var(--ck-button-hover-border, var(--_btn-border));
    --_btn-hover-filter: var(--ck-button-hover-filter, var(--_ck-auto-hover-filter, brightness(1.15)));
    /* Schwebende Schaltflaeche: ohne eigene Werte wie der Dialog. */
    --_trigger-bg: var(--ck-trigger-bg, var(--_bg));
    --_trigger-text: var(--ck-trigger-text, var(--_text));
    --_trigger-border: var(--ck-trigger-border, var(--_border));
    --_trigger-hover-bg: var(--ck-trigger-hover-bg, var(--_trigger-bg));
    --_trigger-hover-text: var(--ck-trigger-hover-text, var(--_trigger-text));
    --_trigger-hover-border: var(--ck-trigger-hover-border, var(--_trigger-border));
    /* Keks-Fuellung: ohne eigenen Wert wie der Hintergrund, also unsichtbar wie bisher. */
    --_trigger-icon-fill: var(--ck-trigger-icon-fill, var(--_trigger-bg));
    --_trigger-hover-icon-fill: var(--ck-trigger-hover-icon-fill, var(--ck-trigger-icon-fill, var(--_trigger-hover-bg)));
    --_switch-width: var(--ck-switch-width, calc(2.75 * var(--_rem)));
    --_switch-height: var(--ck-switch-height, calc(1.5 * var(--_rem)));
    --_group-radius: var(--ck-group-radius, 10px);
    --_backdrop-filter: var(--ck-backdrop-filter, none);
    --_tap: var(--ck-tap-size, calc(2.75 * var(--_rem)));
    color-scheme: light;
    font-family: var(--_font);
    font-size: var(--_size);
    line-height: var(--_line-height);
}
:host([theme="dark"]) { ${darkVars()} }
@media (prefers-color-scheme: dark) { :host([theme="auto"]) { ${darkVars()} } }
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
button { font: inherit; color: inherit; cursor: pointer; }
a { color: var(--_accent); text-underline-offset: .15em; }
:focus-visible { outline: 3px solid var(--_accent); outline-offset: 2px; border-radius: 4px; }
.btn {
    appearance: none; display: inline-flex; align-items: center; justify-content: center;
    min-height: var(--_tap); padding: var(--_btn-padding); text-align: center;
    font-weight: var(--_btn-weight); line-height: 1.25;
    text-transform: var(--_btn-transform); letter-spacing: var(--_btn-letter-spacing);
    color: var(--_btn-text); background: var(--_btn-bg);
    border: var(--_btn-border-width) solid var(--_btn-border); border-radius: var(--_btn-radius);
}
/*
 * Standard ist eine Helligkeitsaenderung, damit jede Farbkombination ohne Zutun einen Hover hat.
 * Eigene Hover-Farben ersetzen sie (je Thema, siehe syncHoverFilter()); --ck-button-hover-filter
 * setzt den Effekt ausdruecklich, none schaltet ihn ab.
 */
.btn:hover { filter: var(--_btn-hover-filter); background: var(--_btn-hover-bg); color: var(--_btn-hover-text); border-color: var(--_btn-hover-border); }
.btn:active { filter: brightness(.92); }
.foot, .placeholder { container-type: inline-size; }
.buttons { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--_gap); }
/* Entweder alle nebeneinander oder alle untereinander – nie eine Schaltflaeche allein in einer Zeile. */
@container (max-width: 36em) { .buttons { grid-template-columns: 1fr; } }
@media (forced-colors: active) {
    .btn, dialog, .track, .placeholder { border: 2px solid CanvasText; }
    .track::after { background: CanvasText; }
}
`;

function darkVars() {
    return `
    --_bg: var(--ck-dark-bg, #18181b);
    --_text: var(--ck-dark-text, #f4f4f5);
    --_muted: var(--ck-dark-muted, #b4b4bb);
    --_border: var(--ck-dark-border, #8e8e96);
    --_line: var(--ck-dark-line, #3f3f46);
    --_scrollbar: var(--ck-dark-scrollbar, var(--_border));
    --_accent: var(--ck-dark-accent, #93c5fd);
    --_btn-bg: var(--ck-dark-button-bg, #f4f4f5);
    --_btn-text: var(--ck-dark-button-text, #18181b);
    --_btn-border: var(--ck-dark-button-border, #f4f4f5);
    --_shadow: var(--ck-dark-shadow, 0 12px 40px rgba(0, 0, 0, .6));
    --_backdrop: var(--ck-dark-backdrop, rgba(0, 0, 0, .7));
    --_btn-hover-bg: var(--ck-dark-button-hover-bg, var(--_btn-bg));
    --_btn-hover-text: var(--ck-dark-button-hover-text, var(--_btn-text));
    --_btn-hover-border: var(--ck-dark-button-hover-border, var(--_btn-border));
    --_btn-hover-filter: var(--ck-dark-button-hover-filter, var(--ck-button-hover-filter, var(--_ck-auto-dark-hover-filter, brightness(1.15))));
    --_trigger-bg: var(--ck-dark-trigger-bg, var(--_bg));
    --_trigger-text: var(--ck-dark-trigger-text, var(--_text));
    --_trigger-border: var(--ck-dark-trigger-border, var(--_border));
    --_trigger-hover-bg: var(--ck-dark-trigger-hover-bg, var(--_trigger-bg));
    --_trigger-hover-text: var(--ck-dark-trigger-hover-text, var(--_trigger-text));
    --_trigger-hover-border: var(--ck-dark-trigger-hover-border, var(--_trigger-border));
    --_trigger-icon-fill: var(--ck-dark-trigger-icon-fill, var(--_trigger-bg));
    --_trigger-hover-icon-fill: var(--ck-dark-trigger-hover-icon-fill, var(--ck-dark-trigger-icon-fill, var(--_trigger-hover-bg)));
    color-scheme: dark;`;
}

/*
 * Eigene Hover-Farben ersetzen die Aufhellung (#26). Ob welche gesetzt sind, laesst sich in CSS nicht
 * abfragen; gelesen wird deshalb der berechnete Wert am Element - so zaehlen Werte aus dem Backend
 * ebenso wie solche aus dem Stylesheet der Seite. Je Thema getrennt: Hover-Farben nur fuer hell
 * lassen den dunklen Hover bei der Aufhellung.
 */
function syncHoverFilter(el) {
    el.style.removeProperty('--_ck-auto-hover-filter');
    el.style.removeProperty('--_ck-auto-dark-hover-filter');
    const style = getComputedStyle(el);
    const custom = (prefix) => ['bg', 'text', 'border'].some((part) => style.getPropertyValue(prefix + 'button-hover-' + part).trim() !== '');
    if (custom('--ck-')) el.style.setProperty('--_ck-auto-hover-filter', 'none');
    if (custom('--ck-dark-')) el.style.setProperty('--_ck-auto-dark-hover-filter', 'none');
}

const kitCss = baseCss + `
dialog {
    position: fixed; inset: auto; margin: 0; padding: 0; border: var(--_border-width) solid var(--_border);
    width: min(var(--ck-width, calc(30 * var(--_rem))), calc(100vw - calc(2 * var(--_rem)))); max-width: none;
    max-height: calc(100vh - calc(2 * var(--_rem)));
    max-height: calc(100dvh - calc(2 * var(--_rem))); overflow: hidden;
    color: var(--_text); background: var(--_bg);
    border-radius: var(--_radius); box-shadow: var(--_shadow);
    z-index: var(--ck-z, 2147483000);
}
dialog[open] { display: flex; flex-direction: column; }
dialog::backdrop { background: var(--_backdrop); backdrop-filter: var(--_backdrop-filter); }
/*
 * Inhaltshoehe ausdruecklich setzen: aeltere WebKit-Versionen (iOS/iPadOS) lassen den fixierten
 * Flex-Dialog mit inset: 0 sonst auf 0 px zusammenfallen.
 */
dialog.modal, dialog.settings { inset: 0; margin: auto; height: -webkit-fit-content; height: fit-content; }
dialog.settings { width: min(var(--ck-settings-width, calc(44 * var(--_rem))), calc(100vw - calc(2 * var(--_rem)))); }
/* Einstellungen als Off-Canvas: Seitenlage schlaegt die mittige Voreinstellung. */
dialog.settings.offcanvas { inset: auto; margin: 0; width: min(var(--ck-offcanvas-settings-width, var(--ck-offcanvas-width, calc(26 * var(--_rem)))), 100vw); }
dialog.box.bottom-left { left: var(--_rem); bottom: var(--_rem); }
dialog.box.bottom-right { right: var(--_rem); bottom: var(--_rem); }
dialog.box.top-left { left: var(--_rem); top: var(--_rem); }
dialog.box.top-right { right: var(--_rem); top: var(--_rem); }
/*
 * WCAG 2.2 SC 2.4.11 (Fokus nicht verdeckt): Die nicht-modale Box deckt auf schmalen Fenstern hoechstens die halbe Fensterhoehe ab
 * (mindestens 18rem, damit Text und Schaltflaechen Platz haben), der Text scrollt. Verdeckt sie trotzdem ein
 * fokussiertes Element der Seite, hilft das focusin-Ereignis unten (scrollen, sonst zusammenklappen).
 */
dialog.box.banner { --_box-max: min(calc(100vh - calc(2 * var(--_rem))), max(50vh, calc(18 * var(--_rem)))); max-height: var(--_box-max); }
@supports (height: 100dvh) {
    dialog.box.banner { --_box-max: min(calc(100dvh - calc(2 * var(--_rem))), max(50dvh, calc(18 * var(--_rem)))); }
}
/* Breite Fenster: Die Box belegt nur eine Ecke (hoechstens halbe Breite) und darf die volle Hoehe nutzen –
   verdeckten Fokus faengt das focusin-Ereignis ab. Die Halbhoehe gilt nur, wo die Box fast die ganze Breite einnimmt. */
@media (min-width: 60em) {
    dialog.box.banner { --_box-max: calc(100vh - calc(2 * var(--_rem))); }
    @supports (height: 100dvh) { dialog.box.banner { --_box-max: calc(100dvh - calc(2 * var(--_rem))); } }
}
dialog.box.banner .inner { max-height: calc(var(--_box-max) - calc(2 * var(--_border-width))); }
dialog.bar { left: 0; right: 0; width: 100%; border-radius: 0; border-width: var(--_border-width) 0 0; }
dialog.bar.bottom-left, dialog.bar.bottom-right { bottom: 0; }
dialog.bar.top-left, dialog.bar.top-right { top: 0; border-width: 0 0 var(--_border-width); }
/*
 * Off-Canvas: volle Hoehe an einer Seite. Die Ecken-Angabe aus "position" bestimmt die Seite,
 * damit dieselbe Einstellung fuer alle Layouts gilt.
 */
dialog.offcanvas {
    top: 0; bottom: 0; height: 100dvh; max-height: 100dvh;
    /* Auf schmalen Schirmen ueber die volle Breite – ein Rand neben einem randlosen Panel wirkt wie ein Fehler. */
    width: min(var(--ck-offcanvas-width, calc(26 * var(--_rem))), 100vw);
    border-radius: 0; border-width: 0;
}
dialog.offcanvas.bottom-left, dialog.offcanvas.top-left { left: 0; border-right-width: var(--_border-width); }
dialog.offcanvas.bottom-right, dialog.offcanvas.top-right { right: 0; border-left-width: var(--_border-width); }
/* Inhalt oben, Schaltflaechen unten – die Mitte scrollt, falls der Text lang ist. */
dialog.offcanvas .inner { height: 100%; max-height: 100%; }
dialog.offcanvas .body { flex: 1; }
dialog.bar .inner { width: min(calc(72 * var(--_rem)), 100%); margin: 0 auto; }
@media (min-width: 60rem) {
    dialog.bar:not(.settings) .inner { display: grid; grid-template-columns: 1fr auto; column-gap: calc(2 * var(--_rem)); align-items: center; }
    /* Im Raster begrenzt die Textspalte selbst, sonst waechst die Zeile ueber das Hoechstmass hinaus. */
    dialog.bar:not(.settings) .text { max-height: inherit; }
    dialog.bar:not(.settings) .foot { min-width: calc(38 * var(--_rem)); }
}
/*
 * Hoechstmass am Viewport statt max-height: 100%: Gegen die unbestimmte Hoehe des Dialogs loest
 * aelteres WebKit die Prozentangabe zu 0 auf. Die Ausnahme bildet Off-Canvas (feste Hoehe, s. o.).
 */
.inner {
    display: flex; flex-direction: column; min-height: 0;
    max-height: calc(100vh - calc(2 * var(--_rem)) - calc(2 * var(--_border-width)));
    max-height: calc(100dvh - calc(2 * var(--_rem)) - calc(2 * var(--_border-width)));
}
/*
 * Der Textbereich muss schrumpfen duerfen, sonst schiebt langer Inhalt (z. B. Gruppen im Hinweis)
 * die Schaltflaechen aus dem Dialog. Gescrollt wird in .body.
 */
.text { display: flex; flex-direction: column; min-height: 0; }
.head, .foot { padding: var(--_space) var(--_space) 0; }
.head { display: flex; align-items: flex-start; gap: calc(.75 * var(--_rem)); }
.head h2 { flex: 1; }
.close {
    flex: none; display: inline-flex; align-items: center; justify-content: center;
    width: var(--_tap); height: var(--_tap); margin: calc(-.6 * var(--_rem)) calc(-.6 * var(--_rem)) 0 0; padding: 0;
    color: var(--_muted); background: none; border: 0; border-radius: 50%;
}
.close:hover { color: var(--_text); background: var(--_line); }
.close svg { width: calc(1.25 * var(--_rem)); height: calc(1.25 * var(--_rem)); }
.foot { padding-bottom: var(--_space); border-top: var(--_border-width) solid var(--_line); padding-top: var(--_rem); }
.banner .foot { border-top: 0; padding-top: 0; }
.body { padding: calc(.75 * var(--_rem)) var(--_space) var(--_rem); overflow-y: auto; overscroll-behavior: contain; }
/*
 * Scrollbalken nur bei Bedarf (overflow auto), schmal und in eigener Farbe (Design: Scrollbalken, Breite).
 * Chrome, Safari, Edge: ::-webkit-scrollbar – bleibt auch bei macOS-Overlay-Balken sichtbar, solange gescrollt
 * werden kann. scrollbar-color nur fuer Firefox, sonst ignoriert Chrome die webkit-Regeln.
 */
.body::-webkit-scrollbar { width: var(--ck-scrollbar-size, 10px); }
.body::-webkit-scrollbar-track { background: transparent; }
.body::-webkit-scrollbar-thumb { background: var(--_scrollbar); background-clip: padding-box; border: 3px solid transparent; border-radius: var(--ck-scrollbar-size, 10px); }
.body::-webkit-scrollbar-thumb:hover { background-color: var(--_text); }
@supports (-moz-appearance: none) {
    .body { scrollbar-width: thin; scrollbar-color: var(--_scrollbar) transparent; }
}
/*
 * Scroll-Hinweis: Schatten oben/unten, solange es dort weitergeht (nur CSS). Die Abdeckungen wandern mit dem
 * Inhalt (local) und verdecken den Schatten am Anfang bzw. Ende; die Schatten bleiben am Rand (scroll).
 */
.body {
    --_scroll-shadow: color-mix(in srgb, var(--_text) 22%, transparent);
    background:
        linear-gradient(var(--_bg) 30%, transparent) center top / 100% calc(2.5 * var(--_rem)) no-repeat local,
        linear-gradient(transparent, var(--_bg) 70%) center bottom / 100% calc(2.5 * var(--_rem)) no-repeat local,
        radial-gradient(farthest-side at 50% 0, var(--_scroll-shadow), transparent) center top / 100% calc(.9 * var(--_rem)) no-repeat scroll,
        radial-gradient(farthest-side at 50% 100%, var(--_scroll-shadow), transparent) center bottom / 100% calc(.9 * var(--_rem)) no-repeat scroll;
}
h2 { margin: 0; font-size: var(--_heading-size); font-weight: var(--_heading-weight); line-height: 1.3; }
h2:focus { outline: none; }
h3 { margin: 0; font-size: 1em; }
p { margin: 0 0 calc(.75 * var(--_rem)); }
.muted, .links, .meta { color: var(--_muted); font-size: var(--_small-size); }
.links { display: flex; flex-wrap: wrap; gap: calc(.25 * var(--_rem)) var(--_rem); margin: 0 0 calc(.9 * var(--_rem)); padding: 0; list-style: none; }
/* Datenschutzerklaerung und Impressum immer sichtbar: unter den Schaltflaechen, nicht im scrollenden Bereich */
.foot .links { justify-content: center; align-items: center; gap: calc(.25 * var(--_rem)) calc(1.25 * var(--_rem)); margin: calc(.75 * var(--_rem)) 0 0; font-size: var(--ck-links-size, 1em); }
.foot .links a, .foot .links .more { display: inline-flex; align-items: center; min-height: 24px; color: var(--_accent); text-decoration: underline; text-underline-offset: .2em; }
.foot .links .more { padding: 0; font: inherit; background: none; border: 0; cursor: pointer; }
.foot .links a:hover, .foot .links .more:hover { text-decoration-thickness: 2px; }
.meta { margin: calc(.75 * var(--_rem)) 0 0; overflow-wrap: anywhere; }
.facts { display: var(--ck-embed-facts, block); font-size: .8em; line-height: 1.5; }
.facts a { color: inherit; text-decoration: underline; text-underline-offset: .15em; }
.notice { padding: calc(.6 * var(--_rem)) calc(.75 * var(--_rem)); border: var(--_border-width) solid var(--_border); border-radius: var(--_group-radius); font-size: .9em; }
.group { border: var(--_border-width) solid var(--_line); border-radius: var(--_group-radius); margin-bottom: var(--_gap); }
.group-head, .service-head { display: flex; align-items: center; gap: calc(.75 * var(--_rem)); }
.group-head h3 { flex: 1; }
.group:not(.plain) .group-head h3 { display: flex; }
.group-head { padding: calc(.35 * var(--_rem)) calc(.75 * var(--_rem)) calc(.35 * var(--_rem)) calc(.25 * var(--_rem)); }
.group > .muted { margin: 0; padding: 0 calc(.75 * var(--_rem)) calc(.7 * var(--_rem)) calc(2.45 * var(--_rem)); }
/* Gruppen im Hinweis: ohne Aufklapp-Schaltflaeche buendig zum Text einruecken. */
.group.plain .group-head { padding: calc(.5 * var(--_rem)) calc(.75 * var(--_rem)); min-height: var(--_tap); }
.group.plain .group-head h3 { font-weight: 600; }
.group.plain .group-head .count { font-weight: 400; color: var(--_muted); font-size: var(--_small-size); }
.group.plain > .muted { padding-left: calc(.75 * var(--_rem)); }
.expand {
    flex: 1; display: flex; align-items: center; gap: calc(.5 * var(--_rem)); min-height: var(--_tap); padding: calc(.25 * var(--_rem)) calc(.5 * var(--_rem));
    text-align: left; font-weight: 600; background: none; border: 0; border-radius: 6px;
}
.expand .count { font-weight: 400; color: var(--_muted); font-size: var(--_small-size); }
.chev { flex: none; width: calc(.55 * var(--_rem)); height: calc(.55 * var(--_rem)); margin: 0 calc(.3 * var(--_rem)); border: solid currentColor; border-width: 0 2px 2px 0; transform: rotate(-45deg); }
[aria-expanded="true"] > .chev { transform: rotate(45deg); }
.always { font-size: var(--_small-size); color: var(--_muted); white-space: nowrap; }
.services { border-top: var(--_border-width) solid var(--_line); }
.service { padding: calc(.7 * var(--_rem)) calc(.75 * var(--_rem)); }
.service + .service { border-top: var(--_border-width) solid var(--_line); }
.service-head .name { flex: 1; font-weight: 600; }
.service p { margin: calc(.25 * var(--_rem)) 0 calc(.35 * var(--_rem)); font-size: .925em; }
.more { padding: calc(.2 * var(--_rem)) 0; min-height: var(--_tap); background: none; border: 0; font-size: var(--_small-size); color: var(--_accent); text-decoration: underline; text-underline-offset: .15em; }
.details { margin-top: calc(.5 * var(--_rem)); font-size: var(--_small-size); }
.details dl { display: grid; grid-template-columns: auto 1fr; gap: calc(.2 * var(--_rem)) calc(.75 * var(--_rem)); margin: 0 0 calc(.6 * var(--_rem)); }
.details dt { color: var(--_muted); }
.details dd { margin: 0; overflow-wrap: anywhere; }
.table { overflow-x: auto; border: var(--_border-width) solid var(--_line); border-radius: var(--_group-radius); }
table { width: 100%; border-collapse: collapse; }
caption { text-align: left; padding: calc(.45 * var(--_rem)) calc(.6 * var(--_rem)); font-weight: 600; }
th, td { padding: calc(.4 * var(--_rem)) calc(.6 * var(--_rem)); text-align: left; vertical-align: top; border-top: var(--_border-width) solid var(--_line); }
th { color: var(--_muted); font-weight: 600; white-space: nowrap; }
td:first-child { min-width: calc(9 * var(--_rem)); overflow-wrap: break-word; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .95em; }
.switch { flex: none; position: relative; display: inline-flex; align-items: center; min-height: var(--_tap); cursor: pointer; }
.switch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.track { position: relative; width: var(--_switch-width); height: var(--_switch-height); border-radius: var(--_rem); border: 2px solid var(--_border); background: transparent; }
.track::after { content: ""; position: absolute; top: 2px; left: 2px; width: calc(var(--_switch-height) - calc(.5 * var(--_rem))); height: calc(var(--_switch-height) - calc(.5 * var(--_rem))); border-radius: 50%; background: var(--_border); }
input:checked + .track { background: var(--_accent); border-color: var(--_accent); }
input:checked + .track::after { left: calc(100% - (var(--_switch-height) - calc(.5 * var(--_rem))) - 2px); background: var(--_bg); }
input:indeterminate + .track::after { left: calc(50% - calc(.5 * var(--_rem))); border-radius: 3px; height: calc(.3 * var(--_rem)); top: calc(50% - calc(.15 * var(--_rem))); background: var(--_accent); }
input:focus-visible + .track { outline: 3px solid var(--_accent); outline-offset: 2px; }
.trigger {
    position: fixed; z-index: var(--ck-z, 2147483000); display: inline-flex; align-items: center; justify-content: center;
    width: var(--ck-trigger-size, var(--_tap)); height: var(--ck-trigger-size, var(--_tap)); padding: 0;
    color: var(--_trigger-text); background: var(--_trigger-bg);
    border: var(--_border-width) solid var(--_trigger-border); border-radius: var(--ck-trigger-radius, 50%);
    box-shadow: var(--ck-trigger-shadow, 0 2px 10px rgba(0, 0, 0, .18));
}
.trigger:hover { color: var(--_trigger-hover-text); background: var(--_trigger-hover-bg); border-color: var(--_trigger-hover-border); }
.trigger.bottom-left { left: var(--_rem); bottom: var(--_rem); }
.trigger.bottom-right { right: var(--_rem); bottom: var(--_rem); }
.trigger svg, .trigger img { width: var(--ck-trigger-icon-size, min(calc(1.4 * var(--_rem)), calc(.6 * var(--ck-trigger-size, var(--_tap))))); height: auto; aspect-ratio: 1; }
.trigger svg path:first-child { fill: var(--_trigger-icon-fill); }
.trigger:hover svg path:first-child { fill: var(--_trigger-hover-icon-fill); }
/* Nur der Keks: kein Kreis, die Trefferflaeche bleibt. Der Schatten am Symbol haelt es auf jedem Untergrund sichtbar. */
:host([trigger-style="cookie"]) .trigger, :host([trigger-style="cookie"]) .trigger:hover { background: none; border-color: transparent; box-shadow: none; }
.trigger img { object-fit: contain; pointer-events: none; }
:host([trigger-style="cookie"]) .trigger svg, :host([trigger-style="cookie"]) .trigger img {
    width: var(--ck-trigger-icon-size, calc(.85 * var(--ck-trigger-size, var(--_tap))));
    filter: drop-shadow(var(--ck-trigger-icon-shadow, 0 1px 2px rgba(0, 0, 0, .35)));
}
@media (prefers-reduced-motion: no-preference) {
    dialog[open] { animation: ck-in .2s ease-out; }
    dialog.offcanvas.bottom-left[open], dialog.offcanvas.top-left[open] { animation: ck-in-left .25s ease-out; }
    dialog.offcanvas.bottom-right[open], dialog.offcanvas.top-right[open] { animation: ck-in-right .25s ease-out; }
    .track::after, .chev { transition: left .15s, transform .15s; }
    /* Feste Laenge statt var(): aeltere WebKit-Versionen werten Custom Properties in Keyframes nicht aus. */
    @keyframes ck-in { from { opacity: 0; transform: translateY(.5rem); } }
    @keyframes ck-in-left { from { transform: translateX(-100%); } }
    @keyframes ck-in-right { from { transform: translateX(100%); } }
}
@media (max-width: 30rem) {
    .settings .foot { padding: calc(.6 * var(--_rem)) calc(.9 * var(--_rem)) calc(.75 * var(--_rem)); }
    .settings .buttons { gap: calc(.4 * var(--_rem)); }
    .settings .head { padding: var(--_rem) calc(.9 * var(--_rem)) 0; }
    .settings .body { padding: calc(.6 * var(--_rem)) calc(.9 * var(--_rem)) calc(.75 * var(--_rem)); }
    /* Tabelle als Liste: kein horizontales Scrollen auf dem Telefon. */
    .table { overflow: visible; border: 0; }
    table, tbody, tr, td { display: block; }
    thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    caption { display: block; padding-left: 0; }
    tr { padding: calc(.5 * var(--_rem)) calc(.6 * var(--_rem)); border: var(--_border-width) solid var(--_line); border-radius: var(--_group-radius); }
    tr + tr { margin-top: calc(.4 * var(--_rem)); }
    td { padding: calc(.1 * var(--_rem)) 0; border: 0; }
    td::before { content: attr(data-label) ": "; color: var(--_muted); }
    td:first-child { min-width: 0; font-weight: 600; }
    td:first-child::before { content: none; }
    dialog.box { left: calc(.5 * var(--_rem)) !important; right: calc(.5 * var(--_rem)) !important; width: auto; }
    .group > .muted { padding-left: calc(.75 * var(--_rem)); }
}
`;

const embedCss = baseCss + `
:host { display: block; }
/*
 * Die Mindesthoehe sitzt am Host, nicht am Platzhalter: Dort wuerde sie ueber aspect-ratio
 * zur Mindestbreite (14rem * 16/9 = 398px) und den Platzhalter auf schmalen Schirmen ueber
 * den Rand schieben. Der Platzhalter waechst mit, wenn sein Inhalt nicht ins Seitenverhaeltnis
 * passt (kein overflow, damit die automatische Mindesthoehe den Inhalt einschliesst).
 */
:host(:not([loaded])) { display: flex; flex-direction: column; min-height: var(--ck-embed-min-height, calc(14 * var(--_rem))); }
:host([loaded]) .placeholder { display: none; }
.placeholder {
    flex: 1 0 auto; min-width: 0;
    display: flex; flex-direction: column; justify-content: center; gap: var(--_gap);
    aspect-ratio: var(--ck-embed-ratio, 16 / 9); padding: var(--ck-embed-padding, var(--_space));
    color: var(--_text); background: var(--_bg); text-align: var(--ck-embed-align, center);
    border: var(--_border-width) solid var(--_border); border-radius: var(--ck-embed-radius, var(--_radius));
}
.placeholder > * { width: min(var(--ck-embed-width, calc(36 * var(--_rem))), 100%); margin-inline: auto; }
/* Anordnung der Schaltflaechen (Design: nebeneinander, untereinander, automatisch); schmal immer untereinander */
.placeholder .buttons { grid-template-columns: var(--ck-embed-buttons, repeat(3, 1fr)); justify-content: var(--ck-embed-align, center); }
@container (max-width: 36em) { .placeholder .buttons { grid-template-columns: 1fr; } }
h3 { margin: 0; font-size: 1.05em; }
p { margin: 0; font-size: .925em; color: var(--_muted); }
/* Vorschaubild (Attribut poster): Bild mit dunkler Abdeckung, Text und Links hell (Kontrast) */
/* clip-path statt overflow: hidden – sonst greift die Mindesthoehe aus aspect-ratio nicht mehr und schmale Platzhalter schneiden Titel und Schaltflaechen ab */
.placeholder.poster { position: relative; isolation: isolate; clip-path: inset(0 round var(--ck-embed-radius, var(--_radius))); color: #fff; border-color: transparent; background: #222; }
/* Bild und Abdunklung als eigene Ebenen: Abdunklung (--ck-embed-overlay, 0–1) und Unschaerfe (--ck-embed-blur) im Design */
.placeholder.poster::before { content: ''; position: absolute; z-index: -2; inset: calc(-2 * var(--ck-embed-blur, 0px)); background: var(--_poster) center / cover no-repeat; filter: blur(var(--ck-embed-blur, 0px)); }
.placeholder.poster::after { content: ''; position: absolute; z-index: -1; inset: 0; background: linear-gradient(rgba(0, 0, 0, calc(var(--ck-embed-overlay, .67) - .05)), rgba(0, 0, 0, calc(var(--ck-embed-overlay, .67) + .05))); }
.placeholder.poster p, .placeholder.poster a { color: #fff; }
.notice { padding: calc(.6 * var(--_rem)) calc(.75 * var(--_rem)); border: var(--_border-width) dashed var(--_border); border-radius: var(--_group-radius); }
`;

/*
 * Eigenes Stylesheet im Shadow DOM. Als <link> statt adoptedStyleSheets, damit die Datei
 * keinen CORS-Header braucht und der Browser sie normal cachen kann. Das Basis-CSS liegt in der
 * Ebene consent-kit (siehe shadowCss), die Datei ohne Ebene gewinnt damit immer.
 */
function customStyle() {
    return cfg.cssUrl ? `<link rel="stylesheet" href="${esc(cfg.cssUrl)}">` : '';
}

/* Eigenes Symbol als Bild: Eine SVG-Datei laeuft so nie als Markup im Shadow DOM. */
function triggerIcon(url) {
    return url ? `<img src="${esc(safeUrl(url))}" alt="" draggable="false">` : cookieIcon;
}

const cookieIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M21 12.3A9 9 0 1 1 11.7 3a4 4 0 0 0 4.6 4.7A4 4 0 0 0 21 12.3Z"/><path d="M8.5 9.5h.01M8 14.5h.01M12.5 12.5h.01M13 17h.01M16.5 14h.01"/></svg>';

/**
 * Bringt der Dienst eigenen Code mit, der nach der Einwilligung läuft? Solche Dienste
 * (Analytics, Pixel, Tag Manager) brauchen die Abfrage beim Seitenaufruf, weil sie sonst
 * nie zum Zug kämen. Reine Embed-Dienste haben hier nichts stehen – sie laufen über den
 * Platzhalter.
 */
function loadsOnConsent(service) {
    return ['head', 'body', 'jsAccept', 'jsEvents'].some((field) => (service[field] || '').trim() !== '');
}

/* ------------------------------------------------------- Eigenes Markup --- */

/*
 * Statt des eingebauten Dialogs zeigt <consent-kit> Hinweis bzw. Einstellungen aus der Seite, wenn es dort
 * [data-consent-kit="banner"] bzw. [data-consent-kit="settings"] gibt (z. B. aus dem Fragment
 * consent_kit/own_markup.php). Wann was erscheint, Protokoll, GPC und Fassungen der Dienste bleiben beim Kit.
 *
 * Pflichtfunktionen werden geprueft: Hinweis mit "Alle akzeptieren", "Alle ablehnen" und Weg zu den
 * Einstellungen (oder Speichern mit Auswahl), Einstellungen mit Speichern und einer Wahl fuer jeden optionalen
 * Dienst (Schalter fuer Dienst oder Gruppe). Fehlt etwas, warnt die Konsole und der eingebaute Dialog erscheint.
 */
const OWN_ACTION = '[data-consent-kit-action]';
const ownWarned = new Set();

function ownView(view) {
    const element = document.querySelector(`[data-consent-kit="${view}"]`);
    if (!element) return null;
    const has = (action) => !!element.querySelector(`[data-consent-kit-action="${action}"]`);
    const missing = [];
    if (view === 'banner') {
        if (!has('accept')) missing.push('data-consent-kit-action="accept"');
        if (!has('reject')) missing.push('data-consent-kit-action="reject"');
        if (!has('settings') && !has('save')) missing.push('data-consent-kit-action="settings"');
    } else if (!has('save')) {
        missing.push('data-consent-kit-action="save"');
    }
    if (view === 'settings' || has('save')) {
        for (const service of core.optional) {
            const choosable = element.querySelector(`input[data-consent-kit-service="${CSS.escape(service.key)}"], input[data-consent-kit-group="${CSS.escape(service.group)}"]`);
            if (!choosable) missing.push(`data-consent-kit-service="${service.key}"`);
        }
    }
    if (!missing.length) return element;
    if (!ownWarned.has(view)) {
        ownWarned.add(view);
        console.warn(`[consent-kit] Eigenes Markup „${view}“ unvollständig, es fehlt: ${missing.join(', ')}. Der eingebaute Dialog wird verwendet.`);
    }
    return null;
}

/** consentkit:show / consentkit:hide – abbrechbar, damit z. B. ein Modal des Frameworks die Anzeige übernimmt. */
function ownEvent(name, view, element) {
    return document.dispatchEvent(new CustomEvent('consentkit:' + name, { cancelable: true, detail: { view, element } }));
}


/* ---------------------------------------------------------- <consent-kit> --- */

class ConsentKitElement extends HTMLElement {
    /** Nach geaenderten Variablen am Element (Design-Vorschau) erneut aufrufen. */
    syncDesign() { syncHoverFilter(this); }

    /** Symbol der schwebenden Schaltflaeche tauschen (Design-Vorschau); leer = eingebauter Keks. */
    setTriggerIcon(url) { if (this.trigger) this.trigger.innerHTML = triggerIcon(url); }

    connectedCallback() {
        if (this.shadowRoot || !cfg) return;
        this.attachShadow({ mode: 'open' });
        this.view = null;
        this.expanded = new Set();
        this.selection = new Set();
        if (!this.hasAttribute('theme')) this.setAttribute('theme', cfg.theme);
        if (!this.hasAttribute('trigger-style')) this.setAttribute('trigger-style', cfg.triggerStyle || 'circle');
        if (cfg.lang) this.setAttribute('lang', cfg.lang.replace('_', '-'));
        for (const [name, value] of Object.entries(cfg.cssVars || {})) {
            if (name.startsWith('--ck-')) this.style.setProperty(name, value);
        }
        syncHoverFilter(this);
        this.shadowRoot.innerHTML = `${shadowCss(this.shadowRoot, kitCss)}${customStyle()}<dialog part="dialog" aria-labelledby="ck-title"></dialog><button type="button" class="trigger ${esc(cfg.triggerPosition)}" part="trigger" hidden aria-label="${esc(cfg.texts.trigger)}" title="${esc(cfg.texts.trigger)}">${triggerIcon(cfg.triggerIcon)}</button>`;
        this.dialog = this.shadowRoot.querySelector('dialog');
        this.trigger = this.shadowRoot.querySelector('.trigger');

        // Nach dem Zusammenklappen (siehe minimize()) oeffnet die Schaltflaeche wieder den Hinweis.
        this.trigger.addEventListener('click', () => {
            const view = this.minimized ? 'banner' : 'settings';
            this.minimized = false;
            this.open(view);
        });
        this.dialog.addEventListener('click', (event) => this.onClick(event));
        this.dialog.addEventListener('change', (event) => this.onChange(event));
        this.dialog.addEventListener('cancel', (event) => {
            event.preventDefault();
            if (this.view === 'settings' || cfg.dismiss) this.dismiss();
        });
        // Nicht-modale Hinweise bekommen kein cancel-Ereignis.
        this.dialog.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !this.dialog.matches(':modal') && cfg.dismiss) this.dismiss();
        });

        if (!core.optional.length) {
            this.updateTrigger();
        } else if (core.needsDecision()) {
            if (core.gpc && cfg.gpc === 'reject' && !core.state) {
                core.decide([], 'gpc');
                this.updateTrigger();
            } else if (this.wasDismissed() && !cfg.preview) {
                this.updateTrigger();
            } else if (this.suppressed()) {
                this.updateTrigger();
            } else {
                this.open('banner');
            }
        } else {
            this.updateTrigger();
        }
    }

    get layout() {
        const layout = this.getAttribute('layout') || cfg.layout;
        // Datenschutz und Impressum muessen ohne Entscheidung lesbar sein. Mit Schliessen-Schaltflaeche
        // ist das gegeben; nur ein erzwungener Dialog weicht dort auf die Box aus.
        return cfg.quiet && layout === 'modal' && !cfg.dismiss ? 'box' : layout;
    }

    open(view = 'settings') {
        if (view === 'settings' && this.view !== 'settings') {
            this.selection = new Set(core.accepted());
            this.returnFocus = document.activeElement;
        } else if (view === 'banner' && this.view !== 'banner') {
            // Ohne vorliegende Entscheidung ist nichts ausgewaehlt; eine frueher getroffene wird uebernommen.
            this.selection = new Set(core.accepted());
        }
        const own = ownView(view);
        if (this.own && this.own !== own) this.hideOwn();
        if (own) {
            this.openOwn(view, own);
            return;
        }
        this.view = view;
        this.minimized = false;
        const modal = view === 'settings' || this.layout === 'modal';
        if (this.dialog.open) this.dialog.close();
        this.dialog.removeAttribute('open');
        this.dialog.style.removeProperty('height');
        // Off-Canvas behaelt seine Form auch fuer die Einstellungen, sonst spraenge der Dialog in die Mitte.
        const offcanvas = this.layout === 'offcanvas';
        this.dialog.className = (view === 'settings' ? 'settings' + (offcanvas ? ' offcanvas' : '') : this.layout + ' banner') + ' ' + (this.getAttribute('position') || cfg.position);
        this.dialog.innerHTML = view === 'settings' ? this.settingsHtml() : this.bannerHtml();
        this.trigger.hidden = true;
        if (modal) {
            this.dialog.setAttribute('aria-modal', 'true');
            this.dialog.showModal();
            document.documentElement.style.setProperty('overflow', 'hidden');
            this.dialog.querySelector('h2').focus();
            this.ensureVisible();
        } else {
            // Attribut statt show(): der nicht-modale Hinweis soll beim Seitenaufruf keinen Fokus an sich ziehen.
            this.dialog.setAttribute('aria-modal', 'false');
            this.dialog.setAttribute('open', '');
            document.documentElement.style.removeProperty('overflow');
        }
        // Im Hinweis mit Gruppen ist bewusst nichts vorausgewaehlt: keine Vorab-Einwilligung.
        if (view === 'settings' || this.withGroups) this.syncSwitches();
    }

    /**
     * Absicherung gegen Layoutfehler einzelner Browser: Faellt der modale Dialog trotz Inhalt
     * zusammen, bekommt er seine Inhaltshoehe ausdruecklich. Hilft auch das nicht, oeffnet er
     * sich nicht-modal – ein unsichtbarer Dialog darf die Seite nie sperren.
     */
    ensureVisible() {
        const dialog = this.dialog;
        requestAnimationFrame(() => {
            if (!dialog.open || dialog.getBoundingClientRect().height >= 40) return;
            // Erst die volle Hoehe, dann auf den Bedarf des scrollenden Textbereichs verkleinern.
            const max = window.innerHeight - 32;
            dialog.style.height = max + 'px';
            const inner = dialog.querySelector('.inner');
            const body = dialog.querySelector('.body');
            if (inner && body) {
                let needed = dialog.offsetHeight - dialog.clientHeight + body.scrollHeight - body.clientHeight;
                for (const child of inner.children) needed += child.offsetHeight;
                dialog.style.height = Math.min(max, needed) + 'px';
            }
            requestAnimationFrame(() => {
                if (!dialog.open || dialog.getBoundingClientRect().height >= 40) return;
                dialog.style.removeProperty('height');
                dialog.close();
                dialog.setAttribute('aria-modal', 'false');
                dialog.show();
                document.documentElement.style.removeProperty('overflow');
            });
        });
    }

    close() {
        this.hideOwn();
        this.dialog.style.removeProperty('height');
        if (this.dialog.open) this.dialog.close();
        this.dialog.removeAttribute('open');
        this.dialog.innerHTML = '';
        this.view = null;
        document.documentElement.style.removeProperty('overflow');
        this.updateTrigger();
        if (this.returnFocus && this.returnFocus !== this && this.returnFocus !== document.body && this.returnFocus.isConnected) this.returnFocus.focus();
        else if (!this.trigger.hidden) this.trigger.focus({ preventScroll: true });
        this.returnFocus = null;
    }

    /** Hinweis bzw. Einstellungen aus eigenem Markup zeigen (siehe ownView()). */
    openOwn(view, element) {
        if (this.dialog.open || this.dialog.hasAttribute('open')) {
            this.dialog.close();
            this.dialog.removeAttribute('open');
            this.dialog.innerHTML = '';
            document.documentElement.style.removeProperty('overflow');
        }
        this.view = view;
        this.minimized = false;
        this.trigger.hidden = true;
        const shown = this.own === element;
        this.own = element;
        this.syncOwn();
        if (shown) return;
        element.dataset.consentKitView = 'open';
        if (ownEvent('show', view, element)) {
            element.hidden = false;
            if (element instanceof HTMLDialogElement && !element.open) {
                // Einstellungen modal wie im eingebauten Dialog; der Hinweis nur mit data-consent-kit-modal.
                // Attribut statt show(): der nicht-modale Hinweis soll beim Seitenaufruf keinen Fokus an sich ziehen.
                if (view === 'settings' || element.hasAttribute('data-consent-kit-modal')) element.showModal();
                else element.setAttribute('open', '');
            }
        }
        if (element instanceof HTMLDialogElement && !element.consentKitCancel) {
            element.consentKitCancel = true;
            element.addEventListener('cancel', (event) => {
                event.preventDefault();
                if (this.own === element && (this.view === 'settings' || cfg.dismiss)) this.dismiss();
            });
        }
        // Einstellungen holen den Fokus (wie der eingebaute Dialog), der Hinweis nicht.
        if (view === 'settings') {
            const target = element.querySelector('[data-consent-kit-focus], [autofocus]') || element;
            if (target === element && !element.hasAttribute('tabindex')) element.tabIndex = -1;
            target.focus({ preventScroll: true });
        }
    }

    hideOwn() {
        const element = this.own;
        if (!element) return;
        this.own = null;
        delete element.dataset.consentKitView;
        if (ownEvent('hide', this.view, element)) {
            if (element instanceof HTMLDialogElement && element.open) element.close();
            element.hidden = true;
        }
    }

    /** Schalter im eigenen Markup auf die Auswahl setzen; Gruppen ganz, teilweise oder gar nicht an. */
    syncOwn() {
        if (!this.own) return;
        // data-consent-kit-if="decided" (z. B. Widerruf) bzw. "gpc" (Hinweis auf das Browser-Signal)
        for (const element of this.own.querySelectorAll('[data-consent-kit-if]')) {
            const condition = element.dataset.consentKitIf;
            element.hidden = !(condition === 'decided' ? !!core.state : condition === 'gpc' ? core.gpc : false);
        }
        for (const input of this.own.querySelectorAll('input[data-consent-kit-service]')) {
            const service = core.services.get(input.dataset.consentKitService);
            input.checked = !!service && (service.required || this.selection.has(service.key));
            if (service?.required) input.disabled = true;
        }
        for (const input of this.own.querySelectorAll('input[data-consent-kit-group]')) {
            const group = cfg.groups.find((g) => g.key === input.dataset.consentKitGroup);
            if (!group) continue;
            if (group.required) {
                input.checked = true;
                input.disabled = true;
                continue;
            }
            const on = group.services.filter((s) => this.selection.has(s.key)).length;
            input.checked = on > 0 && on === group.services.length;
            input.indeterminate = on > 0 && on < group.services.length;
        }
    }

    ownChange(input) {
        const group = cfg.groups.find((g) => g.key === input.dataset.consentKitGroup);
        if (group && !group.required) {
            for (const service of group.services) {
                input.checked ? this.selection.add(service.key) : this.selection.delete(service.key);
            }
        } else if (input.dataset.consentKitService && core.optional.some((s) => s.key === input.dataset.consentKitService)) {
            input.checked ? this.selection.add(input.dataset.consentKitService) : this.selection.delete(input.dataset.consentKitService);
        }
        this.syncOwn();
    }

    /** Schaltflaechen mit data-consent-kit-action – im eigenen Markup oder sonst auf der Seite. */
    ownAction(action) {
        switch (action) {
            case 'settings': this.open('settings'); break;
            // Schliessen ohne Entscheidung nur, wo der eingebaute Dialog es auch erlaubt (Einstellung „Schließen erlaubt“).
            case 'close': if (this.view === 'settings' || (this.view && cfg.dismiss)) this.dismiss(); break;
            case 'withdraw': core.withdraw(); this.close(); break;
            case 'accept': this.finish(core.optional.map((s) => s.key), 'accept_all'); break;
            case 'reject': this.finish([], 'reject_all'); break;
            case 'save': this.finish([...this.selection], 'custom'); break;
            default: console.warn(`[consent-kit] Unbekannte Aktion „${action}“.`);
        }
    }

    /**
     * Klappt den offenen Hinweis zur schwebenden Schaltflaeche zusammen – ohne Entscheidung und ohne ihn fuer
     * die Sitzung auszublenden. Fuer WCAG 2.2 SC 2.4.11, wenn er ein fokussiertes Element verdeckt.
     */
    minimize() {
        if (this.view !== 'banner' || this.own) return;
        this.dialog.style.removeProperty('height');
        if (this.dialog.open) this.dialog.close();
        this.dialog.removeAttribute('open');
        this.dialog.innerHTML = '';
        this.view = null;
        this.minimized = true;
        document.documentElement.style.removeProperty('overflow');
        this.updateTrigger();
    }

    /**
     * Schliessen ohne Entscheidung: nichts wird geladen. Der Hinweis bleibt fuer diese
     * Browser-Sitzung ausgeblendet; die Einstellungen sind ueber Schaltflaeche oder Link erreichbar.
     */
    dismiss() {
        if (this.view === 'settings' && core.needsDecision() && !this.wasDismissed()) {
            this.open('banner');
            return;
        }
        if (core.needsDecision()) {
            try { sessionStorage.setItem('consent_kit_dismissed', String(cfg.rev)); } catch (e) { /* Storage gesperrt */ }
        }
        this.close();
    }

    /**
     * Soll der Hinweis beim Seitenaufruf unterdrückt werden?
     *
     * embedOnly – „Hinweis nur, wenn nötig“: Es sind nur Dienste aktiv, die ausschließlich über
     *             Einbettungen mit Platzhalter laden; vor der Einwilligung lädt nichts.
     *
     * never     – immer unterdrücken; der Einstieg läuft über Platzhalter, schwebende
     *             Schaltfläche oder einen eigenen Link.
     * on_demand – nur zeigen, wenn auf dieser Seite ein gesperrter Inhalt steht, also ein
     *             <consent-embed>, dessen Dienst noch keine Einwilligung hat. Dienste, die
     *             von sich aus laden (Scripts im <head>), sind davon unberührt: Sie
     *             erzwingen weiterhin die Abfrage, sonst würde ohne Einwilligung geladen.
     */
    suppressed() {
        if (cfg.preview) return false;
        // „Hinweis nur, wenn nötig“ (Cache.php: embedOnly): Alle optionalen Dienste laden nur über
        // Platzhalter – die Einwilligung holt der Platzhalter am Inhalt ein, die Einstellungen bleiben
        // über Schaltfläche oder Link erreichbar.
        if (cfg.embedOnly) return true;
        // Unbekannte Werte verhalten sich wie "always" – dieselbe sichere Seite wie in Cache.php.
        const mode = cfg.openMode;
        if (mode !== 'on_demand' && mode !== 'never') return false;
        if (mode === 'never') return true;
        if (core.optional.some((service) => loadsOnConsent(service))) return false;
        return !this.blockedEmbed();
    }

    /** Gibt es auf der Seite einen Platzhalter, dessen Dienst noch nicht erlaubt ist? */
    blockedEmbed() {
        for (const element of document.querySelectorAll('consent-embed[service]')) {
            const key = element.getAttribute('service') || '';
            if (core.services.has(key) && !core.has(key)) return true;
        }
        return false;
    }

    wasDismissed() {
        try { return sessionStorage.getItem('consent_kit_dismissed') === String(cfg.rev); } catch (e) { return false; }
    }

    /**
     * Schwebende Schaltflaeche: wenn eingestellt, nach dem Zusammenklappen und – damit der Widerruf so einfach
     * bleibt wie die Einwilligung (Art. 7 Abs. 3 DSGVO) – immer dann, wenn eine Entscheidung vorliegt und die
     * Seite keinen Link zum Oeffnen der Einstellungen hat.
     */
    updateTrigger() {
        const needed = this.minimized || cfg.trigger || (!!core.state && core.optional.length > 0 && !hasOpenLink());
        this.trigger.hidden = !(needed && this.view === null);
    }

    /* Alle drei Schaltflaechen teilen sich Klasse und ::part – keine laesst sich hervorheben. */
    buttons(middle) {
        const t = cfg.texts;
        return `<div class="buttons">
            <button type="button" class="btn" part="button" data-action="reject">${esc(t.reject_all)}</button>
            <button type="button" class="btn" part="button" data-action="${middle}">${esc(middle === 'save' ? t.save : t.settings)}</button>
            <button type="button" class="btn" part="button" data-action="accept">${esc(t.accept_all)}</button>
        </div>`;
    }

    closeHtml() {
        return `<button type="button" class="close" part="close" data-action="close" aria-label="${esc(cfg.texts.close)}" title="${esc(cfg.texts.close)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
    }

    /** Fusszeile: Datenschutzerklaerung, Impressum und – nach einer Entscheidung – Widerruf, immer sichtbar */
    linksHtml(withdraw = false) {
        const items = cfg.links.map((l) => `<li><a href="${esc(safeUrl(l.url))}">${esc(l.label)}</a></li>`);
        if (withdraw) items.push(`<li><button type="button" class="more" part="withdraw" data-action="withdraw">${esc(cfg.texts.withdraw)}</button></li>`);
        return items.length ? '<ul class="links">' + items.join('') + '</ul>' : '';
    }

    /** Zeigt der Hinweis die Gruppen direkt? Nur wo die Hoehe reicht. */
    get withGroups() {
        return !!cfg.bannerGroups && core.optional.length > 0 && ['modal', 'offcanvas'].includes(this.layout);
    }

    bannerHtml() {
        const t = cfg.texts;
        const groups = this.withGroups ? this.groupsHtml(false) : '';
        return `<div class="inner">
            <div class="text"><div class="head"><h2 id="ck-title" tabindex="-1">${esc(t.title)}</h2>${cfg.dismiss ? this.closeHtml() : ''}</div>
            <div class="body"><p>${esc(t.intro)}</p>${cfg.summary ? `<p class="summary" part="summary">${esc(cfg.summary)}</p>` : ''}${core.gpc ? `<p class="notice">${esc(t.gpc_notice)}</p>` : ''}${groups}</div></div>
            <div class="foot">${this.buttons(this.withGroups ? 'save' : 'settings')}${this.linksHtml()}</div>
        </div>`;
    }

    /**
     * Gruppenliste. Mit details=false (Hinweis) bleiben die Dienste eingeklappt und
     * werden gar nicht erst gerendert – der Hinweis soll knapp bleiben.
     */
    groupsHtml(details = true) {
        const t = cfg.texts;
        return cfg.groups.map((group, index) => {
            const id = 'ck-g' + index;
            const open = details && this.expanded.has(id);
            const count = group.services.length === 1 ? t.services_count_one : fill(t.services_count, { n: group.services.length });
            const toggle = group.required
                ? `<span class="always">${esc(t.always_active)}</span>`
                : `<label class="switch"><input type="checkbox" data-group="${esc(group.key)}" aria-label="${esc(fill(t.group_toggle, { name: group.name }))}"><span class="track"></span></label>`;
            const name = details
                ? `<h3><button type="button" class="expand" aria-expanded="${open}" aria-controls="${id}" data-expand="${id}"><span class="chev"></span><span>${esc(group.name)}</span><span class="count">${esc(count)}</span></button></h3>`
                : `<h3><span>${esc(group.name)}</span> <span class="count">${esc(count)}</span></h3>`;
            const services = details
                ? `<div class="services" id="${id}" ${open ? '' : 'hidden'}>${group.services.map((s, i) => this.serviceHtml(group, s, id + 's' + i)).join('')}</div>`
                : '';
            return `<section class="group${details ? '' : ' plain'}" part="group">
                <div class="group-head">
                    ${name}
                    ${toggle}
                </div>
                <p class="muted">${esc(group.description)}</p>
                ${services}
            </section>`;
        }).join('');
    }

    settingsHtml() {
        const t = cfg.texts;
        const groups = this.groupsHtml(true);

        const date = core.state ? new Date(core.state.ts * 1000).toLocaleString(cfg.lang.replace('_', '-')) : '';
        // Widerruf wirkt fuer die Zukunft (Art. 7 Abs. 3 DSGVO) – der Hinweis steht beim Widerruf.
        const meta = core.state
            ? `<p class="meta">${esc(core.state.id ? fill(t.consent_info, { id: core.state.id, date }) : fill(t.consent_info_noid, { date }))}</p>
               <p class="meta">${esc(t.withdraw_note)}</p>`
            : '';
        return `<div class="inner">
            <div class="head"><h2 id="ck-title" tabindex="-1">${esc(t.settings_title)}</h2>${this.closeHtml()}</div>
            <div class="body"><p>${esc(t.settings_intro)}</p>${core.gpc ? `<p class="notice">${esc(t.gpc_notice)}</p>` : ''}${groups}${meta}</div>
            <div class="foot">${this.buttons('save')}${this.linksHtml(!!core.state)}</div>
        </div>`;
    }

    serviceHtml(group, service, id) {
        const t = cfg.texts;
        const open = this.expanded.has(id);
        const toggle = group.required
            ? `<span class="always">${esc(t.always_active)}</span>`
            : `<label class="switch"><input type="checkbox" data-service="${esc(service.key)}" data-in-group="${esc(group.key)}" aria-labelledby="${id}-name"><span class="track"></span></label>`;
        const rows = service.items.map((item) => `<tr><td>${esc(item.name)}</td><td data-label="${esc(t.col_type)}">${esc(t['type_' + item.type] || item.type)}</td><td data-label="${esc(t.col_host)}">${esc(item.host || location.hostname)}</td><td data-label="${esc(t.col_duration)}">${esc(item.duration)}</td><td data-label="${esc(t.col_purpose)}">${esc(item.purpose)}</td></tr>`).join('');
        const table = rows
            ? `<div class="table" tabindex="0" role="region" aria-label="${esc(t.storage)}: ${esc(service.name)}"><table><caption>${esc(t.storage)}</caption><thead><tr><th scope="col">${esc(t.col_name)}</th><th scope="col">${esc(t.col_type)}</th><th scope="col">${esc(t.col_host)}</th><th scope="col">${esc(t.col_duration)}</th><th scope="col">${esc(t.col_purpose)}</th></tr></thead><tbody>${rows}</tbody></table></div>`
            : `<p class="muted">${esc(t.no_items)}</p>`;
        const provider = service.provider ? `<dt>${esc(t.provider)}</dt><dd>${esc(service.provider)}</dd>` : '';
        const third = service.thirdCountry ? `<dt>${esc(t.third_country)}</dt><dd>${esc(service.thirdCountry)}</dd>` : '';
        const privacy = service.privacyUrl ? `<dt>${esc(t.privacy_policy)}</dt><dd><a href="${esc(safeUrl(service.privacyUrl))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(fill(t.privacy_policy_of, { name: service.name }))}">${esc(service.privacyUrl)}</a></dd>` : '';
        return `<div class="service" part="service">
            <div class="service-head"><span class="name" id="${id}-name">${esc(service.name)}</span>${toggle}</div>
            ${service.description ? `<p>${esc(service.description)}</p>` : ''}
            <button type="button" class="more" aria-expanded="${open}" aria-controls="${id}" data-expand="${id}" data-label-open="${esc(t.hide_details)}" data-label-closed="${esc(t.show_details)}" aria-describedby="${id}-name">${esc(open ? t.hide_details : t.show_details)}</button>
            <div class="details" id="${id}" ${open ? '' : 'hidden'}>${provider || third || privacy ? `<dl>${provider}${third}${privacy}</dl>` : ''}${table}</div>
        </div>`;
    }

    syncSwitches() {
        for (const input of this.dialog.querySelectorAll('input[data-service]')) {
            input.checked = this.selection.has(input.dataset.service);
        }
        for (const input of this.dialog.querySelectorAll('input[data-group]')) {
            const inputs = [...this.dialog.querySelectorAll(`input[data-in-group="${CSS.escape(input.dataset.group)}"]`)];
            if (!inputs.length) {
                // Im Hinweis sind die Dienste nicht gerendert; dann zaehlt die Auswahl selbst.
                const services = cfg.groups.find((g) => g.key === input.dataset.group)?.services || [];
                const on = services.filter((s) => this.selection.has(s.key)).length;
                input.checked = on > 0 && on === services.length;
                input.indeterminate = on > 0 && on < services.length;
                continue;
            }
            const on = inputs.filter((i) => i.checked).length;
            input.checked = on > 0 && on === inputs.length;
            input.indeterminate = on > 0 && on < inputs.length;
        }
    }

    onChange(event) {
        const input = event.target;
        if (input.dataset.group) {
            for (const service of cfg.groups.find((g) => g.key === input.dataset.group).services) {
                input.checked ? this.selection.add(service.key) : this.selection.delete(service.key);
            }
        } else if (input.dataset.service) {
            input.checked ? this.selection.add(input.dataset.service) : this.selection.delete(input.dataset.service);
        }
        this.syncSwitches();
    }

    onClick(event) {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.dataset.expand) {
            const id = button.dataset.expand;
            const open = button.getAttribute('aria-expanded') !== 'true';
            button.setAttribute('aria-expanded', String(open));
            this.dialog.querySelector('#' + id).hidden = !open;
            open ? this.expanded.add(id) : this.expanded.delete(id);
            if (button.dataset.labelOpen) button.textContent = open ? button.dataset.labelOpen : button.dataset.labelClosed;
            return;
        }
        switch (button.dataset.action) {
            case 'settings': this.open('settings'); break;
            case 'close': this.dismiss(); break;
            case 'withdraw': core.withdraw(); this.close(); break;
            case 'accept': this.finish(core.optional.map((s) => s.key), 'accept_all'); break;
            case 'reject': this.finish([], 'reject_all'); break;
            case 'save': this.finish([...this.selection], 'custom'); break;
        }
    }

    finish(keys, action) {
        core.decide(keys, action);
        this.close();
    }
}

/* -------------------------------------------------------- <consent-embed> --- */

class ConsentEmbedElement extends HTMLElement {
    /** Nach geaenderten Variablen am Element (Design-Vorschau) erneut aufrufen. */
    syncDesign() { syncHoverFilter(this); }

    connectedCallback() {
        if (this.shadowRoot || !cfg) return;
        this.attachShadow({ mode: 'open' });
        const key = this.getAttribute('service') || '';
        const service = core.services.get(key);
        const name = service?.name || this.getAttribute('name') || key;
        const t = cfg.texts;
        if (!this.hasAttribute('theme')) this.setAttribute('theme', cfg.theme);
        for (const [prop, value] of Object.entries(cfg.cssVars || {})) {
            if (prop.startsWith('--ck-')) this.style.setProperty(prop, value);
        }
        syncHoverFilter(this);
        const label = this.getAttribute('label');
        const heading = `<h3 id="ck-embed-title">${esc(fill(t.embed_title, { name }))}${label ? ': ' + esc(label) : ''}</h3>`;
        let body;
        if (service) {
            const links = { privacy: { label: t.privacy_policy }, imprint: { label: t.imprint } };
            for (const link of cfg.links) links[link.key] = link;
            links.service_privacy = { label: fill(t.privacy_policy_of, { name }), url: service.privacyUrl, external: true };
            // Erste Ebene am Inhalt (DSK OH Rn. 53, 121): Drittland und Datenschutzerklaerung des Anbieters – wie consent_kit_base
            const facts = [
                service.thirdCountry ? esc(t.third_country + ': ' + service.thirdCountry) : '',
                service.privacyUrl && !String(t.embed_text).includes('{service_privacy}') ? fillHtml('{service_privacy}', { name }, links) : '',
            ].filter(Boolean);
            body = `<p>${fillHtml(t.embed_text, { name }, links)}</p>${facts.length ? `<p class="facts" part="facts">${facts.join(' · ')}</p>` : ''}
                <div class="buttons">
                    <button type="button" class="btn" part="button" data-action="once">${esc(t.embed_once)}</button>
                    ${!service.required ? `<button type="button" class="btn" part="button" data-action="always">${esc(fill(t.embed_always, { name }))}</button>` : ''}
                    <button type="button" class="btn" part="button" data-action="settings">${esc(t.embed_settings)}</button>
                </div>`;
        } else {
            // Nicht angelegt oder inaktiv: Ohne Dienst gaebe es keine Angaben im Hinweis und in der
            // Datenschutzerklaerung, also auch kein "einmal laden".
            console.warn(`[consent-kit] <consent-embed service="${key}">: service missing or inactive on this domain`);
            body = `<p>${esc(t.embed_unavailable)}</p>${cfg.editorHint ? `<p class="notice">${esc(cfg.editorHint.replace('{0}', key))}</p>` : ''}`;
        }
        this.shadowRoot.innerHTML = `${shadowCss(this.shadowRoot, embedCss)}${customStyle()}
            <div class="placeholder" part="placeholder" role="group" aria-labelledby="ck-embed-title">${heading}${body}</div><slot></slot>`;
        // Seitenverhaeltnis aus ratio="16/9" (statt style-Attribut, strenge CSP)
        const ratio = this.getAttribute('ratio');
        if (ratio && /^\d+(\.\d+)?\/\d+(\.\d+)?$/.test(ratio)) this.style.setProperty('--ck-embed-ratio', ratio.replace('/', ' / '));
        const poster = this.getAttribute('poster');
        if (poster) {
            const box = this.shadowRoot.querySelector('.placeholder');
            box.classList.add('poster');
            box.style.setProperty('--_poster', `url("${safeUrl(poster).replace(/["\\\n]/g, '')}")`);
        }
        this.shadowRoot.addEventListener('click', (event) => {
            const action = event.target.closest('button')?.dataset.action;
            if (action === 'once') {
                this.load(true);
                // Nur Nachweis im Protokoll: keine Entscheidung, kein Cookie (Aktion embed_once)
                if (!cfg.preview && service && !service.required) core.send({ id: '', action: 'embed_once', accepted: [key], gpc: core.gpc, lang: cfg.lang });
            }
            if (action === 'always') core.decide([...new Set([...core.accepted(), key])], 'embed');
            if (action === 'settings') api.open();
        });
        this.listener = () => core.has(key) && this.load(false);
        document.addEventListener('consentkit:change', this.listener);
        this.listener();
    }

    disconnectedCallback() {
        document.removeEventListener('consentkit:change', this.listener);
    }

    load(focus) {
        if (this.hasAttribute('loaded')) return;
        const template = this.querySelector(':scope > template');
        if (!template) return;
        this.setAttribute('loaded', '');
        const content = template.content.cloneNode(true);
        for (const script of content.querySelectorAll('script')) script.replaceWith(cloneScript(script));
        const first = content.firstElementChild;
        this.append(content);
        if (focus && first) {
            if (!first.hasAttribute('tabindex') && first.tabIndex < 0) first.setAttribute('tabindex', '-1');
            first.focus({ preventScroll: true });
        }
    }
}

/* ------------------------------------------------------------------ API --- */

const api = {
    has: (key) => core.has(key),
    accepted: () => core.accepted(),
    /**
     * Einwilligung fuer einzelne Dienste erteilen, wie "immer erlauben" am Platzhalter
     * (Protokoll-Aktion "embed"). Fuer eigene 2-Klick-Loesungen ohne <consent-embed>.
     * Unbekannte und notwendige Schluessel werden ignoriert; false, wenn keiner uebrig bleibt.
     */
    accept(keys) {
        const add = [].concat(keys).filter((key) => core.optional.some((s) => s.key === key));
        if (!add.length) return false;
        if (add.some((key) => !core.has(key))) core.decide([...new Set([...core.accepted(), ...add])], 'embed');
        return true;
    },
    open: () => kit()?.open('settings'),
    /** Verwirft die Entscheidung und zeigt den Hinweis erneut. */
    /** Einwilligung widerrufen (wie die Schaltflaeche im Dialog). */
    withdraw: () => core.withdraw(),
    reset() {
        document.cookie = cfg.cookie + '=; Max-Age=0; Path=/';
        try { sessionStorage.removeItem('consent_kit_dismissed'); } catch (e) { /* Storage gesperrt */ }
        location.reload();
    },
    onChange: (callback) => document.addEventListener('consentkit:change', (event) => callback(event.detail)),
};

function kit() {
    return document.querySelector('consent-kit');
}

/** Links und Schaltflaechen der Seite, die die Einstellungen oeffnen. */
const OPENERS = '[data-consent-kit-open], .consent-kit-open, .consent_manager-show-box, a[href="#consent-kit"], a[href="#cookie-einstellungen"], a[href="#cookie-settings"], [data-consent-open]';
const hasOpenLink = () => !!document.querySelector(OPENERS);

if (cfg && !customElements.get('consent-kit')) {
    core.init();
    window.ConsentKit = api;
    customElements.define('consent-kit', ConsentKitElement);
    customElements.define('consent-embed', ConsentEmbedElement);

    const start = () => {
        if (!kit()) document.body.prepend(document.createElement('consent-kit'));
        if (!cfg.preview) core.flushPending();
        // Erst jetzt steht die ganze Seite: Gibt es einen Link „Datenschutz-Einstellungen“? (siehe updateTrigger())
        const element = kit();
        if (element?.trigger) element.updateTrigger();
        core.apply();
        core.emit('ready');
        // Spaeter eingefuegte Inhalte (AJAX, Slider) nachziehen.
        new MutationObserver(() => core.activateScripts()).observe(document.body, { childList: true, subtree: true });
    };
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();

    // Eigenes Markup: Aktionen und Schalter (siehe ownView()).
    document.addEventListener('click', (event) => {
        const button = event.target.closest?.(OWN_ACTION);
        if (!button) return;
        event.preventDefault();
        kit()?.ownAction(button.dataset.consentKitAction);
    });
    document.addEventListener('change', (event) => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement) || !input.closest('[data-consent-kit]')) return;
        if (input.dataset.consentKitService || input.dataset.consentKitGroup) kit()?.ownChange(input);
    });

    document.addEventListener('click', (event) => {
        const opener = event.target.closest?.(OPENERS);
        if (!opener) return;
        event.preventDefault();
        api.open();
    });

    /*
     * WCAG 2.2 SC 2.4.11 (Fokus nicht verdeckt): Liegt ein fokussiertes Element der Seite hinter dem nicht-modalen
     * Hinweis (Box, Leiste), wird es in den freien Bereich gescrollt. Hilft das nicht (etwa ganz oben auf der
     * Seite), klappt der Hinweis zur schwebenden Schaltflaeche zusammen; sie oeffnet ihn wieder.
     */
    document.addEventListener('focusin', (event) => {
        const element = kit();
        const dialog = element?.dialog;
        if (!dialog || element.view !== 'banner' || !dialog.open || dialog.getAttribute('aria-modal') === 'true') return;
        const target = event.target;
        // Fokus im Shadow DOM kommt als <consent-kit> an.
        if (!(target instanceof Element) || target === element || element.contains(target)) return;
        const covered = () => {
            const box = dialog.getBoundingClientRect();
            const rect = target.getBoundingClientRect();
            return box.height && !(rect.bottom <= box.top || rect.top >= box.bottom || rect.right <= box.left || rect.left >= box.right) ? [box, rect] : null;
        };
        const hit = covered();
        if (!hit) return;
        const [box, rect] = hit;
        window.scrollBy({ top: box.top > window.innerHeight / 2 ? rect.bottom - box.top + 16 : rect.top - box.bottom - 16, behavior: 'instant' });
        if (covered()) element.minimize();
    });
}
