import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {GhostLinkDialog,ghostLink} from './GhostLinkDialog';
import type {GhostLinkModel,GhostLinkValues} from './ghostLink';

const model:GhostLinkModel={ghost:{csv_id:'bank-1',account_id:4,description:'Bus <online>',raw_description:'TRANSIT TERMINAL',raw_amount:-18.25,amount:18.25,category:'Online only'}};
const target={id:42,date_operation:'2026-12-01',description:'Ticket <local>',amount:17.50,category:'Local only'};
const save=fn(async (_model:GhostLinkModel,_values:GhostLinkValues)=>true);
const get=fn(async (path:string)=>path.startsWith('/api/transactions/?')?[target]:path.endsWith('/42')?target:[]);
function Fixture() {
    return <><button onClick={()=>ghostLink.current?.open(model)}>Link</button><GhostLinkDialog bank={{saveGhostLink:save}}/></>;
}
export default {title:'Banque/Liaison manuelle',component:Fixture,beforeEach(){
    const originals=['API','i18n'].map(key=>[key,Object.getOwnPropertyDescriptor(window,key)] as const);
    Object.defineProperty(window,'API',{configurable:true,value:{get}});
    Object.defineProperty(window,'i18n',{configurable:true,value:{t:(key:string)=>(en as Record<string,string>)[key]??key}});
    return ()=>{for(const [key,descriptor] of originals){if(descriptor)Object.defineProperty(window,key,descriptor);else Reflect.deleteProperty(window,key);}};
}} satisfies Meta<typeof Fixture>;

export const SelectEditAndLink:StoryObj<typeof Fixture>={
    play:async({canvas,userEvent})=>{
        const opener=canvas.getByRole('button',{name:'Link'});
        await userEvent.click(opener);
        const search=canvas.getByRole('textbox',{name:en.ghost_link_search_label});
        await userEvent.type(search,'Ticket');
        await waitFor(()=>expect(get).toHaveBeenCalledWith('/api/transactions/?limit=40&order=asc&account_id=4&unreconciled_only=true&search=Ticket'));
        await userEvent.click(canvas.getByRole('checkbox'));
        await waitFor(()=>expect(get).toHaveBeenCalledWith('/api/transactions/?limit=40&order=asc&account_id=4&search=Ticket'));
        const row=await canvas.findByRole('button',{name:/Ticket <local>/});
        await userEvent.hover(row);row.focus();await userEvent.keyboard('{Enter}');
        const description=await canvas.findByRole('textbox',{name:en.ghost_link_field_desc});
        const amount=canvas.getByRole('spinbutton'),category=canvas.getByRole('combobox');
        await expect(description).toHaveValue('Ticket <local>');
        await expect(amount).toHaveValue(18.25);
        await expect(category).toHaveValue('Local only');
        const local=canvas.getAllByRole('button',{name:en.ghost_link_source_db}),online=canvas.getAllByRole('button',{name:en.ghost_link_source_online});
        await userEvent.click(online[0]);await expect(description).toHaveValue('Bus <online>');
        await userEvent.click(local[0]);await userEvent.click(local[1]);await expect(amount).toHaveValue(17.5);
        await userEvent.click(online[1]);await userEvent.click(online[2]);await expect(category).toHaveValue('Online only');
        await userEvent.click(local[2]);await userEvent.selectOptions(category,'Transport');
        await userEvent.clear(amount);await userEvent.type(amount,'0');
        await userEvent.clear(description);await userEvent.type(description,'Corrected <input>');
        const date=canvas.getByLabelText(en.ghost_link_field_recon_date);
        await userEvent.clear(date);await userEvent.type(date,'2026-12-02');
        await userEvent.click(canvas.getByRole('button',{name:en.ghost_link_submit_btn}));
        await expect(save).toHaveBeenCalledWith(model,{target,description:'Corrected <input>',amount:0,category:'Transport',date:'2026-12-02'});
        await expect(opener).toHaveFocus();
    },
};
export const DismissAndReset:StoryObj<typeof Fixture>={
    play:async({canvas,userEvent})=>{
        const opener=canvas.getByRole('button',{name:'Link'});
        await userEvent.click(opener);
        await expect(canvas.getByRole('button',{name:en.btn_close})).toHaveFocus();
        await userEvent.click(canvas.getByRole('checkbox'));
        await userEvent.keyboard('{Escape}');
        await expect(opener).toHaveFocus();
        await userEvent.click(opener);await expect(canvas.getByRole('checkbox')).toBeChecked();
        await userEvent.click(canvas.getByRole('button',{name:en.bank_sync_btn_cancel}));
        await expect(opener).toHaveFocus();
        await userEvent.click(opener);await userEvent.click(canvas.getByRole('button',{name:en.btn_close}));
        await expect(opener).toHaveFocus();
    },
};
