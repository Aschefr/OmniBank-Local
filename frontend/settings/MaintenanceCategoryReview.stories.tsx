import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {TypeReview,CategoryReview} from './MaintenanceCategoryReview';

const t=(key:string)=>(fr as Record<string,string>)[key]??key;
export default {title:'Maintenance/Choix des catégories',component:TypeReview,beforeEach() {
    const prev=window.i18n;window.i18n={...prev,t} as typeof prev;
    return () => {window.i18n=prev;};
}} satisfies Meta<typeof TypeReview>;
export const KeepSharedCategory:StoryObj<typeof TypeReview> = {
    args:{preview:{count:3,sample:[],affected_categories:[{name:'Mixed',shared:true},{name:'Rent',shared:false}]},finish:fn()},
    play:async ({args,canvas,userEvent}) => {
        await userEvent.click(canvas.getByRole('radio',{name:t('maintenance_cat_keep')}));
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_confirm}));
        await expect(args.finish).toHaveBeenCalledWith(['Rent']);
    },
};
export const ChooseCategoryTypes:StoryObj<typeof CategoryReview> = {
    render:args=><CategoryReview {...args}/>,
    args:{preview:{count:1,total_tx_mismatches:2,categories:[{name:'School',reason:'Mixed',current_type:'income',
        suggested_type:'expense_var',total_txs:2,templates_count:0,sample:[]}]},finish:fn()},
    play:async ({args,canvas,userEvent}) => {
        const choices=canvas.getAllByRole('radio');
        await expect(choices[0]).toBeChecked();
        await userEvent.click(choices[1]);
        await userEvent.click(canvas.getByRole('checkbox'));
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_confirm}));
        await expect(args.finish).toHaveBeenCalledWith({fixes:[{category:'School',new_type:'income'}],syncAll:false});
    },
};
