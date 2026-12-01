export interface Language {
    code: string;
    flag: string;
    label: string;
}

export interface LanguagePickerProps {
    languages: readonly Language[];
    selected: string;
    variant: 'desktop' | 'mobile';
    onSelect: (code: string) => void;
}

export function LanguagePicker({ languages, selected, variant, onSelect }: LanguagePickerProps) {
    const mobile = variant === 'mobile';
    const optionClass = mobile ? 'mobile-lang-item' : 'lang-option';

    return languages.map(({ code, flag, label }) => (
        <button
            key={code}
            type="button"
            className={optionClass + (code === selected ? ' active' : '')}
            data-lang={code}
            aria-pressed={code === selected}
            onClick={() => onSelect(code)}
        >
            <span className="lang-option-left">
                <span className={`fi fi-${flag}`} aria-hidden="true" />
                <span lang={code}>{label}</span>
            </span>
            {code === selected && (
                <span className={mobile ? 'mobile-lang-check' : 'lang-check'} aria-hidden="true">✓</span>
            )}
        </button>
    ));
}
