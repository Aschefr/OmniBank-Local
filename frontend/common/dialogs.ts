function setMessage(host: HTMLElement, value: string | HTMLElement) {
    if (value instanceof HTMLElement) {
        host.replaceChildren(value);
        return;
    }
    const text = window.i18n.t(value);
    if (text.includes('<') && text.includes('>')) host.innerHTML = text;
    else host.textContent = text;
}

export function showInlineConfirm(titleKey: string, messageKey: string | HTMLElement) {
    return new Promise<boolean>((resolve) => {
        const modal = document.getElementById('inlineConfirm')!;
        const titleEl = document.getElementById('confirmTitle')!;
        const messageEl = document.getElementById('confirmMessage')!;
        const btnOk = document.getElementById('confirmOk')!;
        const btnCancel = document.getElementById('confirmCancel')!;

        // Set button labels
        btnOk.textContent = window.i18n.t('btn_confirm') || 'Confirmer';
        btnCancel.textContent = window.i18n.t('btn_cancel') || 'Annuler';
        btnCancel.style.display = 'inline-block';

        titleEl.textContent = window.i18n.t(titleKey);
        setMessage(messageEl, messageKey);

        modal.style.zIndex = '10100';
        modal.style.display = 'flex';

        const cleanup = () => {
            modal.style.display = 'none';
            btnOk.onclick = null;
            btnCancel.onclick = null;
        };

        btnOk.onclick = () => { cleanup(); resolve(true); };
        btnCancel.onclick = () => { cleanup(); resolve(false); };
    });
}

export function showInlineMessage(titleText: string, messageText: string) {
    return new Promise<void>((resolve) => {
        const modal = document.getElementById('inlineConfirm')!;
        const titleEl = document.getElementById('confirmTitle')!;
        const messageEl = document.getElementById('confirmMessage')!;
        const btnOk = document.getElementById('confirmOk')!;
        const btnCancel = document.getElementById('confirmCancel')!;

        // Set button labels
        btnOk.textContent = window.i18n.t('btn_ok') || 'Compris';
        btnCancel.style.display = 'none';

        titleEl.textContent = window.i18n.t(titleText);
        setMessage(messageEl, messageText);

        modal.style.display = 'flex';

        const cleanup = () => {
            modal.style.display = 'none';
            btnCancel.style.display = 'inline-block';
            btnOk.onclick = null;
        };

        btnOk.onclick = () => { cleanup(); resolve(); };
    });
}

export function showInlinePrompt(titleText: string, defaultValue = '') {
    return new Promise<string | null>((resolve) => {
        const modal = document.getElementById('inlinePrompt')!;
        const titleEl = document.getElementById('promptTitle')!;
        const inputEl = document.querySelector<HTMLInputElement>('#promptInput')!;
        const btnOk = document.getElementById('promptOk')!;
        const btnCancel = document.getElementById('promptCancel')!;

        titleEl.textContent = titleText;
        inputEl.value = defaultValue;

        modal.style.display = 'flex';
        inputEl.focus();

        const cleanup = () => {
            modal.style.display = 'none';
            inputEl.onkeydown = null;
            btnOk.onclick = null;
            btnCancel.onclick = null;
        };

        btnOk.onclick = () => { cleanup(); resolve(inputEl.value); };
        btnCancel.onclick = () => { cleanup(); resolve(null); };

        // Handle Enter key
        inputEl.onkeydown = (e) => {
            if (e.key === 'Enter') {
                cleanup();
                resolve(inputEl.value);
            }
        };
    });
}
