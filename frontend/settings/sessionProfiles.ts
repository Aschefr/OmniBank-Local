import {controllerMethods} from '../controllerMethods';
import {api as API} from '../common/api';
import type {Profile} from './profiles';
import {mountLockProfiles} from './LockProfiles';
import {errorMessage} from '../banking/vault';

interface SessionHost {
    profiles: Profile[]; activeProfileId: string; currentView: string; currentUser: string | null;
    config: Record<string,unknown>; _initUI():Promise<void>; loadView(view:string):void;
    _pendingLockProfileId?:string | null; _pendingSwitchProfileId?:string | null; _pinRequiredPending?:boolean;
    _autoLockTimeout?:number | null; _resetOnActivity?:()=>void; _profileClickOutsideBound?: boolean;
}

async function activeUsers() {
    try {
        const users = await API.get<{name:string; is_active:boolean}[]>('/api/org_users/');
        return users.filter(user => user.is_active);
    } catch (error) {
        console.error('[Organisation] Erreur chargement utilisateurs', error);
        return [];
    }
}

function notifyUserChange(view:string, user:string) {
    if (view === 'config' || view === 'configuration') window.ConfigView?.fetchFacts?.();
    window.EventBus.emit('user_changed', {user});
}

function rememberUser(host: SessionHost, name:string | null) {
    host.currentUser = name;
    const storage = window.ProfileSessionStorage ?? sessionStorage;
    if (name === null) storage.removeItem('omni_current_user');
    else storage.setItem('omni_current_user', name);
    const label = document.getElementById('currentUserLabel');
    if (label) label.textContent = name ?? '—';
}

function translate(key:string, fallback:string) {
    const label = window.i18n?.t(key);
    return label && label !== key ? label : fallback;
}

