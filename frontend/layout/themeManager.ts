const subscribers = new Set<() => void>();

// Deux thèmes (sombre graphite, clair albâtre) + « comme l'appareil ». Les anciens identifiants sont convertis.
const LEGACY_THEMES:Record<string,string> = {'true':'dark', 'false':'light', 'titanium-dark':'dark', 'titanium-light':'light'};
const systemDark = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export const themeManager = {
    THEMES: [
        {id:'dark', nameKey:'theme_dark', descKey:'theme_dark_desc', type:'dark', icon:'🌙', bg:'#121519', surface:'#1a1f25', accent:'#e7b24f'},
        {id:'light', nameKey:'theme_light', descKey:'theme_light_desc', type:'light', icon:'☀️', bg:'#f5f2ec', surface:'#ffffff', accent:'#e7b24f'},
        {id:'auto', nameKey:'theme_auto', descKey:'theme_auto_desc', type:'auto', icon:'🌓', bg:'#121519', surface:'#f5f2ec', accent:'#e7b24f'},
    ],

    currentThemeId: 'dark',
    _systemWatch: null as MediaQueryList | null,

    init() {
        let savedTheme = null;
        try {
            if (window.ProfileStorage) {
                savedTheme = window.ProfileStorage.get('omni_theme');
            }
        } catch (e) {
            console.warn('[ThemeManager] Erreur du stockage de profil', e);
        }

        if (!savedTheme) {
            savedTheme = localStorage.getItem('omni_theme') || 'dark';
        }
        savedTheme = LEGACY_THEMES[savedTheme] || savedTheme;

        this.applyTheme(savedTheme, false);
        if (!this._systemWatch && window.matchMedia) {
            this._systemWatch = window.matchMedia('(prefers-color-scheme: dark)');
            this._systemWatch.addEventListener?.('change', () => { if (this.currentThemeId === 'auto') this.applyTheme('auto'); });
        }
    },

    /** Thème réellement affiché : « auto » suit l'appareil. */
    effectiveType():'dark'|'light' {
        if (this.currentThemeId === 'auto') return systemDark() ? 'dark' : 'light';
        return this.currentThemeId === 'light' ? 'light' : 'dark';
    },

    getCurrentTheme() {
        return this.THEMES.find(t => t.id === this.currentThemeId) || this.THEMES[0];
    },

    getThemes() {
        return this.THEMES;
    },

    applyTheme(themeId: string, notify = true) {
        const theme = this.THEMES.find(t => t.id === (LEGACY_THEMES[themeId] || themeId)) || this.THEMES[0];
        this.currentThemeId = theme.id;
        const dark = this.effectiveType() === 'dark';

        // Clean previous theme classes
        document.body.classList.remove('theme-dark', 'theme-classic-dark', 'theme-classic-light', 'theme-titanium-dark', 'theme-titanium-light');
        document.body.classList.add('theme-sx', dark ? 'theme-dark' : 'theme-classic-light');
        if (dark) document.body.classList.add('theme-classic-dark');
        document.documentElement.style.colorScheme = dark ? 'dark' : 'light';

        // Reapply active profile accent color if present
        if (window.app && window.app._activeThemeColor && typeof window.app.applyProfileTheme === 'function') {
            window.app.applyProfileTheme(window.app._activeThemeColor);
        }

        // Persist theme
        try {
            if (window.ProfileStorage) {
                window.ProfileStorage.set('omni_theme', theme.id);
            }
            localStorage.setItem('omni_theme', theme.id);
        } catch (e) {
            console.warn('[ThemeManager] Échec de la sauvegarde', e);
        }

        subscribers.forEach(notifyTheme => notifyTheme());

        if (notify) {
            const isDark = dark;
            window.dispatchEvent(new CustomEvent('themeChanged', { detail: { themeId: theme.id, isDark } }));

            if (window.SimulatorView && typeof window.SimulatorView.renderChart === 'function' && document.getElementById('simChartCanvas')) {
                window.SimulatorView.renderChart();
            }
        }
    },

    subscribe(listener:() => void) {
        subscribers.add(listener);
        return () => { subscribers.delete(listener); };
    },
    snapshot:():string => themeManager.currentThemeId,

    cycleTheme() {
        const ids = this.THEMES.map(t => t.id);
        const currentIndex = ids.indexOf(this.currentThemeId);
        const nextIndex = (currentIndex + 1) % ids.length;
        const nextTheme = this.THEMES[nextIndex];
        this.applyTheme(nextTheme.id, true);
        if (window.app && typeof window.app.showToast === 'function') {
            const i18n = window.i18n;
            const name = i18n.t(nextTheme.nameKey) || nextTheme.id;
            window.app.showToast(`${nextTheme.icon} ${name}`, 'info');
        }
    },

};
