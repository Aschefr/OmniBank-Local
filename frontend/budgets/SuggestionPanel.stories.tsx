import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,fireEvent,waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {useState} from 'react';
import {SuggestionOutlet,SuggestionPanel} from './SuggestionPanel';
import {budgetSuggestions} from './suggestions';

const t=(key:string,params?:Record<string,string|number>)=>Object.entries(params || {}).reduce((label,[k,v])=>label.replaceAll('{'+k+'}',String(v)),(fr as Record<string,string>)[key] || key);
const p=budgetSuggestions._sgNormalize({name:'Voyage',categories:["Train d'été"],suggested_period:'yearly',suggested_amount:147.75});
const actions={closeSuggestions:fn(),setSuggestionWindow:fn(),cancelSuggestionsAi:fn(),refineSuggestionsWithAi:fn(),setSuggestionMargin:fn(),
    resetSuggestionAmounts:fn(),toggleSuggestion:fn(),renameSuggestion:fn(),setSuggestionAmount:fn(),removeSuggestionCategory:fn(),dismissSuggestion:fn(),
    assignSuggestionCategory:fn(),applySuggestions:fn(),_sgKeep:budgetSuggestions._sgKeep,_sgMonthly:budgetSuggestions._sgMonthly};
const sg={source:'analysis' as const,windowMonths:3,sensitivity:2,proposals:[p],unclassified:[{name:'Tram <A>'}],meta:null,engine:'deterministic'};
export default {title:'Budgets/Éditeur de suggestions',component:SuggestionPanel,args:{sg,actions,t,money:value=>value.toFixed(2)+' €',
    isOrg:false,ai:true,marginOpen:false,setMarginOpen:fn()},
} satisfies Meta<typeof SuggestionPanel>;

