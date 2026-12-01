import {createRoot, type Root} from 'react-dom/client';

const roots = new WeakMap<HTMLElement, Root>();

/** Keep state when a legacy controller renders into the same element again. */
export function containerRoot(element: HTMLElement): Root {
    let root = roots.get(element);
    if (!root) {
        root = createRoot(element);
        roots.set(element, root);
    }
    return root;
}
