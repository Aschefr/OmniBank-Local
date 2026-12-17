import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect} from 'storybook/test';
import {tapDestination, type TapSources} from './notificationTap';

// Page ouverte en touchant une notification système, selon sa catégorie neutre
function TapRules() {
    return <p>Toucher une notification mène à la page où il y a quelque chose à faire.</p>;
}

const sources = (latest: string | null, review: number): TapSources => ({
    latestUnreadType: async () => latest,
    reviewCount: async () => review,
});

export default {title: 'Notifications/Destination au toucher', component: TapRules} satisfies Meta<typeof TapRules>;

export const SelonLaCategorie: StoryObj<typeof TapRules> = {
    play: async () => {
        // Nouveau relevé : les opérations à vérifier d'abord, sinon le Cockpit
        await expect(await tapDestination('bank_sync', sources(null, 1))).toBe('autopilot');
        await expect(await tapDestination('bank_sync', sources(null, 0))).toBe('overview');
        await expect(await tapDestination('bank_sync_2fa', sources(null, 3))).toBe('overview');
        await expect(await tapDestination('bank_sync_error', sources(null, 0))).toBe('accounts');
        await expect(await tapDestination('budget', sources(null, 0))).toBe('budgets');
        await expect(await tapDestination('report', sources(null, 0))).toBe('analytics');
        await expect(await tapDestination('other', sources('bank_sync', 2))).toBe('notifications');
        await expect(await tapDestination('test', sources(null, 0))).toBe('notifications');
    },
};

export const SansCategorieOnLitLaDerniere: StoryObj<typeof TapRules> = {
    play: async () => {
        // L'appli Android ne transmet pas la catégorie : la plus récente notification non lue la donne
        await expect(await tapDestination(undefined, sources('autopilot', 1))).toBe('autopilot');
        await expect(await tapDestination(undefined, sources('budget_alert', 0))).toBe('budgets');
        await expect(await tapDestination(undefined, sources(null, 4))).toBe('notifications');
        const failing: TapSources = {latestUnreadType: () => Promise.reject(new Error('hors ligne')), reviewCount: async () => 0};
        await expect(await tapDestination(undefined, failing)).toBe('notifications');
    },
};
