import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import {useEffect, useState} from 'react';
import {useMobileSidebar} from './useMobileSidebar';
import {handleSystemBack} from './systemBack';
import {startPullToRefresh} from './pullToRefresh';
import {startEdgeSwipeBack} from './edgeSwipeBack';

// Retour système (Android, bord gauche iOS) et tirer pour actualiser sur téléphone.
function Page() {
    const [dialog, setDialog] = useState(false);
    const [sheet, setSheet] = useState(false);
    const [sidebar, setSidebar] = useMobileSidebar();
    useEffect(() => {
        if (!dialog) return;
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setDialog(false); };
        window.addEventListener('keydown', escape);
        return () => window.removeEventListener('keydown', escape);
    }, [dialog]);
    return <div>
        <button onClick={() => setDialog(true)}>Open dialog</button>
        <button onClick={() => setSheet(true)}>Open sheet</button>
        <button aria-expanded={sidebar} onClick={() => setSidebar(true)}>Plus</button>
        {dialog && <div role="dialog" aria-modal="true" aria-label="Edit" style={{position: 'fixed', inset: 40, background: '#222'}}>
            <button>Save</button>
        </div>}
        {sheet && <div role="menu" style={{position: 'fixed', bottom: 0, left: 0, right: 0, height: 120, background: '#333'}}
            onKeyDown={event => { if (event.key === 'Escape') setSheet(false); }}>
            <button role="menuitem">Delete</button>
        </div>}
        <div data-testid="list" style={{height: 160, overflowY: 'auto'}}>
            <div style={{height: 1200}}>Operations</div>
        </div>
    </div>;
}

type FakeApp = {currentView: string; loadView: ReturnType<typeof fn>; navigate: {canGoBack: () => boolean; back: ReturnType<typeof fn>}};

function withApp(app: FakeApp) {
    const previous = window.app;
    window.app = app as unknown as Window['app'];
    return () => { window.app = previous; };
}

function fakeApp(view: string, canGoBack: boolean): FakeApp {
    return {currentView: view, loadView: fn(), navigate: {canGoBack: () => canGoBack, back: fn()}};
}

function swipe(target: Element, from: [number, number], to: [number, number]) {
    const at = ([x, y]: [number, number]) => new Touch({identifier: 7, target, clientX: x, clientY: y});
    const send = (type: string, point: [number, number], down: boolean) => {
        const touch = at(point);
        target.dispatchEvent(new TouchEvent(type, {touches: down ? [touch] : [], changedTouches: [touch], bubbles: true, cancelable: true}));
    };
    send('touchstart', from, true);
    for (let step = 1; step <= 6; step++) {
        send('touchmove', [from[0] + (to[0] - from[0]) * step / 6, from[1] + (to[1] - from[1]) * step / 6], true);
    }
    send('touchend', to, false);
}

const settle = () => new Promise(resolve => setTimeout(resolve, 40));

export default {title: 'Shell/System gestures', component: Page} satisfies Meta<typeof Page>;

export const BackClosesThenGoesBack: StoryObj<typeof Page> = {
    play: async ({canvas, userEvent}) => {
        const app = fakeApp('dashboard', true);
        const restore = withApp(app);
        try {
            await userEvent.click(canvas.getByRole('button', {name: 'Plus'}));
            await userEvent.click(canvas.getByRole('button', {name: 'Open dialog'}));
            await expect(handleSystemBack()).toBe('overlay');
            await waitFor(() => expect(canvas.queryByRole('dialog')).toBeNull());
            await expect(handleSystemBack()).toBe('sidebar');
            await waitFor(() => expect(canvas.getByRole('button', {name: 'Plus'})).toHaveAttribute('aria-expanded', 'false'));
            await expect(app.navigate.back).not.toHaveBeenCalled();
            await expect(handleSystemBack()).toBe('history');
            await expect(app.navigate.back).toHaveBeenCalledOnce();
            app.currentView = 'overview';
            await expect(handleSystemBack()).toBe('exit');
            await expect(app.navigate.back).toHaveBeenCalledOnce();
        } finally {
            restore();
        }
    },
};

