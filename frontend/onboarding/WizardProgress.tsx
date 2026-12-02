import {mountUpdatingScreen} from '../mountUpdatingScreen';

export function WizardProgress({step, organisation}: {step:number; organisation:boolean}) {
    const icons = ['hand-waving','lock-simple','bank',organisation ? 'users' : 'coins',
        'note-pencil','lightning','robot','rocket-launch'];
    return <>{icons.map((icon,index) => <div key={index}
        className={'wizard-step-dot' + (index < step ? ' done' : index === step ? ' active' : '')}
        aria-current={index === step ? 'step' : undefined}>
        <span className="wizard-dot-icon"><svg className="ico" width="16" height="16" aria-hidden="true"><use href={'#ni-' + icon}/></svg></span>
        <span className="wizard-dot-line"/>
    </div>)}</>;
}

interface ShellProps {step: number; organisation: boolean; skipLabel: string; dismiss(): void}

export function mountWizardShell(host: HTMLElement, props: ShellProps) {
    return mountUpdatingScreen(host, props, current => <>
        <button id="wizardSkipBtn" className="wizard-skip-btn" onClick={current.dismiss}>
            ✕ <span data-i18n="wizard_skip">{current.skipLabel}</span>
        </button>
        <div className="wizard-container">
            <div className="wizard-progress" id="wizardProgress">
                <WizardProgress step={current.step} organisation={current.organisation}/>
            </div>
            <div className="wizard-body" id="wizardBody"/>
        </div>
    </>);
}
