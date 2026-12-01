export const types = ['expense_fixed', 'expense_var', 'income', 'transfer', 'neutral'] as const;
export type CategoryType = typeof types[number];
export interface Category {
    id: number;
    name: string;
    type: CategoryType;
    is_closed: boolean;
}
export type CategoryInput = Omit<Category, 'id'>;
export interface CategoryServices {
    t: (key: string) => string;
    typeLabel: (type: CategoryType) => string;
    matches: (name: string, query: string) => boolean;
    list: () => Promise<Category[]>;
    create: (data: Pick<Category, 'name' | 'type'>) => Promise<Action>;
    update: (id: number, data: CategoryInput) => Promise<Action>;
    remove: (id: number, target: string) => Promise<Action>;
    saveLabels: (labels: Record<string, string>) => Promise<void>;
    notify: (message: string, action: Action) => void;
    message: (title: string, message: string) => void;
    openAutomations: () => void;
}
interface Action { action_id?: number | null }
