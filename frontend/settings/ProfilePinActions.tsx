
interface Props {
    hasPin: boolean;
    translate(key: string, fallback: string): string;
    manage(): void;
}

export function ProfilePinActions({hasPin, translate, manage}: Props) {
    return <>
        <button type="button" className="btn btn-secondary" onClick={manage}>
            {hasPin ? translate('profiles_btn_change_pin', 'Modifier le PIN') : translate('profiles_btn_set_pin', 'Configurer un PIN')}
        </button>
        {hasPin && <button type="button" className="btn btn-danger" onClick={manage}>
            {translate('profiles_btn_remove_pin', 'Supprimer le PIN')}
        </button>}
    </>;
}
