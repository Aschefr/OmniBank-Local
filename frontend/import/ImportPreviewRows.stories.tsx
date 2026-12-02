import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {ImportPreviewRows} from './ImportPreviewRows';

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
