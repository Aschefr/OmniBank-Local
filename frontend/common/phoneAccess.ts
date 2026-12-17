// Accès depuis le téléphone (appli Windows) : réglage, code d'appairage et appareils associés.
// Les routes /api/phone-access/* ne répondent qu'au PC lui-même (app/routers/phone_access.py).
import {api} from './api';

export interface PhoneNetwork {ip: string; category: 'private' | 'public' | 'unknown'; interface: string}
export interface PhoneDevice {id: string; name: string; created_at: number; last_seen: number}
export interface PhoneAccessStatus {
    /** Réglage enregistré. */
    enabled: boolean;
    /** Le moteur écoute réellement sur le Wi-Fi : seulement sur un réseau « Privé », réglage allumé. */
    active: boolean;
    /** Adresses du PC où le téléphone peut se connecter. */
    listening: string[];
    /** « port_busy » : un autre programme tient déjà le port sur ce PC. */
    listen_error: string | null;
    port: number;
    networks: PhoneNetwork[];
    /** Au moins un réseau classé « Privé » par Windows : sinon Sesterix ne s'ouvre pas au téléphone. */
    private_network: boolean;
    /** « blocked » : une règle du pare-feu Windows refuse le moteur (souvent un « Annuler » à sa fenêtre). */
    firewall: 'ok' | 'blocked' | 'unknown';
    devices: PhoneDevice[];
}
export interface PairingCode {code: string; ttl_seconds: number; url: string | null; address: string | null; qr_svg: string | null}

export interface PhoneAccessService {
    status(): Promise<PhoneAccessStatus>;
    setEnabled(enabled: boolean): Promise<PhoneAccessStatus>;
    /** Relit tout de suite le type du réseau, l'écoute et le pare-feu. */
    refresh(): Promise<PhoneAccessStatus>;
    /** Remplace les règles qui bloquent par celle de l'installateur ; Windows demande confirmation. */
    repairFirewall(): Promise<PhoneAccessStatus & {repaired: boolean}>;
    pairingCode(): Promise<PairingCode>;
    removeDevice(id: string): Promise<void>;
}

export const phoneAccessService: PhoneAccessService = {
    status: () => api.get<PhoneAccessStatus>('/api/phone-access/status', {silent: true}),
    setEnabled: enabled => api.put<PhoneAccessStatus>('/api/phone-access/enabled', {enabled}),
    refresh: () => api.post<PhoneAccessStatus>('/api/phone-access/refresh'),
    repairFirewall: () => api.post<PhoneAccessStatus & {repaired: boolean}>('/api/phone-access/repair-firewall'),
    pairingCode: () => api.post<PairingCode>('/api/phone-access/pairing-code'),
    async removeDevice(id) {
        await api.del(`/api/phone-access/devices/${encodeURIComponent(id)}`);
    },
};
