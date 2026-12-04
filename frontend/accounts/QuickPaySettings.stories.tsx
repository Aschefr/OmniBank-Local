import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor, within} from 'storybook/test';
import {QuickPaySettings, quickPay} from './QuickPaySettings';
import fr from '../../static/i18n/fr.json';

export default {
    title:'Barre latérale/Paramètres de paie', component:QuickPaySettings,
    args:{t:key=>(fr as Record<string,string>)[key] ?? key, save:fn(async () => {})},
} satisfies Meta<typeof QuickPaySettings>;

export const EditPaySchedule:StoryObj<typeof QuickPaySettings> = {
    play: async ({canvas, canvasElement, userEvent, args}) => {
        quickPay.current?.update({org:false,bimonthly:true,categories:['Salaire <local>'],
            fields:{type:'monthly',day:'5',second:'20',category:'',threshold:'30'}});
        const type=canvasElement.querySelector<HTMLSelectElement>('#quickPayType')!;
        await waitFor(() => expect(type).toBeVisible());
        await userEvent.selectOptions(type,'bimonthly');
        const first=canvasElement.querySelector<HTMLInputElement>('#quickPayDay')!;
        const second=canvasElement.querySelector<HTMLInputElement>('#quickPayDay2')!;
        const threshold=canvasElement.querySelector<HTMLInputElement>('#quickPayThreshold')!;
        await expect(second).toBeVisible();
        for(const [input,value] of [[first,'7'],[second,'22'],[threshold,'35']] as const) {
            await userEvent.clear(input);
            await userEvent.type(input,value);
            await userEvent.tab();
        }
        const category=canvasElement.querySelector<HTMLSelectElement>('#quickPayCategory')!;
        await userEvent.selectOptions(category,within(category).getByRole('option',{name:'Salaire <local>'}));
        await waitFor(() => expect(args.save).toHaveBeenLastCalledWith({
            type:'bimonthly',day:'7',second:'22',category:'Salaire <local>',threshold:'35',
        }));
        await userEvent.selectOptions(type,'monthly');
        await expect(second).not.toBeVisible();
        await expect(canvas.getByText('Salaire <local>')).toBeInTheDocument();
        await waitFor(() => expect(args.save).toHaveBeenLastCalledWith({
            type:'monthly',day:'7',second:'',category:'Salaire <local>',threshold:'35',
        }));
    },
};
