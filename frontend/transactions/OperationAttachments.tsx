import {LineIcon} from '../layout/LineIcon';
import { useEffect, useRef, useState } from 'react';

export interface AttachmentProps {
    initial: string;
    t(key: string): string;
    url(path: string): string;
    open(path: string): void;
    change(value: string): void;
    upload(file: File, signal: AbortSignal): Promise<string | null>;
    report(key: string): void;
}

export function OperationAttachments({initial,t,url,open,change,upload,report}: AttachmentProps) {
    const [paths, setPaths] = useState(() => initial ? initial.split(',') : []);
    const current = useRef(paths);
    const fileInput = useRef<HTMLInputElement>(null);
    const pending = useRef(new Set<AbortController>());
    useEffect(() => {
        const requests = pending.current;
        return () => { for (const request of requests) request.abort(); };
    }, []);
    function update(next: string[]) {
        current.current = next;
        setPaths(next);
        change(next.join(','));
    }
    async function add(file?: File) {
        if (!file) return;
        const request = new AbortController();
        pending.current.add(request);
        try {
            const path = await upload(file,request.signal);
            if (request.signal.aborted) return;
            if (path) update([...current.current,path]);
            else report('msg_upload_failed');
        } catch {
            if (!request.signal.aborted) report('msg_upload_network_error');
        } finally { pending.current.delete(request); }
    }
    return <><label className="input-label" htmlFor="op_file_upload">{t('label_attachments')}</label>
        <div className="attachment-picker"><input type="file" hidden id="op_file_upload" ref={fileInput} onChange={e => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            void add(file);
        }}/><button type="button" className="btn btn-secondary" onClick={() => fileInput.current?.click()}>{t('btn_add_file')}</button></div>
        <div id="op_attachments_list">{paths.map((path,index) => {
            const filename = path.split(/[\\/]/).pop() || path;
            return <div key={index+'-'+path}><LineIcon name="file-text"/> <a href={url(path)} onClick={e => { e.preventDefault(); open(path); }}>{filename}</a>
                <button type="button" title={t('btn_delete')} aria-label={t('btn_delete')+' '+filename}
                    onClick={() => update(current.current.filter((_,i) => i !== index))}><LineIcon name="x"/></button></div>;
        })}</div></>;
}
