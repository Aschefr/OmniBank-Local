import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, fn, waitFor } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { AutonomyDrawer } from './AutonomyDrawer';

const meta = { title: 'Auto-Pilote/Réglages', component: AutonomyDrawer, args: {
    open: true, close: fn(), change: fn(), t: key => (fr as Record<string, string>)[key] ?? key,
    status: { threshold: 88, preset: 'custom', managed_subtoggles: { auto_close_empty_import_sas: true } },
    preset: fn(async () => {}), apply: fn(async () => {}), save: fn(async () => {}),
    preview: fn(async () => ({ becoming_reliable_count: 3, becoming_review_count: 2 })),
} } satisfies Meta<typeof AutonomyDrawer>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Confidence: Story = {
    play: async ({ canvas, args, userEvent }) => {
        const slider = canvas.getByRole('slider');
        await expect(slider).toHaveValue('88');
        fireEvent.input(slider, { target: { value: '92' } });
        await expect(canvas.getByText('92%')).toBeVisible();
        await expect(args.save).not.toHaveBeenCalled();
        await waitFor(() => expect(args.preview).toHaveBeenCalledWith(92));
        await userEvent.click(await canvas.findByRole('button', { name: fr.autopilot_threshold_apply_button }));
        await expect(args.apply).toHaveBeenCalledWith(92);
        fireEvent.change(slider);
        await waitFor(() => expect(args.save).toHaveBeenCalledWith(92));
    },
};
export const Profiles: Story = {
    play: async ({ canvas, args, userEvent }) => {
        await expect(canvas.getByRole('button', { pressed: true })).toHaveTextContent('1/12');
        await userEvent.click(canvas.getByRole('button', { name: new RegExp(fr.autopilot_preset_full_desc) }));
        await expect(args.preset).toHaveBeenCalledWith('full');
        await userEvent.click(canvas.getByRole('button', { name: fr.autopilot_drawer_reset_recommended }));
        await expect(args.preset).toHaveBeenCalledWith('balanced');
        await userEvent.keyboard('{Escape}');
        await expect(args.close).toHaveBeenCalled();
    },
};
export const LatestPreview: Story = {
    play: async ({ canvas, args }) => {
        const slider = canvas.getByRole('slider');
        let resolveOld!: (result: { becoming_reliable_count: number; becoming_review_count: number }) => void;
        args.preview.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
        fireEvent.input(slider, { target: { value: '90' } });
        await waitFor(() => expect(args.preview).toHaveBeenCalledWith(90));
        fireEvent.input(slider, { target: { value: '95' } });
        await canvas.findByRole('button', { name: fr.autopilot_threshold_apply_button });
        resolveOld({ becoming_reliable_count: 999, becoming_review_count: 999 });
        await new Promise(resolve => requestAnimationFrame(resolve));
        await expect(canvas.getByText(/deviendront fiable/)).toHaveTextContent('3 deviendront');
    },
};
