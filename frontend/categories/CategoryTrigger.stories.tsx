import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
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
            const popover = canvasElement.ownerDocument.getElementById('categoryPickerPopover')!;
            const fixedTab = popover.querySelectorAll<HTMLButtonElement>('.cat-picker-tab-btn')[2];
            await userEvent.click(fixedTab);
            await expect(fixedTab).toHaveAttribute('aria-pressed','true');
            const search = popover.querySelector<HTMLInputElement>('.cat-picker-search-input')!;
            await userEvent.type(search,'Loy{ArrowDown}{Enter}');
            await expect(args.options.onChange).toHaveBeenCalledWith('Loyer',expect.objectContaining({id:2}));
            await expect(trigger).toHaveTextContent('Loyer');
            await expect(trigger).toHaveAttribute('aria-expanded','false');
        } finally {
            categoryPicker.close();
            window.app = previous;
        }
    },
};
