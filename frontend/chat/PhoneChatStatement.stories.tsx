import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {chatActionControls} from './actionControls';
import {bankDialogs} from '../banking/dialogs';

// Téléphone associé de l'accès Wi-Fi : le relevé demandé à l'assistant part sur le coffre ouvert sur le PC,
// sans mot de passe ni jeton ; coffre fermé, « À faire sur le PC » s'affiche et rien n'est envoyé.
const t = (key: string) => (fr as Record<string, string>)[key] ?? key;

function phoneBankSync(serverUnlocked: boolean) {
    return {
        ...bankDialogs,
        ensureModalsExist: fn(),
        loadVaultStatus: fn(async () => undefined),
        getVaultToken: () => null,
        setButtonsState: fn(),
        _startSyncPollingTracker: fn(),
        _pwResolve: null,
        _pwWaiters: [],
        vaultStatus: {is_unlocked: false, server_unlocked: serverUnlocked, remaining_days: 0, remaining_seconds: 0,
            secrets_on_pc_only: true},
    };
}

const chatHost = () => ({
    activeSessionId: 1, pendingActions: {},
    resolveActionCurrentState: fn(async () => undefined),
    loadMessages: fn(async () => undefined),
    getActiveUserName: () => '',
    recordFeedback: fn(async () => undefined),
});

const meta = {
    title: 'Chat/Statement from a paired phone',
    beforeEach: () => {
        const previous = {i18n: window.i18n, message: window.showInlineMessage, fetch: window.fetch, bank: window.BankSyncView};
        Object.assign(window, {
            i18n: Object.assign(Object.create(previous.i18n ?? null), {t, tp: (key: string) => t(key)}),
            showInlineMessage: fn(async () => undefined),
            fetch: fn(async () => new Response(JSON.stringify({success: true}), {status: 200})),
        });
        return () => {
            Object.assign(window, {i18n: previous.i18n, showInlineMessage: previous.message, fetch: previous.fetch,
                BankSyncView: previous.bank});
        };
    },
    render: () => <p>Chat</p>,
} satisfies Meta;
export default meta;

export const StartsOnTheVaultOpenedOnThePc: StoryObj = {
    play: async () => {
        Object.assign(window, {BankSyncView: phoneBankSync(true)});
        const change = fn();
        await chatActionControls.executeDirectAction.call(chatHost() as never, 'a1', {action: 'trigger_bank_sync'} as never, change);
        await expect(window.fetch).toHaveBeenCalledOnce();
        const [url, init] = firstCall(window.fetch);
        await expect(url).toBe('/api/chat/apply-action');
        await expect(JSON.stringify(init.headers)).not.toContain('Vault-Token');
        await expect(change).toHaveBeenCalledWith('started');
        await expect(window.showInlineMessage).not.toHaveBeenCalled();
    },
};

export const VaultClosedSendsNothing: StoryObj = {
    play: async () => {
        Object.assign(window, {BankSyncView: phoneBankSync(false)});
        const change = fn();
        await chatActionControls.executeDirectAction.call(chatHost() as never, 'a1', {action: 'trigger_bank_sync'} as never, change);
        await expect(window.showInlineMessage).toHaveBeenCalledWith(fr.phone_secrets_on_pc_title, fr.phone_secrets_on_pc_body);
        await expect(window.fetch).not.toHaveBeenCalled();
        await expect(change).not.toHaveBeenCalled();
    },
};

function firstCall(mock: unknown): [string, {headers: Record<string, string>}] {
    return (mock as {mock: {calls: [string, {headers: Record<string, string>}][]}}).mock.calls[0];
}
