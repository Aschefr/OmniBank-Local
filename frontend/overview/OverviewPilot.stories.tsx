import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {OverviewPilot,overviewPilot} from './OverviewPilot';

export default {title:'Cockpit/Panneau Auto-Pilote',component:OverviewPilot,args:{
    t:key=>(fr as Record<string,string>)[key] ?? key,money:value=>value.toFixed(2),toggle:fn(async()=>{}),
    expire:fn(),refresh:fn(async()=>{}),navigate:fn(),
}} satisfies Meta<typeof OverviewPilot>;

export const ReviewDecisions:StoryObj<typeof OverviewPilot> = {
    play:async ({canvas,userEvent,args}) => {
        overviewPilot.current?.update({is_enabled:true,unseen_review_count:101,threshold:88},[
            {id:4,decision_type:'budget_recurrence_sync',action:'',label:'Budget <local>',amount:10.01,details:{old_amount:10.01,new_amount:14.95}},
        ]);
        const trigger=await canvas.findByTitle(fr.overview_autopilot_btn_active);
        trigger.focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(()=>expect(canvas.getByRole('dialog')).toBeVisible());
        await expect(canvas.getByText('99+')).toBeVisible();
        await expect(canvas.getByText('Budget <local>')).toBeVisible();
        await expect(canvas.getByText('10.01 →')).toBeVisible();
        await userEvent.click(canvas.getByRole('switch'));
        await expect(args.toggle).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:/Centre de Contrôle/i}));
        await expect(args.navigate).toHaveBeenCalledOnce();
        await expect(canvas.queryByRole('dialog')).toBeNull();
        await userEvent.click(trigger);
        await waitFor(() => expect(canvas.getByRole('dialog')).toBeVisible());
        await userEvent.click(canvas.getByTitle(fr.btn_close));
        await expect(canvas.queryByRole('dialog')).toBeNull();
    },
};

export const DesktopHover:StoryObj<typeof OverviewPilot> = {
    beforeEach: () => {
        const previous = Object.getOwnPropertyDescriptor(window, 'innerWidth')!;
        Object.defineProperty(window, 'innerWidth', {configurable:true, value:1440});
        return () => { Object.defineProperty(window, 'innerWidth', previous); };
    },
    play:async ({canvas,userEvent}) => {
        const trigger = canvas.getByTitle(fr.overview_autopilot_btn);
        await userEvent.hover(trigger);
        await waitFor(() => expect(canvas.getByRole('dialog')).toBeVisible());
        await userEvent.unhover(trigger);
        await waitFor(() => expect(canvas.queryByRole('dialog')).toBeNull(), {timeout:3000});
    },
};
export const BudgetProposalStates:StoryObj<typeof OverviewPilot> = {
    play:async ({canvas,userEvent}) => {
        overviewPilot.current?.update({is_enabled:true,threshold:85},[
            {id:1,decision_type:'budget_creation_suggestion',action:'AUTO_COMMIT',label:'Loisirs',amount:80},
            {id:2,decision_type:'budget_creation_suggestion',action:'SUGGESTED',label:'Cadeaux',amount:40},
            {id:3,decision_type:'budget_creation_suggestion',action:'EXPIRED',label:'Shopping',amount:52.19},
            {id:4,decision_type:'budget_recalibration',action:'DISMISSED',label:'Sport',amount:0},
        ]);
        await userEvent.click(await canvas.findByTitle(fr.overview_autopilot_btn_active));
        await waitFor(()=>expect(canvas.getByRole('dialog')).toBeVisible());
        await expect(canvas.getByText(fr.autopilot_action_budget_created)).toBeVisible();
        await expect(canvas.getByText(fr.autopilot_action_budget_proposal_pending)).toBeVisible();
        await expect(canvas.getByText(fr.autopilot_action_budget_proposal_expired)).toBeVisible();
        await expect(canvas.getByText(fr.autopilot_action_budget_recalib_dismissed)).toBeVisible();
        // Une proposition non appliquée n'affiche pas un « + » vert comme une rentrée d'argent
        await expect(canvas.getByText('52.19')).toBeVisible();
        await expect(canvas.queryByText('+52.19')).toBeNull();
    },
};
