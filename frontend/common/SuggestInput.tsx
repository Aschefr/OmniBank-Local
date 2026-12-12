import {useRef, useState, type ComponentProps} from 'react';
import {api} from './api';

// La liste native d'un champ à suggestions (datalist) dépend du WebView : dans l'appli mobile elle peut s'afficher sans
// fond, par-dessus le formulaire. L'appli mobile et Firefox Android reçoivent donc la liste dessinée par Sesterix.
export function inAppSuggestions(): boolean {
    return api.isCapacitor() || (/Android/i.test(navigator.userAgent) && /Firefox/i.test(navigator.userAgent));
}

export function suggestionMatches(values: string[], text: string, limit = 8): string[] {
    const query = text.trim().toLowerCase();
    if (!query) return [];
    return values.filter(value => {
        const lower = value.toLowerCase();
        return lower !== query && lower.includes(query);
    }).sort((a, b) => Number(b.toLowerCase().startsWith(query)) - Number(a.toLowerCase().startsWith(query))
        || a.localeCompare(b)).slice(0, limit);
}

export function SuggestionBox({items, onPick, id}: {items: string[]; onPick(value: string): void; id?: string}) {
    return <div id={id} className="suggest-box" role="listbox" style={{position:'absolute', left:0, right:0, zIndex:50,
        maxHeight:220, overflowY:'auto', background:'var(--bg-surface)', border:'1px solid var(--border-color)', borderRadius:8,
        boxShadow:'var(--shadow-sm)', marginTop:2}}>
        {items.map(value => <div key={value} role="option" aria-selected={false} style={{padding:'10px 12px', fontSize:14,
            color:'var(--text-main)', cursor:'pointer', borderBottom:'1px solid var(--border-color)'}}
            onPointerDown={event => { event.preventDefault(); onPick(value); }}>{value}</div>)}
    </div>;
}

function setValue(input: HTMLInputElement, value: string) {
    // Passe par le setter natif puis un vrai événement input : les gestionnaires React (onInput, onChange) le reçoivent
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', {bubbles:true}));
}

// Champ texte relié à une datalist (`list`) : la datalist du navigateur sur ordinateur, la liste Sesterix dans l'appli mobile.
export function SuggestInput({inApp, ...props}: ComponentProps<'input'> & {inApp?: boolean}) {
    const ref = useRef<HTMLInputElement>(null);
    const [matches, setMatches] = useState<string[]>([]);
    if (!(inApp ?? inAppSuggestions()) || !props.list) return <input {...props}/>;
    const {list, onInput, onBlur, onKeyDown, ...rest} = props;
    const lookup = (text: string) => {
        const options = (document.getElementById(list) as HTMLDataListElement | null)?.options;
        setMatches(options ? suggestionMatches(Array.from(options, option => option.value), text) : []);
    };
    return <span style={{position:'relative', display:'block'}}>
        <input {...rest} ref={ref} autoComplete="off"
            onInput={event => { onInput?.(event); if (!props.readOnly) lookup(event.currentTarget.value); }}
            onBlur={event => { setMatches([]); onBlur?.(event); }}
            onKeyDown={event => {
                // Le premier Échap ne referme que les suggestions, pas la fenêtre
                if (event.key === 'Escape' && matches.length) { event.preventDefault(); setMatches([]); return; }
                onKeyDown?.(event);
            }}/>
        {matches.length > 0 && <SuggestionBox items={matches} onPick={value => {
            if (ref.current) setValue(ref.current, value);
            setMatches([]);
        }}/>}
    </span>;
}
