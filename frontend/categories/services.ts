import type { CategoryServices } from './types';

// Services partagés avec le reste de l’application. React possède toute la vue Catégories.
export const categoryServices: CategoryServices = {
    t: key => window.i18n.t(key),
    typeLabel: type => window.app.getTypeLabel(type),
    matches: (name, query) => window.permissiveMatch(name, window.cleanStringForSearch(query)),
    list: () => API.get('/api/categories/'),
    create: data => API.post('/api/categories/', data),
    update: (id, data) => API.put(`/api/categories/${id}`, data),
    remove: (id, target) => API.del(`/api/categories/${id}` + (target ? '?reallocate_to=' + encodeURIComponent(target) : '')),
    async saveLabels(labels) {
        await API.post('/api/config/', labels);
        Object.assign(window.app.config, labels);
    },
    notify(message, action) {
        const changed = () => window.dispatchEvent(new Event('categoriesUpdated'));
        changed();
        showUndoToast(message, action.action_id, changed);
    },
    message: (title, message) => showInlineMessage(title, message),
    openAutomations: () => window.ConfigSmartLabels.openAutomationsModal(),
};
