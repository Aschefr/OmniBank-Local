import {useMemo,useRef,useState} from 'react';
import type {StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {OperationAutomationHost} from './OperationAutomationHost';
import type {AutomationDialog,AutomationServices} from './operationAutomationServices';

type Config=Awaited<ReturnType<AutomationServices['load']>>;
function Host() {
    const [mounted,setMounted]=useState(true);
    const control=useRef<AutomationDialog>(null);
    const loads=useRef<Array<(config:Config)=>void>>([]);
    const services=useMemo<AutomationServices>(()=>({
        t:key=>(fr as Record<string,string>)[key] ?? key,
        load:()=>new Promise(resolve=>loads.current.push(resolve)),
        history:async()=>[],
        save:fn(async()=>true),
    }),[]);
    return <>
        <button onClick={()=>void control.current?.open()}>Ouvrir les automatismes</button>
        <button onClick={()=>loads.current.shift()?.({auto_pilot_enabled:'true',auto_reconcile_transactions:'false'})}>Réponse antérieure</button>
        <button onClick={()=>loads.current.pop()?.({auto_pilot_enabled:'true',auto_reconcile_transactions:'true'})}>Réponse récente</button>
        <button onClick={()=>control.current?.close()}>Quitter la vue</button>
        <button onClick={()=>setMounted(!mounted)}>Changer de profil</button>
        {mounted && <OperationAutomationHost control={control} services={services}/>}
    </>;
}
export default {title:'Opérations/Ouverture des automatismes',component:Host};
export const RequestAndRouteCleanup:StoryObj<typeof Host>={
    play:async ({canvas,userEvent}) => {
        const open=canvas.getByRole('button',{name:'Ouvrir les automatismes'});
        await userEvent.click(open);
        await userEvent.click(open);
        await userEvent.click(canvas.getByText('Réponse récente'));
        const dialog=await canvas.findByRole('dialog');
        await expect(dialog.querySelector('#cfg_auto_reconcile_transactions')).toBeChecked();
        await userEvent.click(canvas.getByText('Réponse antérieure'));
        await expect(dialog.querySelector('#cfg_auto_reconcile_transactions')).toBeChecked();
        await userEvent.click(canvas.getByText('Quitter la vue'));
        await expect(canvas.queryByRole('dialog')).toBeNull();
        await userEvent.click(open);
        await userEvent.click(canvas.getByText('Quitter la vue'));
        await userEvent.click(canvas.getByText('Réponse récente'));
        await expect(canvas.queryByRole('dialog')).toBeNull();
        await userEvent.click(open);
        await userEvent.click(canvas.getByText('Changer de profil'));
        await userEvent.click(canvas.getByText('Réponse récente'));
        await userEvent.click(canvas.getByText('Changer de profil'));
        await expect(canvas.queryByRole('dialog')).toBeNull();
    },
};
