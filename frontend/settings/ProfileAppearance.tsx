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
            <div className="pa-block">
                <span className="pa-label">{window.i18n?.t('profiles_icon_label') || "Icône du profil"}</span>
                <div id="masterProfileIconSwatches" className="pa-icons">
                    {presets.map(value => <button key={value} type="button"
                        className={'profile-icon-swatch' + (presetIcon === value ? ' active' : '')}
                        aria-pressed={presetIcon === value} data-icon={value}
                        onClick={() => {setIcon(value); change?.(value, color); setPresetIcon(value); setCustomIcon(''); setOpen(false);}}>{value}</button>)}
                    <div className="profile-emoji-anchor">
                        <input type="text" id="masterProfileCustomIconInput" className={customIcon ? 'active' : ''} value={customIcon} onChange={event => {
                            const value = event.currentTarget.value;
                            setCustomIcon(value);
                            if (value.trim()) {setPresetIcon(''); setIcon(value.trim()); change?.(value.trim(), color);}
                        }} maxLength={4} placeholder="Emoji..." />
                        <button type="button" id="masterProfileEmojiPickerToggleBtn" ref={toggle} aria-expanded={open}
                            onClick={() => setOpen(value => !value)} title={window.i18n?.t('profiles_icon_hint')}>😊</button>
                        <div id="masterProfileEmojiPopover" ref={popover} hidden={!open}>
                            {emojis.map(value => <button type="button" key={value} onClick={() => {
                                setIcon(value); change?.(value, color); setCustomIcon(value); setPresetIcon(''); setOpen(false);
                            }}>{value}</button>)}
                        </div>
                    </div>
                </div>
                <span className="pa-hint">{window.i18n?.t('profiles_icon_hint') || "Sélectionnez une icône, tapez un emoji, ou utilisez le bouton 😊 (ou le raccourci Win + . / Cmd + Ctrl + Espace)."}</span>
                <input type="hidden" id={fieldIds ? "masterProfileIconInput" : undefined} value={icon} />
            </div>
            <div className="pa-block">
                <span className="pa-label">{window.i18n?.t('profiles_color_label') || "Couleur du profil"}</span>
                <div id="masterProfileColorSwatches" className="pa-colors">
                    {colors.map(value => <button key={value} type="button" data-color={value} aria-label={value}
                        aria-pressed={presetColor === value} className={'profile-color-swatch' + (presetColor === value ? ' active' : '')}
                        onClick={() => selectColor(value, value)} style={{backgroundColor: value}} />)}
                    <label className={'pa-custom-color' + (presetColor ? '' : ' active')} title={window.i18n?.t('profiles_color_custom') || 'Couleur personnalisée'} style={presetColor ? undefined : {backgroundColor: color}}>
                        <input type="color" id="masterProfileCustomColorPicker" onInput={event => selectColor(event.currentTarget.value, '')} value={color} />
                    </label>
                </div>
                <input type="hidden" id={fieldIds ? "masterProfileColorInput" : undefined} value={color} />
            </div>
    </>;
}

let editorSession = 0;
