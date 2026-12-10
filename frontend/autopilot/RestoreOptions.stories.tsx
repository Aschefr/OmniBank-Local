import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import {useState} from 'react';
import fr from '../../static/i18n/fr.json';
import { RestoreOptions, RestorePromptHost, restorePrompt, type RestoreOptionsProps } from './RestoreOptions';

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

export const ConfirmOrLeave: StoryObj<typeof RestoreOptions> = {
    render: function Harness(props: RestoreOptionsProps) {
        const [mounted, setMounted] = useState(true);
        const [result, setResult] = useState('');
        return <><div id="confirmMount"/>
            <button onClick={async () => {
                const choice = await restorePrompt.current?.choose({...props, title:'Restaurer'});
                setResult(choice ? choice.pointId + '/' + choice.replay : 'Annulé');
            }}>Ouvrir</button>
            <button onClick={() => setMounted(false)}>Changer de vue</button>
            <output>{result}</output>{mounted && <RestorePromptHost/>}</>;
    },
    play: async ({canvas, userEvent}) => {
        const open = canvas.getByRole('button', {name:'Ouvrir'});
        await userEvent.click(open);
        let dialog = within(canvas.getByRole('dialog', {name:'Restaurer'}));
        await userEvent.click(dialog.getAllByRole('radio')[0]);
        await userEvent.click(dialog.getByRole('checkbox'));
        const accept = dialog.getByRole('button', {name:fr.autopilot_restore_confirm});
        accept.focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('before/false'));
        await userEvent.click(open);
        dialog = within(canvas.getByRole('dialog', {name:'Restaurer'}));
        await expect(dialog.getAllByRole('radio')[1]).toBeChecked();
        await userEvent.click(dialog.getByRole('button', {name:fr.btn_cancel}));
        await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Annulé'));
        await userEvent.click(open);
        await userEvent.click(canvas.getByRole('button', {name:'Changer de vue'}));
        await waitFor(() => expect(canvas.queryByRole('dialog')).not.toBeInTheDocument());
        await expect(restorePrompt.current).toBeNull();
    },
};
