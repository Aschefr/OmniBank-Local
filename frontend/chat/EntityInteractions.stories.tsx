import {useState} from 'react';
import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fireEvent,fn,waitFor,within} from 'storybook/test';
import {EntityInteractionProvider,EntityMarkup,type EntityPopoverActions} from './EntityInteractions';
import type {PopoverData} from './EntityPopover';
import {chatEntities,type EntityBadgeData} from './entities';
import {I18nManager} from '../locale/I18nManager';
import fr from '../../static/i18n/fr.json';
import './chat.css';

const t = (key:string) => (fr as Record<string,string>)[key] ?? key;
const entityView = {...chatEntities,_entityCache:{accounts:[],categories:[],budgets:[],recurrences:[],transactions:[]}};
function Fixture({actions}:{actions:EntityPopoverActions}) {
    const [mounted,setMounted] = useState(true);
    const markup = entityView.prepareEntityMarkup('<h2>Voyage</h2><p>Voyage et Voyage annuel. Librairie.</p><code>Voyage</code>',
        {'budget:Voyage':{id:1},'budget:Voyage annuel':{id:2,limit:100,spent:85.5,snapshot_year:2026,snapshot_month:1,period:'yearly'},'category:Librairie':{id:3}});
    return <div onKeyDown={event=>{if (event.key === 'Delete') setMounted(false);}}>
        {mounted && <EntityInteractionProvider actions={actions} t={t}><EntityMarkup {...markup}/></EntityInteractionProvider>}
    </div>;
}
export default {title:'Assistant/Badges financiers',component:Fixture} satisfies Meta<typeof Fixture>;
type Story = StoryObj<typeof Fixture>;
const dialog = (canvasElement:HTMLElement) => within(canvasElement.ownerDocument.body);

const openBudget = fn();
const historicalActions = {...entityView,navigateToBudget:openBudget,navigateToHistory:fn(),navigateToRecurrences:fn(),navigateToTransaction:fn()};
export const HistoricalKeyboard:Story = {
    args:{actions:historicalActions},
    beforeEach: () => {
        const previous = window.i18n;
        window.i18n = new I18nManager();
        window.i18n.translations = fr;
        return () => {window.i18n = previous;};
    },
    play:async({canvas,canvasElement,userEvent})=>{
        await expect(canvas.getAllByRole('button',{name:/^Voyage/})).toHaveLength(2);
        const badge = canvas.getByRole('button',{name:'Voyage annuel'});
        await expect(badge).toHaveAttribute('data-entity-id','2');
        badge.focus();
        await userEvent.keyboard('{Enter}');
        const panel = await dialog(canvasElement).findByRole('dialog',{name:'Voyage annuel'});
        await expect(within(panel).findByText('85.5%')).resolves.toBeVisible();
        await expect(within(panel).getByText('2026 (Annuel)')).toBeVisible();
        await expect(panel).toHaveFocus();
        await userEvent.keyboard('{Escape}');
        await expect(panel).not.toBeInTheDocument();
        await expect(badge).toHaveFocus();
        await userEvent.keyboard(' ');
        await expect(dialog(canvasElement).findByRole('dialog')).resolves.toBeVisible();
        await userEvent.click(await dialog(canvasElement).findByTitle(fr.btn_close));
        await expect(dialog(canvasElement).queryByRole('dialog')).not.toBeInTheDocument();
        await expect(badge).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await userEvent.click(await dialog(canvasElement).findByRole('button',{name:/📊/}));
        await expect(openBudget).toHaveBeenCalledWith(2,'Voyage annuel',2026,1);
    },
};

function details(badge:EntityBadgeData,run:()=>void):PopoverData {
    return {kind:badge.type,name:badge.name,fields:[{label:'Valeur',value:badge.name+' chargé'}],actions:[{label:'Ouvrir',run}]};
}
const load = fn<EntityPopoverActions['loadEntityPopover']>();
export const PointerAndStaleResponse:Story = {
    args:{actions:{loadEntityPopover:load,navigateToHistory:fn()}},
    play:async({canvas,canvasElement,userEvent,step})=>{
        const requests: Array<()=>void> = [];
        const navigate = fn();
        load.mockImplementation(badge=>
            new Promise(resolve=>requests.push(()=>resolve(details(badge,navigate)))));
        const body = dialog(canvasElement);
        const first = canvas.getByRole('button',{name:'Voyage'});
        const second = canvas.getByRole('button',{name:'Voyage annuel'});
        await step('Le pointeur change de badge pendant le chargement',async()=>{
            await fireEvent.pointerOver(first,{pointerType:'mouse'});
            await expect(body.getByText(fr.budget_loading)).toBeVisible();
            await fireEvent.pointerOut(first,{pointerType:'mouse',relatedTarget:second});
            await fireEvent.pointerOver(second,{pointerType:'mouse',relatedTarget:first});
            await waitFor(()=>expect(requests).toHaveLength(2));
            requests[1]();
            await expect(body.findByText('Voyage annuel chargé')).resolves.toBeVisible();
            requests[0]();
            await expect(body.queryByText('Voyage chargé')).not.toBeInTheDocument();
        });
        await step('Le pointeur peut passer du badge au panneau',async()=>{
            const panel = body.getByRole('dialog');
            await fireEvent.pointerOut(second,{pointerType:'mouse',relatedTarget:panel});
            await fireEvent.pointerOver(panel,{pointerType:'mouse',relatedTarget:second});
            await new Promise(resolve=>setTimeout(resolve,300));
            await expect(panel).toBeVisible();
            await userEvent.click(within(panel).getByRole('button',{name:'Ouvrir'}));
            await expect(navigate).toHaveBeenCalledOnce();
            await expect(panel).not.toBeInTheDocument();
        });
        await step('La fermeture extérieure et le démontage invalident le chargement',async()=>{
            await fireEvent.click(first);
            await waitFor(()=>expect(requests).toHaveLength(3));
            await fireEvent.click(canvas.getByRole('heading'));
            requests[2]();
            await expect(body.queryByRole('dialog')).not.toBeInTheDocument();
            await fireEvent.pointerOver(first,{pointerType:'mouse'});
            await waitFor(()=>expect(requests).toHaveLength(4));
            await fireEvent.pointerOut(first,{pointerType:'mouse'});
            await waitFor(()=>expect(body.queryByRole('dialog')).not.toBeInTheDocument());
            requests[3]();
            await fireEvent.click(second);
            await waitFor(()=>expect(requests).toHaveLength(5));
            await expect(body.getByRole('dialog')).toBeVisible();
            await fireEvent.keyDown(second,{key:'Delete'});
            await expect(second).not.toBeInTheDocument();
            requests[4]();
            await expect(body.queryByRole('dialog')).not.toBeInTheDocument();
        });
    },
};

export const CategoryFallback:Story = {
    args:{actions:{
        loadEntityPopover:async()=>{throw new Error('Chargement indisponible');},
        navigateToHistory:fn(),
    }},
    play:async({args,canvas,canvasElement,userEvent})=>{
        await userEvent.click(canvas.getByRole('button',{name:'Librairie'}));
        const panel = await dialog(canvasElement).findByRole('dialog',{name:'Librairie'});
        await userEvent.click(await within(panel).findByRole('button',{name:new RegExp(fr.chat_entity_filter_ops)}));
        await expect(args.actions.navigateToHistory).toHaveBeenCalledWith('Librairie');
        await expect(panel).not.toBeInTheDocument();
    },
};
