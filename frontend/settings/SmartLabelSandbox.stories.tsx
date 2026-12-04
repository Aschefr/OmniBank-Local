import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {SmartLabelSandbox} from './SmartLabelSandbox';

const result = {description:'Pass tram',raw_label:'Market tram',source:'history',confidence:0.879,category:'Transports'};
export default {
    title:'Configuration/Simulation de libellé',component:SmartLabelSandbox,
    args:{t:key => (fr as Record<string,string>)[key] ?? key,
        actions:{runSandboxTest:fn(async () => result),saveSandboxAsRule:fn(async () => true as const)}},
} satisfies Meta<typeof SmartLabelSandbox>;
export const SimulateDismissAndSave: StoryObj<typeof SmartLabelSandbox> = {
    play:async ({canvas,userEvent,args}) => {
        const input = canvas.getByPlaceholderText(fr.smart_label_sandbox_placeholder);
        await userEvent.click(canvas.getByRole('button',{name:new RegExp(fr.smart_label_sandbox_btn)}));
        await expect(input).toHaveFocus();
        await userEvent.type(input,'Market tram{Enter}');
        await expect(args.actions.runSandboxTest).toHaveBeenCalledWith('Market tram');
        await waitFor(() => expect(canvas.getByText('Pass tram')).toBeVisible());
        await expect(canvas.getByText(/88%/)).toBeVisible();
        await userEvent.click(canvas.getByTitle(fr.btn_close));
        await expect(canvas.queryByText('Pass tram')).toBeNull();
        await userEvent.click(canvas.getByRole('button',{name:new RegExp(fr.smart_label_sandbox_btn)}));
        await userEvent.click(await canvas.findByRole('button',{name:new RegExp(fr.smart_label_sandbox_save_rule)}));
        await expect(args.actions.saveSandboxAsRule).toHaveBeenCalledWith('Market tram',result);
        await waitFor(() => expect(canvas.queryByText('Pass tram')).toBeNull());
    },
};
