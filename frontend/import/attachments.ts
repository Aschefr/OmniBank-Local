export function attachmentUpload(files: FileList, requested: (string | null | undefined)[]) {
    const available = Array.from(files);
    const data = new FormData();
    const paths: string[] = [];
    for (const path of requested) {
        const filename = path?.replace(/\\/g, '/').split('/').pop();
        if (!path || !filename) continue;
        const match = available.find(file => file.name === filename || file.webkitRelativePath.endsWith('/' + filename));
        if (match) {
            data.append('files', match);
            paths.push(path);
        }
    }
    if (!paths.length) return null;
    data.append('relative_paths', JSON.stringify(paths));
    return data;
}

export async function uploadAttachments(files: FileList, requested: (string | null | undefined)[], onStart?: () => void) {
    const body = attachmentUpload(files, requested);
    if (!body) return;
    onStart?.();
    const response = await fetch('/api/csv/upload_attachments', {method:'POST', body});
    if (!response.ok) throw new Error('Échec du transfert des pièces jointes');
    const data: {saved?: Record<string, string>} = await response.json();
    return data.saved;
}
