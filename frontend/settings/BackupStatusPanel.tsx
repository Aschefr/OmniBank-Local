import {IconText} from '../layout/IconText';
import {LineIcon} from '../layout/LineIcon';
export interface BackupStatus {
    status?:{last_date?:string;last_size_bytes?:number;success:boolean;error?:string};
    files?:{created:string;filename:string;size_bytes:number}[];
    backups_dir?:string;
}
const size = (bytes:number) => (bytes/1024/1024).toFixed(2)+' MB';
interface Props {data:BackupStatus;t(key:string):string;copy(path:string):Promise<void>|void;download(name:string):void}
export function BackupStatusPanel({data,t,copy,download}:Props) {
    const {status,files=[],backups_dir:dir=''} = data;
    if (!status && !files.length) return <p style={{color:'var(--text-muted)',fontSize:12,fontStyle:'italic'}}>{t('config_auto_backup_none_yet')}</p>;
    return <>
        {status && <div style={{background:'var(--bg-main)',borderRadius:8,padding:12,marginBottom:12,border:'1px solid var(--border-color)'}}>
            <div style={{display:'flex',gap:20,flexWrap:'wrap',fontSize:12}}>
                <div><LineIcon name="calendar-blank"/> <strong>{t('config_auto_backup_last')} :</strong> {status.last_date ? new Date(status.last_date).toLocaleString() : '-'} — {status.last_size_bytes ? size(status.last_size_bytes) : '-'}</div>
                <div><IconText text={status.success ? '✅ '+t('config_auto_backup_success') : '❌ '+t('config_auto_backup_failed')+(status.error ? ': '+status.error : '')}/></div>
            </div>
            <div style={{fontSize:12,color:'var(--text-muted)',marginTop:8}}><LineIcon name="folder-simple"/> <strong>{t('config_auto_backup_path')} :</strong></div>
            <div style={{display:'flex',alignItems:'center',gap:6,marginTop:4}}>
                <input type="text" readOnly value={dir} id="autoBackupPathInput" aria-label={t('config_auto_backup_path')} onClick={event => event.currentTarget.select()}
                    style={{flex:1,fontSize:12,fontFamily:'monospace',padding:'4px 8px',background:'var(--bg-surface)',border:'1px solid var(--border-color)',borderRadius:4,color:'var(--text-main)',cursor:'text',minWidth:0}}/>
                <button className="btn btn-secondary btn-xs" style={{padding:'4px 10px',fontSize:12,whiteSpace:'nowrap'}} onClick={() => copy(dir)} title={t('config_auto_backup_copy_path')}><LineIcon name="clipboard-text"/> {t('config_auto_backup_copy_path')}</button>
            </div>
            <div style={{fontSize:12,color:'var(--text-muted)',marginTop:5,fontStyle:'italic'}}><LineIcon name="lock-simple"/> {t('config_auto_backup_path_hint')}</div>
        </div>}
        {files.length > 0 && <>
            <div style={{fontSize:12,fontWeight:600,color:'var(--text-muted)',marginBottom:6}}>{t('config_auto_backup_available')}</div>
            <div style={{display:'flex',flexDirection:'column',gap:4}}>{files.map(file =>
                <div key={file.filename} style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'6px 10px',background:'var(--bg-main)',borderRadius:6,border:'1px solid var(--border-color)',fontSize:12}}>
                    <span><LineIcon name="package"/> {file.filename} <span style={{color:'var(--text-muted)'}}>({new Date(file.created).toLocaleString()} — {size(file.size_bytes)})</span></span>
                    <button className="btn btn-secondary" style={{padding:'2px 8px',fontSize:12}} aria-label={t('btn_download')+' '+file.filename} onClick={() => download(file.filename)}><LineIcon name="floppy-disk"/></button>
                </div>)}</div>
        </>}
    </>;
}
