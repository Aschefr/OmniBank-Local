import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, mocked, waitFor } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { OperationAttachments } from './OperationAttachments';

const meta = { title:'Opérations/Pièces jointes', component:OperationAttachments, decorators:[Story => <div id="opAttachmentsMount"><Story/></div>], args:{
    t:key => (fr as Record<string,string>)[key] ?? key, initial:'dossier/reçu.pdf,C:\\Archives\\facture.txt', url:path => '#'+encodeURIComponent(path),
    open:fn(), change:fn(), upload:fn(async () => 'dossier/nouveau.txt'), report:fn(),
} } satisfies Meta<typeof OperationAttachments>;
export default meta;
export const Files: StoryObj<typeof OperationAttachments> = {
    play: async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByRole('link', {name:'facture.txt'}));
        await expect(args.open).toHaveBeenCalledWith('C:\\Archives\\facture.txt');
        await userEvent.click(canvas.getByRole('button', {name:fr.btn_delete+' reçu.pdf'}));
        await expect(args.change).toHaveBeenCalledWith('C:\\Archives\\facture.txt');
        await userEvent.upload(canvas.getByLabelText(fr.label_attachments), new File(['exemple'], 'nouveau.txt'));
        await expect(await canvas.findByRole('link', {name:'nouveau.txt'})).toBeVisible();
        await expect(args.change).toHaveBeenCalledWith('C:\\Archives\\facture.txt,dossier/nouveau.txt');
    },
};
export const UploadError: StoryObj<typeof OperationAttachments> = {
    args:{upload:fn(async () => null)},
    play: async ({canvas,args,userEvent}) => {
        await userEvent.upload(canvas.getByLabelText(fr.label_attachments), new File(['exemple'], 'nouveau.txt'));
        await waitFor(() => expect(args.report).toHaveBeenCalledWith('msg_upload_failed'));
        await expect(canvas.getAllByRole('link')).toHaveLength(2);
    },
};

export const SwitchOperationsDuringUpload: StoryObj<typeof OperationAttachments> = {
    render: args => {
        const [operation, setOperation] = useState(1);
        return <><button onClick={() => setOperation(2)}>Ouvrir la deuxième opération</button>
            <OperationAttachments key={operation} {...args} initial={operation === 1 ? 'premier.pdf' : 'deuxième.pdf'}/></>;
    },
    play: async ({canvas,args,userEvent}) => {
        let finish!: (path: string) => void;
        let request!: AbortSignal;
        const delayed = new Promise<string>(resolve => { finish = resolve; });
        mocked(args.upload).mockImplementationOnce(async (_file, signal) => { request = signal; return delayed; });
        await userEvent.upload(canvas.getByLabelText(fr.label_attachments), new File(['test'], 'ancien.txt'));
        await waitFor(() => expect(request).toBeDefined());
        await userEvent.click(canvas.getByText('Ouvrir la deuxième opération'));
        await expect(request.aborted).toBe(true);
        finish('ancien.txt');
        await new Promise(resolve => requestAnimationFrame(resolve));
        await expect(canvas.getByRole('link', {name:'deuxième.pdf'})).toBeVisible();
        await expect(canvas.queryByRole('link', {name:'ancien.txt'})).toBeNull();
    },
};
