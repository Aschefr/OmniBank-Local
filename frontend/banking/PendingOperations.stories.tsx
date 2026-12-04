import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,within,waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {PendingOperations} from './PendingOperations';

const t=(key:string)=>(fr as Record<string,string>)[key];
const operation={csv_id:"tram'1",description:'Tram <A>',amount:12.75,raw_amount:-12.75,account_name:'Courant',_resolves_diff:true};
const balance={name:'Courant',color:'#3366ff',bankBal:87.25,localBal:100,delta:-12.75,isSynced:false,isResolvedBySync:false,isExplainedByComing:false,review:fn(),adjust:fn()};

export default {
    title:'Banque/Revue des opérations en ligne',component:PendingOperations,
    args:{t,tp:t,rows:[{operation,color:balance.color}],actions:{validate:fn(),edit:fn(),link:fn(),dismiss:fn()},
        balances:[balance],header:{confirmed:0,fresh:1,reviewVisible:true,confirmedItems:[],freshItems:[operation],
            reconcile:fn(),commit:fn(),review:fn(),disclosure:{collapsed:false,toggle:fn()}}},
} satisfies Meta<typeof PendingOperations>;

export const DesktopDiscrepancy:StoryObj<typeof PendingOperations>={
    play:async ({canvas,canvasElement,args,userEvent})=>{
        const row=within(canvasElement.querySelector<HTMLElement>('.ghost-row')!);
        await expect(row.getByText('Tram <A>')).toBeInTheDocument();
        await expect(row.getByText('- 12.75 €')).toBeInTheDocument();
        await userEvent.click(row.getByTitle(fr.ghost_validate_single));
        await expect(args.actions.validate).toHaveBeenCalledWith(operation.csv_id);
        await userEvent.click(row.getByTitle(fr.ghost_link_single));
        await expect(args.actions.link).toHaveBeenCalledWith(operation.csv_id);
        await userEvent.click(canvas.getByTitle(fr.bank_sync_balance_adjust_tooltip));
        await expect(args.balances[0].adjust).toHaveBeenCalledOnce();
    },
};

export const MobileActions:StoryObj<typeof PendingOperations>={
    decorators:[Story=><div><style>{'.ghost-mobile-cards-wrapper{display:block!important}.ghost-desktop-table-wrapper{display:none!important}'}</style><Story/></div>],
    args:{balances:[{...balance,isResolvedBySync:true}]},
    play:async ({canvas,canvasElement,args,userEvent})=>{
        const card=within(canvasElement.querySelector<HTMLElement>('.ghost-mobile-card')!);
        await expect(card.getByText('- 12.75 €')).toBeInTheDocument();
        await userEvent.click(card.getByTitle(fr.ghost_edit_single));
        await expect(args.actions.edit).toHaveBeenCalledWith(operation.csv_id);
        await userEvent.click(card.getByTitle(fr.ghost_dismiss_single));
        await expect(args.actions.dismiss).toHaveBeenCalledWith(operation.csv_id);
        const review=canvas.getByTitle(fr.bank_sync_delta_resolved_by_sync_tip);
        await userEvent.click(review);
        await expect(args.balances[0].review).toHaveBeenCalledWith(review);
    },
};

let finishValidation:()=>void;
const deferredValidation=fn(()=>new Promise<void>(resolve=>{finishValidation=resolve;}));
export const SharedMutationState:StoryObj<typeof PendingOperations>={
    args:{actions:{validate:deferredValidation,edit:fn(),dismiss:fn(),link:fn()}},
    play:async({args,canvasElement,userEvent})=>{
        const validate=args.actions.validate;
        try {
            const desktop=canvasElement.querySelector<HTMLElement>('.ghost-row')!;
            const mobile=canvasElement.querySelector<HTMLElement>('.ghost-mobile-card')!;
            const action=within(desktop).getByTitle(fr.ghost_validate_single);
            action.focus();await userEvent.keyboard('{Enter}');
            await expect(validate).toHaveBeenCalledWith(operation.csv_id);
            await expect(desktop).toHaveAttribute('aria-busy','true');
            await expect(mobile).toHaveAttribute('aria-busy','true');
            await expect(within(mobile).getByTitle(fr.ghost_edit_single)).toBeDisabled();
            await userEvent.keyboard('{Enter}');await expect(validate).toHaveBeenCalledTimes(1);
            finishValidation();await waitFor(()=>expect(action).toBeEnabled());
        } finally {finishValidation?.();}
    },
};
