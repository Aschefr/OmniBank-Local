import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { RestoreOptions } from './RestoreOptions';

const t = (key: string) => (fr as Record<string, string>)[key] ?? key;
export default {
    title: 'Auto-Pilote/Restauration',
    component: RestoreOptions,
    args: {
        points: [
            { id: 'before', source: 'before_restore' },
            { id: 'batch', source: 'batch', batch_id: 'abcdef0123', line_count: 2 },
        ],
        selected: { pointId: 'batch', replay: true },
        t,
        tp: (key, params) => t(key).replace(/{(\w+)}/g, (_, name: string) => String(params[name])),
        change: fn(),
    },
} satisfies Meta<typeof RestoreOptions>;

export const ChoixDuPoint: StoryObj<typeof RestoreOptions> = {
    play: async ({ canvas, userEvent, args }) => {
        const [before, batch] = canvas.getAllByRole('radio');
        await expect(batch).toBeChecked();
        await expect(batch).toHaveAccessibleName(/abcdef01/);
        await userEvent.click(before);
        await userEvent.click(canvas.getByRole('checkbox'));
        await expect(args.change).toHaveBeenLastCalledWith({ pointId: 'before', replay: false });
    },
};
