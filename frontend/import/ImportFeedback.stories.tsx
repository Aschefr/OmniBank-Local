import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {ImportFeedback} from './ImportFeedback';

const retry = fn();
export default {title:'Import CSV/Analyse',component:ImportFeedback,args:{
    onRetryWithAI:retry,
    translate:key => fr[key as keyof typeof fr] ?? key,
    feedback:{state:'error',mode:'direct',detail:'Colonne <montant> absente',canRetryWithAI:true},
}} satisfies Meta<typeof ImportFeedback>;

export const RetryWithLocalAI: StoryObj<typeof ImportFeedback> = {
    play:async ({canvas,userEvent}) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent('Colonne <montant> absente');
        await userEvent.click(canvas.getByRole('button',{name:/IA/}));
        await expect(retry).toHaveBeenCalledOnce();
    },
};

export const LocalAnalysis: StoryObj<typeof ImportFeedback> = {
    args:{feedback:{state:'loading',mode:'ai'}},
    play:async ({canvas}) => { await expect(canvas.getByRole('status')).toHaveTextContent(fr.msg_ai_analyzing); },
};
