import {useEffect,useState} from 'react';
import {mountUpdatingScreen} from '../mountUpdatingScreen';
import {WizardIcon} from './WizardSteps';

interface Scene {icon:string;tag:string;title:string;desc:string;tagLabel:string}
interface WalkthroughProps {scenes:Scene[];t(key:string):string;nav(direction:number):void}
export function AutomationWalkthrough({scenes,t,nav}:WalkthroughProps) {
    const [run,setRun] = useState(0);
    const [visible,setVisible] = useState(0);
    useEffect(() => {
        const timers = scenes.map((_,i) => window.setTimeout(() => setVisible(i+1),350+i*900));
        return () => timers.forEach(timer => window.clearTimeout(timer));
    },[run,scenes]);
    return <div className="wizard-step-content">
        <h2 className="wizard-step-title"><WizardIcon name="lightning" size={22}/> {t('wizard_auto_title')}</h2>
        <p className="wizard-step-desc">{t('wizard_auto_desc')}</p>
        <div id="wizScenes">{scenes.map((scene,i) => <div className={'wiz-scene'+(i < visible ? ' visible' : '')} id={'wizScene'+i} key={scene.tag}>
            <div className="wiz-scene-icon"><WizardIcon name={scene.icon} size={24}/></div>
            <div><div className="wiz-scene-title">{scene.title}</div><div className="wiz-scene-desc">{scene.desc}</div>
                <span className="wiz-scene-tag"><WizardIcon name="robot" size={13}/> {scene.tagLabel}</span></div>
        </div>)}</div>
        <p className="wizard-hint"><WizardIcon name="shield-check" size={14}/> {t('wizard_auto_reversible')}</p>
        <div className="wizard-nav">
            <button className="wizard-btn-ghost" onClick={() => nav(-1)}>← {t('wizard_btn_back')}</button>
            <button className="wizard-btn-ghost" onClick={() => {setVisible(0); setRun(run+1);}}>↻ {t('wizard_auto_replay')}</button>
            <button className="wizard-btn-primary" onClick={() => nav(1)}>{t('wizard_btn_next')} →</button>
        </div>
    </div>;
}

export function mountWalkthrough(body:HTMLElement,props:WalkthroughProps) {
    return mountUpdatingScreen(body,props,value => <AutomationWalkthrough {...value}/>).unmount;
}
