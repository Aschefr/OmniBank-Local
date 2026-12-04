import {renderContainer} from '../containerRoot';
import {createRef, useState, type RefObject} from 'react';
import {mountDialog} from '../mountDialog';

interface DirectoryProps {
    select(files: FileList | null): void;
    cancel?(): void;
    inputRef?: RefObject<HTMLInputElement | null>;
    disabled?: boolean;
}

function DirectoryInput({select, cancel, inputRef, disabled}: DirectoryProps) {
    return <input type="file" hidden disabled={disabled} ref={input => {
        if (input) input.webkitdirectory = true;
        if (inputRef) inputRef.current = input;
        if (input && cancel) {
            input.addEventListener('cancel', cancel);
            return () => { input.removeEventListener('cancel', cancel); if (inputRef) inputRef.current = null; };
        }
    }} onChange={event => select(event.currentTarget.files)} />;
}

export function chooseAttachmentFolder(select: DirectoryProps['select']) {
    const inputRef = createRef<HTMLInputElement>();
    const dismiss = mountDialog(close => <DirectoryInput inputRef={inputRef} cancel={close}
        select={files => { close(); select(files); }} />);
    try {
        inputRef.current?.click();
    } catch (error) {
        dismiss();
        throw error;
    }
}

interface PromptProps {
    title: string;
    message: string;
    ignoreLabel: string;
    folderLabel: string;
    loadingLabel: string;
    ignore(): void;
    upload(files: FileList): Promise<void>;
}

export function AttachmentFolderPrompt({title, message, ignoreLabel, folderLabel, loadingLabel, ignore, upload}: PromptProps) {
    const [busy, setBusy] = useState(false);
    return <div style={{position:'fixed', inset:0, width:'100vw', height:'100vh', backgroundColor:'rgba(0,0,0,0.5)',
        display:'flex', alignItems:'center', justifyContent:'center', zIndex:9999}}>
        <div role="dialog" aria-modal="true" aria-label={title} style={{background:'var(--bg-surface)', padding:20,
            borderRadius:8, maxWidth:500, textAlign:'center', boxShadow:'0 4px 15px rgba(0,0,0,0.2)'}}>
            <h3 style={{marginTop:0}}>{title}</h3>
            <p>{message}</p>
            <div style={{marginTop:20, display:'flex', justifyContent:'center', gap:10}}>
                <button className="btn btn-secondary" disabled={busy} onClick={ignore}>{ignoreLabel}</button>
                <label className="btn btn-primary" style={{cursor:'pointer', pointerEvents:busy ? 'none' : undefined}}>
                    {busy ? loadingLabel : folderLabel}
                    <DirectoryInput disabled={busy} select={async files => {
                        if (!files?.length) {ignore(); return;}
                        setBusy(true);
                        try {await upload(files);} finally {setBusy(false);}
                    }} />
                </label>
            </div>
        </div>
    </div>;
}

export function openAttachmentFolderPrompt(props: PromptProps) {
    mountDialog(close => <AttachmentFolderPrompt {...props}
        ignore={() => {close(); props.ignore();}}
        upload={async files => {try {await props.upload(files);} finally {close();}}} />);
}

export function AttachmentOption() {
    return <label style={{display:'flex', alignItems:'center', gap:8, marginTop:10, fontSize:13, cursor:'pointer'}}>
        <input type="checkbox" id="importAttachmentsCheck" defaultChecked />
        {window.i18n.t('import_include_attachments')}
    </label>;
}

export function renderAttachmentOption(visible: boolean) {
    const host = document.getElementById('importAttachmentOption');
    if (host) renderContainer(host,visible ? <AttachmentOption/> : null);
}
