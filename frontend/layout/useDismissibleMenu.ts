import {useEffect,useRef,useState} from 'react';

export function useDismissibleMenu(ignoreOutside?:(target:Node) => boolean) {
    const [open, setOpen] = useState(false);
    const wrapper = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (!open) return;
        function dismiss(event: MouseEvent) {
            if (event.target instanceof Node && !wrapper.current?.contains(event.target) && !ignoreOutside?.(event.target)) setOpen(false);
        }
        function escape(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                setOpen(false);
                trigger.current?.focus();
            }
        }
        document.addEventListener('click', dismiss);
        document.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('click', dismiss);
            document.removeEventListener('keydown', escape);
        };
    }, [open,ignoreOutside]);
    return {open,setOpen,wrapper,trigger};
}
