import {createRef} from 'react';
import type {ReportChoiceHandle} from './ReportChoices';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fireEvent, fn, mocked, waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {ExportDialog} from './ExportDialog';

const meta = {
    title:'Synthèse/Export PDF/Fenêtre',
    component:ExportDialog,
    args:{
        sections:{columns:[{id:'amount',label:'Montant'}],savedCols:[],saveColumns:fn(),applied:fn(),
            letterhead:{title:'',logo:null,left:true,right:false,t:key => key,save:fn(),remove:fn(),upload:fn()},controls:{current:null},initialOrder:[],definitions:{},collapsed:() => true,saveCollapsed:fn(),saveOrder:fn(),enable:fn(),date:'',setDate:fn(),t:key => key},
        org:false,years:['2026','2025'],year:'2025',start:'2025-01-01',end:'2025-12-31',
        t:key => (fr as Record<string,string>)[key] ?? key, refreshPreview:fn(),initialPeriod:'year',changePeriod:fn(),changeYear:fn(),
        changeDates:fn(),addBreak:fn(),print:fn(),close:fn(),
    },
} satisfies Meta<typeof ExportDialog>;

export default meta;

export const Organization: StoryObj<typeof ExportDialog> = {
    args:{org:true},
    play:async ({canvas,userEvent,args}) => {
        await userEvent.click(canvas.getByRole('button',{name:fr.export_preset_btn_ag}));
        await expect(args.sections.applied).toHaveBeenCalledWith('ag');
        const year = canvas.getByLabelText(fr.export_select_year);
        await expect(year).toHaveValue('2025');
        await userEvent.selectOptions(year,'2026');
        await expect(args.changeYear).toHaveBeenCalledWith('2026');
        await userEvent.click(canvas.getByRole('button',{name:fr.export_add_page_break}));
        await expect(args.addBreak).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:fr.export_modal_print}));
        await expect(args.print).toHaveBeenCalledOnce();
    },
};

export const PreviewSettings: StoryObj<typeof ExportDialog> = {
    play: async ({canvasElement,canvas,userEvent,args}) => {
        const calls = mocked(args.refreshPreview);
        const config = canvasElement.querySelector<HTMLButtonElement>('#togglePaneConfig')!;
        const preview = canvasElement.querySelector<HTMLButtonElement>('#togglePanePreview')!;
        // La feuille responsive masque les onglets sur ordinateur.
        preview.click();
        await waitFor(() => expect(preview).toHaveAttribute('aria-pressed','true'));
        await expect(canvasElement.querySelector('#exportPreviewPane')).toHaveClass('active-pane');
        await expect(args.refreshPreview).toHaveBeenCalled();
        config.click();
        await waitFor(() => expect(config).toHaveAttribute('aria-pressed','true'));
        const previous = calls.mock.calls.length;
        await userEvent.selectOptions(canvas.getByLabelText(fr.export_select_year),'2026');
        await expect(calls.mock.calls.length).toBeGreaterThan(previous);
    },
};

export const CustomPeriod: StoryObj<typeof ExportDialog> = {
    args:{initialPeriod:'custom'},
    play: async ({canvas,userEvent,args}) => {
        const year = canvas.getByRole('button',{name:fr.export_full_year});
        const custom = canvas.getByRole('button',{name:fr.export_custom_range});
        await expect(custom).toHaveAttribute('aria-pressed','true');
        year.focus();
        await userEvent.keyboard('{Enter}');
        await expect(canvas.getByLabelText(fr.export_select_year)).toBeVisible();
        await expect(args.changePeriod).toHaveBeenCalledWith('year');
        await userEvent.click(custom);
        await expect(canvas.getByLabelText(fr.export_date_start)).toBeVisible();
        await expect(canvas.getByLabelText(fr.export_select_year)).not.toBeVisible();
        await expect(args.changePeriod).toHaveBeenCalledWith('custom');
        fireEvent.change(canvas.getByLabelText(fr.export_date_start),{target:{value:'2025-02-01'}});
        fireEvent.change(canvas.getByLabelText(fr.export_date_end),{target:{value:'2025-11-30'}});
        await expect(args.changeDates).toHaveBeenLastCalledWith('2025-02-01','2025-11-30');
    },
};

export const ApplyLedgerThenAssembly: StoryObj<typeof ExportDialog> = {
    args:{
        org:true,
        sections:{
            ...meta.args.sections,collapsed:() => false,
            initialOrder:['transactions_list','header','pie_chart','page_break_1'],
            definitions:{
                transactions_list:{title:'Opérations',isEnabled:false},header:{title:'En-tête',isEnabled:true,isOrgOnly:true},
                pie_chart:{title:'Graphique',isEnabled:true},
            },
            t:key => (fr as Record<string,string>)[key] ?? key,
        },
    },
    play:async ({args,canvas,canvasElement,userEvent}) => {
        const ledger = canvas.getByRole('button',{name:fr.export_preset_btn_ledger});
        ledger.focus();
        await userEvent.keyboard('{Enter}');
        await expect(canvas.getByLabelText('Montant')).toBeChecked();
        await expect(canvas.getByRole('checkbox',{name:'Opérations'})).toBeChecked();
        await expect(canvas.getByRole('checkbox',{name:'Graphique'})).not.toBeChecked();
        const title = canvasElement.querySelector<HTMLInputElement>('#exportHeaderTitle')!;
        await expect(title).toHaveValue(fr.export_preset_ledger_title);
        await userEvent.clear(title);
        await userEvent.type(title,'Audit');
        await expect(title).toHaveValue('Audit');
        await userEvent.click(canvas.getByLabelText('Montant'));
        await userEvent.click(canvas.getByRole('button',{name:fr.export_preset_btn_ag}));
        await expect(title).toHaveValue(fr.export_preset_ag_title);
        await expect(canvas.getByRole('checkbox',{name:'Graphique'})).toBeChecked();
        await expect(canvas.getByRole('checkbox',{name:'Opérations'})).not.toBeChecked();
        await expect(canvas.getByLabelText('Montant')).not.toBeChecked();
        await expect(args.sections.saveOrder).toHaveBeenLastCalledWith(['page_break_1','transactions_list','header','pie_chart']);
    },
};

