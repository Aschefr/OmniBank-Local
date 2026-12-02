import {useState} from 'react';
import {mountUpdatingScreen} from '../mountUpdatingScreen';
import {WizardIcon} from './WizardSteps';

const themes = [
    {id:'dark', icon:'moon', key:'wizard_theme_dark', bg:'#161c24', accent:'#6366f1'},
    {id:'light', icon:'sun', key:'wizard_theme_light', bg:'#f4f6f8', accent:'#6366f1'},
    {id:'titanium-dark', icon:'moon-stars', key:'wizard_theme_titanium_dark', bg:'#21252d', accent:'#60a5fa'},
    {id:'titanium-light', icon:'snowflake', key:'wizard_theme_titanium_light', bg:'#f7f5f0', accent:'#c25e00'},
];
const currencies = {
    EUR:'EUR (€) - Euro', USD:'USD ($) - Dollar US', GBP:'GBP (£) - Livre Sterling',
    CHF:'CHF - Franc Suisse', CAD:'CAD (CA$) - Dollar Canadien', JPY:'JPY (¥) - Yen Japonais',
};
const labelStyle = {fontSize:11, fontWeight:'bold', color:'var(--text-muted)', textTransform:'uppercase'} as const;
interface Props {
    initialTheme:string; initialCurrency:string; initialOrg:boolean;
    t(key:string):string;
    language:string;
    setLanguage(language:string):Promise<void>;
    applyTheme(id:string):void;
    start(currency:string, organization:boolean):Promise<boolean>;
}
export function WelcomeStep(props: Props) {
    const [theme,setTheme] = useState(props.initialTheme);
    const [currency,setCurrency] = useState(props.initialCurrency);
    const [org,setOrg] = useState(props.initialOrg);
    const [lang,setLang] = useState(props.language);
    const [busy,setBusy] = useState(false);
    async function changeLanguage(language:string) {
        setBusy(true);
        try { await props.setLanguage(language); setLang(language); }
        finally { setBusy(false); }
    }
    async function start() {
        setBusy(true);
        try { if (!await props.start(currency,org)) setOrg(false); }
        finally { setBusy(false); }
    }
    const {t} = props;
    return <div className="wizard-step-content wizard-center">
        <div className="wizard-logo-anim">
            <img src="/static/img/logo.png" alt="OmniBank Logo" style={{width:72,height:72,borderRadius:18,objectFit:'cover',boxShadow:'0 4px 16px rgba(0,0,0,0.25)'}}/>
        </div>
        <h1 className="wizard-title">{t('wizard_welcome_title')}</h1>
        <p className="wizard-subtitle">{t('wizard_welcome_desc')}</p>
        <div className="wizard-lang-picker">{[['fr','fr','Français'],['en','gb','English']].map(([id,flag,name]) =>
            <button key={id} className={'wizard-lang-btn' + (id === lang ? ' active' : '')} aria-pressed={id === lang}
                disabled={busy} onClick={() => changeLanguage(id)}><span className={'fi fi-'+flag}/> {name}</button>)}</div>
        <div style={{marginTop:18,width:'100%',maxWidth:440}}>
            <label style={{...labelStyle,letterSpacing:0.5}}>{t('wizard_theme_title') || "Thème d'affichage"}</label>
            <div className="wizard-theme-picker">{themes.map(item =>
                <button type="button" key={item.id} aria-pressed={theme === item.id} style={{font:'inherit',textAlign:'inherit',color:'inherit'}}
                    className={'wizard-theme-card'+(theme === item.id ? ' active' : '')}
                    onClick={() => { setTheme(item.id); props.applyTheme(item.id); }}>
                    <span className="wizard-theme-icon"><WizardIcon name={item.icon} size={20}/></span>
                    <span className="wizard-theme-info"><span className="wizard-theme-name">{t(item.key) || item.id}</span>
                        <span className="wizard-theme-dots"><span className="wizard-theme-dot" style={{background:item.bg}}/>
                            <span className="wizard-theme-dot" style={{background:item.accent}}/></span>
                    </span>
                </button>)}</div>
        </div>
        <div style={{marginTop:12,textAlign:'center'}}>
            <label htmlFor="wizBaseCurrency" style={labelStyle}>{t('config_base_currency_label') || 'Devise Principale Globale'}</label>
            <select id="wizBaseCurrency" className="wizard-input" style={{marginTop:5,textAlign:'center',maxWidth:220,marginLeft:'auto',marginRight:'auto',display:'block'}}
                value={currency} onChange={event => setCurrency(event.target.value)}>
                {Object.entries(currencies).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
            </select>
        </div>
        <div className="wizard-org-toggle">
            <label className="wizard-ai-toggle-row" style={{justifyContent:'center', gap:14}}>
                <WizardIcon name="buildings" size={18}/><span>{t('wizard_org_mode')}</span>
                <div className="wizard-toggle"><input type="checkbox" id="wizOrgToggle" checked={org} onChange={event => setOrg(event.target.checked)}/>
                    <span className="wizard-toggle-slider"/></div>
            </label>
            <p className="wizard-hint">{t('wizard_org_mode_hint')}</p>
        </div>
        <button className="wizard-btn-primary" disabled={busy} onClick={start}>{t('wizard_btn_start')} →</button>
    </div>;
}

export function mountWelcome(body:HTMLElement, props:Props) {
    return mountUpdatingScreen(body, props, current => <WelcomeStep {...current}/>).unmount;
}
