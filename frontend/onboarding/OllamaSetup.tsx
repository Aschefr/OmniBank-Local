import {useEffect,useLayoutEffect,useState} from 'react';
import {modelPicker} from '../ai/modelPicker';
import {WizardIcon} from './WizardSteps';

interface LocalModel {name:string;size:number}
export interface OllamaDraft {enabled:boolean;url:string;model:string;reports:boolean}
interface Props {
    change?(draft:OllamaDraft):void;
    picker?:Pick<typeof modelPicker,'bestInstalled'|'markCurrent'|'render'>;
    initialUrl:string;initialEnabled:boolean;configuredModel:string;
    t(key:string):string;found(count:number):string;
    load(url:string):Promise<LocalModel[]>;
}
export function OllamaSetup({initialUrl,initialEnabled,configuredModel,t,found,load,change,picker=modelPicker}:Props) {
    const [enabled,setEnabled] = useState(initialEnabled);
    const [url,setUrl] = useState(initialUrl);
    const [test,setTest] = useState<{url:string} | null>(initialEnabled ? {url:initialUrl} : null);
    const [status,setStatus] = useState<'idle'|'empty'|'loading'|'ready'|'failed'>('idle');
    const [models,setModels] = useState<LocalModel[]>([]);
    const [selected,setSelected] = useState('');
    const [reports,setReports] = useState(true);
    useLayoutEffect(() => {change?.({enabled,url,model:selected,reports});},[change,enabled,url,selected,reports]);
    useEffect(() => {
        if (!test || !enabled) return;
        let current = true;
        const endpoint = test.url.trim();
        async function check() {
            if (!endpoint) {setStatus('empty'); return;}
            setStatus('loading');
            try {
                const available = await load(endpoint);
                if (!current) return;
                setModels(available);
                const choose = (name:string) => {if (current && available.some(model => model.name === name)) setSelected(name);};
                setSelected(available[0]?.name || '');
                setStatus('ready');
                await picker.render('wizAIModelPicker',{
                    url:endpoint,current:configuredModel || undefined,onPick:model => choose(model.name),
                    onDownloaded:() => {if (current) setTest({url:endpoint});},
                });
                if (!current) return;
                const preferred = [configuredModel,picker.bestInstalled('wizAIModelPicker')].find(name => available.some(model => model.name === name));
                const value = preferred || available[0]?.name || '';
                setSelected(value);
                picker.markCurrent('wizAIModelPicker',value);
            } catch {
                if (current) {setModels([]); setSelected(''); setStatus('failed');}
            }
        }
        void check();
        return () => {current = false;};
    },[test,enabled,configuredModel,load,picker]);
    const hasModels = models.length > 0 && status !== 'failed';
    return <div className="wizard-ai-setup" style={{marginTop:8}}>
        <label className="wizard-ai-toggle-row"><span>{t('wizard_ai_enable')}</span>
            <div className="wizard-toggle"><input type="checkbox" id="wizAIToggle" checked={enabled} onChange={e => {
                setEnabled(e.currentTarget.checked); if (e.currentTarget.checked) setTest({url});
            }}/><span className="wizard-toggle-slider"/></div>
        </label>
        <div id="wizAIFields" className="wizard-ai-fields" style={{display:enabled ? 'flex' : 'none'}}>
            <div className="wizard-form-field">
                <label htmlFor="wizAIUrl">{t('wizard_ai_url')}</label>
                <div className="wizard-ai-url-row">
                    <input type="text" id="wizAIUrl" className="wizard-input" value={url} onChange={e => setUrl(e.currentTarget.value)} placeholder="http://127.0.0.1:11434"/>
                    <button className="wizard-btn-secondary" onClick={() => setTest({url})} id="wizTestBtn" disabled={status === 'loading'}>
                        <WizardIcon name={status === 'loading' ? 'hourglass' : 'arrows-clockwise'} size={15}/> {status === 'loading' ? '...' : t('wizard_ai_test')}
                    </button>
                </div>
            </div>
            <div id="wizAIStatus" className="wizard-ai-status" role="status">
                {status === 'empty' && <span className="wizard-status-error"><WizardIcon name="x-circle" size={15}/> {t('wizard_ai_url_empty')}</span>}
                {status === 'loading' && <span className="wizard-status-loading"><WizardIcon name="hourglass" size={15}/> {t('wizard_ai_testing')}</span>}
                {status === 'ready' && <span className="wizard-status-ok"><WizardIcon name="check-circle" size={15}/> {hasModels ? found(models.length) : t('wizard_ai_no_models')}</span>}
                {status === 'failed' && <div style={{fontSize:12,color:'var(--text-muted)',lineHeight:1.4,padding:8,background:'color-mix(in srgb, var(--danger) 8%, transparent)',borderRadius:8,border:'1px solid color-mix(in srgb, var(--danger) 20%, transparent)'}}>
                    <div style={{color:'var(--danger)',fontWeight:700,marginBottom:4}}><WizardIcon name="x-circle" size={15}/> {t('wizard_ai_ollama_not_found')}</div>
                    <div>{t('wizard_ai_install_hint')}</div>
                </div>}
            </div>
            <div id="wizAIModelPicker" hidden={status === 'failed'}/>
            <div id="wizAIModelContainer" className="wizard-form-field" style={{display:hasModels ? 'block' : 'none'}}>
                <label htmlFor="wizAIModel">{t('wizard_ai_model')}</label>
                <select id="wizAIModel" className="wizard-input" value={selected} onChange={e => {setSelected(e.currentTarget.value); picker.markCurrent('wizAIModelPicker',e.currentTarget.value);}}>
                    {models.map(model => <option key={model.name} value={model.name}>{model.name} ({(model.size/1024**3).toFixed(1)} GB)</option>)}
                </select>
            </div>
            <div id="wizAIReportsRow" style={{display:hasModels ? 'block' : 'none',marginTop:10,paddingTop:10,borderTop:'1px dashed var(--border-color)'}}>
                <label style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer',fontSize:12.5}}>
                    <input type="checkbox" id="wizAIReportsToggle" checked={reports} onChange={e => setReports(e.currentTarget.checked)} style={{accentColor:'var(--accent)'}}/><span>{t('wizard_ai_reports_enable')}</span>
                </label>
            </div>
        </div>
    </div>;
}
