import type { Language } from '../LanguagePicker';

export function interpolate(template: string, params: Record<string, string | number | undefined> = {}) {
    let result = template;
    for (const [key, value] of Object.entries(params)) {
        result = result.split('{' + key + '}').join(String(value));
    }
    return result;
}

export class I18nManager extends EventTarget {
    lang: string;
    translations: Record<string,string>;
    availableLangs: Language[];
    knownLangs: Language[];
    constructor() {
        super();
        this.lang = localStorage.getItem('omni_lang') || 'fr';
        this.translations = {};
        this.availableLangs = [];
        this.knownLangs = [
            { code: 'fr', flag: 'fr', label: 'Français' },
            { code: 'en', flag: 'gb', label: 'English' }
        ];
        this.selection = {languages: [], selected: this.lang, flag: this.getLangInfo().flag};
    }

    subscribe = (listener: () => void) => {
        this.addEventListener('locale-updated', listener);
        return () => this.removeEventListener('locale-updated', listener);
    };
    private selection: {languages: Language[]; selected: string; flag: string};
    snapshot = () => this.selection;
    private request = 0;

    get currentLang() {
        return this.lang;
    }

    getLangInfo(code = this.lang) {
        return (this.availableLangs && this.availableLangs.find(l => l.code === code)) || 
               (this.knownLangs.find(l => l.code === code)) || 
               { code, flag: code, label: code.toUpperCase() };
    }

    async discoverLangs() {
        const found = [];
        for (const l of this.knownLangs) {
            try {
                let res = await fetch(`/static/i18n/${l.code}.json?v=${Date.now()}`, { method: 'HEAD' });
                if (!res.ok) res = await fetch(`i18n/${l.code}.json?v=${Date.now()}`, { method: 'HEAD' });
                if (res.ok) {
                    found.push(l);
                }
            } catch (e) {
                // File does not exist, ignore
            }
        }
        if (found.length === 0) {
            // Safety fallback for offline/isolated environments
            found.push(...this.knownLangs);
        }
        return found;
    }

    async init() {
        const request = ++this.request;
        const languages = await this.discoverLangs();
        if (request !== this.request) return;
        this.availableLangs = languages;
        
        // Ensure active lang exists in discovered langs, fallback to first available
        if (!this.availableLangs.some(l => l.code === this.lang)) {
            this.lang = this.availableLangs[0].code;
            localStorage.setItem('omni_lang', this.lang);
        }

        try {
            let response = await fetch(`/static/i18n/${this.lang}.json?v=${Date.now()}`);
            if (!response.ok) response = await fetch(`i18n/${this.lang}.json?v=${Date.now()}`);
            if (response.ok) {
                const translations = await response.json();
                if (request !== this.request) return;
                this.translations = translations;
                document.documentElement.lang = this.lang;
                this.translateDOM(document.head);
            } else {
                console.error("Chargement des traductions impossible pour la langue " + this.lang);
            }
        } catch (e) {
            console.error("Erreur de chargement des traductions", e);
        } finally {
            if (request === this.request) {
                this.selection = {languages, selected: this.lang, flag: this.getLangInfo().flag};
                this.dispatchEvent(new Event('locale-updated'));
            }
        }
    }

    translateDOM(root: ParentNode) {
        root.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            if (key && this.translations[key]) {
                if (el.tagName === 'INPUT' && el.hasAttribute('placeholder')) {
                    el.setAttribute('placeholder', this.translations[key]);
                } else {
                    el.innerHTML = this.translations[key];
                }
            }
        });
        root.querySelectorAll('[data-i18n-title]').forEach(el => {
            const key = el.getAttribute('data-i18n-title');
            if (key && this.translations[key]) el.setAttribute('title', this.translations[key]);
        });
        root.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            const key = el.getAttribute('data-i18n-placeholder');
            if (key && this.translations[key]) el.setAttribute('placeholder', this.translations[key]);
        });
    }

    t(key: string, fallback: string | null = null) {
        if (this.translations[key] !== undefined && this.translations[key] !== null) {
            return this.translations[key];
        }
        return fallback !== null ? fallback : key;
    }

    tp(key: string, params: Record<string,string | number> = {}, fallback: string | null = null) {
        let str = this.translations[key];
        if (str === undefined || str === null) {
            str = fallback !== null ? fallback : key;
        }
        return interpolate(str, params);
    }

    async setLang(lang: string) {
        this.lang = lang;
        localStorage.setItem('omni_lang', lang);
        await this.init();
    }
}
