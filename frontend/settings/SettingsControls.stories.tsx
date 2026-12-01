import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { SettingsControls, settingsTab } from './SettingsControls';

export default { title: 'Écrans/Configuration', component: SettingsControls, args: {
    active: settingsTab('security'), t: key => (fr as Record<string,string>)[key] ?? key,
    select: fn(), search: fn(), currentTheme: 'dark', applyTheme: fn(),
    themes: [{ id: 'light', icon: '☀️', nameKey: 'theme_classic_light', descKey: 'theme_classic_light_desc', type: 'light' }],
} } satisfies Meta<typeof SettingsControls>;
export const Preferences: StoryObj<typeof SettingsControls> = {
    play: async ({ canvas, args, userEvent }) => {
        await expect(canvas.getByRole('tab', { name: fr.config_tab_profiles })).toHaveAttribute('aria-selected', 'true');
        await userEvent.click(canvas.getByRole('tab', { name: fr.config_tab_ai }));
        await expect(args.select).toHaveBeenCalledWith('ai');
        await userEvent.type(canvas.getByPlaceholderText(fr.config_search_placeholder), 'Ollama');
        await expect(args.search).toHaveBeenLastCalledWith('Ollama');
        const theme = canvas.getByRole('button', { name: new RegExp(fr.theme_classic_light) });
        await userEvent.click(theme);
        await expect(args.applyTheme).toHaveBeenCalledWith('light');
        await expect(theme).toHaveAttribute('aria-pressed', 'true');
    },
};
