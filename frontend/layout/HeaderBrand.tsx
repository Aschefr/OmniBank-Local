import {translateUi} from '../locale/translateUi';
import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';

interface BrandProps {
    version: string;
    goHome(): void;
    showChangelog(): void;
}

export function HeaderBrand({version, goHome, showChangelog}: BrandProps) {
    return <>
        <button type="button" className="logo-brand" id="appLogoBrand"
            title={translateUi("app_logo_home_title", "Retour à l'accueil")} data-i18n-title="app_logo_home_title" onClick={goHome}>
            <img src="/static/img/logo-coin.svg" alt="Sesterix Logo" className="app-logo-img" />
            <span data-i18n="app_title">{translateUi("app_title", "Sesterix")}</span>
        </button>
        <button type="button" id="appVersionBadge" onClick={showChangelog}>{version}</button>
    </>;
}

export function renderHeaderBrand(element: HTMLElement, props: BrandProps) {
    flushSync(() => containerRoot(element).render(<HeaderBrand {...props} />));
}
