import {useLayoutEffect, useState} from 'react';

export const dismissMobileSidebar = 'omnibank:dismiss-mobile-sidebar';

export function useMobileSidebar() {
    const [open, setOpen] = useState(false);
    useLayoutEffect(() => {
        if (!open) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        function dismiss(event: Event) {
            event.preventDefault();
            setOpen(false);
        }
        // Un changement d'écran hors du menu (retour arrière, lien) referme la page « Plus »
        const close = () => setOpen(false);
        window.addEventListener(dismissMobileSidebar, dismiss);
        window.addEventListener('hashchange', close);
        return () => {
            window.removeEventListener(dismissMobileSidebar, dismiss);
            window.removeEventListener('hashchange', close);
            document.body.style.overflow = previous;
        };
    }, [open]);
    return [open, setOpen] as const;
}
