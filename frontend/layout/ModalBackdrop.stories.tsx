import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fireEvent, within} from 'storybook/test';
import {useState} from 'react';
import {ModalBackdropGuard} from './ModalBackdropGuard';

function BackdropExample() {
    const [guard,setGuard] = useState(true);
    const [open, setOpen] = useState(true);

    return <div>{guard && <ModalBackdropGuard/>}
        <button onClick={() => setGuard(false)}>Unmount guard</button>
        {open && <div className="modal-overlay" data-testid="backdrop"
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

export const UnmountGuard: StoryObj<typeof BackdropExample> = {
    play: async ({canvas,userEvent}) => {
        await userEvent.click(canvas.getByRole('button',{name:'Unmount guard'}));
        fireEvent.mouseDown(canvas.getByRole('textbox'));
        fireEvent.click(canvas.getByTestId('backdrop'));
        await expect(canvas.queryByRole('dialog')).toBeNull();
    },
};
