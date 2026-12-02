import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {OrganizationMembers} from './OrganizationMembers';

export default {title: 'Setup/Organization members', component: OrganizationMembers} satisfies Meta<typeof OrganizationMembers>;

export const ManageMembers: StoryObj<typeof OrganizationMembers> = {
    args: {
        t: key => key, notify: fn(), navigate: fn(),
        members: {
            list: async () => [{id: 1, name: 'Camille', is_active: true}],
            add: fn(async (name: string) => ({id: 2, name, is_active: true})),
            setActive: fn(async () => {}),
        },
    },
    play: async ({canvas, userEvent, args}) => {
        const input = await canvas.findByRole('textbox');
        await userEvent.type(input, 'camille{Enter}');
        await expect(args.notify).toHaveBeenCalledWith('wizard_toast_duplicate', 'error');
        await expect(args.members.add).not.toHaveBeenCalled();
        await userEvent.clear(input);
        await userEvent.type(input, '<Morgan>{Enter}');
        const label = await canvas.findByText('<Morgan>');
        await expect(input).toHaveValue('');
        await userEvent.click(canvas.getAllByRole('button', {name: '✕'})[1]);
        await expect(args.members.setActive).toHaveBeenCalledWith(2,false);
        await expect(label).not.toBeInTheDocument();
    },
};
