import { useState } from 'react';
import { expect } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { LanguagePicker, type LanguagePickerProps } from './LanguagePicker';

function InteractivePicker(props: LanguagePickerProps) {
    const [selected, setSelected] = useState(props.selected);
    return (
        <div style={{ width: 200 }}>
            <LanguagePicker {...props} selected={selected} onSelect={setSelected} />
        </div>
    );
}

const meta = {
    title: 'Navigation/Sélecteur de langue',
    component: LanguagePicker,
    play: async ({ canvas, userEvent, args }) => {
        const current = canvas.getByRole('button', { pressed: true });
        const other = canvas.getByRole('button', { pressed: false });
        await expect(current).toHaveAttribute('data-lang', args.selected);
        await userEvent.click(other);
        await expect(other).toHaveAttribute('aria-pressed', 'true');
        await expect(current).toHaveAttribute('aria-pressed', 'false');
    },
    render: (args) => <InteractivePicker key={args.selected} {...args} />,
    args: {
        languages: [
            { code: 'fr', flag: 'fr', label: 'Français' },
            { code: 'en', flag: 'gb', label: 'English' },
        ],
        selected: 'fr',
        variant: 'desktop',
        onSelect: () => {},
    },
} satisfies Meta<typeof LanguagePicker>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = {};
export const Mobile: Story = { args: { variant: 'mobile', selected: 'en' } };
