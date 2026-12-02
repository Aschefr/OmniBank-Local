import {useEffect, useRef, useState} from 'react';
import {LanguagePicker, type LanguagePickerProps} from '../LanguagePicker';

export function DesktopLanguageMenu(props: Omit<LanguagePickerProps, 'variant'> & {flag: string}) {
    const [open, setOpen] = useState(false);
    const wrapper = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (!open) return;
        function dismiss(event: MouseEvent) {
            if (event.target instanceof Node && !wrapper.current?.contains(event.target)) setOpen(false);
        }
        function escape(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                setOpen(false);
                trigger.current?.focus();
            }
        }
        document.addEventListener('click', dismiss);
        document.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('click', dismiss);
            document.removeEventListener('keydown', escape);
        };
    }, [open]);
    return <div ref={wrapper} className="lang-dropdown">
        <button type="button" ref={trigger} id="langToggleBtn" title="Language / Langue"
            aria-controls="langMenu" aria-expanded={open} onClick={() => setOpen(previous => !previous)}>
            <span id="currentLangFlag" className={'fi fi-' + props.flag}/>
            <span style={{fontSize: '10px', opacity: '0.7'}}>▼</span>
        </button>
        <div id="langMenu" style={{display: open ? 'block' : 'none'}}>
            <LanguagePicker {...props} variant="desktop" onSelect={code => { setOpen(false); props.onSelect(code); }}/>
        </div>
    </div>;
}
