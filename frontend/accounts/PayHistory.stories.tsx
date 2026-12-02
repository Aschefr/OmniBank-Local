import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {PayHistory} from './PayHistory';

export default {
    title:'Comptes/Historique des paies', component:PayHistory,
    decorators:[Story => <table><tbody><Story/></tbody></table>],
    args:{
        rows:[
            {logical_period:'2026-11', date:'2026-11-30', amount:null, description:'', is_placeholder:true},
            {logical_period:'2026-10', date:'2026-10-31', amount:0, description:'Période forcée', is_override:true},
            {logical_period:'2026-09', date:'2026-09-30', id:51, amount:2010.03, description:'Paie <été>'},
        ], lang:'fr', t:key => (fr as Record<string,string>)[key] ?? key, date:x => x, money:x => x.toFixed(2),
        define:fn(), restore:fn(), reject:fn(),
    },
} satisfies Meta<typeof PayHistory>;

export const Review: StoryObj<typeof PayHistory> = {
    play:async ({canvas,args,userEvent}) => {
        await expect(canvas.getByText('2010.03')).toBeVisible();
        await userEvent.click(canvas.getByTitle(fr.btn_define_salary));
        await expect(args.define).toHaveBeenCalledWith('2026-11');
        await userEvent.click(canvas.getByRole('button',{name:'🔄 '+fr.btn_restore_default}));
        await expect(args.restore).toHaveBeenCalledWith(true);
        const reject = canvas.getByTitle(fr.btn_reject_salary);
        await userEvent.click(reject);
        await expect(args.reject).not.toHaveBeenCalled();
        await userEvent.click(reject);
        await expect(args.reject).toHaveBeenCalledWith(51);
    },
};
export const Empty: StoryObj<typeof PayHistory> = {
    args:{rows:[]},
    play:async ({canvas}) => { await expect(canvas.getByText(fr.msg_no_history)).toBeVisible(); },
};
