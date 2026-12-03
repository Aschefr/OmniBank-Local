import {useEffect,useRef,useState} from 'react';

export function useDismissibleMenu<T extends boolean|number = boolean>(ignoreOutside?:(target:Node) => boolean) {
    const [open, setOpen] = useState<T|false>(false);
    const wrapper = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (open === false) return;
        function dismiss(event: MouseEvent) {
            const inside = wrapper.current && event.composedPath().includes(wrapper.current);
            if (!inside && event.target instanceof Node && !ignoreOutside?.(event.target)) setOpen(false);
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