export const BackClosesPhoneSheet: StoryObj<typeof Page> = {
    play: async ({canvas, userEvent}) => {
        const app = fakeApp('accounts', false);
        const restore = withApp(app);
        try {
            await userEvent.click(canvas.getByRole('button', {name: 'Open sheet'}));
            await expect(handleSystemBack()).toBe('overlay');
            await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull());
            // Arrivé directement sur une page : le retour mène au Cockpit, pas hors de l'application
            await expect(handleSystemBack()).toBe('home');
            await expect(app.loadView).toHaveBeenCalledWith('overview');
        } finally {
            restore();
        }
    },
};

function NoEscapeDialog() {
    const [open, setOpen] = useState(true);
    const [saved, setSaved] = useState(false);
    return open ? <div role="dialog" aria-modal="true" aria-label="Operation" style={{position: 'fixed', inset: 40, background: '#222'}}>
        <button onClick={() => setSaved(true)}>{saved ? 'Saved' : 'Save'}</button>
        <button id="op_m_close" onClick={() => setOpen(false)}><span aria-hidden="true">✕</span></button>
    </div> : <span>Closed</span>;
}

function UnlabelledOverlay() {
    const [open, setOpen] = useState(true);
    // Fenêtre sans rôle déclaré (cas du dernier relevé) : seule sa classe modal-overlay la signale
    return open ? <div className="modal-overlay review-modal-overlay" style={{display: 'flex', position: 'fixed', inset: 0, background: '#000a'}}>
        <div><button className="review-modal-close" onClick={() => setOpen(false)}>&times;</button></div>
    </div> : <span>Closed</span>;
}

export const BackClosesUnlabelledOverlay: StoryObj<typeof Page> = {
    render: () => <UnlabelledOverlay/>,
    play: async ({canvas}) => {
        const restore = withApp(fakeApp('overview', false));
        try {
            // Sur le Cockpit, le retour doit fermer la fenêtre au lieu de quitter l'appli
            await expect(handleSystemBack()).toBe('overlay');
            await waitFor(() => expect(canvas.getByText('Closed')).toBeVisible());
        } finally {
            restore();
        }
    },
};

function AccountPicker() {
    const [open, setOpen] = useState(true);
    return <div>
        <button aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}>Compte</button>
        {open ? <div role="listbox"><div role="option" aria-selected tabIndex={0}>Courant</div></div> : <span>Closed</span>}
    </div>;
}

export const BackClosesDropdown: StoryObj<typeof Page> = {
    render: () => <AccountPicker/>,
    play: async ({canvas}) => {
        const restore = withApp(fakeApp('overview', false));
        try {
            // Liste déroulante ouverte sur le Cockpit : le retour la referme au lieu de quitter l'appli
            await expect(handleSystemBack()).toBe('overlay');
            await waitFor(() => expect(canvas.getByText('Closed')).toBeVisible());
        } finally {
            restore();
        }
    },
};

export const BackUsesCloseButton: StoryObj<typeof Page> = {
    render: () => <NoEscapeDialog/>,
    play: async ({canvas}) => {
        const restore = withApp(fakeApp('overview', false));
        try {
            // La fenêtre n'écoute pas Échap : le retour passe par son bouton ✕, jamais par « Save »
            await expect(handleSystemBack()).toBe('overlay');
            await waitFor(() => expect(canvas.getByText('Closed')).toBeVisible());
            await expect(canvas.queryByText('Saved')).toBeNull();
        } finally {
            restore();
        }
    },
};

