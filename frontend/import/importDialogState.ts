import type {ComponentProps} from 'react';
import type {ImportPreviewRows} from './ImportPreviewRows';
import type {ImportFeedback} from './ImportFeedback';

interface ImportDialogState {
    launcher:'idle'|'working'|'ready';
    open:boolean; analysis:boolean; loading:boolean; canHide:boolean; showAccount:boolean;
    accountId:string; descriptions:string[]; sections:string[]; section:string; showSections:boolean;
    filter:'all'|'add'|'reconcile'; preview:boolean; bulkBusy:boolean;
    ai:boolean; attachments:boolean; warnings:string[]; accountChanged:boolean;
    feedback:ComponentProps<typeof ImportFeedback>['feedback']|null;
    rows:ComponentProps<typeof ImportPreviewRows>|null; version:number;
    summary:{fresh:number;reconciled:number;ignored:number}|null;
    balance:{text:string;kind:'info'|'match'|'mismatch'}|null;
}
const initial:ImportDialogState = {launcher:'idle',open:false,analysis:false,loading:false,canHide:false,showAccount:false,
    accountId:'',descriptions:[],sections:[],section:'',showSections:false,filter:'all',preview:false,bulkBusy:false,
    ai:false,attachments:false,warnings:[],accountChanged:false,feedback:null,rows:null,version:0,summary:null,balance:null};
let view=initial;
let filePicker:HTMLInputElement|null=null;
const subscribers=new Set<()=>void>();
export const importDialogState = {
    read:()=>view,
    registerFilePicker(input:HTMLInputElement|null) {filePicker=input;},
    openFilePicker() {filePicker?.click();},
    subscribe(listener:()=>void) { subscribers.add(listener); return ()=>{subscribers.delete(listener);}; },
    reset() { view=initial; subscribers.forEach(listener=>listener()); },
    update(patch:Partial<ImportDialogState>) {
        view={...view,...patch};
        subscribers.forEach(listener=>listener());
    },
};
