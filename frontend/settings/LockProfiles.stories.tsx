import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {LockProfiles} from './LockProfiles';

export default {title:'Profils/Sélecteur verrouillé',component:LockProfiles,args:{
    profiles:[{id:'family',name:'Famille',has_pin:true},{id:'team',name:'Association'}],
    activeId:'family',activeLabel:'Actif',protectedLabel:'Protégé',openLabel:'Accès libre',select:fn(),
}} satisfies Meta<typeof LockProfiles>;
export const KeyboardSelection: StoryObj<typeof LockProfiles> = {
    play:async ({canvas,userEvent,args}) => {
        const family = canvas.getByRole('button',{name:/Famille.*Actif.*Protégé/});
        family.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.select).toHaveBeenCalledWith('family');
        await userEvent.tab();
        await userEvent.keyboard(' ');
        await expect(args.select).toHaveBeenCalledWith('team');
    },
};
