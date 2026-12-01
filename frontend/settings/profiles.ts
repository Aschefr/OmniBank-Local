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

    _initColorSwatches() {
        const container = document.getElementById('masterProfileColorSwatches');
        if (!container || container.dataset.swatchesInitialized) return;
        container.dataset.swatchesInitialized = 'true';

        const input = document.querySelector<HTMLInputElement>('#masterProfileColorInput');
        const picker = document.querySelector<HTMLInputElement>('#masterProfileCustomColorPicker');

        const updateSelectedColor = (col: string) => {
            if (input) input.value = col;
            if (picker) picker.value = col;

            // Live Theme Preview if editing current active profile or creating
            const activeId = window.app && window.app.activeProfileId ? window.app.activeProfileId : null;
            if (!this._editingProfileId || this._editingProfileId === activeId) {
                if (window.app && window.app.applyProfileTheme) {
                    window.app.applyProfileTheme(col);
                }
            }
        };

        container.querySelectorAll<HTMLElement>('.profile-color-swatch').forEach(swatch => {
            swatch.onclick = () => {
                container.querySelectorAll<HTMLElement>('.profile-color-swatch').forEach(s => {
                    s.style.border = '2px solid transparent';
                    s.classList.remove('active');
                });
                swatch.style.border = '2px solid #ffffff';
                swatch.classList.add('active');
                const col = swatch.getAttribute('data-color');
                if (col) updateSelectedColor(col);
            };
        });

        if (picker) {
            picker.oninput = () => {
                container.querySelectorAll<HTMLElement>('.profile-color-swatch').forEach(s => {
                    s.style.border = '2px solid transparent';
                    s.classList.remove('active');
                });
                updateSelectedColor(picker.value);
            };
        }
    },

    _selectColorSwatch(colorHex: string) {
        this._initColorSwatches();
        const container = document.getElementById('masterProfileColorSwatches');
        const input = document.querySelector<HTMLInputElement>('#masterProfileColorInput');
        const picker = document.querySelector<HTMLInputElement>('#masterProfileCustomColorPicker');

        const targetColor = colorHex || '#6366f1';
        if (input) input.value = targetColor;
        if (picker) picker.value = targetColor;

        if (container) {
            let matched = false;
            container.querySelectorAll<HTMLElement>('.profile-color-swatch').forEach(swatch => {
                const c = swatch.getAttribute('data-color');
                if (c && c.toLowerCase() === targetColor.toLowerCase()) {
                    swatch.style.border = '2px solid #ffffff';
                    swatch.classList.add('active');
                    matched = true;
                } else {
                    swatch.style.border = '2px solid transparent';
                    swatch.classList.remove('active');
                }
            });
            if (!matched && container.firstElementChild instanceof HTMLElement) {
                container.firstElementChild.style.border = '2px solid #ffffff';
                container.firstElementChild.classList.add('active');
            }
        }
    },

    _initIconSwatches() {
        const container = document.getElementById('masterProfileIconSwatches');
        if (!container || container.dataset.swatchesInitialized) return;
        container.dataset.swatchesInitialized = 'true';

        const hiddenInput = document.querySelector<HTMLInputElement>('#masterProfileIconInput');
        const customInput = document.querySelector<HTMLInputElement>('#masterProfileCustomIconInput');
        const toggleBtn = document.getElementById('masterProfileEmojiPickerToggleBtn');
        const popover = document.getElementById('masterProfileEmojiPopover');

        const emojis = [
            "👤","🏢","🤝","🏠","✈️","💼","💳","📊","📈","📉","💰","💵","💎","🛒",
            "🏷️","🎁","🍕","☕","🍺","🍔","🚗","🚲","⚓","🚀","💡","🔧","📦","📱",
            "💻","🎨","⚽","🎯","🏆","⭐","🔥","❤️","🔒","🔑","👑","🎓","🐱","🐶",
            "🌳","🌟","☀️","🌙","⚡","🍀"
        ];

        if (popover && popover.children.length === 0) {
            emojis.forEach(emo => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.textContent = emo;
                btn.style.cssText = "font-size:18px; width:32px; height:32px; border-radius:6px; border:none; background:var(--bg-base); cursor:pointer; display:flex; align-items:center; justify-content:center; transition:transform 0.1s;";
                btn.onmouseover = () => btn.style.transform = 'scale(1.2)';
                btn.onmouseout = () => btn.style.transform = 'scale(1)';
                btn.onclick = (e) => {
                    e.stopPropagation();
                    if (hiddenInput) hiddenInput.value = emo;
                    if (customInput) customInput.value = emo;
                    container.querySelectorAll<HTMLElement>('.profile-icon-swatch').forEach(b => {
                        b.style.border = '1px solid var(--border-color)';
                        b.classList.remove('active');
                    });
                    popover.style.display = 'none';
                };
                popover.appendChild(btn);
            });
        }

        if (toggleBtn && popover) {
            toggleBtn.onclick = (e) => {
                e.stopPropagation();
                const isOpen = popover.style.display === 'grid';
                popover.style.display = isOpen ? 'none' : 'grid';
            };
            document.addEventListener('click', (e) => {
                if (e.target instanceof Node && !popover.contains(e.target) && !toggleBtn.contains(e.target)) {
                    popover.style.display = 'none';
                }
            });
        }

        container.querySelectorAll<HTMLElement>('.profile-icon-swatch').forEach(btn => {
            btn.onclick = () => {
                container.querySelectorAll<HTMLElement>('.profile-icon-swatch').forEach(b => {
                    b.style.border = '1px solid var(--border-color)';
                    b.classList.remove('active');
                });
                btn.style.border = '2px solid var(--accent)';
                btn.classList.add('active');
                const val = btn.getAttribute('data-icon') ?? '';
                if (hiddenInput) hiddenInput.value = val;
                if (customInput) customInput.value = '';
                if (popover) popover.style.display = 'none';
            };
        });

        if (customInput) {
            customInput.oninput = () => {
                const val = customInput.value.trim();
                if (val) {
                    container.querySelectorAll<HTMLElement>('.profile-icon-swatch').forEach(b => {
                        b.style.border = '1px solid var(--border-color)';
                        b.classList.remove('active');
                    });
                    if (hiddenInput) hiddenInput.value = val;
                }
            };
        }
    },

    _selectIconSwatch(iconVal: string) {
        this._initIconSwatches();
        const container = document.getElementById('masterProfileIconSwatches');
        const hiddenInput = document.querySelector<HTMLInputElement>('#masterProfileIconInput');
        const customInput = document.querySelector<HTMLInputElement>('#masterProfileCustomIconInput');

        const val = iconVal || '👤';
        if (hiddenInput) hiddenInput.value = val;

        if (container) {
            let matched = false;
            container.querySelectorAll<HTMLElement>('.profile-icon-swatch').forEach(btn => {
                const iconAttr = btn.getAttribute('data-icon') ?? '';
                if (iconAttr === val) {
                    btn.style.border = '2px solid var(--accent)';
                    btn.classList.add('active');
                    matched = true;
                } else {
                    btn.style.border = '1px solid var(--border-color)';
                    btn.classList.remove('active');
                }
            });
            if (!matched && customInput) {
                customInput.value = val;
            } else if (customInput) {
                customInput.value = '';
            }
        }
    },

    _showCreateProfileModal() {
        this._editingProfileId = null;
        this._initColorSwatches();
        this._initIconSwatches();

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

        this._selectIconSwatch('👤');
        this._selectColorSwatch('#6366f1');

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
        this._initColorSwatches();
        this._initIconSwatches();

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
            const btnChangePin = window.i18n ? window.i18n.t('profiles_btn_change_pin') : "✏️ Modifier PIN";
            const btnRemovePin = window.i18n ? window.i18n.t('profiles_btn_remove_pin') : "🗑️ Supprimer PIN";
            const btnSetPin = window.i18n ? window.i18n.t('profiles_btn_set_pin') : "🔒 Configurer un PIN";

            if (hasPin) {
                inlinePinGroup.innerHTML = `
                    <button type="button" class="btn btn-secondary" style="font-size:12px; padding:4px 8px;" onclick="window.ConfigView.closeMasterProfileModal(); window.ConfigView._showManagePinModal('${profileId}', true)">
                        ${btnChangePin}
                    </button>
                    <button type="button" class="btn btn-danger" style="font-size:12px; padding:4px 8px;" onclick="window.ConfigView.closeMasterProfileModal(); window.ConfigView._showManagePinModal('${profileId}', true)">
                        ${btnRemovePin}
                    </button>
                `;
            } else {
                inlinePinGroup.innerHTML = `
                    <button type="button" class="btn btn-secondary" style="font-size:12px; padding:4px 8px;" onclick="window.ConfigView.closeMasterProfileModal(); window.ConfigView._showManagePinModal('${profileId}', false)">
                        ${btnSetPin}
                    </button>
                `;
            }
        }

        this._selectIconSwatch(pIcon);
        this._selectColorSwatch(pColor);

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
        const inputEl = document.querySelector<HTMLInputElement>('#promptInput');
        const prevType = inputEl ? inputEl.type : 'text';
        if (inputEl) inputEl.type = 'password';
        let currentPin;
        try {
            currentPin = await showInlinePrompt('Code PIN actuel (l\'ancien code de récupération deviendra invalide)', '');
        } finally {
            if (inputEl) inputEl.type = prevType;
        }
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
