import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface SheetAction {
    label: string;
    icon: ReactNode;
    run(): void;
    danger?: boolean;
}

interface Sheet {
    header: ReactNode;
    actions: SheetAction[];
    trigger: HTMLElement;
    className?: string;
}

export function usePhoneSheet() {
    const [sheet, open] = useState<Sheet | null>(null);
    useEffect(() => {
        if (!sheet) return;
        const escape = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            open(null);
            if (sheet.trigger.isConnected) sheet.trigger.focus({ preventScroll: true });
        };
        document.addEventListener('keydown', escape);
        return () => document.removeEventListener('keydown', escape);
    }, [sheet]);
    const element =
        sheet &&
        createPortal(
            <div
                className="acc-sheet-backdrop phone-sheet-backdrop"
                onClick={(event) => {
                    event.stopPropagation();
                    if (event.target === event.currentTarget) {
                        open(null);
                        sheet.trigger.focus({ preventScroll: true });
                    }
                }}
            >
                <div className={'acc-sheet phone-sheet ' + (sheet.className ?? '')} role="menu">
                    <div className="acc-sheet-grab" />
                    <div className="acc-sheet-head">{sheet.header}</div>
                    {sheet.actions.map((action) => (
                        <button
                            key={action.label}
                            type="button"
                            role="menuitem"
                            className={'acc-menu-item' + (action.danger ? ' is-danger' : '')}
                            onClick={() => {
                                open(null);
                                action.run();
                            }}
                        >
                            {action.icon}
                            <span>{action.label}</span>
                        </button>
                    ))}
                </div>
            </div>,
            document.body,
        );
    return { open, element };
}

const paths = {
    search: (
        <>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
        </>
    ),
    undo: (
        <>
            <path d="M3 7v6h6" />
            <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
        </>
    ),
    edit: (
        <>
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </>
    ),
    unlock: (
        <>
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 7.5-2" />
        </>
    ),
    lock: (
        <>
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </>
    ),
    remove: (
        <>
            <path d="M3 6h18" />
            <path d="M8 6V4h8v2" />
            <path d="M6 6l1 14h10l1-14" />
        </>
    ),
    restore: (
        <>
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
            <path d="M12 7v5l3 2" />
        </>
    ),
};
export function SheetIcon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {paths[name]}
        </svg>
    );
}
