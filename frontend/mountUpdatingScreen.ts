import { createRoot } from 'react-dom/client';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';

export function mountUpdatingScreen<Props>(container: HTMLElement, initial: Props, render: (props: Props) => ReactNode) {
    container.replaceChildren();
    const root = createRoot(container);
    const update = (props: Props) => flushSync(() => root.render(render(props)));
    update(initial);
    return { update, unmount: () => root.unmount() };
}
