import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor,within} from 'storybook/test';
import {CategoryTrigger} from './CategoryTrigger';
import {categoryPicker} from './categoryPicker';

export default {title:'Catégories/Sélecteur',component:CategoryTrigger} satisfies Meta<typeof CategoryTrigger>;

export const Keyboard:StoryObj<typeof CategoryTrigger> = {
    args:{picker:categoryPicker,options:{id:'sample-picker',value:'Café',allowedTypes:['expense_var','expense_fixed'],onChange:fn()}},
    play:async ({canvas,userEvent,args,canvasElement}) => {
        const trigger = canvas.getByRole('combobox');
        const previous = window.app;
        window.app = {...previous,categoriesList:[
            {id:1,name:'Café',type:'expense_var',is_closed:false},
            {id:2,name:'Loyer',type:'expense_fixed',is_closed:false},
        ]};
        try {
            trigger.focus();
            await userEvent.keyboard('{Enter}');
            await expect(trigger).toHaveAttribute('aria-expanded','true');
            await userEvent.keyboard('{Escape}');
            await expect(trigger).toHaveAttribute('aria-expanded','false');
            await userEvent.click(trigger);
            await userEvent.click(canvasElement.ownerDocument.body);
            await expect(trigger).toHaveAttribute('aria-expanded','false');
            await userEvent.click(trigger);
            const popover = canvasElement.ownerDocument.getElementById('categoryPickerPopover')!;
            const fixedTab = popover.querySelectorAll<HTMLButtonElement>('.cat-picker-tab-btn')[2];
            await userEvent.click(fixedTab);
            await expect(fixedTab).toHaveAttribute('aria-pressed','true');
            const search = popover.querySelector<HTMLInputElement>('.cat-picker-search-input')!;
            await userEvent.type(search,'absent');
            await expect(within(popover).queryAllByRole('option')).toHaveLength(0);
            await userEvent.click(popover.querySelector<HTMLButtonElement>('.cat-picker-search-clear')!);
            await expect(search).toHaveFocus();
            await expect(within(popover).getByRole('option')).toHaveTextContent('Loyer');
            await userEvent.type(search,'Loy{ArrowDown}');
            await expect(within(popover).getByRole('option')).toHaveClass('is-highlighted');
            await userEvent.keyboard('{Enter}');
            await expect(args.options.onChange).toHaveBeenCalledWith('Loyer',expect.objectContaining({id:2}));
            await expect(trigger).toHaveTextContent('Loyer');
            await expect(trigger).toHaveAttribute('aria-expanded','false');
            await userEvent.click(trigger);
            await userEvent.click(document.querySelector<HTMLButtonElement>('.cat-picker-clear-btn')!);
            await expect(args.options.onChange).toHaveBeenCalledWith('',null);
        } finally {
            categoryPicker.close();
            window.app = previous;
        }
    },
};

export const ExternalAnchor:StoryObj<typeof CategoryTrigger> = {
    render:() => <div/>,
    play:async ({canvasElement}) => {
        const anchor = document.createElement('button');
        canvasElement.append(anchor);
        try {
            categoryPicker.open(anchor);
            await expect(anchor).toHaveAttribute('aria-expanded','true');
            const popover = document.getElementById('categoryPickerPopover')!;
            for (const animation of popover.getAnimations()) animation.finish();
            await expect(popover).toBeVisible();
            anchor.remove();
            await waitFor(() => expect(document.getElementById('categoryPickerPopover')).toBeNull());
            await expect(anchor).toHaveAttribute('aria-expanded','false');
            const arrow = new KeyboardEvent('keydown',{key:'ArrowDown',cancelable:true});
            await expect(document.dispatchEvent(arrow)).toBe(true);
        } finally {
            categoryPicker.close();
            anchor.remove();
        }
    },
};

export const CreateFromPicker:StoryObj<typeof CategoryTrigger> = {
    args:{picker:categoryPicker,options:{id:'create-picker',allowedTypes:['expense_fixed'],onChange:fn()}},
    render:args=><><CategoryTrigger {...args}/><div id="promptMount"/><div id="confirmMount"/></>,
    play:async ({canvas,canvasElement,userEvent,args})=>{
        const previous=window.app;
        const category={id:23,name:'Loyer local',type:'expense_fixed',is_closed:false};
        const endpoint=Object.getOwnPropertyDescriptor(window,'API');
        const toast=Object.getOwnPropertyDescriptor(window,'showToast');
        const api={post:fn(async()=>category),get:fn(async()=>[category])};
        window.app={...previous,categoriesList:[]};
        Object.defineProperty(window,'API',{configurable:true,value:api});
        Object.defineProperty(window,'showToast',{configurable:true,value:fn()});
        const body=within(canvasElement.ownerDocument.body);
        try {
            await userEvent.click(canvas.getByRole('combobox'));
            const create=body.getByRole('button',{name:/Nouvelle cat|New categ|cat_picker_new_category/i});
            await userEvent.click(create);
            const input=within(body.getByRole('dialog')).getByRole('textbox');
            await userEvent.type(input,'Loyer local');
            await userEvent.click(body.getByRole('dialog').querySelector<HTMLButtonElement>('#promptOk')!);
            await waitFor(()=>expect(api.post).toHaveBeenCalledWith('/api/categories/',{name:'Loyer local',type:'expense_fixed'}));
            await waitFor(()=>expect(args.options.onChange).toHaveBeenCalledWith('Loyer local',category));
            await expect(canvas.getByRole('combobox')).toHaveTextContent('Loyer local');
        } finally {
            categoryPicker.close();
            window.app=previous;
            if(endpoint) Object.defineProperty(window,'API',endpoint); else Reflect.deleteProperty(window,'API');
            if(toast) Object.defineProperty(window,'showToast',toast); else Reflect.deleteProperty(window,'showToast');
        }
    },
};
