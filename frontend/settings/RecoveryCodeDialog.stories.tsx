import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {RecoveryCodeDialog} from './RecoveryCodeDialog';

export default {component:RecoveryCodeDialog, title:'Profils/Code de récupération',
    args:{code:'DEMO-<A&B>', t:(_key, fallback) => fallback, copy:fn(), confirm:fn()}} satisfies Meta<typeof RecoveryCodeDialog>;

export const Acknowledge: StoryObj<typeof RecoveryCodeDialog> = {
    play: async ({canvas, userEvent, args}) => {
        await expect(canvas.getByText(args.code)).toBeVisible();
        await userEvent.click(canvas.getByRole('button', {name:'Copier'}));
        await expect(args.copy).toHaveBeenCalledWith(args.code);
        await expect(args.confirm).not.toHaveBeenCalled();
        const confirm = canvas.getByRole('button', {name:"J'ai noté ce code"});
        confirm.focus();
        await userEvent.keyboard('{Enter}');
        await expect(args.confirm).toHaveBeenCalledTimes(1);
    },
};