export const PullAtTopRefreshes: StoryObj<typeof Page> = {
    play: async ({canvas, userEvent}) => {
        const refresh = fn(async () => {});
        const stop = startPullToRefresh(refresh, {phone: () => true, t: key => key === 'pull_refresh_loading' ? 'Refreshing…' : key});
        try {
            const list = canvas.getByTestId('list');
            // Glisser vers le haut ou sur le côté : défilement normal
            swipe(list, [100, 300], [100, 120]);
            swipe(list, [40, 100], [260, 130]);
            await settle();
            await expect(refresh).not.toHaveBeenCalled();
            // Tirer trop peu : rien
            swipe(list, [100, 100], [100, 180]);
            await settle();
            await expect(refresh).not.toHaveBeenCalled();
            swipe(list, [100, 100], [100, 320]);
            await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
            await expect(document.querySelector('.pull-refresh')).toHaveTextContent('Refreshing…');
            await waitFor(() => expect(document.querySelector('.pull-refresh')).toBeNull(), {timeout: 2000});
            // Liste déjà défilée : le geste remonte la liste, sans actualiser
            list.scrollTop = 200;
            swipe(list, [100, 100], [100, 320]);
            await settle();
            await expect(refresh).toHaveBeenCalledOnce();
            list.scrollTop = 0;
            // Fenêtre ouverte : pas d'actualisation dessous
            await userEvent.click(canvas.getByRole('button', {name: 'Open dialog'}));
            swipe(canvas.getByRole('dialog'), [100, 100], [100, 320]);
            await settle();
            await expect(refresh).toHaveBeenCalledOnce();
        } finally {
            stop();
        }
    },
};

export const PullIsPhoneOnly: StoryObj<typeof Page> = {
    play: async ({canvas}) => {
        const refresh = fn();
        const stop = startPullToRefresh(refresh, {phone: () => false});
        try {
            swipe(canvas.getByTestId('list'), [100, 100], [100, 320]);
            await settle();
            await expect(refresh).not.toHaveBeenCalled();
            await expect(document.querySelector('.pull-refresh')).toBeNull();
        } finally {
            stop();
        }
    },
};

export const EdgeSwipeGoesBack: StoryObj<typeof Page> = {
    play: async ({canvas}) => {
        const back = fn();
        const stop = startEdgeSwipeBack(back);
        try {
            const list = canvas.getByTestId('list');
            swipe(list, [60, 100], [220, 110]);
            swipe(list, [6, 100], [30, 300]);
            await expect(back).not.toHaveBeenCalled();
            swipe(list, [6, 100], [180, 120]);
            await expect(back).toHaveBeenCalledOnce();
        } finally {
            stop();
        }
    },
};

// Assistant de démarrage : le retour système suit son bouton « Retour » ; sur la première page, il laisse le système réduire l'application
function WizardPage() {
    const [step, setStep] = useState(1);
    useEffect(() => {
        const previous = window.SetupWizard;
        window.SetupWizard = {show() {}, _onBankChanged() {}, currentStep: step};
        return () => { window.SetupWizard = previous; };
    }, [step]);
    return <div id="setupWizardOverlay" style={{position: 'fixed', inset: 0, background: '#111'}}>
        <button id="wizardSkipBtn" className="wizard-skip-btn">✕ Passer l'assistant</button>
        <p>Étape {step}</p>
        {step > 0 && <button className="wizard-btn-ghost wizard-btn-back" data-wizard-back onClick={() => setStep(step - 1)}>Retour</button>}
    </div>;
}

export const BackInSetupWizard: StoryObj<typeof WizardPage> = {
    render: () => <WizardPage />,
    play: async ({canvas}) => {
        const restore = withApp(fakeApp('config', true));
        try {
            await expect(handleSystemBack()).toBe('overlay');
            await expect(await canvas.findByText('Étape 0')).toBeVisible();
            await waitFor(() => expect(window.SetupWizard?.currentStep).toBe(0));
            await expect(handleSystemBack()).toBe('exit');
            await expect(canvas.getByText('Étape 0')).toBeVisible();
            await expect(window.app?.navigate?.back).not.toHaveBeenCalled();
        } finally { restore(); }
    },
};
