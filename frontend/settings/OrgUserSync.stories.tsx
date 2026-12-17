import {useSyncExternalStore} from 'react';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, waitFor} from 'storybook/test';
import {sessionHeader} from './sessionHeaderRequests';
import {sessionProfiles} from './sessionProfiles';

// Utilisateur interne affiché dans l'en-tête (mode organisation) quand la liste des membres change
function HeaderUser() {
    const snapshot = useSyncExternalStore(sessionHeader.subscribe, sessionHeader.snapshot);
    return <div>
        <span data-testid="user">{snapshot.user ? snapshot.user.current ?? '—' : 'aucun'}</span>
        <span data-testid="picker">{snapshot.picker ? snapshot.picker.users.map(user => user.name).join(',') : ''}</span>
    </div>;
}

async function host(currentUser: string | null, users: {name: string; is_active: boolean}[]) {
    // Les lectures identiques de moins de 500 ms sont partagées : laisser passer celle de l'histoire précédente
    await new Promise(resolve => setTimeout(resolve, 600));
    window.fetch = (async () => new Response(JSON.stringify(users), {status: 200})) as typeof fetch;
    window.EventBus ??= {emit() {}} as unknown as typeof window.EventBus;
    window.hideAppInitLoader ??= () => {};
    const app = {
        config: {enable_org_mode: 'true'}, currentUser, currentView: 'overview', _uiInitialized: true,
        profiles: [], activeProfileId: 'default',
        _initUI: async () => {}, loadView() {},
        ...sessionProfiles,
    };
    return app as typeof app & {currentUser: string | null};
}

export default {title: 'Réglages/Utilisateur de l’en-tête', component: HeaderUser} satisfies Meta<typeof HeaderUser>;

export const SeulActifRepris: StoryObj<typeof HeaderUser> = {
    play: async ({canvas}) => {
        // Fin de l'assistant : aucun utilisateur choisi, « Trésorier » désactivé, « Martin » seul actif
        const app = await host(null, [{name: 'Trésorier', is_active: false}, {name: 'Martin', is_active: true}]);
        await app._syncOrgUser();
        await expect(app.currentUser).toBe('Martin');
        await waitFor(() => expect(canvas.getByTestId('user')).toHaveTextContent('Martin'));
    },
};

export const RenommeGardeSaPlace: StoryObj<typeof HeaderUser> = {
    play: async ({canvas}) => {
        const app = await host('Trésorier', [{name: 'Camille', is_active: true}, {name: 'Martin', is_active: true}]);
        await app._syncOrgUser({from: 'Trésorier', to: 'Martin'});
        await expect(app.currentUser).toBe('Martin');
        await waitFor(() => expect(canvas.getByTestId('user')).toHaveTextContent('Martin'));
    },
};

export const PlusieursActifsOnDemande: StoryObj<typeof HeaderUser> = {
    play: async ({canvas}) => {
        const app = await host(null, [{name: 'Camille', is_active: true}, {name: 'Martin', is_active: true}]);
        void app._syncOrgUser();
        await waitFor(() => expect(canvas.getByTestId('picker')).toHaveTextContent('Camille,Martin'));
        sessionHeader.snapshot().picker?.resolve('Camille');
        await waitFor(() => expect(app.currentUser).toBe('Camille'));
    },
};
