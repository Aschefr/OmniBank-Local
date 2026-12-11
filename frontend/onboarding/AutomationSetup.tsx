import {LineIcon} from '../layout/LineIcon';
import {switchedCount} from '../autopilot/automationRules';
import {automationCount,automationGroups} from '../autopilot/AutomationSettings';
import {WizardIcon} from './WizardSteps';
import {OllamaSetup} from './OllamaSetup';
import {useCallback,useRef,type ComponentProps} from 'react';
import type {OllamaDraft} from './OllamaSetup';

interface Props {
    enabled:boolean;preset:string;threshold:number;open:boolean;toggles:Record<string,boolean>;balancedCount:number;
    t(key:string):string;ollama:ComponentProps<typeof OllamaSetup>;
    enable(value:boolean):void;choose(preset:string):void;changeThreshold(value:number):void;
    expand():void;toggle(key:string,value:boolean):void;back():void;skip():void;save(draft:OllamaDraft):void;
}
export function AutomationSetup(p:Props) {
    const {t} = p;
    const draft = useRef<OllamaDraft>({enabled:p.ollama.initialEnabled,url:p.ollama.initialUrl,model:p.ollama.configuredModel,reports:true});
    const change = useCallback((value:OllamaDraft) => {draft.current = value;},[]);
    const count = switchedCount(p.toggles);
    return <div className="wizard-step-content wizard-center">
        <h2 className="wizard-step-title"><WizardIcon name="robot" size={22}/> {t('wizard_ai_title')}</h2>
        <p className="wizard-step-desc">{t('wizard_ai_desc')}</p>
        <div className="wizard-autopilot-card">
            <div className="wizard-ap-header">
                <div><div className="wizard-ap-title"><WizardIcon name="robot" size={18}/> <span>{t('autopilot_wizard_title')}</span></div>
                    <div className="wizard-ap-desc">{t('autopilot_wizard_desc')}</div></div>
                <label className="wizard-toggle" style={{flexShrink:0,marginLeft:12}}>
                    <input type="checkbox" id="wizAutopilotToggle" aria-label={t('autopilot_wizard_title')} checked={p.enabled} onChange={e => p.enable(e.currentTarget.checked)}/>
                    <span className="wizard-toggle-slider"/>
                </label>
            </div>
            <div id="wizAutopilotBody" className="wizard-ap-body" style={{display:p.enabled ? 'flex' : 'none'}}>
                <div className="wizard-presets-grid">
                    {(['balanced','full','custom'] as const).map(name => {
                        const custom = name === 'custom', full = name === 'full';
                        return <div key={name} id={'wizPreset'+name.charAt(0).toUpperCase()+name.slice(1)} role="button" tabIndex={0} aria-pressed={p.preset === name}
                            className={'wizard-preset-card'+(name === 'balanced' ? '' : ' '+name+'-preset')+(p.preset === name ? ' active' : '')}
                            onClick={() => p.choose(name)} onKeyDown={e => {if (e.key === 'Enter' || e.key === ' ') {e.preventDefault(); p.choose(name);}}}>
                            <span className="wizard-preset-badge" id={custom ? 'wizPresetCustomBadge' : undefined}
                                style={custom ? {background:'color-mix(in srgb, var(--warning) 15%, transparent)',color:'var(--warning)',border:'1px solid color-mix(in srgb, var(--warning) 35%, transparent)'} : undefined}>
                                <WizardIcon name={custom ? 'wrench' : full ? 'lightning' : 'shield-check'} size={12}/>{' '}
                                {custom ? <span id="wizPresetCustomActiveCount">{count}</span> : full ? automationCount : p.balancedCount}/{automationCount} • {custom ? t('wizard_preset_tailored') : full ? 'Max' : t('wizard_entry_recommended')}
                            </span>
                            <div className="wizard-preset-name">{t('autopilot_wizard_preset_'+name)}</div>
                            <div className="wizard-preset-desc">{t('autopilot_wizard_preset_'+name+'_desc')}</div>
                        </div>;
                    })}
                </div>
                <div className="wizard-threshold-box">
                    <div className="wizard-threshold-header"><label htmlFor="wizThreshold">{t('autopilot_wizard_threshold_title')}</label><span id="wizThresholdVal" className="wizard-threshold-val">{p.threshold}%</span></div>
                    <input id="wizThreshold" type="range" className="wizard-threshold-slider" min="70" max="99" step="1" value={p.threshold} onChange={e => p.changeThreshold(e.currentTarget.valueAsNumber)}/>
                    <div style={{fontSize:11,color:'var(--text-muted)',marginTop:5}}>{t('autopilot_wizard_threshold_desc')}</div>
                </div>
                <div>
                    <button type="button" className="wizard-accordion-btn" aria-expanded={p.open} onClick={p.expand}>
                        <span style={{display:'flex',alignItems:'center',gap:6}}><WizardIcon name="gear-six" size={15}/> <span>{t('autopilot_wizard_customize_btn')}</span>{' '}
                            <span id="wizSubtoggleCountBadge" className="wizard-preset-badge" style={{fontSize:10}}>{count}/{automationCount}</span></span>{' '}
                        <span id="wizAccordionIcon" style={{display:'inline-flex',transform:p.open ? 'rotate(180deg)' : undefined}}><LineIcon name="caret-down"/></span>
                    </button>
                    <div id="wizSubtogglesContainer" className="wizard-accordion-content" style={{display:p.open ? 'flex' : 'none',marginTop:8}}>
                        {automationGroups.map(group => <div className="wizard-subtoggle-group" key={group.category}>
                            <div className="wizard-subtoggle-group-title"><WizardIcon name={group.icon} size={15}/> <span>{t('autopilot_cat_'+group.category)}</span></div>
                            {group.category === 'always' && <div className="ap-always-note">{t('autopilot_cat_always_desc')}</div>}
                            {group.keys.map(key => <label key={key} className="wizard-subtoggle-item" style={{cursor:'pointer'}}>
                                <div className="wizard-subtoggle-item-info"><span className="wizard-subtoggle-item-label">{t('autopilot_subtoggle_'+key)}</span>
                                    <span className="wizard-subtoggle-item-desc">{t('autopilot_subtoggle_'+key+'_desc')}</span></div>
                                <input type="checkbox" id={'wizSub_'+key} checked={!!p.toggles[key]} style={{accentColor:'var(--accent)',cursor:'pointer'}} onChange={e => p.toggle(key,e.currentTarget.checked)}/>
                            </label>)}
                        </div>)}
                    </div>
                </div>
            </div>
        </div>
        <OllamaSetup {...p.ollama} change={change}/>
        <p className="wizard-hint">{t('wizard_ai_optional')}</p>
        <div className="wizard-nav">
            <button className="wizard-btn-ghost wizard-btn-back" data-wizard-back onClick={p.back}><LineIcon name="caret-left"/> {t('wizard_btn_back')}</button>
            <button className="wizard-btn-ghost" onClick={p.skip}>{t('wizard_btn_skip_ai')}</button>
            <button className="wizard-btn-primary" onClick={() => p.save(draft.current)}>{t('wizard_btn_next')} →</button>
        </div>
    </div>;
}
