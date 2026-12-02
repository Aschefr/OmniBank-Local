import {useState} from 'react';
import {createPortal, flushSync} from 'react-dom';
import {containerRoot} from '../containerRoot';
import type {categoryPicker} from './categoryPicker';

export interface TriggerOptions {
    id:string; value?:string; placeholder?:string; inputClass?:string;
    allowedTypes?:string[]; direction?:string; disabled?:boolean; onChange?(name:string):void;
}
type Picker = Pick<typeof categoryPicker, 'open' | '_findCategory'>;
const setValues = new WeakMap<HTMLInputElement, (value:string) => void>();

export function updateTriggerValue(input:HTMLInputElement, value:string) {
    const update = setValues.get(input);
    if (update) flushSync(() => update(value));
    return !!update;
}

export function CategoryTrigger({picker, options}: {picker:Picker; options:TriggerOptions}) {
    const {id, allowedTypes = [], direction = '', disabled = false} = options;
    const [value,setValue] = useState(options.value || '');
    const category = picker._findCategory(value);
    const open = (trigger:HTMLElement) => {
        if (!disabled) picker.open(trigger,{targetId:id,allowedTypes,direction,
            currentValue:(trigger.nextElementSibling as HTMLInputElement).value,onChange:options.onChange});
    };
    return <>
        <div id={id+'_trigger'} role="combobox" aria-expanded="false" aria-disabled={disabled} tabIndex={disabled ? -1 : 0}
            className={'category-picker-trigger'+(disabled ? ' is-disabled' : '')} data-target-id={id}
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
    </>;
}
export function mountCategoryTrigger(host:HTMLElement,picker:Picker,options:TriggerOptions) {
    flushSync(() => containerRoot(host).render(<CategoryTrigger key={options.id}
        picker={picker} options={options}/>));
    const input = host.querySelector<HTMLInputElement>('input');
    if (input && input.value !== (options.value || '')) updateTriggerValue(input,options.value || '');
}

// The reconciliation table replaces its row hosts together. Render their pickers in one React commit.
const tableHosts = new WeakMap<HTMLElement, HTMLElement>();
export function renderTablePickers(table: HTMLElement, picker: Picker, targets: {host:HTMLElement; options:TriggerOptions}[]) {
    let rootHost = tableHosts.get(table);
    if (!rootHost) {
        if (!targets.length) return;
        rootHost = document.createElement('div');
        tableHosts.set(table,rootHost);
    }
    const root = containerRoot(rootHost);
    flushSync(() => root.render(targets.map(({host,options}) =>
        createPortal(<CategoryTrigger picker={picker} options={options}/>, host, options.id))));
}
