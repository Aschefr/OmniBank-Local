import {api} from '../common/api';
import {showInlineConfirm} from '../common/dialogs';

/**
 * Liens des réponses de l'assistant. Le texte vient du modèle, qui peut recopier un libellé bancaire piégé :
 * un lien ne doit jamais remplacer la fenêtre Sesterix (dans l'appli Windows, une page extérieure pourrait
 * imiter l'écran du PIN). Les fichiers du serveur (export CSV) s'ouvrent comme une pièce jointe ;
 * tout autre lien demande confirmation, puis s'ouvre dans le navigateur du système.
 */
export function serverFilePath(href: string, origin = window.location.origin): string | null {
    try {
        const url = new URL(href, origin);
        if (url.origin !== origin) return null;
        return /^\/(?:data\/)?uploads\//.test(url.pathname) ? url.pathname + url.search : null;
    } catch {
        return null;
    }
}

export function externalUrl(href: string, origin = window.location.origin): string | null {
    try {
        const url = new URL(href, origin);
        return url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:' ? url.href : null;
    } catch {
        return null;
    }
}

async function openOutside(url: string) {
    if (window.__TAURI_INTERNALS__) {
        await window.__TAURI_INTERNALS__.invoke('plugin:shell|open', {path: url});
        return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
}

export async function followReplyLink(href: string) {
    const file = serverFilePath(href);
    if (file) {
        await api.openFile(file);
        return;
    }
    const url = externalUrl(href);
    if (!url) return;
    const t = (key: string, fallback: string) => window.i18n?.t(key) || fallback;
    // Texte brut : l'adresse est montrée telle quelle, jamais interprétée comme du HTML
    const body = document.createElement('div');
    const intro = document.createElement('p');
    intro.textContent = t('chat_link_confirm_message', 'Ce lien a été écrit par l’assistant. Il s’ouvrira dans votre navigateur, hors de Sesterix :');
    const address = document.createElement('p');
    address.textContent = url;
    address.style.cssText = 'word-break:break-all;font-weight:600;margin-top:8px';
    body.append(intro, address);
    const ok = await showInlineConfirm(t('chat_link_confirm_title', 'Ouvrir ce lien ?'), body);
    if (ok) await openOutside(url);
}

/** À poser en capture sur le conteneur d'une réponse : aucun clic sur un lien ne quitte Sesterix sans passer par ici. */
export function onReplyClickCapture(event: {target: EventTarget | null; preventDefault(): void; stopPropagation(): void}) {
    const target = event.target instanceof Element ? event.target : null;
    const link = target?.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href') || '';
    if (href.startsWith('#')) return;
    event.preventDefault();
    event.stopPropagation();
    void followReplyLink(href).catch(error => console.error('[chat] Ouverture du lien impossible', error));
}
