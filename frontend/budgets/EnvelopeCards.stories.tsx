import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {EnvelopeCard} from './EnvelopeCards';

export default {title:'Budgets/Cartes',component:EnvelopeCard} satisfies Meta<typeof EnvelopeCard>;
const actions={showDetail:fn(),editBudget:fn(),deleteBudget:fn(),showAllocationForm:fn(),openReviewModalForBudget:fn()};
const card={id:17,name:"Livret d'épargne <A>",year:2028,month:2,tone:'near',amount:'90,00 €',limit:'100,00 €',
    status:'Reste 10,00 €',pct:90,plannedPct:25,pace:80,categories:['École','Tram <A>'],added:['Tram <A>'],suggestion:'120,00 €'};
export const SpendingActions:StoryObj<typeof EnvelopeCard> = {
    args:{card,actions},
    play:async({canvas,userEvent,args})=>{
        await expect(canvas.getByText('Tram <A>').tagName).toBe('MARK');
        const article=canvas.getByRole('article');
        article.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.actions.showDetail).toHaveBeenCalledWith(17,"Livret d'épargne <A>",2028,2);
        await userEvent.click(canvas.getByRole('button',{name:'120,00 €'}));
        await expect(args.actions.openReviewModalForBudget).toHaveBeenCalledWith(17);
        await expect(args.actions.showDetail).toHaveBeenCalledTimes(1);
    },
};
export const ClosedSavings:StoryObj<typeof EnvelopeCard> = {
    args:{card:{...card,savings:true,closed:true,suggestion:undefined},actions},
    play:async({canvas,userEvent,args})=>{
        await expect(canvas.getAllByRole('button')).toHaveLength(2);
        await userEvent.click(canvas.getAllByRole('button')[0]);
        await expect(args.actions.editBudget).toHaveBeenCalledWith(17);
    },
};
