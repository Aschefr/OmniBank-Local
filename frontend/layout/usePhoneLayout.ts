import {useSyncExternalStore} from 'react';

// Même seuil que la présentation téléphone du Journal (cartes, barre du bas).
const phoneQuery = (max: number) => '(max-width: ' + max + 'px)';

/** Vrai quand l'écran prend la présentation téléphone (1024 px par défaut ; 768 pour les listes en cartes). */
export function usePhoneLayout(max = 1024) {
    const query = phoneQuery(max);
    return useSyncExternalStore(listener => {
        const media = window.matchMedia(query);
        media.addEventListener('change', listener);
        return () => media.removeEventListener('change', listener);
    }, () => window.matchMedia(query).matches, () => false);
}
