let open = false;
const listeners = new Set<() => void>();
function publish(value: boolean) {
    open = value;
    listeners.forEach(listener => listener());
}
export const profileCreation = {
    get: () => open,
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
    },
    open: () => publish(true),
    close() {
        publish(false);
        const app = window.app;
        const color = app?.profiles?.find(profile => profile.id === app.activeProfileId)?.color;
        if (color) app.applyProfileTheme?.(color);
    },
};

interface ProfileDraft {
    name: string;
    color: string;
    icon: string;
    currency: string;
    pay_cycle_day: number;
    date_format: string;
    pin?: string;
}

export async function createProfile(draft: ProfileDraft) {
    const created = await API.post<{id: string; session_token?: string; recovery_code?: string}>(
        '/api/profiles/', {...draft, auto_activate: true}
    );
    if (created.session_token) API.setSessionToken(created.session_token, created.id);
    API.setProfileId(created.id);
    if (created.recovery_code) await window.app?.showRecoveryCode?.(created.recovery_code);
    window.location.reload();
}
