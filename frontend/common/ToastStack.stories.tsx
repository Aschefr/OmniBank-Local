import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import {ToastItem} from './ToastStack';

export default {component: ToastItem, title: 'Notifications/Messages temporaires',
    args: {bottom:20, remove:fn()}} satisfies Meta<typeof ToastItem>;
type Story = StoryObj<typeof ToastItem>;

export const ReportAndAction: Story = {
    args: {notice:{id:7, type:'error', duration:60000, message:'Compte <local> & solde',
        action:{text:'Ouvrir', callback:fn()}, report:{label:'Rapport', title:'Copier le rapport', copy:fn()}}},
    play: async ({canvas,userEvent,args}) => {
        await expect(canvas.getByText(/Compte <local> & solde/)).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:'Rapport'}));
        await expect(args.notice.report!.copy).toHaveBeenCalledTimes(1);
        await expect(args.remove).not.toHaveBeenCalled();
        await userEvent.click(canvas.getByRole('button',{name:'Ouvrir'}));
        await expect(args.notice.action!.callback).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(args.remove).toHaveBeenCalledWith(7));
    },
};

export const RetryUndo: Story = {
    args:{notice:{id:8, type:'success', duration:60000, message:'Dépense enregistrée',
        undo:{label:'Annuler',apply:fn(async () => false)}}},
    play: async ({canvas,userEvent,args}) => {
        const button = canvas.getByRole('button', {name:'Annuler'});
        await userEvent.click(button);
        await expect(button).toBeEnabled();
        await userEvent.click(button);
        await expect(args.notice.undo!.apply).toHaveBeenCalledTimes(2);
    },
};

export const PointerDismiss: Story = {
    args:{notice:{id:9,type:'info',duration:60000,message:'Solde actualisé'}},
    play:async ({canvas,userEvent,args}) => {
        await userEvent.click(canvas.getByRole('status'));
        await waitFor(() => expect(args.remove).toHaveBeenCalledWith(9));
    },
};
