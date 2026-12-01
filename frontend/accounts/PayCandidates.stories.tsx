import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {PayCandidates} from './PayCandidates';
import fr from '../../static/i18n/fr.json';
export default {title:'Comptes/Correction de la paie',component:PayCandidates,
    decorators:[Story => <table><tbody><Story/></tbody></table>],args:{
        rows:[{id:17,date:'2026-11-30',description:'Virement',amount:2150.35,is_salary:false}],
        t:key => (fr as Record<string,string>)[key] ?? key, date:value => value, money:value => value.toFixed(2), select:fn(),
    }} satisfies Meta<typeof PayCandidates>;
export const Rejected: StoryObj<typeof PayCandidates> = {
    play:async ({canvas,args,userEvent}) => {
        await expect(canvas.getByText(fr.label_rejected)).toBeVisible();
        await userEvent.click(canvas.getByTitle(fr.btn_apply));
        await expect(args.select).toHaveBeenCalledWith(17);
    },
};
