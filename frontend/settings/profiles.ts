import {mountProfileAppearance} from './ProfileAppearance';
import {mountProfilePinActions} from './ProfilePinActions';
import {errorMessage} from '../banking/vault';
import {backupDownloads} from './backupDownloads';
import {mountProfileCards} from './ProfileCards';

export interface Profile {
    id: string;
    name?: string;
    color?: string;
    icon?: string;
    currency?: string;
    pay_cycle_day?: number;
    date_format?: string;
    has_pin?: boolean;
    has_recovery_code?: boolean;
}

interface ProfileList {
    active_profile_id: string;
    profiles: Profile[];
}

interface PinResponse {
    session_token?: string;
    recovery_code?: string;
}

async function refreshProfileLock() {
    if (!window.app?._renderProfileSelector) return;
    const {profiles} = await API.get<ProfileList>('/api/profiles/');
    window.app.profiles = profiles;
    window.app.initAutoLock();
    window.app._renderProfileSelector();
}

export const profileSettings = {
    async _refreshProfilesPanel() {
        const container = document.getElementById('profilesListContainer');
        if (!container) return;

        try {
            const data = await API.get<ProfileList>('/api/profiles/');
            const activeId = data.active_profile_id;
            const profiles = data.profiles || [];

            mountProfileCards(container, {profiles, activeId, translate:key => window.i18n.t(key),
                switchProfile:id => window.app.switchProfile(id),
                edit:profile => this._showEditProfileModal(profile.id, profile.name, profile.color, profile.icon, profile.currency, profile.pay_cycle_day, profile.date_format),
                managePin:profile => this._showManagePinModal(profile.id, Boolean(profile.has_pin)),
                recover:id => this._regenerateRecoveryCode(id),
                remove:profile => this._deleteProfilePrompt(profile.id, profile.name ?? ''),
            });

            const lockSel = document.querySelector<HTMLSelectElement>('#autoLockMinutesSelect');
            if (lockSel && window.ProfileStorage) {
                lockSel.value = window.ProfileStorage.get('omni_autolock_minutes') || '5';
            }
        } catch (e) {
            console.error("Échec du chargement des profils", e);
        }
    },

    _editingProfileId: null as string | null,
    _pinProfileId: null as string | null,
    _pinHasPin: false,
    _deleteProfileId: null as string | null,

    _showAppearance(icon: string, color: string) {
        const host = document.getElementById('masterProfileAppearance');
        if (host) mountProfileAppearance(host, {initialIcon: icon, initialColor: color, preview: value => {
            if (!this._editingProfileId || this._editingProfileId === window.app?.activeProfileId) {
                window.app?.applyProfileTheme?.(value);
            }
        }});
    },

    _showCreateProfileModal() {
        this._editingProfileId = null;

        const titleText = document.getElementById('masterProfileModalTitleText');
        const titleIcon = document.getElementById('masterProfileModalIcon');
        const submitBtn = document.getElementById('masterProfileSubmitBtn');
        const nameInput = document.querySelector<HTMLInputElement>('#masterProfileNameInput');
        const currSelect = document.querySelector<HTMLSelectElement>('#masterProfileCurrencySelect');
        const dateSelect = document.querySelector<HTMLSelectElement>('#masterProfileDateFormatSelect');
        const payCycleInput = document.querySelector<HTMLInputElement>('#masterProfilePayCycleDayInput');
        const editExtraSec = document.getElementById('masterProfileEditExtraSection');
        const pinCreateSec = document.getElementById('masterProfilePinCreateSection');
        const enablePinCheck = document.querySelector<HTMLInputElement>('#masterProfileEnablePinCheck');
        const pinCreateInput = document.querySelector<HTMLInputElement>('#masterProfilePinCreateInput');
        const pinInputGroup = document.getElementById('masterProfilePinInputGroup');
        const errDiv = document.getElementById('masterProfileError');
        const modal = document.getElementById('masterProfileModal');

        if (titleText) titleText.textContent = window.i18n ? window.i18n.t('profiles_create_modal_title') : "Nouveau profil maître";
        if (titleIcon) titleIcon.textContent = "➕";
        if (submitBtn) submitBtn.textContent = window.i18n ? window.i18n.t('profiles_btn_create') : "Créer et ouvrir le profil";
        if (nameInput) nameInput.value = "";
        if (currSelect) currSelect.value = "EUR";
        if (dateSelect) dateSelect.value = "DD/MM/YYYY";
        if (payCycleInput) payCycleInput.value = "28";
        if (editExtraSec) editExtraSec.style.display = "none";
        if (pinCreateSec) pinCreateSec.style.display = "block";
        if (enablePinCheck) enablePinCheck.checked = false;
        if (pinCreateInput) pinCreateInput.value = "";
        if (pinInputGroup) pinInputGroup.style.display = "none";
        if (errDiv) errDiv.style.display = "none";

        this._showAppearance('👤', '#6366f1');

        if (modal) {
            modal.style.display = "flex";
            if (window.i18n && window.i18n.translateDOM) {
                window.i18n.translateDOM(modal);
            }
            setTimeout(() => { if (nameInput) nameInput.focus(); }, 100);
        }
    },

    async _showEditProfileModal(profileId: string, currentName?: string, currentColor?: string, currentIcon?: string, currentCurrency?: string, currentPayCycleDay?: number, currentDateFormat?: string) {
        const activeId = window.app && window.app.activeProfileId ? window.app.activeProfileId : null;
        if (activeId && activeId !== profileId) {
            const msg = (window.i18n ? window.i18n.t('profiles_edit_active_only_err') : "Vous devez être connecté à ce profil pour le modifier.");
            if (typeof showToast === 'function') showToast(msg, "error");
            return;
        }

        // Fetch fresh profiles metadata from server to guarantee sync with restored DB settings
        try {
            const pData = await API.get<ProfileList>('/api/profiles/');
            if (window.app) window.app.profiles = pData.profiles;
        } catch (e) {}

        const activeProf = window.app && window.app.profiles ? window.app.profiles.find(p => p.id === profileId) : null;

        this._editingProfileId = profileId;

        const titleText = document.getElementById('masterProfileModalTitleText');
        const titleIcon = document.getElementById('masterProfileModalIcon');
        const submitBtn = document.getElementById('masterProfileSubmitBtn');
        const nameInput = document.querySelector<HTMLInputElement>('#masterProfileNameInput');
        const currSelect = document.querySelector<HTMLSelectElement>('#masterProfileCurrencySelect');
        const dateSelect = document.querySelector<HTMLSelectElement>('#masterProfileDateFormatSelect');
        const payCycleInput = document.querySelector<HTMLInputElement>('#masterProfilePayCycleDayInput');
        const editExtraSec = document.getElementById('masterProfileEditExtraSection');
        const pinCreateSec = document.getElementById('masterProfilePinCreateSection');
        const inlinePinGroup = document.getElementById('masterProfileInlinePinBtnGroup');
        const pinStatusText = document.getElementById('masterProfilePinStatusText');
        const errDiv = document.getElementById('masterProfileError');
        const modal = document.getElementById('masterProfileModal');

        const pIcon = (activeProf ? activeProf.icon : null) || currentIcon || '👤';
        const pColor = (activeProf ? activeProf.color : null) || currentColor || '#6366f1';
        const pName = (activeProf ? activeProf.name : null) || currentName || '';
        const pCurrency = (activeProf ? activeProf.currency : null) || currentCurrency || 'EUR';
        const pPayCycleDay = (activeProf ? activeProf.pay_cycle_day : null) || currentPayCycleDay || 28;
        const pDateFormat = (activeProf ? activeProf.date_format : null) || currentDateFormat || 'DD/MM/YYYY';
        const hasPin = activeProf ? activeProf.has_pin : false;

        if (titleText) titleText.textContent = window.i18n ? window.i18n.t('profiles_edit_modal_title') : "Paramètres du profil";
        if (titleIcon) titleIcon.textContent = pIcon || "✏️";
        if (submitBtn) submitBtn.textContent = window.i18n ? window.i18n.t('profiles_btn_update') : "Mettre à jour";
        if (nameInput) nameInput.value = pName;
        if (currSelect) currSelect.value = pCurrency;
        if (dateSelect) dateSelect.value = pDateFormat;
        if (payCycleInput) payCycleInput.value = String(pPayCycleDay);
        if (pinCreateSec) pinCreateSec.style.display = "none";
        if (errDiv) errDiv.style.display = "none";

        if (editExtraSec) editExtraSec.style.display = "block";
        if (pinStatusText) {
            pinStatusText.textContent = hasPin
                ? (window.i18n ? window.i18n.t('profiles_pin_status_protected') : "🔒 Profil protégé par PIN")
                : (window.i18n ? window.i18n.t('profiles_pin_status_none') : "Aucun code PIN défini pour ce profil");
        }

        if (inlinePinGroup) {
            mountProfilePinActions(inlinePinGroup, {
                hasPin: Boolean(hasPin),
                translate: (key, fallback) => window.i18n?.t(key) ?? fallback,
                manage: () => {
                    this.closeMasterProfileModal();
                    this._showManagePinModal(profileId, Boolean(hasPin));
                },
            });
        }

        this._showAppearance(pIcon, pColor);

        if (modal) {
            modal.style.display = "flex";
            if (window.i18n && window.i18n.translateDOM) {
                window.i18n.translateDOM(modal);
            }
            setTimeout(() => { if (nameInput) nameInput.focus(); }, 100);
        }
    },

    downloadCurrentProfileBackup() {
        // Sauvegarde du profil actif (GET /api/backup/download)
        return backupDownloads.downloadBackup();
    },

    closeMasterProfileModal() {
        const modal = document.getElementById('masterProfileModal');
        if (modal) modal.style.display = "none";

        // Restore active profile saved theme if live preview was active
        if (window.app && window.app.activeProfileId && window.app.profiles) {
            const activeProf = window.app.profiles.find(p => p.id === window.app.activeProfileId);
            if (activeProf && activeProf.color && window.app.applyProfileTheme) {
                window.app.applyProfileTheme(activeProf.color);
            }
        }
    },

    async submitMasterProfileModal() {
        const nameInput = document.querySelector<HTMLInputElement>('#masterProfileNameInput');
        const colorInput = document.querySelector<HTMLInputElement>('#masterProfileColorInput');
        const iconInput = document.querySelector<HTMLInputElement>('#masterProfileIconInput');
        const currSelect = document.querySelector<HTMLSelectElement>('#masterProfileCurrencySelect');
        const dateSelect = document.querySelector<HTMLSelectElement>('#masterProfileDateFormatSelect');
        const payCycleInput = document.querySelector<HTMLInputElement>('#masterProfilePayCycleDayInput');
        const enablePinCheck = document.querySelector<HTMLInputElement>('#masterProfileEnablePinCheck');
        const pinCreateInput = document.querySelector<HTMLInputElement>('#masterProfilePinCreateInput');
        const errDiv = document.getElementById('masterProfileError');

        const name = nameInput ? nameInput.value.trim() : "";
        const color = colorInput ? colorInput.value.trim() : "#6366f1";
        const icon = iconInput ? iconInput.value.trim() : "👤";
        const currency = currSelect ? currSelect.value : "EUR";
        const date_format = dateSelect ? dateSelect.value : "DD/MM/YYYY";
        const pay_cycle_day = payCycleInput ? parseInt(payCycleInput.value, 10) : 28;
        const enablePin = enablePinCheck ? enablePinCheck.checked : false;
        const pin = (enablePin && pinCreateInput) ? pinCreateInput.value.trim() : null;

        if (!name) {
            if (errDiv) {
                errDiv.textContent = "Le nom du profil est requis.";
                errDiv.style.display = "block";
            }
            return;
        }

        if (enablePin && (!pin || pin.length < 4)) {
            if (errDiv) {
                errDiv.textContent = "Le code PIN de protection doit comporter au moins 4 chiffres.";
                errDiv.style.display = "block";
            }
            return;
        }

        try {
            if (errDiv) errDiv.style.display = "none";
            if (this._editingProfileId) {
                const payload = { name, color, icon, currency, pay_cycle_day, date_format };
                await API.put(`/api/profiles/${this._editingProfileId}`, payload);
                showToast("Profil mis à jour", "success");

                if (window.app && window.app.applyProfileTheme) {
                    window.app.applyProfileTheme(color);
                }
                const modal = document.getElementById('masterProfileModal');
                if (modal) modal.style.display = "none";

                const pData = await API.get<ProfileList>('/api/profiles/');
                if (window.app) {
                    window.app.profiles = pData.profiles;
                    if (window.app._renderProfileSelector) {
                        window.app._renderProfileSelector();
                    }
                }

                const quickPayInput = document.querySelector<HTMLInputElement>('#quickPayDay');
                if (quickPayInput && pay_cycle_day) {
                    quickPayInput.value = String(pay_cycle_day);
                }

                await this._refreshProfilesPanel();
                if (window.app && window.app.refreshAll) {
                    await window.app.refreshAll();
                }
            } else {
                const payload = { name, color, icon, currency, pay_cycle_day, date_format, auto_activate: true, ...(pin ? {pin} : {}) };
                const created = await API.post<PinResponse & {id:string}>('/api/profiles/', payload);
                if (created && created.session_token) API.setSessionToken(created.session_token, created.id);
                if (created && created.id) API.setProfileId(created.id);
                if (created && created.recovery_code && window.app && window.app.showRecoveryCode) {
                    await window.app.showRecoveryCode(created.recovery_code);
                }
                showToast("Nouveau profil créé — ouverture en cours...", "success");
                window.location.reload();
            }
        } catch (e) {
            if (errDiv) {
                errDiv.textContent = errorMessage(e) || "Erreur lors de l'enregistrement";
                errDiv.style.display = "block";
            }
        }
    },

    _showConfigurePinModal(profileId: string) {
        const activeProf = window.app && window.app.profiles ? window.app.profiles.find(p => p.id === profileId) : null;
        const hasPin = activeProf ? Boolean(activeProf.has_pin) : false;
        this._showManagePinModal(profileId, hasPin);
    },

    _clearPin(profileId: string) {
        this._showManagePinModal(profileId, true);
    },

    _showManagePinModal(profileId: string, hasPin: boolean) {
        const activeId = window.app && window.app.activeProfileId ? window.app.activeProfileId : null;
        if (activeId && activeId !== profileId) {
            const msg = (window.i18n ? window.i18n.t('profiles_pin_active_only_err') : "Vous devez être connecté à ce profil pour gérer son code PIN.");
            if (typeof showToast === 'function') showToast(msg, "error");
            return;
        }

        this._pinProfileId = profileId;
        this._pinHasPin = hasPin;

        const modal = document.getElementById('masterProfilePinConfigModal');
        const currentGroup = document.getElementById('masterProfileCurrentPinGroup');
        const currentInput = document.querySelector<HTMLInputElement>('#masterProfileCurrentPinInput');
        const newInput = document.querySelector<HTMLInputElement>('#masterProfileNewPinInput');
        const removeBtn = document.getElementById('masterProfileRemovePinBtn');
        const titleText = document.getElementById('masterProfilePinConfigTitleText');
        const errDiv = document.getElementById('masterProfilePinConfigError');

        if (currentInput) currentInput.value = "";
        if (newInput) newInput.value = "";
        if (errDiv) errDiv.style.display = "none";

        if (hasPin) {
            if (currentGroup) currentGroup.style.display = "block";
            if (removeBtn) removeBtn.style.display = "inline-block";
            if (titleText) titleText.textContent = "Modifier la protection PIN";
        } else {
            if (currentGroup) currentGroup.style.display = "none";
            if (removeBtn) removeBtn.style.display = "none";
            if (titleText) titleText.textContent = "Configurer un code PIN";
        }

        if (modal) {
            modal.style.display = "flex";
            setTimeout(() => {
                if (hasPin && currentInput) currentInput.focus();
                else if (newInput) newInput.focus();
            }, 100);
        }
    },

    closePinConfigModal() {
        const modal = document.getElementById('masterProfilePinConfigModal');
        if (modal) modal.style.display = "none";
    },

    async submitSavePin() {
        const currentInput = document.querySelector<HTMLInputElement>('#masterProfileCurrentPinInput');
        const newInput = document.querySelector<HTMLInputElement>('#masterProfileNewPinInput');
        const errDiv = document.getElementById('masterProfilePinConfigError');

        const currentPin = currentInput ? currentInput.value.trim() : "";
        const newPin = newInput ? newInput.value.trim() : "";

        if (this._pinHasPin && !currentPin) {
            if (errDiv) { errDiv.textContent = "Veuillez entrer le code PIN actuel."; errDiv.style.display = "block"; }
            return;
        }

        if (!newPin || newPin.length < 4) {
            if (errDiv) { errDiv.textContent = "Le nouveau code PIN doit comporter au moins 4 chiffres."; errDiv.style.display = "block"; }
            return;
        }

        try {
            if (errDiv) errDiv.style.display = "none";
            const body = {pin:newPin, ...(this._pinHasPin ? {current_pin:currentPin} : {})};

            const pinRes = await API.post<PinResponse>(`/api/profiles/${this._pinProfileId}/pin`, body);
            if (pinRes && pinRes.session_token) API.setSessionToken(pinRes.session_token);
            this.closePinConfigModal();
            if (pinRes && pinRes.recovery_code && window.app && window.app.showRecoveryCode) {
                await window.app.showRecoveryCode(pinRes.recovery_code);
            }
            showToast(this._pinHasPin ? "Code PIN modifié avec succès" : "Code PIN configuré avec succès", "success");
            await this._refreshProfilesPanel();
            await refreshProfileLock();
        } catch (e) {
            if (errDiv) {
                errDiv.textContent = errorMessage(e) || "Erreur lors de l'enregistrement du PIN";
                errDiv.style.display = "block";
            }
        }
    },

    async _regenerateRecoveryCode(profileId: string) {
        const currentPin = await showInlinePrompt("Code PIN actuel (l'ancien code de récupération deviendra invalide)", '', 'password');
        if (!currentPin) return;
        try {
            const res = await API.post<{recovery_code: string}>(`/api/profiles/${profileId}/pin/recovery-code`, { current_pin: currentPin });
            await window.app.showRecoveryCode?.(res.recovery_code);
            await this._refreshProfilesPanel();
        } catch (e) {
            showToast(errorMessage(e) || 'Code PIN incorrect', 'error');
        }
    },

    async submitRemovePin() {
        const currentInput = document.querySelector<HTMLInputElement>('#masterProfileCurrentPinInput');
        const errDiv = document.getElementById('masterProfilePinConfigError');
        const currentPin = currentInput ? currentInput.value.trim() : "";

        if (!currentPin) {
            if (errDiv) { errDiv.textContent = "Veuillez entrer le code PIN actuel pour confirmer la suppression."; errDiv.style.display = "block"; }
            return;
        }

        try {
            if (errDiv) errDiv.style.display = "none";
            await API.del(`/api/profiles/${this._pinProfileId}/pin`, { current_pin: currentPin });
            showToast("Code PIN supprimé avec succès", "success");
            this.closePinConfigModal();
            await this._refreshProfilesPanel();
            await refreshProfileLock();
        } catch (e) {
            if (errDiv) {
                errDiv.textContent = errorMessage(e) || "Erreur lors de la suppression du PIN";
                errDiv.style.display = "block";
            }
        }
    },

    _deleteProfilePrompt(profileId: string, profileName: string) {
        const activeId = window.app && window.app.activeProfileId ? window.app.activeProfileId : null;
        if (activeId && activeId !== profileId) {
            const msg = (window.i18n ? window.i18n.t('profiles_delete_active_only_err') : "Vous devez être connecté à ce profil pour le supprimer.");
            if (typeof showToast === 'function') showToast(msg, "error");
            return;
        }

        this._deleteProfileId = profileId;
        const sub = document.getElementById('masterProfileDeleteSub');
        const modal = document.getElementById('masterProfileDeleteModal');

        if (sub) {
            sub.textContent = `Voulez-vous vraiment supprimer définitivement le profil « ${profileName} » et toutes ses données ? Cette action est irréversible.`;
        }

        if (modal) modal.style.display = "flex";
    },

    async submitDeleteProfile() {
        if (!this._deleteProfileId) return;
        const modal = document.getElementById('masterProfileDeleteModal');
        try {
            await API.del(`/api/profiles/${this._deleteProfileId}`);
            API.setSessionToken('', this._deleteProfileId);
            // Ce navigateur n'a plus de profil : il en choisira un au rechargement
            API.setProfileId('');
            showToast("Profil supprimé avec succès — réorientation...", "success");
            if (modal) modal.style.display = "none";
            setTimeout(() => { window.location.reload(); }, 500);
        } catch (e) {
            showToast(errorMessage(e) || "Erreur lors de la suppression du profil", "error");
        }
    },
};
