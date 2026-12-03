import {useLayoutEffect,useRef,useState} from 'react';
import {createPortal,flushSync} from 'react-dom';
import {CategoryPopover} from './CategoryPopover';
import {containerRoot} from '../containerRoot';
import type {categoryPicker,PickerSession} from './categoryPicker';

export interface TriggerOptions {
    id:string; value?:string; placeholder?:string; inputClass?:string;
    allowedTypes?:string[]; direction?:string; disabled?:boolean; onChange?(name:string):void;
}
type Picker = Pick<typeof categoryPicker, 'open' | '_findCategory' | 'bind' | 'close' | 'select' | 'promptCreateCategory'>;
const setValues = new WeakMap<HTMLInputElement, (value:string) => void>();

export function updateTriggerValue(input:HTMLInputElement, value:string) {
    const update = setValues.get(input);
    if (update) flushSync(() => update(value));
    return !!update;
}

export function CategoryTrigger({picker, options}: {picker:Picker; options:TriggerOptions}) {
    const {id, allowedTypes = [], direction = '', disabled = false} = options;
    const [value,setValue] = useState(options.value || '');
    const ref = useRef<HTMLDivElement>(null);
    const [session,setSession] = useState<PickerSession|null>(null);
    const expanded = !!session;
    useLayoutEffect(() => picker.bind(ref.current!,setSession),[picker]);
    const category = picker._findCategory(value);
    const open = (trigger:HTMLElement) => {
        if (!disabled) picker.open(trigger,{targetId:id,allowedTypes,direction,
            currentValue:(trigger.nextElementSibling as HTMLInputElement).value,onChange:options.onChange});
    };
    return <>
        <div ref={ref} id={id+'_trigger'} role="combobox" aria-expanded={expanded} aria-disabled={disabled} tabIndex={disabled ? -1 : 0}
            className={'category-picker-trigger'+(disabled ? ' is-disabled' : '')+(expanded ? ' is-open' : '')} data-target-id={id}
            data-allowed-types={allowedTypes.join(',')} data-direction={direction}
            onClick={event => open(event.currentTarget)} onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    event.stopPropagation();
                    open(event.currentTarget);
                }
            }}>
            <span className={'cat-picker-color-dot '+(category ? 'type-'+category.type : '')} id={id+'_dot'}/>
            <span className={'cat-picker-label'+(value ? '' : ' is-empty')} id={id+'_label'}>
                {value || options.placeholder || window.i18n?.t('cat_picker_select') || '-- Catégorie --'}
            </span>
            <span className="cat-picker-arrow">▾</span>
        </div>
        <input ref={node => {if (node) setValues.set(node,setValue);}} type="hidden" id={id}
            className={options.inputClass || 'cat-picker-input'} data-cat-name={value} value={value}/>
        {expanded && createPortal(<CategoryPopover session={session} select={name => picker.select(name)}
            close={() => picker.close()} create={tab => picker.promptCreateCategory(tab)} t={key => window.i18n?.t(key) || ''}/>,document.body)}
    </>;
}
export function mountCategoryTrigger(host:HTMLElement,picker:Picker,options:TriggerOptions) {
    flushSync(() => containerRoot(host).render(<CategoryTrigger key={options.id}
        picker={picker} options={options}/>));
    const input = host.querySelector<HTMLInputElement>('input');
    if (input && input.value !== (options.value || '')) updateTriggerValue(input,options.value || '');
}
