import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,userEvent,waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import type {BankActions} from './BankDialogFrame';
import {StatementReviewPhone} from './StatementReviewPhone';
import type {StatementReviewState} from './statementReviewState';

const dict=fr as Record<string,string>;
const t=(key:string)=>dict[key] || key;
const tp=(key:string,params:Record<string,string|number>)=>Object.entries(params).reduce((text,[name,value])=>text.split('{'+name+'}').join(String(value)),t(key));
const rowActions={
    updateTxDate:fn(),onSyncDescInput:fn(),updateTxAmount:fn(),updateTxCat:fn(),toggleTxCheck:fn(),unlinkReviewRow:fn(),openLinkFromReview:fn(),
    restoreReviewRow:fn(),removeTxRow:fn(),viewTransactionInApp:fn(),classifyRowWithAI:fn(),onSmartBadgeClick:fn(),
};
const bank={
    closeReviewModal:fn(),switchReviewMode:fn(),toggleCheckAll:fn(),toggleReviewScores:fn(),purgePendingAndClose:fn(),categorizeAllNewAI:fn(),
    setReviewFilter:fn(),retryAccountSync:fn(),dismissSuspiciousAlert:fn(),commitSync:fn(),onCsvAccountChanged:fn(),
} as unknown as BankActions;
const rows=[
    {csv_id:'p1',description:'Péage A7',raw_description:'CB PEAGE A7',date_operation:'2026-12-16',amount:23.9,raw_amount:-23.9,category:'Transport'},
    {csv_id:'p2',description:'Librairie du port',raw_description:'CB LIBRAIRIE DU PORT',date_operation:'2026-12-15',amount:18.4,raw_amount:-18.4,category:null},
    {csv_id:'p3',description:'Salaire',raw_description:'VIR SALAIRE',date_operation:'2026-12-14',amount:2100,raw_amount:2100,category:'Salaire',is_coming:true},
];
const view:StatementReviewState={
    open:true,statement:false,csv:false,scores:false,filter:'pending',pendingCount:3,statementCount:4,date:'16 déc. 2026, 14:53',stats:null,
    descriptions:[],accounts:[],accountId:'',warnings:[],suspicious:'',master:'all',filterCounts:{pending:3,all:3,new:2,reconcile:0},
    tabs:{tabs:[{index:0,name:'Compte courant',count:3}],active:0,select:fn()} as unknown as StatementReviewState['tabs'],
    summary:{metrics:[{label:'+3 à ajouter'},{label:'0 à rapprocher'}],balance:{kind:'synced',bank:2276.11}} as unknown as StatementReviewState['summary'],
    table:{rows,props:{index:0,statement:false,aiEnabled:false,scores:false,actions:rowActions,labels:{t,tp:t},money:(value:number)=>value.toFixed(2)+' €'}} as unknown as StatementReviewState['table'],
    aiBanner:null,aiBusy:false,
};
export default {
    title:'Banque/Revue du relevé sur téléphone',component:StatementReviewPhone,
    beforeEach:()=>{
        const previous=window.i18n;
        window.i18n=Object.assign(Object.create(previous ?? null),{t,tp,currentLang:'fr'}) as typeof window.i18n;
        return ()=>{window.i18n=previous;};
    },
    decorators:[Story=><div className="theme-sx" style={{width:448,height:900,position:'relative'}}><Story/></div>],
    args:{view,bank,aiEnabled:false},
} satisfies Meta<typeof StatementReviewPhone>;

export const Pending:StoryObj<typeof StatementReviewPhone>={
    play:async({canvas,canvasElement})=>{
        await expect(canvas.getByRole('heading',{name:fr.review_phone_title})).toBeVisible();
        const checks=canvas.getAllByRole('checkbox');
        await userEvent.click(checks[0]);
        await expect(rowActions.toggleTxCheck).toHaveBeenCalledWith(0,'p1',false);
        await userEvent.click(canvas.getByRole('button',{name:fr.review_phone_save}));
        await expect(bank.commitSync).toHaveBeenCalled();
        await userEvent.click(canvas.getByText('Librairie du port'));
        const sheet=await canvas.findByRole('dialog');
        await expect(sheet).toHaveTextContent(fr.review_sheet_label);
        await userEvent.keyboard('{Escape}');
        await waitFor(()=>expect(canvasElement.querySelector('.sxr-sheet')).toBeNull());
        await userEvent.click(canvas.getByRole('button',{name:fr.review_phone_menu}));
        await expect(canvas.getByRole('menu')).toBeVisible();
    },
};
export const WholeStatement:StoryObj<typeof StatementReviewPhone>={
    args:{view:{...view,statement:true,table:{...view.table!,rows:rows.map(row=>({...row,audit_status:'auto_committed'})),props:{...view.table!.props,statement:true}}}},
    play:async({canvas})=>{
        await expect(canvas.queryAllByRole('checkbox')).toHaveLength(0);
        await expect(canvas.getAllByText(fr.review_st_added).length).toBe(3);
        await expect(canvas.queryByRole('button',{name:fr.review_phone_save})).toBeNull();
    },
};
