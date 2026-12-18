/** Conseil discret sous un nouveau PIN de 4 ou 5 caractères : 6 chiffres ou plus résistent bien mieux aux essais. */
export function isShortPin(pin:string):boolean {
    const length = pin.trim().length;
    return length >= 4 && length < 6;
}

export function ShortPinHint({pin, t, id}:{pin:string; t(key:string):string; id?:string}) {
    if (!isShortPin(pin)) return null;
    return <p id={id} className="short-pin-hint" role="status" style={{fontSize:12,color:'var(--text-muted)',margin:'6px 0 0'}}>{t('pin_short_hint')}</p>;
}
