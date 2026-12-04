import {importDialogState} from './importDialogState';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import {ImportExportDialogs} from './ImportExportDialogs';
import {importWizard} from './wizard';

const meta = {
    component:ImportExportDialogs,
    title:'Import/File intake',
    args:{wizard:{...importWizard,selectFile:fn(async (_file:File)=>{})}},
} satisfies Meta<typeof ImportExportDialogs>;
export default meta;

export const ReselectStatement:StoryObj<typeof meta> = {
    play:async({canvasElement,userEvent,args})=>{
        const picker=canvasElement.querySelector<HTMLInputElement>('#globalCsvFileInput')!;
        const file=new File(['date;amount\n2026-03-01;-12.35'],'statement.csv',{type:'text/csv'});
        await userEvent.upload(picker,file);
        await expect(args.wizard.selectFile).toHaveBeenCalledWith(file);
        await expect(picker).toHaveValue('');
        await userEvent.upload(picker,file);
        await expect(args.wizard.selectFile).toHaveBeenCalledTimes(2);
    },
};

export const ConditionalPreviewControls:StoryObj<typeof meta> = {
    args:{wizard:{...importWizard,setFilter:fn(),
        cancelAI:fn(),hideImportModal:fn(),analyzeAI:fn(async()=>{}),analyzeHeuristic:fn(async()=>{}),categorizeAllNew:fn(async()=>{}),saveImport:fn(async()=>{})}},
    play:async({canvasElement,userEvent,args})=>{
        const modal=canvasElement.querySelector<HTMLElement>('#importDataModal')!;
        importDialogState.update({open:true,analysis:true,preview:true,ai:true,canHide:true});
        await waitFor(()=>expect(modal).toBeVisible());
        for (const [id, callback] of [
            ['btnImportHide',args.wizard.hideImportModal],['btnImportCancel',args.wizard.cancelAI],
            ['btnAnalyzeDirect',args.wizard.analyzeHeuristic],
            ['btnCategorizeAllAI',args.wizard.categorizeAllNew],['btnSaveImport',args.wizard.saveImport],
        ] as const) {
            const button=modal.querySelector<HTMLButtonElement>('#'+id)!;
            await userEvent.click(button);
            await expect(callback).toHaveBeenCalledOnce();
        }
        for (const [id,filter] of [['btnFilterAll','all'],['btnFilterAdd','add'],['btnFilterReconcile','reconcile']]) {
            await userEvent.click(modal.querySelector<HTMLButtonElement>('#'+id)!);
            await expect(args.wizard.setFilter).toHaveBeenLastCalledWith(filter);
        }
        await userEvent.click(modal.querySelector<HTMLButtonElement>('#importSaveButtons .btn-secondary')!);
        await waitFor(()=>expect(modal.style.display).toBe('none'));
    },
};

export const FileAndBackgroundLifecycle:StoryObj<typeof meta> = {
    render:args=><ImportExportDialogs {...args} wizard={args.wizard}/>,
    play:async({canvasElement,userEvent,args})=>{
        const upload=fn(async (_url:RequestInfo|URL,_request?:RequestInit)=>new Response(JSON.stringify({transactions:[],file_balance:12.35})));
        const review=fn();
        const wizard=args.wizard;
        wizard.selectFile=importWizard.selectFile;
        wizard.openReviewFromCSV=review;
        const globals={fetch:window.fetch,i18n:window.i18n,showToast:window.showToast};
        Object.assign(window,{fetch:upload,i18n:{t:(key:string)=>key},showToast:fn()});
        try {
            const picker=canvasElement.querySelector<HTMLInputElement>('#globalCsvFileInput')!;
            const chosen=new File(['date;amount\n2026-03-01;-12.35'],'statement.csv',{type:'text/csv'});
            wizard.open(17);
            await userEvent.upload(picker,chosen);
            await waitFor(()=>expect(review).toHaveBeenCalledOnce());
            const request=upload.mock.calls[0][1]!.body as FormData;
            await expect(request.get('account_id')).toBe('17');
            await expect((request.get('file') as File).name).toBe('statement.csv');
            await expect(wizard.fileBalance).toBe(12.35);

            const modal=canvasElement.querySelector<HTMLElement>('#importDataModal')!;
            const controller=new AbortController();
            wizard._aiAbortController=controller;
            wizard.hideImportModal();
            wizard.open();
            await waitFor(()=>expect(modal.style.display).toBe('flex'));
            wizard.cancelAI();
            await expect(controller.signal.aborted).toBe(true);
            await waitFor(()=>expect(modal.style.display).toBe('none'));

            const completed={transactions:[],file_balance:18.25};
            wizard._pendingAIResult=completed;
            wizard._pendingAIAccountId='17';
            wizard.open();
            await expect(review).toHaveBeenLastCalledWith(completed,'17');
            await expect(wizard._pendingAIResult).toBeNull();
            await expect(wizard._pendingAIAccountId).toBeNull();
        } finally {
            importDialogState.reset();
            Object.assign(window,globals);
            Object.assign(wizard,importWizard);
        }
    },
};

export const DormantDestinationAndSection:StoryObj<typeof meta> = {
    args: {
        destinationAccounts:[{id:17,name:'Account'}],
        wizard:{...importWizard,updateBalanceVerification:fn()},
    },
    play:async({canvasElement,userEvent,args})=>{
        const modal=canvasElement.querySelector<HTMLElement>('#importDataModal')!;
        importDialogState.update({open:true,showAccount:true,showSections:true,sections:['first','second'],section:'second'});
        try {
            const account=modal.querySelector<HTMLSelectElement>('#importAccountSelect')!;
            const section=modal.querySelector<HTMLSelectElement>('#importSectionSelect')!;
            await userEvent.selectOptions(account,'17');
            await expect(account).toHaveValue('17');
            await expect(args.wizard.updateBalanceVerification).toHaveBeenCalledOnce();
            await userEvent.selectOptions(section,'first');
            await expect(section).toHaveValue('first');
            await expect(importDialogState.read().section).toBe('first');
        } finally {
            importDialogState.reset();
            args.wizard.recommendedSection=null;
        }
    },
};
