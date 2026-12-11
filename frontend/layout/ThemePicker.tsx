import {EmojiIcon} from './IconText';
import {LineIcon} from './LineIcon';
import {useDismissibleMenu} from './useDismissibleMenu';

interface Props {
    mobile: boolean;
    themes: {id: string; icon: string; nameKey: string}[];
    selected: string;
    t(key: string): string;
    choose(id: string): void;
}
export function ThemePicker({mobile, themes, selected, t, choose}: Props) {
    const options = themes.map(theme => {
        const active = theme.id === selected;
        const name = t(theme.nameKey) || theme.id;
        const check = active && <span className={mobile ? 'mobile-theme-check' : 'theme-check'}>✓</span>;
        if (mobile) return <button type="button" key={theme.id} className={'mobile-theme-item' + (active ? ' active' : '')}
            aria-pressed={active} onClick={() => choose(theme.id)}>
            <span style={{display:'flex', alignItems:'center', gap:8}}><EmojiIcon emoji={theme.icon}/><span>{name}</span></span>{check}
        </button>;
        return <div key={theme.id} role="button" tabIndex={0} aria-pressed={active} data-theme-id={theme.id}
            className={'theme-menu-option' + (active ? ' active' : '')} onClick={() => choose(theme.id)}
            onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(theme.id); } }}>
            <div className="theme-option-left"><span className="theme-option-icon"><EmojiIcon emoji={theme.icon}/></span>
                <div className="theme-option-info"><span className="theme-option-name">{name}</span></div>
            </div>{check}
        </div>;
    });
    if (mobile) return options;
    return <><div className="theme-menu-header"><span className="theme-menu-title">{t('theme_manager_title') || 'Thèmes visuels'}</span></div>
        <div className="theme-menu-list">{options}</div></>;
}

function mobileTrigger(target:Node) {
    return !!document.getElementById('mobileThemeBtn')?.contains(target);
}

export function DesktopThemeMenu(props:Omit<Props,'mobile'>) {
    const {open,setOpen,wrapper,trigger} = useDismissibleMenu(mobileTrigger);
    return <div id="themeMenuWrapper" ref={wrapper}>
        <button id="themeToggle" ref={trigger} data-i18n-title="tooltip_theme_manager" title={props.t('tooltip_theme_manager')}
            aria-controls="themeMenu" aria-expanded={open} onClick={() => setOpen(value => !value)}><LineIcon name="palette" size={17} /></button>
        <div id="themeMenu" style={{display:open ? 'block' : 'none'}}>
            {open && <ThemePicker {...props} mobile={false} choose={id => {props.choose(id);setOpen(false);}}/>}
        </div>
    </div>;
}