export const PersonalPresets: StoryObj<typeof ExportDialog> = {
    args:{
        sections:{
            ...meta.args.sections,initialOrder:['balance_chart','transactions_list'],
            definitions:{balance_chart:{title:'Solde',isEnabled:false},transactions_list:{title:'Opérations',isEnabled:false}},
        },
    },
    play:async ({args,canvas,userEvent}) => {
        const balance = canvas.getByRole('checkbox',{name:'Solde'});
        await userEvent.click(canvas.getByRole('button',{name:fr.export_preset_btn_personal}));
        await expect(balance).toBeChecked();
        await expect(canvas.getByRole('checkbox',{name:'Opérations'})).not.toBeChecked();
        await userEvent.click(canvas.getByRole('button',{name:fr.export_preset_btn_detailed_personal}));
        await expect(balance).not.toBeChecked();
        await expect(canvas.getByRole('checkbox',{name:'Opérations'})).toBeChecked();
        balance.focus();
        await userEvent.keyboard('[Space]');
        await expect(balance).toBeChecked();
        await expect(args.sections.enable).toHaveBeenLastCalledWith('balance_chart',true);
    },
};

export const SectionOrderAndAssemblyDate: StoryObj<typeof ExportDialog> = {
    args:{org:true,sections:{...meta.args.sections, initialOrder:['quitus_ag','kpi','page_break_1'],
        definitions:{quitus_ag:{title:'Quitus',isEnabled:true},kpi:{title:'Synthèse',isEnabled:true}},
        t:key => (fr as Record<string,string>)[key] ?? key}},
    play:async ({args,canvas,canvasElement,userEvent}) => {
        await userEvent.click(canvas.getByRole('button',{name:'Quitus'}));
        const agDate = canvas.getByLabelText(fr.export_org_ag_date_label);
        await expect(agDate).toBeVisible();
        fireEvent.change(agDate,{target:{value:'2026-06-29'}});
        await expect(args.sections.setDate).toHaveBeenCalledWith('2026-06-29');
        await userEvent.click(canvas.getAllByTitle(fr.export_move_down)[0]);
        await expect(args.sections.saveOrder).toHaveBeenLastCalledWith(['kpi','quitus_ag','page_break_1']);
        const card = (id:string) => canvasElement.querySelector<HTMLElement>(`[data-section-id="${id}"]`)!;
        const transfer = new DataTransfer();
        const source = card('page_break_1'), target = card('kpi');
        fireEvent.dragStart(source,{dataTransfer:transfer});
        fireEvent.dragOver(target,{dataTransfer:transfer,clientY:target.getBoundingClientRect().top});
        fireEvent.dragEnd(source,{dataTransfer:transfer});
        await expect(args.sections.saveOrder).toHaveBeenLastCalledWith(['page_break_1','kpi','quitus_ag']);
        await userEvent.click(canvas.getByTitle(fr.btn_delete));
        await expect(args.sections.saveOrder).toHaveBeenLastCalledWith(['kpi','quitus_ag']);
        await userEvent.click(canvasElement.querySelector<HTMLElement>('#exportPdfModal')!);
        await expect(args.close).toHaveBeenCalledOnce();
    },
};

const choiceHandle = createRef<ReportChoiceHandle>();
export const ReportValues: StoryObj<typeof ExportDialog> = {
    args:{choiceHandle, sections:{...meta.args.sections,initialOrder:['balances','type_tables'],collapsed:() => false,
        definitions:{balances:{title:'Soldes',isEnabled:true},type_tables:{title:'Types',isEnabled:true}}},
        choices:{groups:[{type:'expense_var',label:'Dépenses',categories:['Bus','Train'],selected:true,checkedCats:['Bus','Train'],pageBreak:false}],
            accounts:[{id:1,name:'Banque',balance:543.21},{id:2,name:'Livret',balance:8.75}],selectedAccounts:null,
            changeAccounts:fn(),saveSelection:fn(),changeBreak:fn(), years:['2026','2025'],savedYears:['2026'], includeInactive:true,
            titleSize:null,tableSize:'medium',t:key => (fr as Record<string,string>)[key] ?? key,update:fn(),changeSize:fn()}},
    play:async ({args,canvas,userEvent}) => {
        await userEvent.click(canvas.getByRole('button',{name:'Livret'}));
        await expect(args.choices!.changeAccounts).toHaveBeenCalledWith([2]);
        await userEvent.click(canvas.getByRole('checkbox',{name:/Banque/}));
        await userEvent.click(canvas.getByRole('checkbox',{name:'2025'}));
        await userEvent.click(canvas.getByRole('checkbox',{name:/catégories inactives/i}));
        await userEvent.click(canvas.getByLabelText('Train'));
        const snapshot = choiceHandle.current!.snapshot();
        await expect(snapshot.selectedBalanceIds).toEqual([2]);
        await expect(snapshot.selectedYearsTotals).toEqual(['2026','2025']);
        await expect(snapshot.includeInactive).toBe(false);
        await expect(snapshot.selectedCats).toEqual(['Bus']);
        await expect(args.choices!.saveSelection).toHaveBeenCalledWith(['expense_var'],['Bus']);
        await expect(canvas.getByRole('checkbox',{name:/Livret/})).toBeChecked();
    },
};
