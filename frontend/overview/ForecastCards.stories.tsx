import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {ForecastCards} from './ForecastCards';

export default {title:'Cockpit/Prévisions',component:ForecastCards,args:{select:fn(),cards:[
    {key:'remaining',icon:'💰',label:'Marge nette',hint:'Prévision',tooltip:'Ouvrir la fiche',value:'−12,35 €',
        color:'text-red',balance:{label:'Solde fin de mois',value:'87,65 €'}},
]}} satisfies Meta<typeof ForecastCards>;

export const NegativeMargin: StoryObj<typeof ForecastCards> = {
    play:async ({canvas,userEvent,args}) => {
        const card = canvas.getByRole('button',{name:/Marge nette/});
        await expect(card).toHaveTextContent('−12,35 €');
        await expect(canvas.getByTitle('Solde fin de mois')).toHaveTextContent('87,65 €');
        card.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.select).toHaveBeenCalledWith('remaining');
    },
};