export const AnnualAndUnassigned:StoryObj<typeof SuggestionPanel>={
    play:async({args,canvas,userEvent})=>{
        await waitFor(()=>expect(canvas.getByText('12.31 € par mois')).toBeVisible(),{timeout:5000});
        await userEvent.selectOptions(canvas.getByLabelText(t('sg_assign',{cat:'Tram <A>'})),'0');
        await expect(args.actions.assignSuggestionCategory).toHaveBeenCalledWith('Tram <A>','0');
        await userEvent.click(canvas.getByLabelText(t('sg_remove_cat',{cat:"Train d'été"})));
        await expect(args.actions.removeSuggestionCategory).toHaveBeenCalledWith(0,"Train d'été");
        await fireEvent.change(canvas.getByRole('spinbutton'),{target:{value:'150.25'}});
        await expect(args.actions.setSuggestionAmount).toHaveBeenCalledWith(0,'150.25');
        await userEvent.keyboard('{Escape}');
        await expect(args.actions.closeSuggestions).toHaveBeenCalled();
    },
};
export const EditAndApply:StoryObj<typeof SuggestionPanel>={
    args:{sg:{...sg,proposals:[{...p,edited:true}]}},
    play:async({args,canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('checkbox'));
        await expect(args.actions.toggleSuggestion).toHaveBeenCalledWith(0,false);
        await fireEvent.change(canvas.getByRole('textbox'),{target:{value:'Train'}});
        await expect(args.actions.renameSuggestion).toHaveBeenCalledWith(0,'Train');
        await userEvent.selectOptions(canvas.getByDisplayValue(t('sg_months',{n:3})),'6');
        await expect(args.actions.setSuggestionWindow).toHaveBeenCalledWith('6');
        await userEvent.click(canvas.getByText(fr.sg_adjust,{selector:'summary'}));
        await waitFor(()=>expect(args.setMarginOpen).toHaveBeenCalledWith(true));
        await userEvent.click(canvas.getByRole('radio',{name:fr.sg_margin_wide}));
        await expect(args.actions.setSuggestionMargin).toHaveBeenCalledWith(4);
        await userEvent.click(canvas.getByRole('button',{name:fr.sg_reset_amounts}));
        await expect(args.actions.resetSuggestionAmounts).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:fr.sg_refine_ai}));
        await expect(args.actions.refineSuggestionsWithAi).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:fr.sg_apply_create_one}));
        await expect(args.actions.applySuggestions).toHaveBeenCalledOnce();
    },
};
export const PendingApplication:StoryObj<typeof SuggestionPanel>={
    play:async({args,canvas,userEvent})=>{
        let finish!:()=>void;
        const saving=new Promise<void>(resolve=>{finish=resolve;});
        const apply=args.actions.applySuggestions as ReturnType<typeof fn>;
        apply.mockReturnValueOnce(saving);
        const submit=canvas.getByRole('button',{name:fr.sg_apply_create_one});
        try {
            await userEvent.click(submit);
            await expect(submit).toBeDisabled();
            submit.click();
            await expect(apply).toHaveBeenCalledOnce();
        } finally { finish(); }
        await waitFor(()=>expect(submit).toBeEnabled());
    },
};
export const CancelAnalysis:StoryObj<typeof SuggestionPanel>={
    args:{sg:{...sg,loading:'ai'}},
    play:async({args,canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('status').querySelector('button')!);
        await expect(args.actions.cancelSuggestionsAi).toHaveBeenCalledOnce();
    },
};
export const DismissDecision:StoryObj<typeof SuggestionPanel>={
    args:{sg:{...sg,source:'autopilot',proposals:[{...p,decisionId:17}]}},
    play:async({args,canvas,userEvent})=>{
        await userEvent.click(canvas.getByRole('button',{name:fr.sg_dismiss}));
        await expect(args.actions.dismissSuggestion).toHaveBeenCalledWith(0);
    },
};
export const RouteExit:StoryObj<typeof SuggestionPanel>={
    render:function Fixture(){
        const [visible,setVisible]=useState(true);
        const [service]=useState(()=>({...budgetSuggestions,_sgOpener:null,_sgAbort:null,_sgMarginOpen:false}));
        return <><button onClick={()=>setVisible(!visible)}>Changer de page</button>
            <button onClick={()=>service.openSuggestions([p])}>Ouvrir</button>
            {visible && <SuggestionOutlet actions={service}/>}</>;
    },
    beforeEach:()=>{
        const format=Object.getOwnPropertyDescriptor(window,'formatCurrency');
        Object.assign(window,{formatCurrency:(amount:number)=>amount.toFixed(2)});
        return ()=>{if(format) Object.defineProperty(window,'formatCurrency',format);else Reflect.deleteProperty(window,'formatCurrency');};
    },
    play:async({canvas,userEvent})=>{
        const page=canvas.getByRole('button',{name:'Changer de page'});
        const open=canvas.getByRole('button',{name:'Ouvrir'});
        await userEvent.click(open);
        await waitFor(()=>expect(document.querySelector('#sgPanelHost [role=dialog]')).toBeVisible());
        await userEvent.click(page);
        await expect(document.querySelector('#sgPanelHost')).toBeNull();
        await userEvent.keyboard('{Escape}');
        await expect(page).toHaveFocus();
        await userEvent.click(page);
        await userEvent.click(open);
        await userEvent.keyboard('{Escape}');
        await expect(document.querySelector('#sgPanelHost')).toBeNull();
        await expect(open).toHaveFocus();
    },
};
export const RetryAnalysis:StoryObj<typeof SuggestionPanel>={
    args:{sg:{...sg,proposals:[],unclassified:[],error:'Erreur locale'}},
    play:async({args,canvas,userEvent})=>{
        await expect(canvas.getByRole('alert')).toHaveTextContent('Erreur locale');
        await userEvent.click(canvas.getByRole('button',{name:fr.sg_retry}));
        await expect(args.actions.setSuggestionWindow).toHaveBeenCalledWith(3);
        await expect(canvas.getByRole('button',{name:fr.sg_apply_create_one})).toBeDisabled();
    },
};
