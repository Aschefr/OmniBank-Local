import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {ForecastChoices} from './ForecastChoices';

export default {component:ForecastChoices,title:'Auto-Pilote/Prévisions suggérées',args:{
    forecasts:[{id:17,description:'Abonnement <local>',amount:-10.01,category:'Services',date:'2026-11-30'}],
    t:key => (fr as Record<string,string>)[key] ?? key,select:fn(),link:fn(async () => {}),
}} satisfies Meta<typeof ForecastChoices>;

export const ConfirmOrCancel:StoryObj<typeof ForecastChoices> = {
    play:async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByText(fr.autopilot_review_btn_link_short));
        await userEvent.click(canvas.getByLabelText(fr.btn_cancel));
        await expect(args.select).not.toHaveBeenCalled();
        await expect(args.link).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByText('Abonnement <local>'));
        await expect(args.select).toHaveBeenCalledWith(args.forecasts[0]);
        await userEvent.click(canvas.getByText(fr.autopilot_review_btn_link_short));
        await userEvent.click(canvas.getByText(fr.autopilot_review_btn_link_confirm));
        await expect(args.link).toHaveBeenCalledWith(17);
        await expect(args.select).toHaveBeenCalledTimes(1);
    },
};
