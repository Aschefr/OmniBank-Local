export interface WizardMember {
    id: number;
    name: string;
    is_active: boolean;
}

export const wizardMembers = {
    async list() {
        try { await API.post('/api/org_users/ensure_default'); } catch { /* Lire les membres existants. */ }
        return API.get<WizardMember[]>('/api/org_users/');
    },
    add(name: string) {
        return API.post<WizardMember>('/api/org_users/', {name});
    },
    async remove(id: number) {
        await API.put(`/api/org_users/${id}`, {is_active: false});
    },
};
