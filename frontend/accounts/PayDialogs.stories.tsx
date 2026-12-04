import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, fireEvent, waitFor} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {PayDialogs,payDialog} from './PayDialogs';

export default {
    title:'Accounts/Salary correction', component:PayDialogs,
    args:{app:{deletePayOverride:fn(),savePayOverride:fn(),executeRejectPaycheck:fn(),forceMissedPeriod:fn(),
        selectPaycheckCandidate:fn(),triggerSelectPaycheck:fn()}},
    beforeEach() {
        const previous = window.i18n;
        window.i18n = Object.assign(Object.create(previous ?? null),{t:(key:string) => (en as Record<string,string>)[key] ?? key});
        return () => {window.i18n=previous;};
    },
} satisfies Meta<typeof PayDialogs>;

export const EditRestoreCancel:StoryObj<typeof PayDialogs> = {
    play:async ({canvas,userEvent,args,canvasElement}) => {
        const fields={date:'2026-12-05',amount:'2010.03',min:'2026-10-21',max:'2027-01-19'};
        payDialog.current?.override(fields);
        await waitFor(() => expect(canvas.getByRole('dialog')).toBeVisible());
        const date=canvasElement.querySelector<HTMLInputElement>('#overridePayDate')!;
        await expect(date).toHaveValue('2026-12-05');
        await expect(date).toHaveAttribute('max','2027-01-19');
        await fireEvent.change(date,{target:{value:'2026-12-09'}});
        const amount=canvas.getByRole('spinbutton');
        await userEvent.clear(amount);
        await userEvent.type(amount,'2000.97');
        await userEvent.click(canvas.getByRole('button',{name:en.btn_apply}));
        await expect(args.app.savePayOverride).toHaveBeenCalledWith({...fields,date:'2026-12-09',amount:2000.97});
        await userEvent.click(canvas.getByRole('button',{name:en.btn_restore_default}));
        await expect(args.app.deletePayOverride).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:en.btn_cancel}));
        await expect(canvas.queryByRole('dialog')).toBeNull();
    },
};
