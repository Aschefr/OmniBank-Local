import {useEffect, useRef, type ComponentProps} from 'react';

// Settings save on a native change (Enter, blur or slider release). Input events still update previews.
export function CommittedInput({onCommit, ...props}: ComponentProps<'input'> & {
    onCommit(input: HTMLInputElement): void;
}) {
    const ref = useRef<HTMLInputElement>(null);
    useEffect(() => {
        const input = ref.current;
        if (!input) return;
        const commit = () => onCommit(input);
        input.addEventListener('change', commit);
        return () => input.removeEventListener('change', commit);
    }, [onCommit]);
    return <input {...props} ref={ref}/>;
}
