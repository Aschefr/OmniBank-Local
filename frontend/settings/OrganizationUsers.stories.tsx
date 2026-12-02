import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {OrganizationBadges, OrganizationSwitcher} from './OrganizationUsers';

const users = [{name: 'Alex'}, {name: "L'équipe <A>"}];
export default {
    title: 'Navigation/Organisation',
    component: OrganizationSwitcher,
    args: {current: 'Alex', load: async () => users, select: fn(), lock: fn(), lockLabel: 'Verrouiller la session'},
} satisfies Meta<typeof OrganizationSwitcher>;

export const SwitchUser: StoryObj<typeof OrganizationSwitcher> = {
    play: async ({canvas, userEvent, args}) => {
        const trigger = canvas.getByRole('button', {name: 'Alex'});
        await userEvent.click(trigger);
        await userEvent.click(await canvas.findByText(users[1].name, {exact: false}));
        await expect(args.select).toHaveBeenCalledWith(users[1].name);
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(trigger);
        await userEvent.click(await canvas.findByText(args.lockLabel));
        await expect(args.lock).toHaveBeenCalledOnce();
    },
};

export const ChooseOnce: StoryObj<typeof OrganizationSwitcher> = {
    render: args => <OrganizationBadges users={users} select={args.select}/>,
    play: async ({canvas, userEvent, args}) => {
        await userEvent.dblClick(canvas.getByRole('button', {name: /Alex/}));
        await expect(args.select).toHaveBeenCalledTimes(1);
        await expect(args.select).toHaveBeenCalledWith('Alex');
    },
};
