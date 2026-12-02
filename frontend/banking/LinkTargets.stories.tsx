import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {LinkTargets} from './LinkTargets';

export default {
    title:'Banque/Liaison des opérations',component:LinkTargets,
    args:{transactions:[{id:2,amount:-12.75,description:'Tram <A>',from_account_id:1,raw_description:'CB TRAM',category:'Transport',date_operation:'2026-11-01'},
        {id:3,amount:0,description:'Solde',reconciliation_date:'2026-11-02'}],accounts:[{id:1,name:'Courant'}],selectedId:3,select:fn(),t:(key:string)=>(fr as Record<string,string>)[key]},
} satisfies Meta<typeof LinkTargets>;

export const SelectTarget:StoryObj<typeof LinkTargets> = {
    play:async ({args,canvas,userEvent}) => {
        const row = canvas.getByRole('button',{name:/Tram <A>/});
        await expect(row).toHaveTextContent('-12.75 €');
        await expect(row).toHaveTextContent(fr.ghost_link_status_unreconciled);
        await expect(canvas.getByRole('button',{pressed:true})).toHaveTextContent(fr.ghost_link_status_reconciled);
        row.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.select).toHaveBeenCalledWith(2);
    },
};

export const NoMatches:StoryObj<typeof LinkTargets> = {
    args:{transactions:[]},
    play:async ({canvas})=>{await expect(canvas.getByRole('status')).toHaveTextContent(fr.ghost_link_no_results);},
};
