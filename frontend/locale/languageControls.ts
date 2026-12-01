import type { LanguagePickerProps } from '../LanguagePicker';

interface LanguageHost {
    currentView: string;
    refreshSidebar(): Promise<void>;
    loadView(view: string): void;
    updateHeaderHistoryState(): void;
    setLanguage(code: string): Promise<void>;
    updateMobileLangUI(): void;
    updateDesktopLangUI(): void;
}
export function languageControls(render: (container: HTMLElement, props: LanguagePickerProps) => void) {
    function show(host: LanguageHost, variant: LanguagePickerProps['variant']) {
        const desktop = variant === 'desktop';
        const container = document.getElementById(desktop ? 'langMenu' : 'mobileLangList');
        if (!container) return;
        render(container, {
            languages: window.i18n.availableLangs, selected: window.i18n.lang, variant,
            onSelect: code => {
                if (desktop) container.style.display = 'none';
                void host.setLanguage(code);
            },
        });
    }
    return {
        populateLangDropdown(this: LanguageHost) { show(this, 'desktop'); },
        renderMobileLangList(this: LanguageHost) { show(this, 'mobile'); },
        async setLanguage(this: LanguageHost, langCode: string) {
            if (!window.i18n) return;
            await window.i18n.setLang(langCode);
            this.updateMobileLangUI();
            this.updateDesktopLangUI();
            await this.refreshSidebar();
            this.loadView(this.currentView);
            this.updateHeaderHistoryState();
        },

        updateMobileLangUI(this: LanguageHost) {
            show(this, 'mobile');
            if (window.ThemeManager) {
                window.ThemeManager.renderMobileThemeList();
            }
        },

        updateDesktopLangUI(this: LanguageHost) {
            const currentLangFlag = document.getElementById('currentLangFlag');
            if (!window.i18n) return;
            const info = window.i18n.getLangInfo();
            if (currentLangFlag) currentLangFlag.className = `fi fi-${info.flag}`;
            show(this, 'desktop');
        }
    };
}
