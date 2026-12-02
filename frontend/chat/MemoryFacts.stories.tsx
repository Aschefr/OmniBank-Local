import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {MemoryFacts} from './MemoryFacts';

export default {title:'Assistant/Mémoire',component:MemoryFacts,
    decorators:[Story=><table><tbody><Story/></tbody></table>],
    args:{facts:[{id:17,fact_key:'Budget <A>',fact_value:'200 €',session_id:73},{id:18,fact_key:'Loyer',fact_value:'500 €',session_id:null}],
        t:key=>key,save:fn(),remove:fn()},
} satisfies Meta<typeof MemoryFacts>;

export const EditAndForget:StoryObj<typeof MemoryFacts>={
    play:async({canvas,args,userEvent})=>{
        await expect(canvas.getByText('config_ai_memory_scope_session (ID: 73)')).toBeVisible();
        await expect(canvas.getByText('config_ai_memory_scope_global')).toBeVisible();
        const input=canvas.getByRole('textbox',{name:'Budget <A>'});
        await userEvent.clear(input);
        await userEvent.type(input,'205.75 €');
        await expect(args.save).not.toHaveBeenCalled();
        await userEvent.tab();
        await expect(args.save).toHaveBeenCalledWith(args.facts[0],'205.75 €');
        await userEvent.click(canvas.getAllByRole('button')[1]);
        await expect(args.remove).toHaveBeenCalledWith(18);
    },
};
export const Empty:StoryObj<typeof MemoryFacts>={
    args:{facts:[]},play:async({canvas})=>{await expect(canvas.getByText('config_ai_memory_no_facts')).toBeVisible();},
};
