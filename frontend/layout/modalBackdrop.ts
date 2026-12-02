/** Keep a selection or drag inside a dialog from dismissing it on release. */
export function guardModalBackdrop(root: Document | HTMLElement) {
    let pressed: EventTarget | null = null;
    const remember = (event: Event) => { pressed = event.target; };
    const guard = (event: Event) => {
        const target = event.target;
        if (!(target instanceof Element) || !(pressed instanceof Node) ||
            pressed === target || !target.contains(pressed)) return;
        if (target.matches('[class*="modal-overlay"], .user-picker-overlay, [id$="Modal"], [id*="ModalOverlay"]')) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    };
    root.addEventListener('mousedown', remember, true);
    root.addEventListener('click', guard, true);
    return () => {
        root.removeEventListener('mousedown', remember, true);
        root.removeEventListener('click', guard, true);
    };
}
