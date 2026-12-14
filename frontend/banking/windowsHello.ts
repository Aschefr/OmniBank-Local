// Windows Hello pour le coffre bancaire : seulement dans l'appli Windows (Tauri). Le web et le mobile n'en voient rien.
// Les commandes Rust (src-tauri/src/windows_hello.rs) gardent le mot de passe maître chiffré par une clé Windows Hello ;
// l'interface ne fait que les appeler puis passer le mot de passe relu au déverrouillage habituel.

export interface HelloStatus {supported: boolean; enabled: boolean}
/** Codes d'erreur renvoyés par l'appli Windows. */
export type HelloError = 'unsupported' | 'cancelled' | 'missing' | 'failed';

type Invoke = (command: string, args: Record<string, unknown>) => Promise<unknown>;

function invoker(): Invoke | null {
    const internals = window.__TAURI_INTERNALS__;
    if (internals) return (command, args) => internals.invoke(command, args);
    const core = window.__TAURI__?.core;
    return core ? (command, args) => core.invoke(command, args) : null;
}

function profileId(): string {
    return window.ProfileStorage?.getActiveProfileId?.() || window.app?.activeProfileId || 'default';
}

export function helloErrorCode(err: unknown): HelloError {
    return err === 'unsupported' || err === 'cancelled' || err === 'missing' ? err : 'failed';
}

export async function helloStatus(): Promise<HelloStatus> {
    const invoke = invoker();
    if (!invoke) return {supported: false, enabled: false};
    try {
        return await invoke('hello_status', {profileId: profileId()}) as HelloStatus;
    } catch (err) {
        console.warn('[WindowsHello] État indisponible :', err);
        return {supported: false, enabled: false};
    }
}

/** Ouvre la fenêtre Windows Hello puis range le mot de passe maître. Rejette avec un code HelloError. */
export async function helloEnable(password: string): Promise<void> {
    const invoke = invoker();
    if (!invoke) throw 'unsupported';
    await invoke('hello_enable', {profileId: profileId(), password});
}

/** Ouvre la fenêtre Windows Hello et renvoie le mot de passe maître rangé. Rejette avec un code HelloError. */
export async function helloUnlock(): Promise<string> {
    const invoke = invoker();
    if (!invoke) throw 'unsupported';
    return await invoke('hello_unlock', {profileId: profileId()}) as string;
}

/** Efface la clé et le secret de ce profil sur cet ordinateur. Sans effet hors de l'appli Windows. */
export async function helloDisable(): Promise<void> {
    const invoke = invoker();
    if (!invoke) return;
    try {
        await invoke('hello_disable', {profileId: profileId()});
    } catch (err) {
        console.warn('[WindowsHello] Retrait impossible :', err);
    }
}
