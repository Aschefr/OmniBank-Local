// static/js/app/i18n_picker.js
// Sélecteur de langue desktop/mobile et synchronisation i18n de l'interface

window.AppModules = window.AppModules || {};

window.AppModules.i18nPicker = {
    populateLangDropdown() {
        const langMenu = document.getElementById('langMenu');
        if (!langMenu || !window.i18n) return;
        
        window.OmniBankReact.renderLanguagePicker(langMenu, {
            languages: window.i18n.availableLangs || [],
            selected: window.i18n.lang || 'fr',
            variant: 'desktop',
            onSelect: code => {
                langMenu.style.display = 'none';
                this.setLanguage(code);
            },
        });
    },

    renderMobileLangList() {
        const container = document.getElementById('mobileLangList');
        if (!container || !window.i18n) return;

        window.OmniBankReact.renderLanguagePicker(container, {
            languages: window.i18n.availableLangs || [],
            selected: window.i18n.lang || 'fr',
            variant: 'mobile',
            onSelect: code => this.setLanguage(code),
        });
    },

    async setLanguage(langCode) {
        if (!window.i18n) return;
        await window.i18n.setLang(langCode);
        this.updateMobileLangUI();
        this.updateDesktopLangUI();
        await this.refreshSidebar();
        this.loadView(this.currentView);
        this.updateHeaderHistoryState();
    },

    updateMobileLangUI() {
        this.renderMobileLangList();
        if (window.ThemeManager) {
            window.ThemeManager.renderMobileThemeList();
        }
    },

    updateDesktopLangUI() {
        const currentLangFlag = document.getElementById('currentLangFlag');
        if (!window.i18n) return;
        const info = window.i18n.getLangInfo();
        if (currentLangFlag) currentLangFlag.className = `fi fi-${info.flag}`;
        this.populateLangDropdown();
    }
};

if (window.App) {
    Object.assign(window.App.prototype, window.AppModules.i18nPicker);
}
