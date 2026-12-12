import {useEffect,useRef,useState} from 'react';
import {SuggestInput} from '../common/SuggestInput';

interface LetterheadProps {
    title:string;
    changeTitle(value:string):void;
    logo:string | null;
    left:boolean;
    right:boolean;
    t(key:string):string;
    save(key:string,value:string | boolean):void;
    upload(input:HTMLInputElement,done:(logo:string)=>void):void | (()=>void);
    remove():void;
}

export function ReportLetterhead(props:LetterheadProps) {
    const {t,save,upload,remove} = props;
    const input = useRef<HTMLInputElement>(null);
    const cancelUpload = useRef<void | (()=>void)>(undefined);
    useEffect(() => () => cancelUpload.current?.(), []);
    const [sides,setSides] = useState({left:props.left,right:props.right});
    const [logo,setLogo] = useState(props.logo);
    const logoButton = {fontSize:12,padding:'6px 14px'};
    return <div style={{padding:12,background:'rgba(var(--accent-rgb), 0.06)',borderRadius:8,border:'1px solid rgba(var(--accent-rgb), 0.2)'}}>
        <div style={{display:'flex',flexDirection:'column',gap:10}}>
            <SuggestInput type="text" id="exportHeaderTitle" className="inline-input" list="exportTitlePresets" placeholder={t('export_header_title_placeholder')}
                value={props.title} style={{width:'100%'}} onChange={event => props.changeTitle(event.currentTarget.value)}/>
            <datalist id="exportTitlePresets">{['annual','result','cse','personal'].map(name => <option key={name} value={t('export_preset_'+name)}/>)}</datalist>
            <div style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap'}}>
                <button className="btn btn-secondary" style={logoButton} onClick={() => input.current?.click()}>{t('export_header_logo_import')}</button>
                <input ref={input} type="file" id="exportLogoFileInput" accept="image/*" style={{display:'none'}} onChange={event => {cancelUpload.current?.();cancelUpload.current=upload(event.currentTarget,setLogo);}}/>
                {logo && <button className="btn btn-danger" style={logoButton} onClick={() => {
                    cancelUpload.current?.();remove(); setLogo(null); if (input.current) input.current.value = '';
                }}>{t('export_header_logo_remove')}</button>}
            </div>
            {logo ? <img id="exportLogoPreview" src={logo} alt="" style={{maxHeight:60,maxWidth:200,borderRadius:6,border:'1px solid var(--border-color)',objectFit:'contain'}}/> : <div id="exportLogoPreview"/>}
            <div style={{display:'flex',gap:16,flexWrap:'wrap'}}>
                {(['left','right'] as const).map(side => <label key={side} style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer',fontSize:12}}>
                    <input type="checkbox" id={side === 'left' ? 'exportLogoLeft' : 'exportLogoRight'} checked={sides[side]}
                        style={{accentColor:'var(--accent)'}} onChange={event => {const checked=event.currentTarget.checked;setSides({...sides,[side]:checked});save('print_logo_'+side,checked);}}/>
                    {t('export_logo_position_'+side)}
                </label>)}
            </div>
        </div>
    </div>;
}
