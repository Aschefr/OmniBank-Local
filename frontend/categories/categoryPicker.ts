import {mountCategoryTrigger, updateTriggerValue, type TriggerOptions} from './CategoryTrigger';
import {renderCategoryPopover} from './CategoryPopover';
import type {Category} from './types';
interface PickerOptions {
    targetId?: string; allowedTypes?: string[]; currentValue?: string; direction?: string;
    onChange?(name: string, category: Category | null): void;
}
export interface PickerSession {
    triggerEl: HTMLElement; opts: PickerOptions; categories: Category[]; allCats: Category[]; allowedTypes: string[] | null;
    direction: string; targetId?: string; currentVal: string; activeTab: string; searchQuery: string; highlightIndex: number;
    onChange: PickerOptions['onChange'] | null; visibleItems?: Category[];
}
// category_picker.js — Reusable, searchable category picker with type restriction & direction awareness

export const categoryPicker = {
    // Current open session state
    _current: null as PickerSession | null,

    /**
     * Find category object by name from window.app.categoriesList
     */
    _findCategory(name: string) {
        if (!name) return null;
        const cats = window.app?.categoriesList || [];
        return cats.find(c => (c.name || '').toLowerCase() === name.toLowerCase()) || null;
    },

    /**
     * Get or create the single floating popover element
     */
    _getPopover() {
        let popover = document.getElementById('categoryPickerPopover');
        if (!popover) {
            popover = document.createElement('div');
            popover.id = 'categoryPickerPopover';
            popover.style.display = 'none';
            document.body.appendChild(popover);

            // Close when clicking outside
            document.addEventListener('click', (e) => {
                if (!categoryPicker._current) return;
                const pop = document.getElementById('categoryPickerPopover');
                const trigger = categoryPicker._current.triggerEl;
                if (e.target instanceof Node && pop && !pop.contains(e.target) && trigger && !trigger.contains(e.target)) {
                    categoryPicker.close();
                }
            });

            // Keyboard navigation
            document.addEventListener('keydown', (e) => {
                if (!categoryPicker._current) return;
                if (e.key === 'Escape') {
                    e.preventDefault();
                    categoryPicker.close();
                } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    categoryPicker._navigateHighlight(1);
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    categoryPicker._navigateHighlight(-1);
                } else if (e.key === 'Enter') {
                    const pop = document.getElementById('categoryPickerPopover');
                    const searchInput = pop?.querySelector<HTMLInputElement>('.cat-picker-search-input');
                    // Only intercept enter if popover is active
                    if (document.activeElement === searchInput || document.activeElement?.getAttribute('role') === 'option') {
                        e.preventDefault();
                        categoryPicker._selectHighlighted();
                    }
                }
            });

            // Reposition or close on window scroll / resize
            window.addEventListener('resize', () => {
                if (categoryPicker._current) {
                    categoryPicker._updatePosition();
                }
            });
            window.addEventListener('scroll', () => {
                if (categoryPicker._current) {
                    categoryPicker._updatePosition();
                }
            }, true);
        }
        return popover;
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

        // Close any currently open trigger
        if (this._current && this._current.triggerEl) {
            this._current.triggerEl.classList.remove('is-open');
            this._current.triggerEl.setAttribute('aria-expanded','false');
        }

        triggerEl.classList.add('is-open');
        triggerEl.setAttribute('aria-expanded', 'true');

        const popover = this._getPopover();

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

        this._current = {
            triggerEl,
            opts,
            categories: filteredCats,
            allCats,
            allowedTypes,
            direction: opts.direction || triggerEl.dataset.direction || '',
            targetId: opts.targetId || triggerEl.dataset.targetId,
            currentVal,
            activeTab: 'all',
            searchQuery: '',
            highlightIndex: -1,
            onChange: opts.onChange || null
        };

        this._filterAndRenderItems();
        this._updatePosition();
        popover.style.display = 'flex';

        // Focus search input
        const searchInput = popover.querySelector<HTMLInputElement>('.cat-picker-search-input');
        if (searchInput) {
            searchInput.value = '';
            searchInput.focus();
        }
    },

    /**
     * Close the popover
     */
    close() {
        const popover = document.getElementById('categoryPickerPopover');
        if (popover) {
            popover.style.display = 'none';
            renderCategoryPopover(popover, null);
        }
        if (this._current && this._current.triggerEl) {
            this._current.triggerEl.classList.remove('is-open');
            this._current.triggerEl.setAttribute('aria-expanded', 'false');
        }
        this._current = null;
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
    async promptCreateCategory() {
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
        } else if (this._current.activeTab === 'expense_fixed') {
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

    // ── Internal Helpers ─────────────────────────────────────────────

    _updatePosition() {
        if (!this._current || !this._current.triggerEl) return;
        const popover = document.getElementById('categoryPickerPopover');
        if (!popover) return;

        const rect = this._current.triggerEl.getBoundingClientRect();
        const popWidth = Math.max(260, Math.min(320, rect.width));
        popover.style.width = `${popWidth}px`;

        // Check horizontal space
        let left = rect.left;
        if (left + popWidth > window.innerWidth - 10) {
            left = window.innerWidth - popWidth - 10;
        }
        if (left < 10) left = 10;

        // Check vertical space (flip above if overflowing viewport bottom)
        const popHeight = 320; // Estimated max height
        let top = rect.bottom + 4;
        if (top + popHeight > window.innerHeight && rect.top - popHeight > 10) {
            top = rect.top - popHeight - 4;
        }

        popover.style.left = `${left}px`;
        popover.style.top = `${top}px`;
    },

    _filterAndRenderItems() {
        if (!this._current) return;
        const { categories, activeTab, searchQuery } = this._current;

        let visible = categories;

        // Filter by tab
        if (activeTab !== 'all') {
            visible = visible.filter(c => c.type === activeTab);
        }

        // Filter by search query (accent & case insensitive)
        if (searchQuery && searchQuery.trim()) {
            visible = visible.filter(c => {
                if (typeof window.permissiveMatch === 'function') {
                    return window.permissiveMatch(c.name, searchQuery);
                }
                return (c.name || '').toLowerCase().includes(searchQuery.toLowerCase());
            });
        }

        this._current.visibleItems = visible;
        this._paintPopover();
    },

    _paintPopover() {
        const host = document.getElementById('categoryPickerPopover');
        const session = this._current;
        if (!host || !session) return;
        const updateFilter = (change: Partial<Pick<PickerSession,'activeTab' | 'searchQuery'>>) => {
            Object.assign(session, change, {highlightIndex:-1});
            this._filterAndRenderItems();
        };
        renderCategoryPopover(host, {session, t:key => window.i18n?.t(key) || '',
            select:name => this.select(name), create:() => this.promptCreateCategory(),
            search:searchQuery => updateFilter({searchQuery}), changeTab:activeTab => updateFilter({activeTab}),
        });
    },

    _navigateHighlight(direction: number) {
        if (!this._current || !this._current.visibleItems || this._current.visibleItems.length === 0) return;
        const total = this._current.visibleItems.length;
        let nextIndex = this._current.highlightIndex + direction;

        if (nextIndex < 0) nextIndex = total - 1;
        if (nextIndex >= total) nextIndex = 0;

        this._current.highlightIndex = nextIndex;

        const listEl = document.getElementById('categoryPickerList');
        if (!listEl) return;

        this._paintPopover();
        listEl.querySelector('.is-highlighted')?.scrollIntoView({block:'nearest'});
    },

    _selectHighlighted() {
        if (!this._current || !this._current.visibleItems) return;
        const { highlightIndex, visibleItems } = this._current;
        if (highlightIndex >= 0 && highlightIndex < visibleItems.length) {
            this.select(visibleItems[highlightIndex].name);
        } else if (visibleItems.length === 1) {
            // If only one match in search, enter selects it
            this.select(visibleItems[0].name);
        }
    }
};
