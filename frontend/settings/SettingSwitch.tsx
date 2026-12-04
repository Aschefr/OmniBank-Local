import {useState} from 'react';

export function SettingSwitch({name, checked, disabled, onChange}: {
    name: string;
    checked: boolean;
    disabled?: boolean;
    onChange(checked: boolean): void | Promise<void>;
}) {
    const [pending, setPending] = useState(false);
    async function change(value: boolean) {
        setPending(true);
        try {
            await onChange(value);
        } finally {
            setPending(false);
        }
    }
    return <span className="toggle-switch">
        <input type="checkbox" id={'conf_' + name} checked={checked} disabled={disabled || pending}
            onChange={event => void change(event.currentTarget.checked)} />
        <span className="slider" />
    </span>;
}
