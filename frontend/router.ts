import { createHashHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router';

const views = [
    'overview', 'dashboard', 'recurrences', 'categories', 'accounts', 'config', 'chat',
    'all_operations', 'analytics', 'budgets', 'simulator', 'history', 'bank_sync', 'autopilot',
] as const;
type View = typeof views[number];

export function startNavigation(
    saved: string, normalize: (name: string) => string, render: (name: string) => void,
    restoreProfileView = false,
) {
    const root = createRootRoute();
    const children = views.map(path => createRoute({ getParentRoute: () => root, path }));
    const history = createHashHistory();
    const router = createRouter({ routeTree: root.addChildren(children), history });
    const canonical = (value: string): View => {
        const name = normalize(value);
        return views.find(view => view === name) ?? 'overview';
    };

    // The existing shell renders synchronously: some callers focus controls immediately after navigating.
    function display() {
        const path = history.location.pathname;
        const view = canonical(path.replace(/^\//, '') || saved);
        if (path !== '/' + view) {
            void router.navigate({ to: '/' + view, replace: true });
            return;
        }
        render(view);
    }
    history.subscribe(update => {
        void router.load(update);
        display();
    });
    void router.load();
    const initial = restoreProfileView ? canonical(saved) : undefined;
    if (initial && history.location.pathname !== '/' + initial) {
        void router.navigate({ to: '/' + initial, replace: true });
    } else display();

    const navigate = (name: string) => {
        const view = canonical(name);
        if (history.location.pathname === '/' + view) {
            render(view);
        } else {
            return router.navigate({ to: '/' + view });
        }
    };
    // Retour système (geste Android/iOS) : seulement vers une page déjà ouverte dans cette session.
    return Object.assign(navigate, {
        canGoBack: () => history.canGoBack(),
        back: () => history.back(),
    });
}
