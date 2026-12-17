export interface OrganizationMember {
    id: number;
    name: string;
    is_active: boolean;
}

// L'utilisateur affiché dans l'en-tête suit les changements de la liste (renommé, désactivé, premier ajouté)
async function refreshHeader(renamed?: {from: string; to: string}) {
    try { await window.app?._syncOrgUser?.(renamed); } catch { /* L'en-tête se remettra à jour au prochain chargement. */ }
}

export const organizationMembers = {
    async list() {
        try { await API.post('/api/org_users/ensure_default'); } catch { /* Lire les membres existants. */ }
        return API.get<OrganizationMember[]>('/api/org_users/');
    },
    async add(name: string) {
        const created = await API.post<OrganizationMember>('/api/org_users/', {name});
        await refreshHeader();
        return created;
    },
    async rename(id:number, name:string, from?:string) {
        const result = await API.put('/api/org_users/'+id, {name});
        await refreshHeader(from ? {from, to:name} : undefined);
        return result;
    },
    async setActive(id: number, active:boolean) {
        await API.put('/api/org_users/'+id, {is_active: active});
        await refreshHeader();
    },
};
