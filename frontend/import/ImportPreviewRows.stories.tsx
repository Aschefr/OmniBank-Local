import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fireEvent,fn,waitFor} from 'storybook/test';
import {ImportPreviewRows} from './ImportPreviewRows';
import {categoryPicker} from '../categories/categoryPicker';

export default {title:'Import/Transaction preview',component:ImportPreviewRows,
    decorators:[Story => <table><tbody><Story/></tbody></table>],
} satisfies Meta<typeof ImportPreviewRows>;
export const RemoveReconciled: StoryObj<typeof ImportPreviewRows> = {
    args:{ai:false,t:key => key,description:fn(),categorize:fn(),changed:fn(),rows:[
        {description:'<Market>',amount:'-0.01',date:'2026-11-12'},
        {description:'Loyer',amount:'1042.05',date:'2026-11-13',is_reconciled:true},
    ]},
    play:async ({canvas,canvasElement,userEvent,args}) => {
        const amount = canvas.getAllByRole('spinbutton')[0];
        await userEvent.clear(amount);
        await userEvent.type(amount,'-13.27');
        await userEvent.click(canvas.getAllByTitle('Ignorer cette ligne')[1]);
        await expect(canvas.getAllByRole('row')).toHaveLength(1);
        await expect(amount).toHaveValue(-13.27);
        await expect(canvasElement.querySelector('.import-desc')).toHaveValue('<Market>');
        await expect(args.changed).toHaveBeenCalledOnce();
    },
};

export const EditDraft:StoryObj<typeof ImportPreviewRows> = {
    args:{ai:true,t:key=>key,description:fn(),categorize:fn(),changed:fn(),
        rows:[{description:'Market',amount:'-12.35',date:'2026-03-01'}]},
    play:async({canvas,canvasElement,userEvent,args})=>{
        const date=canvasElement.querySelector<HTMLInputElement>('.import-date')!;
        await fireEvent.change(date,{target:{value:'2026-03-02'}});
        await expect(date).toHaveValue('2026-03-02');
        const description=canvasElement.querySelector<HTMLInputElement>('.import-desc')!;
        await userEvent.clear(description);
        await userEvent.type(description,'Market <A>');
        await expect(args.description).toHaveBeenLastCalledWith(description);
        await expect(description).toHaveValue('Market <A>');
        const classify=canvas.getByTitle('tooltip_categorize_ai');
        await userEvent.click(classify);
        await expect(args.categorize).toHaveBeenCalledWith(classify);
    },
};

export const ChooseDraftCategory:StoryObj<typeof ImportPreviewRows> = {
    args:{ai:false,t:key=>key,description:fn(),categorize:fn(),changed:fn(),
        rows:[{description:'Market',amount:'-12.35',date:'2026-03-01'}]},
    play:async({canvasElement,userEvent,args})=>{
        const previous=window.app;
        window.app={...previous,categoriesList:[{id:41,name:'Transit',type:'expense_var',is_closed:false}]};
        try {
            const trigger=canvasElement.querySelector<HTMLButtonElement>('.category-picker-trigger')!;
            trigger.focus();
            await userEvent.keyboard('{Enter}');
            const search=await waitFor(()=>{
                const element=canvasElement.ownerDocument.querySelector<HTMLInputElement>('#categoryPickerPopover .cat-picker-search-input');
                if (!element) throw new Error('Category picker did not open');
                return element;
            });
            await userEvent.type(search,'Transit{ArrowDown}{Enter}');
            await expect(args.rows[0].category).toBe('Transit');
            await expect(trigger).toHaveAttribute('aria-expanded','false');
        } finally {
            categoryPicker.close();
            window.app=previous;
        }
    },
};
