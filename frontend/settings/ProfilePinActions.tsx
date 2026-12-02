import {flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';

interface Props {
    hasPin: boolean;
    translate(key: string, fallback: string): string;
    manage(): void;
}

export function ProfilePinActions({hasPin, translate, manage}: Props) {
    const style = {fontSize: 12, padding: '4px 8px'};
    return <>
        <button type="button" className="btn btn-secondary" style={style} onClick={manage}>
            {hasPin ? translate('profiles_btn_change_pin', '✏️ Modifier PIN') : translate('profiles_btn_set_pin', '🔒 Configurer un PIN')}
        </button>
        {hasPin && <button type="button" className="btn btn-danger" style={style} onClick={manage}>
            {translate('profiles_btn_remove_pin', '🗑️ Supprimer PIN')}
        </button>}
    </>;
}

export function mountProfilePinActions(host: HTMLElement, props: Props) {
    flushSync(() => containerRoot(host).render(<ProfilePinActions {...props}/>));
}
