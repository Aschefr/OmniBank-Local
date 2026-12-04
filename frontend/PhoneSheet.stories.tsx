import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { SheetIcon, usePhoneSheet } from './PhoneSheet';

function Example({ run }: { run: () => void }) {
    const sheet = usePhoneSheet();
    return (
        <>
            <button
                onClick={(event) =>
                    sheet.open({
                        trigger: event.currentTarget,
                        header: 'Transport',
                        actions: [{ label: 'Modifier', icon: <SheetIcon name="edit" />, run }],
                    })
                }
            >
                Actions
            </button>
            {sheet.element}
        </>
    );
}
export default { title: 'Navigation/Menu mobile', component: Example, args: { run: fn() } } satisfies Meta<
    typeof Example
>;
export const FermerEtChoisir: StoryObj<typeof Example> = {
    play: async ({ canvas, canvasElement, userEvent, args }) => {
        const body = within(canvasElement.ownerDocument.body);
        const open = canvas.getByRole('button', { name: 'Actions' });
        await userEvent.click(open);
        await expect(await body.findByRole('menu')).toBeVisible();
        await userEvent.keyboard('{Escape}');
        await expect(open).toHaveFocus();
        await expect(body.queryByRole('menu')).toBeNull();
        await userEvent.click(open);
        const backdrop = body.getByRole('menu').parentElement!;
        await userEvent.click(backdrop);
        await expect(body.queryByRole('menu')).toBeNull();
        await expect(open).toHaveFocus();
        await userEvent.click(open);
        await userEvent.click(body.getByRole('menuitem', { name: 'Modifier' }));
        await expect(args.run).toHaveBeenCalledOnce();
        await expect(body.queryByRole('menu')).toBeNull();
    },
};
