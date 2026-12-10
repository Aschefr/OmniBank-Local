import {useEffect, useRef, useState} from 'react';

const emojis = [
    "👤","🏢","🤝","🏠","✈️","💼","💳","📊","📈","📉","💰","💵","💎","🛒",
    "🏷️","🎁","🍕","☕","🍺","🍔","🚗","🚲","⚓","🚀","💡","🔧","📦","📱",
    "💻","🎨","⚽","🎯","🏆","⭐","🔥","❤️","🔒","🔑","👑","🎓","🐱","🐶",
    "🌳","🌟","☀️","🌙","⚡","🍀"
    ];
const presets = emojis.slice(0, 7);
// Couleurs bien distinctes entre profils (l'or est celle du premier profil). Pas de rouge : il se confond avec les alertes.
const colors = ['#e7b24f','#e8956b','#7cc49e','#4fb8b0','#60a5fa','#8b8cf6','#e879b9','#a3abb5'];

interface Props {
    initialIcon: string;
    fieldIds?: boolean;
    initialColor: string;
    preview(color: string): void;
    change?(icon: string, color: string): void;
}

export function ProfileAppearance({initialIcon, initialColor, preview, change, fieldIds = !change}: Props) {
    const [icon, setIcon] = useState(initialIcon);
    const [presetIcon, setPresetIcon] = useState(presets.includes(initialIcon) ? initialIcon : '');
    const [customIcon, setCustomIcon] = useState(presetIcon ? '' : initialIcon);
    const [color, setColor] = useState(initialColor);
    const [presetColor, setPresetColor] = useState(colors.find(value => value === initialColor.toLowerCase()) ?? colors[0]);
    const [open, setOpen] = useState(false);
    const toggle = useRef<HTMLButtonElement>(null);
    const popover = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const closeOutside = (event: MouseEvent) => {
            if (event.target instanceof Node && !toggle.current?.contains(event.target) && !popover.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener('click', closeOutside);
        return () => document.removeEventListener('click', closeOutside);
    }, [open]);

    function selectColor(value: string, preset: string) {
        setColor(value);
        setPresetColor(preset);
        preview(value);
        change?.(icon, value);
    }

    return <>
            <div style={{marginBottom: '16px'}}>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '6px'}} data-i18n="profiles_icon_label">{window.i18n?.t('profiles_icon_label') || "Icône / Emoji du profil"}</label>
                <div id="masterProfileIconSwatches" style={{display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '4px'}}>
                    {presets.map(value => <button key={value} type="button"
                        className={'profile-icon-swatch' + (presetIcon === value ? ' active' : '')}
                        aria-pressed={presetIcon === value} data-icon={value}
                        style={{fontSize: '16px', width: '32px', height: '32px', borderRadius: '8px',
                            border: presetIcon === value ? '2px solid var(--accent)' : '1px solid var(--border-color)',
                            background: 'var(--bg-base)', cursor: 'pointer'}}
                        onClick={() => {setIcon(value); change?.(value, color); setPresetIcon(value); setCustomIcon(''); setOpen(false);}}>{value}</button>)}
                    <div className="profile-emoji-anchor" style={{display: 'flex', alignItems: 'center', gap: '4px'}}>
                        <input type="text" id="masterProfileCustomIconInput" value={customIcon} onChange={event => {
                            const value = event.currentTarget.value;
                            setCustomIcon(value);
                            if (value.trim()) {setPresetIcon(''); setIcon(value.trim()); change?.(value.trim(), color);}
                        }} maxLength={4} placeholder="Emoji..." style={{width: '64px', textAlign: 'center', padding: '6px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', color: 'var(--text-main)', fontSize: '14px'}} />
                        <button type="button" id="masterProfileEmojiPickerToggleBtn" ref={toggle} aria-expanded={open}
                            onClick={() => setOpen(value => !value)} title="Ouvrir le sélecteur d'emojis (ou utiliser Win + .)" style={{fontSize: '15px', width: '32px', height: '32px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-base)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.15s'}}>😊</button>
                        <div id="masterProfileEmojiPopover" ref={popover} style={{display: open ? 'grid' : 'none', position: 'absolute', top: 'calc(100% + 6px)', right: '0', zIndex: '10050', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '10px', boxShadow: '0 15px 35px rgba(0,0,0,0.35)', width: '280px', maxHeight: '180px', overflowY: 'auto', overflowX: 'hidden', scrollbarWidth: 'thin', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px'}}>
                            {emojis.map(value => <button type="button" key={value} onClick={() => {
                                setIcon(value); change?.(value, color); setCustomIcon(value); setPresetIcon(''); setOpen(false);
                            }} style={{fontSize: '18px', width: '32px', height: '32px', borderRadius: '6px', border: 'none',
                                background: 'var(--bg-base)', cursor: 'pointer', display: 'flex', alignItems: 'center',
                                justifyContent: 'center', transition: 'transform 0.1s'}}>{value}</button>)}
                        </div>
                    </div>
                </div>
                <span style={{display: 'block', fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px'}} data-i18n="profiles_icon_hint">{window.i18n?.t('profiles_icon_hint') || "Sélectionnez une icône, tapez un emoji, ou utilisez le bouton 😊 (ou le raccourci Win + . / Cmd + Ctrl + Espace)."}</span>
                <input type="hidden" id={fieldIds ? "masterProfileIconInput" : undefined} value={icon} />
            </div>
            <div style={{marginBottom: '18px'}}>
                <label style={{display: 'block', fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '8px'}} data-i18n="profiles_color_label">{window.i18n?.t('profiles_color_label') || "Couleur du profil"}</label>
                <div id="masterProfileColorSwatches" style={{display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap'}}>
                    {colors.map(value => <button key={value} type="button" data-color={value} aria-label={value}
                        aria-pressed={presetColor === value} className={'profile-color-swatch' + (presetColor === value ? ' active' : '')}
                        onClick={() => selectColor(value, value)} style={{backgroundColor: value, width: '28px', height: '28px',
                            padding: 0, borderRadius: '50%', cursor: 'pointer', transition: 'transform 0.15s',
                            border: '2px solid ' + (presetColor === value ? '#ffffff' : 'transparent')}} />)}
                    <div style={{position: 'relative', width: '28px', height: '28px', borderRadius: '50%', overflow: 'hidden', border: '2px solid var(--border-color)', cursor: 'pointer'}} title="Couleur personnalisée">
                        <input type="color" id="masterProfileCustomColorPicker" onInput={event => selectColor(event.currentTarget.value, '')} value={color} style={{position: 'absolute', top: '-5px', left: '-5px', width: '40px', height: '40px', border: 'none', cursor: 'pointer', background: 'none'}} />
                    </div>
                </div>
                <input type="hidden" id={fieldIds ? "masterProfileColorInput" : undefined} value={color} />
            </div>
    </>;
}

let editorSession = 0;
