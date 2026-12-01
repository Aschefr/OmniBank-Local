import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { I18nManager } from './I18nManager';

const meta = {
    title: 'Navigation/Traduction des contrôles',
    render: () => <div><button data-i18n="save" data-i18n-title="hint" /><input aria-label="Recherche" data-i18n-placeholder="search" /></div>,
} satisfies Meta;
export default meta;

export const TranslateSubtree: StoryObj<typeof meta> = {
    play: async ({ canvas, canvasElement }) => {
        const locale = new I18nManager();
        locale.translations = {save: 'Enregistrer', hint: 'Conserver les choix', search: 'Rechercher', selected: '{count} choix'};
        locale.translateDOM(canvasElement);
        await expect(canvas.getByRole('button', {name: 'Enregistrer'})).toHaveAttribute('title', 'Conserver les choix');
        await expect(canvas.getByRole('textbox')).toHaveAttribute('placeholder', 'Rechercher');
        await expect(locale.tp('selected', {count: 2})).toBe('2 choix');
        await expect(locale.tp('selected', {count: '$&'})).toBe('$& choix');
        await expect(locale.t('missing', 'Hors ligne')).toBe('Hors ligne');
    },
};
