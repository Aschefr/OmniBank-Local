import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {ServerResults} from './ServerResults';

export default {
    title:'Réglages/Serveurs détectés',component:ServerResults,
    args:{servers:[{name:'OmniBank <Local>',version:'1.0',ip:'localhost',port:'8434'}],
        t:key => (fr as Record<string,string>)[key] ?? key,connect:fn()},
} satisfies Meta<typeof ServerResults>;

export const KeyboardConnection:StoryObj<typeof ServerResults> = {
    play:async ({args,canvas,userEvent}) => {
        canvas.getByRole('button',{name:/OmniBank <Local>/}).focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.connect).toHaveBeenCalledWith('localhost','8434');
    },
};
