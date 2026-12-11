import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {ReviewAccountTabs,ReviewSummary} from './ReviewSummary';

export default {title:'Banque/Résumé du relevé',component:ReviewSummary,
    args:{metrics:[{icon:'hourglass',label:'1 en attente',click:fn()}],
        balance:{kind:'difference',text:'Écart : +0.01 €',title:'Solde',adjust:fn(),adjustLabel:'Ajuster',adjustTitle:'Ajuster le solde'}},
} satisfies Meta<typeof ReviewSummary>;
export const AdjustOrFilter:StoryObj<typeof ReviewSummary>={
    play:async({canvas,args,userEvent})=>{
        await userEvent.click(canvas.getByRole('button',{name:'Ajuster'}));
        await expect(args.balance!.adjust).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:/1 en attente/}));
        await expect(args.metrics[0].click).toHaveBeenCalledOnce();
    },
};

const select=fn();
export const AccountSelection:StoryObj<typeof ReviewSummary>={
    render:()=><ReviewAccountTabs tabs={[{name:'Courant',pending:2,suspicious:false,unassigned:false,color:'#36b37e'},
        {name:'Relevé <B>',pending:0,suspicious:true,unassigned:true}]} active={0} select={select}/>,
    play:async({canvas,userEvent})=>{
        await expect(canvas.getByRole('button',{pressed:true})).toHaveTextContent('Courant2');
        // La couleur du compte porte l'onglet (pastille et état choisi)
        await expect(canvas.getByRole('button',{pressed:true}).style.getPropertyValue('--acc')).toBe('#36b37e');
        const account=canvas.getByRole('button',{name:/Relevé <B>/});
        account.focus();
        await userEvent.keyboard('{Enter}');
        await expect(select).toHaveBeenCalledWith(1);
    },
};
