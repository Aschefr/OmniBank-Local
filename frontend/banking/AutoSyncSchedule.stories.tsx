import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {AutoSyncSchedule, publishSchedule} from './AutoSyncSchedule';
import {bankVault} from './vault';

const t = (key: string) => (en as Record<string,string>)[key] ?? key;
const url = '/api/bank-sync/settings/auto-sync';
let settings = {enabled:false, interval_hours:7};
let fail = false;
const post = fn(async (_url: string, next: typeof settings) => {
    if (fail) throw new Error('Fixture unavailable');
    settings = {...next};
});
function makeBank() {
    return {...bankVault, autoSyncSettings:{...settings}, vaultStatus:{is_unlocked:false, remaining_days:0, remaining_seconds:0},
        connections:[{id:1}], updateVaultCountdownDisplay:fn(), showToast:fn(), unlockVaultManually:fn(async () => {})};
}
let bank = makeBank();
export default {
    title:'Banque/Planification automatique', component:AutoSyncSchedule, args:{t, pilot:true},
    async beforeEach() {
        const {API, i18n, AutopilotView} = window;
        settings = {enabled:false, interval_hours:7};
        fail = false;
        bank = makeBank();
        Object.assign(window, {API:{get:async () => ({...settings}), post}, i18n:{t,tp:t}, AutopilotView:{_status:{is_enabled:true}}});
        await bank.loadAutoSyncSettings();
        return () => {publishSchedule(null); Object.assign(window, {API, i18n, AutopilotView});};
    },
} satisfies Meta<typeof AutoSyncSchedule>;

export const PersistedSchedule: StoryObj<typeof AutoSyncSchedule> = {
    play: async ({canvas, userEvent}) => {
        const enabled = canvas.getByRole('checkbox');
        const hours = canvas.getByRole('combobox');
        await expect(hours).toHaveValue('7');
        enabled.focus();
        await userEvent.keyboard(' ');
        await waitFor(() => expect(enabled).toBeChecked());
        await expect(post).toHaveBeenCalledWith(url, {enabled:true, interval_hours:7});
        await userEvent.click(canvas.getByRole('button', {name:en.bank_sync_auto_sync_unlock_btn}));
        await expect(bank.unlockVaultManually).toHaveBeenCalledOnce();
        await userEvent.selectOptions(hours, '48');
        await waitFor(() => expect(hours).toHaveValue('48'));
        await expect(post).toHaveBeenLastCalledWith(url, {enabled:true, interval_hours:48});
        fail = true;
        await userEvent.selectOptions(hours, '12');
        await waitFor(() => expect(bank.showToast).toHaveBeenLastCalledWith(expect.stringContaining('Fixture unavailable'), 'error'));
        await expect(hours).toHaveValue('48');
        bank = makeBank();
        await bank.loadAutoSyncSettings();
        await expect(enabled).toBeChecked();
        await expect(hours).toHaveValue('48');
        bank.connections.length = 0;
        bank.renderVaultStatusBar();
        await waitFor(() => expect(canvas.queryByRole('checkbox')).not.toBeInTheDocument());
    },
};