export const sessionProfiles = controllerMethods<SessionHost>()({
    // ── Phase 9: User Picker (full-page splash) ──────────────────
    async _showUserPicker() {
        window.hideAppInitLoader();
        const overlay = document.getElementById('userPickerOverlay');
        if (!overlay) return;

        // Translate overlay
        window.i18n.translateDOM(overlay);

        const users = await activeUsers();

        const badges = document.getElementById('userPickerBadges');
        if (!badges) return;
        badges.innerHTML = users.map(u => `
            <div class="user-picker-badge" data-user="${window.escapeHtml(u.name)}">
                <div class="user-picker-badge-avatar">👤</div>
                <div class="user-picker-badge-name">${window.escapeHtml(u.name)}</div>
            </div>
        `).join('');

        overlay.style.display = 'flex';

        return new Promise<void>(resolve => {
            badges.querySelectorAll('.user-picker-badge').forEach(badge => {
                badge.addEventListener('click', () => {
                    const name = badge.getAttribute('data-user');
                    if (name === null) return;
                    rememberUser(this, name);

                    // Fade out overlay
                    overlay.style.transition = 'opacity 0.3s';
                    overlay.style.opacity = '0';
                    setTimeout(async () => {
                        overlay.style.display = 'none';
                        overlay.style.opacity = '1';
                        await this._initUI();
                        notifyUserChange(this.currentView, name);
                        resolve();
                    }, 300);
                });
            });
        });
    },

    async _initUserSwitcher() {
        const isOrg = this.config && this.config.enable_org_mode === 'true';
        const switcher = document.getElementById('userSwitcher');
        if (!switcher) return;

        if (!isOrg) {
            switcher.style.display = 'none';
            return;
        }

        switcher.style.display = 'block';

        // Set current user label
        const label = document.getElementById('currentUserLabel');
        if (label) label.textContent = this.currentUser || '—';

        // Toggle menu
        const btn = document.getElementById('userSwitcherBtn');
        const menu = document.getElementById('userSwitcherMenu');

        if (!btn || !menu) return;
        btn.onclick = async (e) => {
            e.stopPropagation();
            if (menu.style.display === 'none') {
                // Fetch users and populate
                const users = await activeUsers();

                let itemsHtml = users.map(u => `
                    <div class="user-switcher-item ${u.name === this.currentUser ? 'active' : ''}" data-user="${window.escapeHtml(u.name)}">
                        ${u.name === this.currentUser ? '<span class="user-item-dot"></span>' : '<span style="width:8px"></span>'}
                        <span>👤 ${window.escapeHtml(u.name)}</span>
                    </div>
                `).join('');

                const lockText = window.i18n ? window.i18n.t('user_switcher_lock') : 'Verrouiller la session';
                itemsHtml += `
                    <div class="user-switcher-item user-switcher-lock" id="userSwitcherLockBtn">
                        <span style="font-size:12px;">🔒</span>
                        <span data-i18n="user_switcher_lock">${lockText}</span>
                    </div>
                `;

                menu.innerHTML = itemsHtml;

                menu.querySelectorAll('.user-switcher-item:not(.user-switcher-lock)').forEach(item => {
                    item.addEventListener('click', () => {
                        const name = item.getAttribute('data-user');
                        if (name === null) return;
                        rememberUser(this, name);
                        menu.style.display = 'none';
                        notifyUserChange(this.currentView, name);
                    });
                });

                const lockBtn = document.getElementById('userSwitcherLockBtn');
                if (lockBtn) {
                    lockBtn.addEventListener('click', async (evt) => {
                        evt.stopPropagation();
                        menu.style.display = 'none';
                        rememberUser(this, null);
                        await this._showUserPicker();
                    });
                }

                menu.style.display = 'block';
            } else {
                menu.style.display = 'none';
            }
        };

        // Close on outside click
        document.addEventListener('click', (e) => {
            if (e.target instanceof Node && !switcher.contains(e.target)) {
                menu.style.display = 'none';
            }
        });
    },

    editCurrentProfile() {
        const activeProf = this.profiles ? this.profiles.find(p => p.id === this.activeProfileId) : null;
        if (!activeProf) return;

        const dropdown = document.getElementById('profileDropdown');
        if (dropdown) dropdown.style.display = 'none';

        if (window.ConfigView && typeof window.ConfigView._showEditProfileModal === 'function') {
            window.ConfigView._showEditProfileModal(activeProf.id, activeProf.name, activeProf.color, activeProf.icon, activeProf.currency, activeProf.pay_cycle_day, activeProf.date_format);
        } else {
            this.loadView('config');
            setTimeout(() => {
                if (window.ConfigView && window.ConfigView._showEditProfileModal) {
                    window.ConfigView._showEditProfileModal(activeProf.id, activeProf.name, activeProf.color, activeProf.icon, activeProf.currency, activeProf.pay_cycle_day, activeProf.date_format);
                }
            }, 250);
        }
    },

    _renderProfileSelector() {
        const container = document.getElementById('profileSelector');
        const btn = document.getElementById('profileBtn');
        const dot = document.getElementById('profileDot');
        const nameEl = document.getElementById('profileName');
        const dropdown = document.getElementById('profileDropdown');

        if (!container || !dropdown || !btn || !this.profiles) return;

        container.style.display = 'inline-block';

        const active = this.profiles.find(p => p.id === this.activeProfileId) || this.profiles[0] || { name: 'Mon Profil', color: '#6366f1', icon: '👤' };
        if (dot) dot.style.backgroundColor = active.color || '#6366f1';
        if (nameEl) nameEl.textContent = (active.icon ? active.icon + ' ' : '') + (active.name || 'Mon Profil');

        let html = '';
        this.profiles.forEach(p => {
            const isActive = p.id === this.activeProfileId;
            const lockIcon = p.has_pin ? '<span style="font-size:11px; opacity:0.7;">🔒</span>' : '';
            const activeBadge = isActive ? '<span style="font-size:10px; opacity:0.6; margin-left:4px;">✓</span>' : '';
            const safeName = window.escapeHtml ? window.escapeHtml(p.name ?? '') : p.name;
            const pIcon = p.icon || '👤';
            const editBtn = isActive ? `
                <button class="profile-hdr-edit-btn" title="Éditer le profil" style="background:var(--accent-subtle); border:1px solid var(--accent-border); color:var(--text-main); font-size:12px; padding:3px 6px; border-radius:6px; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:all 0.15s;" onclick="event.stopPropagation(); window.app.editCurrentProfile();">
                    ✏️
                </button>
            ` : '';

            html += `
                <div class="profile-dropdown-item ${isActive ? 'active' : ''}" data-profile-id="${p.id}" style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                    <div style="display:flex; align-items:center; gap:8px; overflow:hidden;">
                        <span class="profile-dot" style="background-color:${p.color || '#6366f1'};"></span>
                        <span style="font-size:13px;">${pIcon}</span>
                        <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${safeName}</span>
                        ${activeBadge}
                    </div>
                    <div style="display:flex; align-items:center; gap:6px; margin-left:auto; flex-shrink:0;">
                        ${lockIcon}
                        ${editBtn}
                    </div>
                </div>
            `;
        });

        const addText = window.i18n ? window.i18n.t('profiles_create') : 'Créer un profil';
        html += `
            <div class="profile-dropdown-add" id="profileAddBtn">
                <span>➕</span>
                <span data-i18n="profiles_create">${addText}</span>
            </div>
        `;

        if (this.profiles && active && active.has_pin) {
            const lockText = window.i18n ? window.i18n.t('profiles_lock_session') : 'Verrouiller la session';
            html += `
                <div class="profile-dropdown-add" id="profileLockBtn" style="border-top:1px solid var(--border-color); color:var(--text-muted); margin-top:2px;">
                    <span>🔒</span>
                    <span data-i18n="profiles_lock_session">${lockText}</span>
                </div>
            `;
        }

        dropdown.innerHTML = html;

        btn.onclick = (e) => {
            e.stopPropagation();
            const isOpen = dropdown.style.display === 'block';
            dropdown.style.display = isOpen ? 'none' : 'block';
        };

        dropdown.querySelectorAll<HTMLElement>('.profile-dropdown-item').forEach(item => {
            item.onclick = async (e) => {
                e.stopPropagation();
                dropdown.style.display = 'none';
                const targetId = item.getAttribute('data-profile-id');
                if (!targetId || targetId === this.activeProfileId) return;

                const targetProf = this.profiles.find(p => p.id === targetId);
                if (targetProf && targetProf.has_pin) {
                    this.openProfilePinModal(targetId);
                } else {
                    await this.switchProfile(targetId);
                }
            };
        });

        const addBtn = document.getElementById('profileAddBtn');
        if (addBtn) {
            addBtn.onclick = (e) => {
                e.stopPropagation();
                dropdown.style.display = 'none';
                this.loadView('config');
                setTimeout(() => {
                    if (window.ConfigView && window.ConfigView._showCreateProfileModal) {
                        window.ConfigView._showCreateProfileModal();
                    }
                }, 200);
            };
        }

        const lockBtn = document.getElementById('profileLockBtn');
        if (lockBtn) {
            lockBtn.onclick = (e) => {
                e.stopPropagation();
                dropdown.style.display = 'none';
                this.showLockScreen();
            };
        }

        if (!this._profileClickOutsideBound) {
            this._profileClickOutsideBound = true;
            document.addEventListener('click', () => {
                if (dropdown) dropdown.style.display = 'none';
            });
        }
    },

    // ── Auto-Lock & Lock Screen Manager ──
    initAutoLock() {
        if (!this.profiles || this.profiles.length === 0) return;

        const activeProf = this.profiles.find(p => p.id === this.activeProfileId);
        const activeHasPin = activeProf && activeProf.has_pin;

        // Pas d'auto-verrouillage si le profil actif n'a pas de PIN défini
        if (!activeHasPin) {
            if (this._autoLockTimeout) {
                clearTimeout(this._autoLockTimeout);
                this._autoLockTimeout = null;
            }
            sessionStorage.removeItem('omni_is_locked');
            const overlay = document.getElementById('appLockScreen');
            if (overlay) overlay.style.display = 'none';
            return;
        }

        const isLocked = sessionStorage.getItem('omni_is_locked') === 'true';
        if (isLocked) {
            this.showLockScreen();
        }

        const resetTimer = this._resetOnActivity ??= () => this._resetAutoLockTimer();
        ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach(evt => {
            window.removeEventListener(evt, resetTimer);
            window.addEventListener(evt, resetTimer, { passive: true });
        });
        this._resetAutoLockTimer();
    },

    _resetAutoLockTimer() {
        if (this._autoLockTimeout) clearTimeout(this._autoLockTimeout);
        if (!this.profiles || this.profiles.length === 0) return;

        const activeProf = this.profiles.find(p => p.id === this.activeProfileId);
        if (!activeProf || !activeProf.has_pin) return;

        const minutesStr = window.ProfileStorage ? window.ProfileStorage.get('omni_autolock_minutes') : '5';
        if (minutesStr === 'off') return;

        const minutes = parseInt(minutesStr || '5', 10);
        if (isNaN(minutes) || minutes <= 0) return;

        this._autoLockTimeout = window.setTimeout(() => {
            console.log(`[AutoLock] Inactivité détectée (${minutes} min). Verrouillage de l'application.`);
            this.showLockScreen();
        }, minutes * 60 * 1000);
    },

    showLockScreen() {
        if (!this.profiles || this.profiles.length === 0) return;

        const activeProf = this.profiles.find(p => p.id === this.activeProfileId);
        if (!activeProf || !activeProf.has_pin) {
            sessionStorage.removeItem('omni_is_locked');
            const overlay = document.getElementById('appLockScreen');
            if (overlay) overlay.style.display = 'none';
            return;
        }

        sessionStorage.setItem('omni_is_locked', 'true');

        // Verrouillage réel : le serveur révoque la session, le PIN sera exigé pour toute donnée.
        const tokenToRevoke = API.getSessionToken();
        if (tokenToRevoke) {
            API.setSessionToken('');
            API.post('/api/profiles/lock', {}, { silent: true, skipMutateEvent: true, headers: { 'X-OmniBank-Session': tokenToRevoke } }).catch(() => {});
        }

        const overlay = document.getElementById('appLockScreen');
        const list = document.getElementById('lockScreenProfilesList');
        const pinForm = document.getElementById('lockScreenPinForm');
        const recoverForm = document.getElementById('lockScreenRecoverForm');
        const errDiv = document.getElementById('lockScreenError');

        if (errDiv) errDiv.style.display = 'none';
        if (pinForm) pinForm.style.display = 'none';
        if (recoverForm) recoverForm.style.display = 'none';

        this._renderLockProfiles(list, true);

        if (overlay) overlay.style.display = 'flex';
    },

    /** Cartes des profils de l'écran de verrouillage (et du choix du profil d'un nouvel appareil). */
    _renderLockProfiles(list: HTMLElement | null, markActive: boolean) {
        if (list) mountLockProfiles(list, {profiles:this.profiles, activeId:markActive ? this.activeProfileId : undefined,
            activeLabel:translate('profiles_active','Actif'), protectedLabel:translate('profiles_protected','Protégé'),
            openLabel:translate('profiles_open_access','Accès libre'), select:id => this.selectLockProfile(id)});
    },

    /** Nouvel appareil, plusieurs profils : la personne choisit le sien (PIN demandé s'il est protégé). */
    showProfilePicker() {
        const overlay = document.getElementById('appLockScreen');
        if (!overlay || !this.profiles || this.profiles.length === 0) return;
        const icon = document.getElementById('lockScreenIcon');
        const hint = document.getElementById('lockScreenHint');
        if (icon) icon.textContent = '👥';
        if (hint) hint.textContent = translate('profiles_picker_hint', 'Quel profil utiliser sur cet appareil ?');
        ['lockScreenPinForm', 'lockScreenRecoverForm', 'lockScreenError'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = 'none';
        });
        this._renderLockProfiles(document.getElementById('lockScreenProfilesList'), false);
        if (typeof window.hideAppInitLoader === 'function') window.hideAppInitLoader();
        overlay.style.display = 'flex';
    },

    selectLockProfile(profId:string) {
        const target = this.profiles.find(p => p.id === profId);
        if (!target) return;
        this._pendingLockProfileId = profId;

        const pinForm = document.getElementById('lockScreenPinForm');
        const pinInput = document.querySelector<HTMLInputElement>('#lockScreenPinInput');
        const label = document.getElementById('lockScreenSelectedProfileName');
        const errDiv = document.getElementById('lockScreenError');
        const recoverForm = document.getElementById('lockScreenRecoverForm');

        if (errDiv) errDiv.style.display = 'none';
        if (recoverForm) recoverForm.style.display = 'none';

        if (target.has_pin) {
            if (label) label.textContent = `Déverrouiller « ${target.name} »`;
            if (pinInput) pinInput.value = '';
            if (pinForm) pinForm.style.display = 'block';
            setTimeout(() => { if (pinInput) pinInput.focus(); }, 100);
        } else {
            this.submitLockPin(null);
        }
    },

    cancelLockPinInput() {
        const pinForm = document.getElementById('lockScreenPinForm');
        const errDiv = document.getElementById('lockScreenError');
        if (pinForm) pinForm.style.display = 'none';
        if (errDiv) errDiv.style.display = 'none';
        this._pendingLockProfileId = null;
    },

    /** Appelé par l'intercepteur fetch quand le serveur exige le PIN (session absente ou expirée). */
    async handlePinRequired() {
        const overlay = document.getElementById('appLockScreen');
        if (overlay && overlay.style.display === 'flex') return;
        if (this._pinRequiredPending) return;
        this._pinRequiredPending = true;
        try {
            API.setSessionToken('');
            if (!this.profiles || this.profiles.length === 0) {
                const data = await API.get<{profiles:Profile[]; active_profile_id:string}>('/api/profiles/');
                this.profiles = data.profiles || [];
                this.activeProfileId = data.active_profile_id;
            }
            if (typeof window.hideAppInitLoader === 'function') window.hideAppInitLoader();
            this.showLockScreen();
            if (this.activeProfileId) this.selectLockProfile(this.activeProfileId);
        } catch (e) {
            console.error('[PIN] Impossible d\'afficher l\'écran de verrouillage', e);
        } finally {
            this._pinRequiredPending = false;
        }
    },

    showLockRecoverForm() {
        const pinForm = document.getElementById('lockScreenPinForm');
        const recoverForm = document.getElementById('lockScreenRecoverForm');
        const errDiv = document.getElementById('lockScreenError');
        if (errDiv) errDiv.style.display = 'none';
        if (pinForm) pinForm.style.display = 'none';
        if (recoverForm) recoverForm.style.display = 'block';
        const codeInput = document.querySelector<HTMLInputElement>('#lockScreenRecoveryCode');
        if (codeInput) { codeInput.value = ''; setTimeout(() => codeInput.focus(), 100); }
        const newPinInput = document.querySelector<HTMLInputElement>('#lockScreenRecoverNewPin');
        if (newPinInput) newPinInput.value = '';
    },

    cancelLockRecover() {
        const recoverForm = document.getElementById('lockScreenRecoverForm');
        if (recoverForm) recoverForm.style.display = 'none';
        const targetId = this._pendingLockProfileId || this.activeProfileId;
        if (targetId) this.selectLockProfile(targetId);
    },

    async submitLockRecover() {
        const errDiv = document.getElementById('lockScreenError');
        const code = document.querySelector<HTMLInputElement>('#lockScreenRecoveryCode')?.value || '';
        const newPin = (document.querySelector<HTMLInputElement>('#lockScreenRecoverNewPin')?.value || '').trim();
        const targetId = this._pendingLockProfileId || this.activeProfileId;
        if (!code.trim()) return;

        try {
            if (errDiv) errDiv.style.display = 'none';
            const res = await API.post<{ok?:boolean; session_token?:string; recovery_code?:string; reload_required?:boolean}>(`/api/profiles/${targetId}/pin/recover`, { recovery_code: code, new_pin: newPin || null });
            API.setSessionToken(res.session_token || '', targetId);
            API.setProfileId(targetId);
            if (res.recovery_code) {
                await this.showRecoveryCode(res.recovery_code);
            }
            try {
                sessionStorage.clear();
            } catch (_) {}
            if (window.ProfileStorage && typeof window.ProfileStorage.init === 'function') {
                window.ProfileStorage.init(targetId);
            }
            sessionStorage.setItem('omni_switching_profile', 'true');
            window.location.reload();
        } catch (e) {
            if (errDiv) {
                errDiv.textContent = errorMessage(e) || 'Code de récupération incorrect';
                errDiv.style.display = 'block';
            }
        }
    },

    /** Affiche le code de récupération une seule fois ; se résout quand l'utilisateur confirme l'avoir noté. */
    showRecoveryCode(code:string) {
        return new Promise<void>(resolve => {
            const esc = window.escapeHtml || (s => s);
            const wrap = document.createElement('div');
            wrap.style.cssText = 'position:fixed; inset:0; z-index:100000; background:rgba(0,0,0,0.6); display:flex; align-items:center; justify-content:center; padding:20px;';
            wrap.innerHTML = `
                <div style="max-width:440px; width:100%; background:var(--bg-surface); border:1px solid var(--border-color); border-radius:16px; padding:24px; color:var(--text-main); text-align:center;">
                    <div style="font-size:36px; margin-bottom:8px;">🗝️</div>
                    <h3 style="margin:0 0 8px 0;">${esc(translate('profiles_recovery_title', 'Code de récupération'))}</h3>
                    <p style="font-size:13px; color:var(--text-muted); margin:0 0 16px 0;">${esc(translate('profiles_recovery_hint', 'Notez ce code et gardez-le en lieu sûr. Il permet de réinitialiser le PIN si vous l\'oubliez. Il ne sera plus affiché.'))}</p>
                    <div data-recovery-code style="font-family:monospace; font-size:22px; font-weight:700; letter-spacing:2px; padding:12px; border-radius:10px; background:var(--bg-base); border:1px dashed var(--border-color); user-select:all; margin-bottom:16px;">${esc(code)}</div>
                    <div style="display:flex; gap:10px;">
                        <button class="btn btn-secondary" style="flex:1;" data-copy>${esc(translate('btn_copy', 'Copier'))}</button>
                        <button class="btn btn-primary" style="flex:1;" data-confirm>${esc(translate('profiles_recovery_confirm', 'J\'ai noté ce code'))}</button>
                    </div>
                </div>`;
            wrap.querySelector<HTMLButtonElement>('[data-copy]')!.onclick = () => {
                if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
            };
            wrap.querySelector<HTMLButtonElement>('[data-confirm]')!.onclick = () => {
                wrap.remove();
                resolve();
            };
            document.body.appendChild(wrap);
        });
    },

    async submitLockPin(explicitPin?: string | null) {
        const pinInput = document.querySelector<HTMLInputElement>('#lockScreenPinInput');
        const errDiv = document.getElementById('lockScreenError');
        const pin = (explicitPin !== undefined) ? explicitPin : (pinInput ? pinInput.value.trim() : null);

        const targetId = this._pendingLockProfileId || this.activeProfileId;

        try {
            if (errDiv) errDiv.style.display = 'none';
            sessionStorage.removeItem('omni_is_locked');
            await this.switchProfile(targetId, pin);
            const overlay = document.getElementById('appLockScreen');
            if (overlay) overlay.style.display = 'none';
        } catch (e) {
            if (errDiv) {
                errDiv.textContent = errorMessage(e) || (window.i18n ? window.i18n.t('profiles_pin_wrong') : 'Code PIN incorrect');
                errDiv.style.display = 'block';
            }
        }
    },

    async switchProfile(profileId:string, pin:string | null = null) {
        try {
            // Afficher immédiatement l'overlay de chargement
            const loader = document.getElementById('appInitLoader');
            if (loader) {
                const isEn = (window.i18n && window.i18n.currentLang === 'en') || (localStorage.getItem('site_lang') === 'en');
                const title = document.getElementById('appInitLoaderTitle');
                if (title) title.textContent = (window.i18n && window.i18n.t) ? window.i18n.t('loader_switching_profile_title') : (isEn ? "Switching profile in progress..." : "Changement de profil en cours...");
                const sub = document.getElementById('appInitLoaderSub');
                if (sub) sub.textContent = (window.i18n && window.i18n.t) ? window.i18n.t('loader_switching_profile_sub') : (isEn ? "Loading accounts and data, please wait." : "Chargement des comptes et des données en cours, veuillez patienter.");
                loader.style.display = 'flex';
                loader.style.opacity = '1';
            }
            try {
                sessionStorage.setItem('omni_switching_profile', 'true');
            } catch (_) {}

            const body = pin ? { pin } : {};
            // L'en-tête dit au serveur que ce navigateur choisit son profil : le profil par défaut,
            // celui des autres appareils, ne bouge pas (même au premier choix, sans profil encore rangé)
            const res = await API.post<{ok?:boolean; session_token?:string; recovery_code?:string; reload_required?:boolean}>(`/api/profiles/${profileId}/activate`, body, { headers: { 'X-OmniBank-Profile': profileId } });
            sessionStorage.removeItem('omni_is_locked');
            if (res.ok) {
                if (res.session_token) API.setSessionToken(res.session_token, profileId);
                // Ce navigateur passe sur ce profil ; les autres appareils gardent le leur
                API.setProfileId(profileId);
                // Purge intégrale de sessionStorage pour garantir une étanchéité absolue entre profils
                try {
                    sessionStorage.clear();
                    sessionStorage.setItem('omni_switching_profile', 'true');
                } catch (_) {}

                if (window.ProfileStorage && typeof window.ProfileStorage.init === 'function') {
                    window.ProfileStorage.init(profileId);
                }
                if (window.BudgetsView && typeof window.BudgetsView.resetAiState === 'function') {
                    window.BudgetsView.resetAiState();
                }

                if (res.reload_required) {
                    window.location.reload();
                } else {
                    window.hideAppInitLoader();
                    const overlay = document.getElementById('appLockScreen');
                    if (overlay) overlay.style.display = 'none';
                }
            }
        } catch (e) {
            window.hideAppInitLoader();
            console.error("Échec du changement de profil", e);
            throw e;
        }
    },

    openProfilePinModal(targetProfileId:string) {
        this._pendingSwitchProfileId = targetProfileId;
        const modal = document.getElementById('profilePinModal');
        const input = document.querySelector<HTMLInputElement>('#profilePinInput');
        const err = document.getElementById('profilePinError');
        if (modal) {
            if (err) err.style.display = 'none';
            if (input) input.value = '';
            modal.style.display = 'flex';
            setTimeout(() => { if (input) input.focus(); }, 100);
        }
    },

    closeProfilePinModal() {
        this._pendingSwitchProfileId = null;
        const modal = document.getElementById('profilePinModal');
        if (modal) modal.style.display = 'none';
    },

    async submitProfilePin() {
        const input = document.querySelector<HTMLInputElement>('#profilePinInput');
        const err = document.getElementById('profilePinError');
        const pin = input ? input.value : '';
        if (!pin || !this._pendingSwitchProfileId) return;

        try {
            if (err) err.style.display = 'none';
            await this.switchProfile(this._pendingSwitchProfileId, pin);
        } catch (e) {
            if (err) {
                err.textContent = errorMessage(e) || (window.i18n ? window.i18n.t('profiles_pin_wrong') : 'Code PIN incorrect');
                err.style.display = 'block';
            }
        }
    }
});
