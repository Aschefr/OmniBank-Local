import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fireEvent, within} from 'storybook/test';
import {useEffect, useRef, useState} from 'react';
import {guardModalBackdrop} from './modalBackdrop';

function BackdropExample() {
    const root = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(true);
    useEffect(() => root.current ? guardModalBackdrop(root.current) : undefined, []);
    return <div ref={root}>{open && <div className="modal-overlay" data-testid="backdrop"
        onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}>
        <div role="dialog" aria-label="Review"><input aria-label="Description" /></div>
    </div>}</div>;
}

export default {title: 'Shell/Modal backdrop', component: BackdropExample} satisfies Meta<typeof BackdropExample>;
export const DragFromDialog: StoryObj<typeof BackdropExample> = {
    play: async ({canvasElement}) => {
        const canvas = within(canvasElement);
        const backdrop = canvas.getByTestId('backdrop');
        fireEvent.mouseDown(canvas.getByRole('textbox'));
        fireEvent.click(backdrop);
        await expect(canvas.getByRole('dialog')).toBeInTheDocument();
        fireEvent.mouseDown(backdrop);
        fireEvent.click(backdrop);
        await expect(canvas.queryByRole('dialog')).toBeNull();
    },
};
