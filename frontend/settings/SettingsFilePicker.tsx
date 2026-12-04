import {useRef, useState} from 'react';

interface Props {
    id: string;
    accept: string;
    className: string;
    label: string;
    labelKey?: string;
    title?: string;
    onFile(file: File): Promise<void>;
}

export function SettingsFilePicker({id, accept, className, label, labelKey, title, onFile}: Props) {
    const picker = useRef<HTMLInputElement>(null);
    const [pending, setPending] = useState(false);
    async function choose(input: HTMLInputElement) {
        const file = input.files?.[0];
        input.value = '';
        if (!file || pending) return;
        setPending(true);
        try { await onFile(file); }
        finally { setPending(false); }
    }
    return <>
        <input ref={picker} type="file" id={id} accept={accept} aria-label={label} hidden disabled={pending}
            onChange={event => void choose(event.currentTarget)} />
        <button type="button" className={className} title={title} data-i18n={labelKey} disabled={pending}
            onClick={() => picker.current?.click()}>{label}</button>
    </>;
}
