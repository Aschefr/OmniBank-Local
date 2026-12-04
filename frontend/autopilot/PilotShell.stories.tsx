import {decisionTransactionId} from './feed';
import {countdownLabel} from './status';
import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,spyOn,waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {PilotShell} from './PilotShell';
import {pilotPresentation} from './PilotStatusControls';
import {automationCount} from './AutomationSettings';
import {useState} from 'react';

const actions = {
    showEngagementHud:fn(), openSettingsDrawer:fn(), refresh:fn(), onCylonScannerClick:fn(),
    toggleMasterSwitch:fn(),
};
export default {title:'Écrans/Auto-Pilote/Centre de contrôle', component:PilotShell,
    args:{actions,statement:fn(),t:key => (fr as Record<string,string>)[key] ?? key},
} satisfies Meta<typeof PilotShell>;
export const Navigation:StoryObj<typeof PilotShell> = {
    play:async ({canvas, userEvent,args}) => {
        await userEvent.click(canvas.getByTitle(fr.autopilot_settings_btn_title));
        await expect(args.actions.openSettingsDrawer).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByTitle(fr.autopilot_view_last_statement_tooltip));
        await expect(args.statement).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByTitle(fr.autopilot_hud_tooltip));
        await expect(args.actions.showEngagementHud).toHaveBeenCalledOnce();
        const toggle = canvas.getByRole('button', {name:fr.autopilot_review_title});
        const initial = toggle.getAttribute('aria-expanded') === 'true';
        await userEvent.click(toggle);
        await expect(toggle).toHaveAttribute('aria-expanded', String(!initial));
        await expect(localStorage.getItem('autopilot_collapse_review')).toBe(initial ? '1' : '0');
        toggle.focus();
        await userEvent.keyboard('{Enter}');
        await expect(toggle).toHaveAttribute('aria-expanded', String(initial));
        await userEvent.keyboard(' ');
        await expect(toggle).toHaveAttribute('aria-expanded', String(!initial));
    },
};

export const ScheduledCountdown:StoryObj = {
    render:() => <output>{countdownLabel(3661)}</output>,
    play:async ({canvas}) => {
        await expect(canvas.getByText('1h 01m 01s')).toBeVisible();
        await expect(countdownLabel(61)).toBe('1m 01s');
        await expect(countdownLabel(1)).toBe('1s');
        await expect(countdownLabel(1,true)).toBe('0m 01s');
    },
};

const persistMaster = fn(async (_enabled: boolean) => {});

export const MasterSwitchAndRefresh: StoryObj<typeof PilotShell> = {
    args: {actions: {...actions, toggleMasterSwitch: persistMaster}},
    render: function Harness(args) {
        const [mounted, setMounted] = useState(true);
        return <><button onClick={() => setMounted(!mounted)}>Changer de vue</button>{mounted && <PilotShell {...args}/>}</>;
    },
    play: async ({canvas, canvasElement, userEvent, args}) => {
        const master = canvas.getByRole('switch', {name:fr.autopilot_master_toggle});
        await expect(master).toBeDisabled();
        pilotPresentation.current!.setStatus({is_enabled:false});
        await waitFor(() => expect(master).toBeEnabled());
        let finish = () => {};
        persistMaster.mockImplementation(async (enabled: boolean) => {
            await new Promise<void>(resolve => {finish = resolve;});
            pilotPresentation.current!.setStatus({is_enabled:enabled, preset:'balanced', managed_subtoggles:{auto_create_missing_categories:true,auto_promote_recurrences:true,bank_auto_sync_enabled:true}});
        });
        master.focus();
        await userEvent.keyboard(' ');
        await expect(persistMaster).toHaveBeenCalledWith(true);
        await expect(master).toBeDisabled();
        await userEvent.click(master);
        await expect(persistMaster).toHaveBeenCalledTimes(1);
        finish();
        await waitFor(() => expect(master).toBeChecked());
        await expect(canvasElement.querySelector('#apCockpitLayout')).toHaveClass('is-ap-active');
        await expect(canvasElement.querySelector('#apActiveBriquesBadge')).toHaveTextContent('2/'+automationCount);
        await expect(canvasElement.querySelector('#apHeroSwitchStateText .ap-state-full')).toHaveTextContent(
            fr.autopilot_state_balanced.replace('{count}', '2').replace('{total}', String(automationCount)));
        await userEvent.click(master);
        await expect(persistMaster).toHaveBeenLastCalledWith(false);
        finish();
        await waitFor(() => expect(master).not.toBeChecked());
        await expect(canvas.getByText(fr.autopilot_state_standby)).toBeVisible();
        await expect(canvasElement.querySelector('#apCockpitLayout')).toHaveClass('is-ap-inactive');
        window.dispatchEvent(new CustomEvent('autopilot_updated'));
        await expect(args.actions.refresh).toHaveBeenCalledTimes(1);
        const schedule = spyOn(window, 'setTimeout');
        const cancel = spyOn(window, 'clearTimeout');
        const retry = fn();
        try {
            pilotPresentation.current!.retryReview(retry);
            await waitFor(() => expect(schedule).toHaveBeenCalledWith(retry, 4000));
            const call = schedule.mock.calls.findIndex(([callback]) => callback === retry);
            const timer = schedule.mock.results[call].value;
            await userEvent.click(canvas.getByRole('button', {name:'Changer de vue'}));
            await expect(cancel).toHaveBeenCalledWith(timer);
        } finally {
            schedule.mockRestore();
            cancel.mockRestore();
        }
        window.dispatchEvent(new CustomEvent('autopilot_updated'));
        await expect(args.actions.refresh).toHaveBeenCalledTimes(1);
        await expect(pilotPresentation.current).toBeNull();
    },
};

export const LinkedDecision:StoryObj = {
    render:() => {
        const id = decisionTransactionId({id:7,decision_type:'reconciliation',action:'LINKED',amount:12.75,
            details:{bank_tx:{matched_db_id:42}}});
        return <output>Transaction #{id}</output>;
    },
    play:async ({canvas}) => {
        await expect(canvas.getByText('Transaction #42')).toBeVisible();
        await expect(decisionTransactionId()).toBeUndefined();
    },
};
