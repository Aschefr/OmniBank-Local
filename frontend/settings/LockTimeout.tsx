import {useState} from 'react';

const choices = [
    ['5', 'profiles_autolock_5m'],
    ['1', 'profiles_autolock_1m'],
    ['15', 'profiles_autolock_15m'],
    ['30', 'profiles_autolock_30m'],
    ['off', 'profiles_autolock_off'],
] as const;

export function LockTimeout({initialValue, persist, t}: {
    initialValue: string;
    persist(value: string): void;
    t(key: string): string;
}) {
    const [value, setValue] = useState(choices.some(([choice]) => choice === initialValue) ? initialValue : '5');
    return <select id="autoLockMinutesSelect" className="inline-input" style={{minWidth: '180px'}} value={value}
        onChange={event => {
            const next = event.currentTarget.value;
            persist(next);
            setValue(next);
        }}>
        {choices.map(([choice, key]) => <option key={choice} value={choice} data-i18n={key}>{t(key)}</option>)}
    </select>;
}
