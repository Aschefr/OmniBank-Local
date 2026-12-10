import {useEffect, useState} from 'react';
import {api} from '../common/api';

// Shown only by the old Docker image aschefr/omnibank-local (docker/Dockerfile.legacy-image),
// published until the end of March 2027, so its users switch to aschefr/sesterix in time.
let pending: Promise<boolean> | null = null;

export function loadLegacyImage(): Promise<boolean> {
    pending ??= api.get<{legacy_image?: boolean}>('/api/version', {silent: true})
        .then(data => data?.legacy_image === true, () => false);
    return pending;
}

const translate = (key: string, fallback: string) => window.i18n?.t(key) || fallback;

export function LegacyImageNotice({load = loadLegacyImage}: {load?: () => Promise<boolean>}) {
    const [legacy, setLegacy] = useState(false);
    useEffect(() => {
        let active = true;
        void load().then(value => { if (active) setLegacy(value); });
        return () => { active = false; };
    }, [load]);
    if (!legacy) return null;
    const anchor = (window.i18n?.currentLang || 'en').startsWith('fr') ? '-docker' : '-docker-1';
    return <div className="legacy-image-notice" role="note">
        <strong>{translate('legacy_image_title', 'Nouvelle image Docker')}</strong>
        <p>{translate('legacy_image_text', '')}</p>
        <a href={`https://github.com/Aschefr/Sesterix#${anchor}`} target="_blank" rel="noopener noreferrer">
            {translate('legacy_image_link', 'Voir comment faire')}
        </a>
    </div>;
}
