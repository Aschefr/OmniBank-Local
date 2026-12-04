import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {suggestionImpact} from './autopilot';
import {BudgetRecommendations} from './BudgetRecommendations';

const t=(key:string,params?:Record<string,string|number>)=>Object.entries(params || {}).reduce((label,[k,v])=>label.replaceAll('{'+k+'}',String(v)),(fr as Record<string,string>)[key] || key);
export default {
    title:'Budgets/Recommandations',component:BudgetRecommendations,
    args:{strip:{kind:'proposals',count:2,lastRun:'',impact:suggestionImpact([{type:'creation',suggested_amount:24.75},{type:'recalibration',current_amount:90,suggested_amount:65.5}])},
        items:[{name:'Mobilité <A>',budget_id:3,created:false,old_amount:120,amount:120.01,categories:['Tram']}],held:[],t,money:v=>v.toFixed(2)+' €',
        history:fn(),refresh:fn(),toggle:fn(),review:fn(),dismissAll:fn(),openEnvelope:fn(),acknowledge:fn()},
} satisfies Meta<typeof BudgetRecommendations>;
export const ReviewAndHistory:StoryObj<typeof BudgetRecommendations>={
    play:async({args,canvas,userEvent})=>{
        await expect(canvas.getByText('+0.25 €/mois',{selector:'.privacy-blur:not(.net-plus)'})).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button',{name:'Mobilité <A>'}));
        await expect(args.openEnvelope).toHaveBeenCalledWith(3);
        await userEvent.click(canvas.getByRole('button',{name:fr.bv_auto_notice_history}));
        await expect(args.history).toHaveBeenCalledWith('executed');
        await userEvent.click(canvas.getByTitle(fr.budget_suggestions_btn_table));
        await expect(args.review).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByTitle(fr.budget_auto_btn_history_dismissed));
        await expect(args.history).toHaveBeenCalledWith();
        await userEvent.click(canvas.getByRole('button',{name:fr.bv_notice_ok}));
        await expect(args.acknowledge).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:fr.budget_auto_btn_dismiss_all_month}));
        await expect(args.dismissAll).toHaveBeenCalledOnce();
    },
};
export const CollapsedMonitoring:StoryObj<typeof BudgetRecommendations>={
    args:{items:[],strip:{kind:'monitor',collapsed:true,descriptionKey:'budget_auto_active_monitoring_creation_only',lastRun:''}},
    play:async({args,canvas,userEvent})=>{
        const toggle=canvas.getByRole('button',{name:fr.budget_auto_strip_expand_tt});
        toggle.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.toggle).toHaveBeenCalledOnce();
    },
};
export const RefreshMonitoring:StoryObj<typeof BudgetRecommendations>={
    args:{items:[],strip:{kind:'monitor',collapsed:false,descriptionKey:'budget_auto_active_monitoring_creation_only',lastRun:''}},
    play:async({args,canvas,userEvent})=>{
        await userEvent.click(canvas.getByTitle(fr.budget_auto_btn_refresh_tt));
        await expect(args.refresh).toHaveBeenCalledOnce();
    },
};
export const AnalysisRunning:StoryObj<typeof BudgetRecommendations>={
    args:{items:[],strip:{kind:'analysis',deterministic:true,step:'Calcul des montants',percent:65}},
    play:async({canvas})=>{
        await expect(canvas.getByRole('progressbar')).toHaveAttribute('aria-valuenow','65');
        await expect(canvas.getByText('65%')).toBeVisible();
    },
};
