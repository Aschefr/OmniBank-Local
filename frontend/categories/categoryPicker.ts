import {mountCategoryTrigger, updateTriggerValue, type TriggerOptions} from './CategoryTrigger';
import {mountAnchoredPopover} from './CategoryPopover';
import {flushSync} from 'react-dom';
import type {Category} from './types';
interface PickerOptions {
    targetId?: string; allowedTypes?: string[]; currentValue?: string; direction?: string;
    onChange?(name: string, category: Category | null): void;
}
export interface PickerSession {
    triggerEl: HTMLElement; categories: Category[]; allowedTypes: string[] | null;
    direction: string; targetId?: string; currentVal: string; onChange: PickerOptions['onChange'];
}
const triggers = new WeakMap<HTMLElement,(session:PickerSession|null) => void>();

// category_picker.js — Reusable, searchable category picker with type restriction & direction awareness

export const categoryPicker = {
    // Current open session state
    _current: null as PickerSession | null,
    _unmountAnchor: null as (() => void) | null,

    /**
     * Find category object by name from window.app.categoriesList
     */
    _findCategory(name: string) {
        if (!name) return null;
        const cats = window.app?.categoriesList || [];
        return cats.find(c => (c.name || '').toLowerCase() === name.toLowerCase()) || null;
    },

    bind(trigger:HTMLElement,update:(session:PickerSession|null) => void) {
        triggers.set(trigger,update);
        return () => {
            triggers.delete(trigger);
            if (this._current?.triggerEl === trigger) this._current = null;
        };
    },

    mountTrigger(host: HTMLElement, options: TriggerOptions) {
        mountCategoryTrigger(host, this, options);
    },

    /**
     * Open the picker popover attached to triggerEl
     */
    open(triggerEl: HTMLElement, opts: PickerOptions = {}) {
        if (!triggerEl) return;

        // If already open on the same trigger, close it
        if (this._current && this._current.triggerEl === triggerEl) {
            this.close();
            return;
        }

        // Get categories list
        const allCats = window.app?.categoriesList || [];
        const allowedTypes = (opts.allowedTypes && opts.allowedTypes.length > 0) ? opts.allowedTypes : null;

        // Filter by allowedTypes
        let filteredCats = allCats.filter(c => !c.is_closed);
        if (allowedTypes) {
            filteredCats = filteredCats.filter(c => allowedTypes.includes(c.type));
        }

        const currentVal = opts.currentValue || (opts.targetId ? (document.getElementById(opts.targetId) as HTMLInputElement | null)?.value : '') || '';

        // If currentVal is not in filteredCats, only include it if compatible with allowedTypes
        if (currentVal && !filteredCats.some(c => c.name.toLowerCase() === currentVal.toLowerCase())) {
            const extra = allCats.find(c => c.name.toLowerCase() === currentVal.toLowerCase());
            if (extra && (!allowedTypes || allowedTypes.includes(extra.type))) {
                filteredCats.unshift(extra);
            }
        }

        this.close();
        const session:PickerSession = {
            triggerEl,
            categories: filteredCats,
            allowedTypes,
            direction: opts.direction || triggerEl.dataset.direction || '',
            targetId: opts.targetId || triggerEl.dataset.targetId,
            currentVal,
            onChange: opts.onChange
        };
        this._current = session;
        const show = triggers.get(triggerEl);
        flushSync(() => {
            if (show) show(session);
            else this._unmountAnchor = mountAnchoredPopover({
                session, t:key => window.i18n?.t(key) || '', close:() => this.close(),
                select:name => this.select(name), create:tab => this.promptCreateCategory(tab),
            });
        });
    },

    close() {
        if (!this._current) return;
        const trigger = this._current.triggerEl;
        this._current = null;
        this._unmountAnchor?.();
        this._unmountAnchor = null;
        flushSync(() => triggers.get(trigger)?.(null));
    },

    /**
     * Programmatically update value of a picker trigger
     */
    setValue(targetIdOrTrigger: string | HTMLElement, value: string, triggerChange = true) {
        let triggerEl, hiddenInput;
        if (typeof targetIdOrTrigger === 'string') {
            hiddenInput = document.getElementById(targetIdOrTrigger);
            triggerEl = document.getElementById(`${targetIdOrTrigger}_trigger`) || hiddenInput?.previousElementSibling;
        } else {
            triggerEl = targetIdOrTrigger;
            hiddenInput = triggerEl?.nextElementSibling;
        }

        if (triggerEl && value) {
            const allowedTypesStr = (triggerEl as HTMLElement).dataset?.allowedTypes;
            if (allowedTypesStr) {
                const allowedTypes = allowedTypesStr.split(',').filter(Boolean);
                if (allowedTypes.length > 0) {
                    const catObj = this._findCategory(value);
                    if (catObj && catObj.type && !allowedTypes.includes(catObj.type)) {
                        console.warn(`[CategoryPicker] setValue rejeté: catégorie '${value}' (type '${catObj.type}') incompatible avec types autorisés [${allowedTypesStr}]`);
                        return;
                    }
                }
            }
        }

        if (hiddenInput instanceof HTMLInputElement && !updateTriggerValue(hiddenInput, value || '')) {
            hiddenInput.value = value || '';
            hiddenInput.dataset.catName = value || '';
        }
        if (triggerChange && hiddenInput) {
            hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
        }
    },

    /**
     * Select a category and close
     */
    select(catName: string) {
        if (!this._current) return;
        const { targetId, triggerEl, onChange } = this._current;

        this.setValue(targetId || triggerEl, catName, true);

        if (typeof onChange === 'function') {
            const catObj = this._findCategory(catName);
            onChange(catName, catObj);
        }

        this.close();
    },

    /**
     * Clear category selection
     */
    clearSelection() {
        this.select('');
    },

    /**
     * Quick category creation within popover
     */
    async promptCreateCategory(activeTab = 'all') {
        if (!this._current) return;
        const session = this._current;
        const { allowedTypes, direction } = session;
        
        let targetType = 'expense_var';
        if (allowedTypes && allowedTypes.length === 1) {
            targetType = allowedTypes[0];
        } else if (allowedTypes && allowedTypes.includes('expense_fixed') && !allowedTypes.includes('expense_var')) {
            targetType = 'expense_fixed';
        } else if (allowedTypes && allowedTypes.includes('income')) {
            targetType = 'income';
        } else if (direction === 'credit') {
            targetType = 'income';
        } else if (activeTab === 'expense_fixed') {
            targetType = 'expense_fixed';
        }

        const promptTitle = window.i18n ? window.i18n.t('cat_picker_prompt_name') || 'Nom de la nouvelle catégorie :' : 'Nom de la nouvelle catégorie :';
        let name = null;
        if (typeof showInlinePrompt === 'function') {
            name = await showInlinePrompt(promptTitle);
        } else {
            name = prompt(promptTitle);
        }

        if (name && name.trim()) {
            try {
                const newCat = await API.post<Category>('/api/categories/', { name: name.trim(), type: targetType });
                // Refresh categories in app
                const categories = await API.get<Category[]>('/api/categories/');
                window.app.categoriesList = categories;

                if (typeof showToast === 'function') {
                    showToast(window.i18n ? window.i18n.t('cat_picker_created_success') || 'Catégorie créée avec succès' : 'Catégorie créée avec succès', 'success');
                }

                // Select the newly created category
                if (this._current === session) this.select(newCat.name);
            } catch (e) {
                console.error("Erreur création catégorie", e);
                if (typeof showInlineMessage === 'function') {
                    showInlineMessage('Erreur', e instanceof Error ? e.message : 'Impossible de créer la catégorie');
                } else {
                    alert(e instanceof Error ? e.message : 'Impossible de créer la catégorie');
                }
            }
        }
    },

};
