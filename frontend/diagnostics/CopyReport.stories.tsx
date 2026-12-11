import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import {useState} from 'react';
import {copyReportText} from './copyReportText';

function CopyReport() {
    const [result,setResult] = useState('');
    return <>
        <button onClick={async () => {
            try { await copyReportText('Diagnostic 12,75 €'); setResult('Copié'); }
            catch { setResult('Échec'); }
        }}>Copier</button><output>{result}</output>
    </>;
}

export default {title:'Diagnostics/Presse-papiers',component:CopyReport} satisfies Meta<typeof CopyReport>;
export const ClipboardWrite: StoryObj<typeof CopyReport> = {
    play: async ({canvas,userEvent}) => {
        const previous = Object.getOwnPropertyDescriptor(navigator,'clipboard');
        const writeText = fn(async () => {});
        try {
            Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}});
            await userEvent.click(canvas.getByRole('button',{name:'Copier'}));
            await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Copié'));
            await expect(writeText).toHaveBeenCalledWith('Diagnostic 12,75 €');
        } finally {
            if (previous) Object.defineProperty(navigator,'clipboard',previous);
            else Reflect.deleteProperty(navigator,'clipboard');
        }
    },
};

export const NativeFallbackCleanup: StoryObj<typeof CopyReport> = {
    play: async ({canvas,userEvent}) => {
        const clipboard = Object.getOwnPropertyDescriptor(navigator,'clipboard');
        const previous = Object.getOwnPropertyDescriptor(document,'execCommand');
        const copy = fn(() => {
            const selection = document.activeElement as HTMLTextAreaElement;
            return selection.value.substring(selection.selectionStart,selection.selectionEnd);
        });
        const button = canvas.getByRole('button',{name:'Copier'});
        try {
            Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined});
            Object.defineProperty(document,'execCommand',{configurable:true,value:() => copy() === 'Diagnostic 12,75 €'});
            await userEvent.click(button);
            await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Copié'));
            await expect(copy).toHaveBeenCalledOnce();
            await expect(button).toHaveFocus();
            Object.defineProperty(document,'execCommand',{configurable:true,value:() => false});
            await userEvent.click(button);
            await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Échec'));
            await expect(button).toHaveFocus();
            await expect(document.body.querySelector(':scope > textarea')).toBeNull();
        } finally {
            if (clipboard) Object.defineProperty(navigator,'clipboard',clipboard);
            else Reflect.deleteProperty(navigator,'clipboard');
            if (previous) Object.defineProperty(document,'execCommand',previous);
            else Reflect.deleteProperty(document,'execCommand');
        }
    },
};

// Navigateur intégré : le presse-papiers existe mais refuse l'écriture (NotAllowedError) → copie classique
export const RefusedClipboardFallsBack: StoryObj<typeof CopyReport> = {
    play: async ({canvas,userEvent}) => {
        const clipboard = Object.getOwnPropertyDescriptor(navigator,'clipboard');
        const previous = Object.getOwnPropertyDescriptor(document,'execCommand');
        const writeText = fn(async () => { throw new DOMException('Document is not focused.','NotAllowedError'); });
        const copied = fn((_command: string) => {
            const selection = document.activeElement as HTMLTextAreaElement;
            return selection.value.substring(selection.selectionStart,selection.selectionEnd) === 'Diagnostic 12,75 €';
        });
        try {
            Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText}});
            Object.defineProperty(document,'execCommand',{configurable:true,value:copied});
            await userEvent.click(canvas.getByRole('button',{name:'Copier'}));
            await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Copié'));
            await expect(writeText).toHaveBeenCalledOnce();
            await expect(copied).toHaveBeenCalledWith('copy');
        } finally {
            if (clipboard) Object.defineProperty(navigator,'clipboard',clipboard);
            else Reflect.deleteProperty(navigator,'clipboard');
            if (previous) Object.defineProperty(document,'execCommand',previous);
            else Reflect.deleteProperty(document,'execCommand');
        }
    },
};
