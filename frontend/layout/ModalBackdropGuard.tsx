import {useLayoutEffect} from 'react';

/** Dialogs may be portaled to document.body, outside the shell root. */
export function ModalBackdropGuard() {
    useLayoutEffect(() => {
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
        document.addEventListener('mousedown', remember, true);
        document.addEventListener('click', guard, true);
        return () => {
            document.removeEventListener('mousedown', remember, true);
            document.removeEventListener('click', guard, true);
        };
    }, []);
    return null;
}
