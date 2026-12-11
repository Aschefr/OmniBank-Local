import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {SeriesAutomations} from './SeriesAutomations';

export default {title:'Écrans/Récurrences/Automatismes',component:SeriesAutomations,args:{
    config:{auto_pilot_enabled:'true',auto_promote_recurrences:'true',auto_skip_unreconciled_recurrences:'true',auto_close_unreconciled_recurrences:'true'},
    since:'2026-01-15',t:key=>(en as Record<string,string>)[key] ?? key,close:fn(),save:fn(async()=>true),
}} satisfies Meta<typeof SeriesAutomations>;

export const DependentOptions:StoryObj<typeof SeriesAutomations> = {
    play:async ({canvas,userEvent,args})=>{
        const box=(prefix:string)=>canvas.getByRole('checkbox',{name:new RegExp(args.t('autopilot_subtoggle_'+prefix).slice(0,20),'i')});
        const date=canvas.getByLabelText(new RegExp(en.rec_auto_promote_since_label));
        await expect(date).toBeDisabled();
        await userEvent.click(box('auto_promote_recurrences'));
        await expect(date).toBeEnabled();
        await userEvent.clear(date);
        await userEvent.type(date,'2026-02-28');
        await expect(box('auto_skip_unreconciled_recurrences')).toBeDisabled();
        await userEvent.click(box('auto_link_deviant_recurrences'));
        await expect(box('auto_close_unreconciled_recurrences')).toBeEnabled();
        await userEvent.click(box('auto_skip_unreconciled_recurrences'));
        await expect(box('auto_close_unreconciled_recurrences')).toBeDisabled();
        await userEvent.click(canvas.getByRole('button',{name:args.t('btn_save')}));
        await expect(args.save).toHaveBeenCalledWith({auto_promote_recurrences:'false',auto_promote_recurrences_since:'2026-02-28',
            auto_link_deviant_recurrences:'true',auto_propagate_recurrence_hikes:'false',auto_skip_unreconciled_recurrences:'false',auto_close_unreconciled_recurrences:'false'});
    },
};
