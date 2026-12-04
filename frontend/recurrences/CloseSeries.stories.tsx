import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {CloseSeries} from './CloseSeries';

export default {
    title:'Écrans/Récurrences/Clôturer', component:CloseSeries,
    args:{description:'Rent (-100.05)',today:'2028-02-01',monthEnd:'2028-02-29',
        t:key => (en as Record<string,string>)[key] ?? key, close:fn(),save:fn(async () => false)},
} satisfies Meta<typeof CloseSeries>;

export const RetryWithCustomDate: StoryObj<typeof CloseSeries> = {
    play:async ({canvas,userEvent,args}) => {
        await userEvent.click(canvas.getByRole('radio',{name:/2028-02-29/}));
        const save = canvas.getByRole('button',{name:args.t('rec_close_confirm_btn')});
        await userEvent.click(save);
        await expect(args.save).toHaveBeenCalledWith('2028-02-29');
        await expect(save).toBeEnabled();
        await expect(args.close).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('radio',{name:args.t('rec_close_option_custom')}));
        await expect(canvas.getByLabelText(args.t('rec_close_option_custom'),{selector:'input[type=date]'})).toBeVisible();
        const custom=canvas.getByLabelText(args.t('rec_close_option_custom'),{selector:'input[type=date]'});
        await userEvent.clear(custom);
        await userEvent.type(custom,'2028-02-19');
        await userEvent.click(save);
        await expect(args.save).toHaveBeenLastCalledWith('2028-02-19');
        await userEvent.keyboard('{Escape}');
        await expect(args.close).toHaveBeenCalledOnce();
    },
};
