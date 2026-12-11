import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,fireEvent} from 'storybook/test';
import {AutomationSetup} from './AutomationSetup';
import {defaultAutomation,balancedAutomationCount} from './wizardAutomation';

const t = (key:string) => key;
export default {
    title:'Setup/Automation choices',component:AutomationSetup,
    args:{...defaultAutomation(),open:true,balancedCount:balancedAutomationCount,t,
        ollama:{initialUrl:'http://localhost:11434',initialEnabled:false,configuredModel:'',t,found:String,load:async()=>[]},
        enable:fn(),choose:fn(),changeThreshold:fn(),expand:fn(),toggle:fn(),back:fn(),skip:fn(),save:fn()},
} satisfies Meta<typeof AutomationSetup>;

export const Configure:StoryObj<typeof AutomationSetup> = {
    play:async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByRole('checkbox',{name:'autopilot_wizard_title'}));
        await expect(args.enable).toHaveBeenCalledWith(false);
        const preset = canvas.getByRole('button',{name:/autopilot_wizard_preset_custom/});
        preset.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.choose).toHaveBeenCalledWith('custom');
        const threshold = canvas.getByRole('slider');
        await fireEvent.input(threshold,{target:{value:'86'}});
        await expect(args.changeThreshold).toHaveBeenCalledWith(86);
        await userEvent.click(canvas.getByRole('button',{name:/autopilot_wizard_customize_btn/}));
        await expect(args.expand).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('checkbox',{name:/autopilot_subtoggle_auto_reconcile_transactions/}));
        await expect(args.toggle).toHaveBeenCalledWith('auto_reconcile_transactions',false);
        await userEvent.click(canvas.getByRole('button',{name:/wizard_btn_next/}));
        await expect(args.save).toHaveBeenCalledWith({enabled:false,url:'http://localhost:11434',reports:true,model:''});
    },
};

// La glissière visible de l'interrupteur Auto-Pilote le bascule (la case elle-même est invisible)
export const SliderSwitchesAutopilot:StoryObj<typeof AutomationSetup> = {
    play:async ({canvasElement,args,userEvent}) => {
        const slider = canvasElement.querySelector('#wizAutopilotToggle + .wizard-toggle-slider');
        await expect(slider).not.toBeNull();
        await userEvent.click(slider as HTMLElement);
        await expect(args.enable).toHaveBeenCalledWith(false);
    },
};
