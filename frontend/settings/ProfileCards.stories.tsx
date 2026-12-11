import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {ProfileCards} from './ProfileCards';

export default {title:'Réglages/Profils',component:ProfileCards,args:{
    profiles:[{id:'default',name:'Famille',has_pin:true},{id:'team',name:'Association'}],activeId:'default',
    translate:key => fr[key as keyof typeof fr] ?? key,switchProfile:fn(),edit:fn(),managePin:fn(),recover:fn(),remove:fn(),
}} satisfies Meta<typeof ProfileCards>;

export const ActiveAndInactive: StoryObj<typeof ProfileCards> = {
    play:async ({canvas,args,userEvent}) => {
        await expect(canvas.queryByRole('button',{name:fr.profiles_delete})).toBeNull();
        await userEvent.click(canvas.getByRole('button',{name:fr.profiles_btn_switch}));
        await expect(args.switchProfile).toHaveBeenCalledWith('team');
        await userEvent.click(canvas.getByRole('button',{name:/Créer un code de récupération/}));
        await expect(args.recover).toHaveBeenCalledWith('default');
    },
};
