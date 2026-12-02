export interface OrganizationMember {
    id: number;
    name: string;
    is_active: boolean;
}

export const organizationMembers = {
    async list() {
        try { await API.post('/api/org_users/ensure_default'); } catch { /* Lire les membres existants. */ }
        return API.get<OrganizationMember[]>('/api/org_users/');
    },
    add(name: string) {
        return API.post<OrganizationMember>('/api/org_users/', {name});
    },
    rename(id:number, name:string) {
        return API.put('/api/org_users/'+id, {name});
    },
    async setActive(id: number, active:boolean) {
        await API.put('/api/org_users/'+id, {is_active: active});
    },
};
