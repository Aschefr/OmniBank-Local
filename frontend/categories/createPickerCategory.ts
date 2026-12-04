import type {Category} from './types';
import type {PickerSession} from './categoryPicker';

export async function createPickerCategory(name:string, {allowedTypes,direction}:PickerSession, activeTab:string) {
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
    const created=await API.post<Category>('/api/categories/', {name:name.trim(),type:targetType});
    window.app.categoriesList=await API.get<Category[]>('/api/categories/');
    return created;
}
