import {useState} from 'react';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {ProfileStorage} from '../common/browserState';
import {DisplayPreferences} from './displayPreferences';
import {HeaderDisplayControls} from './HeaderDisplayControls';

const refresh = fn();
export default {
    title: 'Navigation/Préférences d’affichage',
    component: HeaderDisplayControls,
    beforeEach() {
        const previousProfile = ProfileStorage.getActiveProfileId();
        const mirror = localStorage.getItem('omni_compact');
        const bodyClasses = document.body.className;
        ProfileStorage.init('storybook-display');
        ProfileStorage.set('omni_privacy', true);
        ProfileStorage.set('omni_compact', false);
        refresh.mockClear();
        return () => {
            ProfileStorage.remove('omni_privacy');
            ProfileStorage.remove('omni_compact');
            ProfileStorage.init(previousProfile);
            if (mirror === null) localStorage.removeItem('omni_compact');
            else localStorage.setItem('omni_compact', mirror);
            document.body.className = bodyClasses;
        };
    },
    render: function Example() {
        const [preferences] = useState(() => {
            const store = new DisplayPreferences(refresh);
            store.load();
            return store;
        });
        return <><HeaderDisplayControls preferences={preferences}/><HeaderDisplayControls preferences={preferences} mobile/></>;
    },
} satisfies Meta<typeof HeaderDisplayControls>;

export const SharedProfileSettings: StoryObj = {
    play: async ({canvas, userEvent}) => {
        const [density, privacy, mobileDensity, mobilePrivacy] = canvas.getAllByRole('button');
        const icon = () => privacy.querySelector('use')?.getAttribute('href');
        await expect(icon()).toBe('#ni-eye-slash');
        await userEvent.click(mobilePrivacy);
        await expect(icon()).toBe('#ni-eye');
        await expect(document.body).not.toHaveClass('privacy-mode');
        await expect(ProfileStorage.get('omni_privacy')).toBe('false');
        await userEvent.click(density);
        await expect(mobileDensity).toHaveAttribute('aria-pressed', 'true');
        await expect(document.body).toHaveClass('compact-mode');
        await expect(density.querySelectorAll('rect')).toHaveLength(4);
        await expect(localStorage.getItem('omni_compact')).toBe('true');
        await expect(refresh).toHaveBeenCalledTimes(1);
        privacy.focus();
        await userEvent.keyboard('{Enter}');
        await expect(icon()).toBe('#ni-eye-slash');
        await expect(mobilePrivacy).toHaveAttribute('aria-pressed','true');
        await expect(ProfileStorage.get('omni_privacy')).toBe('true');
    },
};
