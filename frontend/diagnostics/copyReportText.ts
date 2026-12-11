// host : où poser la zone de texte de secours (dans la fenêtre ouverte, pour rester hors des zones rendues inertes)
export async function copyReportText(text: string, host: HTMLElement = document.body) {
    if (navigator.clipboard?.writeText) {
        // Certains navigateurs intégrés refusent l'accès direct (NotAllowedError) : on passe alors par la copie classique
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch { /* repli ci-dessous */ }
    }
    const opener = document.activeElement;
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;';
    host.appendChild(input);
    try {
        input.select();
        if (!document.execCommand('copy')) throw new Error('Copie du rapport impossible');
    } finally {
        input.remove();
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    }
}
