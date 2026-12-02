import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,fireEvent,waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {SuggestionPanel} from './SuggestionPanel';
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
export const RetryAnalysis:StoryObj<typeof SuggestionPanel>={
    args:{sg:{...sg,proposals:[],unclassified:[],error:'Erreur locale'}},
    play:async({args,canvas,userEvent})=>{
        await expect(canvas.getByRole('alert')).toHaveTextContent('Erreur locale');
        await userEvent.click(canvas.getByRole('button',{name:fr.sg_retry}));
        await expect(args.actions.setSuggestionWindow).toHaveBeenCalledWith(3);
        await expect(canvas.getByRole('button',{name:fr.sg_apply_create_one})).toBeDisabled();
    },
};
