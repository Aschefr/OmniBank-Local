/** Use for controls that the caller's own modal markup must have mounted. */
export function requiredElement<T extends Element>(selector: string, root: ParentNode = document): T {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error('Contrôle introuvable : ' + selector);
    return element;
}
