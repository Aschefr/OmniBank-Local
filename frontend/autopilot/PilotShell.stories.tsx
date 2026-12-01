import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {PilotShell} from './PilotShell';

const actions = {
    showEngagementHud:fn(), openSettingsDrawer:fn(), onHeroSwitchClick:fn(), onCylonScannerClick:fn(),
    toggleMasterSwitch:fn(), toggleReviewSection:fn(), closeOverrideModal:fn(), classifyOverrideWithAI:fn(), submitOverride:fn(),
};
export default {title:'Écrans/Auto-Pilote/Centre de contrôle', component:PilotShell,
    args:{actions,statement:fn(),categoryTrigger:'',t:key => (fr as Record<string,string>)[key] ?? key},
} satisfies Meta<typeof PilotShell>;
export const Navigation:StoryObj<typeof PilotShell> = {
    play:async ({canvas, userEvent,args}) => {
        await userEvent.click(canvas.getByTitle(fr.autopilot_settings_btn_title));
        await expect(args.actions.openSettingsDrawer).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByTitle(fr.autopilot_view_last_statement_tooltip));
        await expect(args.statement).toHaveBeenCalledOnce();
    },
};
