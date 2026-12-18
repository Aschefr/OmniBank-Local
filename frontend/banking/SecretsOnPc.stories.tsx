import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {bankDialogs} from './dialogs';
import {bankConnections} from './connections';
import {addConnectionDialog} from './AddConnectionDialog';
import {bankVaultPrompt} from './BankSecurityDialogs';

// Téléphone de l'accès Wi-Fi (appli Windows, HTTP) : le mot de passe maître et les identifiants
// bancaires ne se tapent pas sur le téléphone. Un message le dit avant toute saisie.
const t = (key: string) => (fr as Record<string, string>)[key] ?? key;

// Comme le contrôleur réel : les méthodes des fenêtres et des connexions sur le même objet.
function host(secretsOnPcOnly: boolean, secretsOverHttp = false) {
    return {
        ...bankDialogs, ...bankConnections,
        ensureModalsExist: fn(),
        getVaultToken: () => null,
        vaultStatus: {is_unlocked: false, remaining_days: 0, remaining_seconds: 0,
            secrets_on_pc_only: secretsOnPcOnly, secrets_over_http: secretsOverHttp},
        _pwResolve: null,
        _pwWaiters: [],
        backends: [], connections: [],
        loadBackends: fn(async () => undefined),
    };
}

const meta = {
    title: 'Bank Sync/Secrets on the PC',
    beforeEach: () => {
        const previous = {i18n: window.i18n, message: window.showInlineMessage, confirm: window.showInlineConfirm,
            dialog: addConnectionDialog.current, prompt: bankVaultPrompt.current};
        const message = fn(async () => undefined);
        Object.assign(window, {i18n: Object.assign(Object.create(previous.i18n ?? null), {t}), showInlineMessage: message,
            showInlineConfirm: fn(async () => true)});
        addConnectionDialog.current = {open: fn()} as unknown as typeof addConnectionDialog.current;
        bankVaultPrompt.current = fn() as unknown as typeof bankVaultPrompt.current;
        return () => {
            Object.assign(window, {i18n: previous.i18n, showInlineMessage: previous.message, showInlineConfirm: previous.confirm});
            addConnectionDialog.current = previous.dialog;
            bankVaultPrompt.current = previous.prompt;
        };
    },
    render: () => <p>Phone</p>,
} satisfies Meta;
export default meta;

export const PhoneIsSentToThePc: StoryObj = {
    play: async () => {
        const phone = host(true);
        const password = await bankDialogs.promptMasterPassword.call(phone as never);
        await expect(password).toBeNull();
        await expect(window.showInlineMessage).toHaveBeenCalledWith(fr.phone_secrets_on_pc_title, fr.phone_secrets_on_pc_body);
        await expect(phone.ensureModalsExist).toHaveBeenCalled();

        bankConnections.openAddModal.call(phone as never);
        await expect(addConnectionDialog.current!.open).not.toHaveBeenCalled();
        await expect(window.showInlineMessage).toHaveBeenCalledTimes(2);
    },
};

export const PcStillTypesItsPassword: StoryObj = {
    play: async () => {
        const pc = host(false);
        bankConnections.openAddModal.call(pc as never);
        await expect(addConnectionDialog.current!.open).toHaveBeenCalledOnce();
        await expect(window.showInlineMessage).not.toHaveBeenCalled();
    },
};

// Serveur Docker, téléphone en HTTP : avertissement à confirmer, puis la saisie s'ouvre. « Annuler » n'ouvre rien.
export const DockerPhoneIsWarnedFirst: StoryObj = {
    play: async () => {
        const phone = host(false, true);
        void bankDialogs.promptMasterPassword.call(phone as never);
        await waitFor(() => expect(bankVaultPrompt.current).toHaveBeenCalledOnce());
        await expect(window.showInlineConfirm).toHaveBeenCalledWith(fr.phone_secrets_over_http_title, fr.phone_secrets_over_http_body,
            fr.btn_continue);

        bankConnections.openAddModal.call(phone as never);
        await waitFor(() => expect(addConnectionDialog.current!.open).toHaveBeenCalledOnce());

        Object.assign(window, {showInlineConfirm: fn(async () => false)});
        const cancelled = {...host(false, true), _pwResolve: null};
        await expect(await bankDialogs.promptMasterPassword.call(cancelled as never)).toBeNull();
        bankConnections.openAddModal.call(cancelled as never);
        await new Promise(resolve => setTimeout(resolve, 50));
        await expect(addConnectionDialog.current!.open).toHaveBeenCalledOnce();
        await expect(window.showInlineMessage).not.toHaveBeenCalled();
    },
};

// Coffre ouvert sur le PC : le téléphone lance un relevé sans mot de passe ; coffre fermé, le message reste.
export const PhoneStartsAStatementOnceThePcOpenedTheVault: StoryObj = {
    play: async () => {
        const phone = host(true);
        phone.vaultStatus = {...phone.vaultStatus, server_unlocked: true} as typeof phone.vaultStatus;
        const sync = await bankDialogs.promptMasterPassword.call(phone as never, null, null, {forSync: true, serverVault: true});
        await expect(sync).toBe('__USE_VAULT_TOKEN__');
        await expect(window.showInlineMessage).not.toHaveBeenCalled();

        await expect(await bankDialogs.promptMasterPassword.call(phone as never, null, null, true)).toBeNull();
        await expect(window.showInlineMessage).toHaveBeenCalledOnce();

        const closed = host(true);
        await expect(await bankDialogs.promptMasterPassword.call(closed as never, null, null, {forSync: true, serverVault: true})).toBeNull();
        await expect(window.showInlineMessage).toHaveBeenCalledTimes(2);
    },
};
