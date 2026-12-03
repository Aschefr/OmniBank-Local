import {useDismissibleMenu} from '../layout/useDismissibleMenu';
import {LanguagePicker, type LanguagePickerProps} from '../LanguagePicker';

export function DesktopLanguageMenu(props: Omit<LanguagePickerProps, 'variant'> & {flag: string}) {
    const {open,setOpen,wrapper,trigger} = useDismissibleMenu();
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
