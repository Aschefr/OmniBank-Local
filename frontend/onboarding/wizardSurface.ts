import {createRef} from 'react';

import type {EntryMode} from './AccountsStep';
import type {AutomationDraft} from './wizardAutomation';

export const wizardSurface = createRef<{
    step:number;
    open:boolean;
    automation:AutomationDraft;
    mode:EntryMode;
    changeMode(mode:EntryMode):void;
    show(automation:AutomationDraft):void;
    updateAutomation(patch:Partial<AutomationDraft>):void;
    choose(preset:string):void;
    toggle(key:string,checked:boolean):void;
    dismiss():void;
    go(step:number):void;
    refresh():void;
    hideBanner():void;
}>();
