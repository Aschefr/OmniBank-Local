export async function copyReportText(text: string) {
    if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }
    const opener = document.activeElement;
    const input = document.createElement('textarea');
    input.value = text;
    document.body.appendChild(input);
    try {
        input.select();
        if (!document.execCommand('copy')) throw new Error('Copie du rapport impossible');
    } finally {
        input.remove();
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    }
}
