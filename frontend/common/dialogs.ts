import {presentDialog} from './InlineDialog';

const translate = (key: string, fallback = key) => window.i18n?.t(key) || fallback;

function confirmOrInform(kind: 'confirm' | 'message', title: string, message: string | HTMLElement, okLabel?: string) {
    return new Promise<boolean>(resolve => {
        const close = presentDialog({
            kind, title: translate(title), message: typeof message === 'string' ? translate(message) : message,
            okLabel: okLabel || (kind === 'confirm' ? translate('btn_confirm', 'Confirmer') : translate('btn_ok', 'Compris')),
            cancelLabel: translate('btn_cancel', 'Annuler'),
            finish(value) { close(); resolve(value); },
        });
    });
}

/** okLabel : libellé du bouton de confirmation, déjà traduit (par défaut « Sûr ? »). */
export function showInlineConfirm(title: string, message: string | HTMLElement, okLabel?: string) {
    return confirmOrInform('confirm', title, message, okLabel);
}

export async function showInlineMessage(title: string, message: string) {
    await confirmOrInform('message', title, message);
}

export function showInlinePrompt(title: string, initialValue = '', inputType: 'text' | 'password' = 'text') {
    return new Promise<string | null>(resolve => {
        const close = presentDialog({
            kind: 'prompt', title, initialValue, inputType,
            okLabel: translate('btn_confirm', 'Confirmer'), cancelLabel: translate('btn_cancel', 'Annuler'),
            finish(value) { close(); resolve(value); },
        });
    });
}
