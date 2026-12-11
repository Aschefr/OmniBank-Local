import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,within} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {SetupSummary,DemoBanner} from './SetupSummary';

export default {
    title:'Assistant/Récapitulatif',component:SetupSummary,
    args:{accounts:[{id:1,name:'Courant <USD>',type:'Compte courant',balance:'12,34 $'}],
        theme:fr.wizard_theme_dark,home:fr.nav_cockpit,enabled:true,preset:fr.autopilot_wizard_preset_balanced,active:5,total:12,
        threshold:85,ai:true,sync:true,linked:true,demo:true,t:key => (fr as Record<string,string>)[key] ?? key,launch:fn(),seedDemo:fn()},
} satisfies Meta<typeof SetupSummary>;

export const LaunchWithStatement:StoryObj<typeof SetupSummary> = {
    play:async ({canvas,args,userEvent}) => {
        // « Activé » figure aussi dans le bloc Auto-Pilote : on vise le bloc Assistant IA
        const ai = canvas.getByRole('heading',{name:fr.wizard_recap_ai}).closest<HTMLElement>('.wizard-recap-section')!;
        await expect(within(ai).getByText(fr.wizard_recap_ai_on)).toBeVisible();
        await expect(canvas.getByText('Courant <USD>')).toBeVisible();
        await expect(canvas.getByText('12,34 $')).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:fr.wizard_btn_launch_sync}));
        await expect(args.launch).toHaveBeenCalledOnce();
    },
};

export const SeedDemo:StoryObj<typeof SetupSummary> = {
    args:{demo:false},
    play:async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByRole('button',{name:fr.wizard_btn_demo}));
        await expect(args.seedDemo).toHaveBeenCalledOnce();
    },
};
export const DemoActions:StoryObj<typeof DemoBanner> = {
    render:args => <DemoBanner {...args}/>,
    args:{t:key => (fr as Record<string,string>)[key] ?? key,reset:fn(),keep:fn()},
    play:async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByRole('button',{name:new RegExp(fr.demo_banner_reset)}));
        await expect(args.reset).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:fr.demo_banner_keep}));
        await expect(args.keep).toHaveBeenCalledOnce();
    },
};
