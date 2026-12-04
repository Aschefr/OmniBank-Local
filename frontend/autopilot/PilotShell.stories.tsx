import {decisionTransactionId} from './feed';
import {countdownLabel} from './status';
import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {PilotShell} from './PilotShell';

const actions = {
    showEngagementHud:fn(), openSettingsDrawer:fn(), onHeroSwitchClick:fn(), onCylonScannerClick:fn(),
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
        await userEvent.click(canvas.getByTitle(fr.autopilot_master_toggle_title));
        await expect(args.actions.onHeroSwitchClick).toHaveBeenCalledOnce();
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
