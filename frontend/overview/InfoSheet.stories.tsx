import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor,within} from 'storybook/test';
import {InfoSheet,infoSheet} from './InfoSheet';
import fr from '../../static/i18n/fr.json';
export default {title:'Cockpit/Détail des indicateurs',component:InfoSheet,args:{t:key=>(fr as Record<string,string>)[key] ?? key}} satisfies Meta<typeof InfoSheet>;
export const NavigationAndDismissal:StoryObj<typeof InfoSheet> = {
    play:async ({canvasElement,userEvent})=>{
        const action=fn(), destroyChart=fn();
        const sheet={tile:{icon:'💰',title:'Marge',value:'−49,73 €',valueClass:'text-red',
            rows:[{label:'Compte <local>',value:'102,17 €'}],actionBtnText:'Simulateur',onActionClick:action},
            renderChart:fn(),destroyChart};
        const page=within(canvasElement.ownerDocument.body);
        infoSheet.current?.show(sheet);
        await waitFor(()=>expect(page.getByText('102,17 €')).toBeVisible());
        await userEvent.keyboard('{Escape}');
        await waitFor(()=>expect(destroyChart).toHaveBeenCalledOnce());
        infoSheet.current?.show(sheet);
        await waitFor(()=>expect(canvasElement.ownerDocument.getElementById('ovCockpitInfoSheetOverlay')).toHaveClass('active'));
        await userEvent.click(await page.findByRole('button',{name:/Simulateur/}));
        await expect(action).toHaveBeenCalledOnce();
        await waitFor(()=>expect(destroyChart).toHaveBeenCalledTimes(2));
    },
};
