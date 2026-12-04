import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {OperationAutomations} from '../transactions/OperationAutomations';

const post = fn(async (_url:string, _value:object) => ({}));
const navigate = fn();
const notify = fn();
const meta = {
    title:'Auto-Pilot/Local master switch', component:OperationAutomations,
    args:{
        config:{auto_pilot_enabled:'false',auto_reconcile_transactions:'true'},
        t:key=>(en as Record<string,string>)[key] ?? key,
        close:fn(), save:fn(async()=>true), history:async()=>[],
    },
    beforeEach() {
        const previous = {API:window.API, app:window.app, showToast:window.showToast};
        Object.assign(window,{API:{post},app:{config:{},loadView:navigate},showToast:notify});
        post.mockClear(); navigate.mockClear(); notify.mockClear();
        return () => { Object.assign(window,previous); };
    },
} satisfies Meta<typeof OperationAutomations>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ActivateAndInspectCenter:Story = {
    play:async ({canvas,canvasElement,args,userEvent})=>{
        const rule=canvasElement.querySelector<HTMLInputElement>('#cfg_auto_reconcile_transactions')!;
        await expect(rule).toBeChecked();
        const activation=canvas.getByRole('button',{name:en.automations_switch_activate});
        activation.focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(()=>expect(canvas.getByRole('status')).toHaveTextContent(en.automations_switch_active_title));
        await expect(post).toHaveBeenCalledOnce();
        await expect(post).toHaveBeenCalledWith('/api/autopilot/toggle',{enabled:true});
        await expect(rule).toBeChecked();
        await expect(args.save).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('button',{name:en.automations_switch_center}));
        await expect(args.close).toHaveBeenCalledOnce();
        await expect(navigate).toHaveBeenCalledOnce();
        await expect(navigate).toHaveBeenCalledWith('autopilot');
    },
};
export const RetryFailedActivation:Story = {
    play:async ({canvas,userEvent})=>{
        post.mockRejectedValueOnce(new Error('Offline'));
        const activate=canvas.getByRole('button',{name:en.automations_switch_activate});
        await userEvent.click(activate);
        await waitFor(()=>expect(notify).toHaveBeenCalledWith(en.autopilot_toast_subtoggle_error,'error'));
        await expect(canvas.getByRole('status')).toHaveTextContent(en.automations_standby_title);
        await userEvent.click(activate);
        await waitFor(()=>expect(canvas.getByRole('status')).toHaveTextContent(en.automations_switch_active_title));
    },
};
