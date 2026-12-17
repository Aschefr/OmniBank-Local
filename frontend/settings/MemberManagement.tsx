import {useEffect, useState, type FormEvent} from 'react';
import {organizationMembers, type OrganizationMember} from './members';
import {MemberRows} from './OrganizationPanels';

export function MemberManagement({t, service = organizationMembers}: {
    t(key: string): string;
    service?: typeof organizationMembers;
}) {
    const [users, setUsers] = useState<OrganizationMember[]>([]);
    const [name, setName] = useState('');
    const [rename, setRename] = useState<{id: number; current: string} | null>(null);
    const [newName, setNewName] = useState('');
    const [pending, setPending] = useState(true);
    useEffect(() => {
        let active = true;
        service.list().then(rows => { if (active) setUsers(rows); }).catch(() => {}).finally(() => {
            if (active) setPending(false);
        });
        return () => { active = false; };
    }, [service]);

    async function mutate(write: () => Promise<unknown>, successKey: string, done?: () => void) {
        if (pending) return;
        setPending(true);
        try {
            await write();
            done?.();
            setUsers(await service.list());
            window.app?._initUserSwitcher?.();
            showToast(t(successKey), 'success');
        } catch (error) {
            showToast(error instanceof Error ? error.message : t('msg_save_error'), 'error');
        } finally {
            setPending(false);
        }
    }
    function add(event: FormEvent) {
        event.preventDefault();
        const trimmed = name.trim();
        if (trimmed) void mutate(() => service.add(trimmed), 'toast_user_added', () => setName(''));
    }

    return <>
        <div id="orgUsersList" style={{marginBottom: 12}}>
            <MemberRows users={users} t={t} rename={(id, current) => {
                if (!pending) { setNewName(current); setRename({id, current}); }
            }} toggle={(id, active) => void mutate(() => service.setActive(id, active),
                active ? 'toast_user_reactivated' : 'toast_user_deactivated')} />
        </div>
        <form onSubmit={add} style={{display: 'flex', gap: 8, alignItems: 'center'}}>
            <input id="newOrgUserName" type="text" className="inline-input" value={name}
                aria-label={t('ph_user_name')} placeholder={t('ph_user_name')} onChange={event => setName(event.currentTarget.value)}
                style={{flex: 1, padding: '8px 12px', fontSize: 13}} />
            <button className="btn btn-primary" disabled={pending} style={{padding: '8px 16px', fontSize: 13, whiteSpace: 'nowrap'}}>{t('btn_add_user')}</button>
        </form>
        {rename && <div className="modal-overlay" style={{display: 'flex', position: 'fixed', inset: 0, zIndex: 10000,
            background: 'rgba(0,0,0,.4)', alignItems: 'center', justifyContent: 'center'}}>
            <form role="dialog" aria-modal="true" aria-labelledby="renameOrgUserLabel"
                className="config-card" style={{width: 'min(360px, 92vw)'}}
                onKeyDown={event => { if (event.key === 'Escape' && !pending) setRename(null); }}
                onSubmit={event => {
                    event.preventDefault();
                    const trimmed = newName.trim();
                    if (trimmed && trimmed !== rename.current) {
                        void mutate(() => service.rename(rename.id, trimmed, rename.current), 'toast_user_updated', () => setRename(null));
                    }
                }}>
                <label id="renameOrgUserLabel" htmlFor="renameOrgUserInput">{t('ph_user_name')}</label>
                <input id="renameOrgUserInput" className="inline-input" autoFocus value={newName}
                    onChange={event => setNewName(event.currentTarget.value)} />
                <div style={{display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12}}>
                    <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => setRename(null)}>{t('btn_cancel')}</button>
                    <button className="btn btn-primary" disabled={pending || !newName.trim() || newName.trim() === rename.current}>{t('btn_confirm')}</button>
                </div>
            </form>
        </div>}
    </>;
}
