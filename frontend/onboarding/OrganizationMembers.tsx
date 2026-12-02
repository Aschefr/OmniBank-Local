import {useEffect, useRef, useState} from 'react';
import {mountUpdatingScreen} from '../mountUpdatingScreen';
import {WizardIcon} from './WizardSteps';
import {organizationMembers, type OrganizationMember} from '../settings/members';

interface Props {
    members: Pick<typeof organizationMembers,'list' | 'add' | 'setActive'>;
    t(key: string): string;
    notify(message: string, level: 'success' | 'error'): void;
    navigate(direction: number): void;
}

export function OrganizationMembers({members, t, notify, navigate}: Props) {
    const [users, setUsers] = useState<OrganizationMember[] | null>(null);
    const [name, setName] = useState('');
    const [saving, setSaving] = useState(false);
    const field = useRef<HTMLInputElement>(null);
    useEffect(() => {
        let current = true;
        members.list().catch(() => []).then(list => {
            if (current) setUsers(list);
        });
        return () => { current = false; };
    }, [members]);

    async function add() {
        const trimmed = name.trim();
        if (!trimmed) return notify(t('wizard_toast_name_required'), 'error');
        if (users?.some(user => user.name.toLowerCase() === trimmed.toLowerCase())) {
            return notify(t('wizard_toast_duplicate'), 'error');
        }
        setSaving(true);
        try {
            const created = await members.add(trimmed);
            setUsers(previous => [...previous || [], created]);
            setName('');
            field.current?.focus();
            notify(t('toast_user_added'), 'success');
        } catch (error) {
            notify(error instanceof Error ? error.message : 'Error', 'error');
        } finally {
            setSaving(false);
        }
    }

    async function remove(id: number) {
        setSaving(true);
        try {
            await members.setActive(id,false);
            setUsers(previous => (previous || []).filter(user => user.id !== id));
            notify(t('toast_user_deactivated'), 'success');
        } catch (error) {
            notify(error instanceof Error ? error.message : 'Error', 'error');
        } finally {
            setSaving(false);
        }
    }

    if (!users) return null;
    return <div className="wizard-step-content">
        <h2 className="wizard-step-title"><WizardIcon name="users" size={22}/> {t('wizard_users_title')}</h2>
        <p className="wizard-step-desc">{t('wizard_users_desc')}</p>
        <form className="wizard-account-form" onSubmit={event => { event.preventDefault(); if (!saving) void add(); }}>
            <div className="wizard-form-row">
                <div className="wizard-form-field" style={{flex: 2}}>
                    <label htmlFor="wizUserName">{t('ph_user_name')}</label>
                    <input autoFocus ref={field} type="text" id="wizUserName" className="wizard-input"
                        placeholder={t('ph_user_name')} value={name} readOnly={saving} onChange={event => setName(event.target.value)}/>
                </div>
            </div>
            <button disabled={saving} className="wizard-btn-secondary">+ {t('btn_add_user')}</button>
        </form>
        <div id="wizUsersList" className="wizard-accounts-list">
            {users.length === 0 && <p className="wizard-empty-hint">—</p>}
            {users.filter(user => user.is_active).map(user =>
                <div key={user.id} className="wizard-account-card">
                    <div className="wizard-account-info"><strong><WizardIcon name="user" size={14}/> {user.name}</strong></div>
                    <button disabled={saving} className="wizard-btn-remove" onClick={() => void remove(user.id)}>✕</button>
                </div>)}
        </div>
        <div className="wizard-nav">
            <button className="wizard-btn-ghost" onClick={() => navigate(-1)}>← {t('wizard_btn_back')}</button>
            <button className="wizard-btn-primary" onClick={() => navigate(1)}>{t('wizard_btn_next')} →</button>
        </div>
    </div>;
}

export function mountOrganizationMembers(body: HTMLElement, navigate: Props['navigate']) {
    return mountUpdatingScreen(body, navigate, nav => <OrganizationMembers members={organizationMembers}
        t={key => window.i18n.t(key)} notify={showToast} navigate={nav}/>).unmount;
}
