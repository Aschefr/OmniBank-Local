import {useRef,useState} from 'react';
import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor} from 'storybook/test';
import {ReportPaper,type ReportPaperHandle} from './ReportPaper';
import fr from '../../static/i18n/fr.json';

const documentHtml = '<div class="export-paper-sheet"><div class="export-page-content-wrapper">Balance 123,45 €</div></div>';
const t = (key:string) => (fr as Record<string,string>)[key] || key;

function Fixture() {
    const paper = useRef<ReportPaperHandle>(null);
    const [mounted,setMounted] = useState(true);
    return <><button onClick={() => paper.current?.preview(documentHtml)}>Preview</button>
        <button onClick={() => paper.current?.print(documentHtml)}>Print</button>
        <button onClick={() => setMounted(false)}>Close</button>
        {mounted && <ReportPaper visible t={t} handle={paper}/>}</>;
}

export default {title:'Synthèse/Export PDF/Impression',component:Fixture} satisfies Meta<typeof Fixture>;

export const NativePrintLifecycle:StoryObj<typeof Fixture> = {
    play:async ({canvas,canvasElement,userEvent}) => {
        const doc=canvasElement.ownerDocument;
        const win=doc.defaultView!;
        const original=win.print;
        const print=fn();
        win.print=print;
        try {
            await userEvent.click(canvas.getByRole('button',{name:'Preview'}));
            await expect(canvas.getByText('Balance 123,45 €')).toBeVisible();
            await expect(canvas.getByText(fr.export_page_single_badge)).toBeVisible();
            await userEvent.click(canvas.getByRole('button',{name:'Print'}));
            await waitFor(() => expect(print).toHaveBeenCalledOnce());
            await expect(doc.querySelector('#printContainer')).toHaveTextContent('Balance 123,45 €');
            win.dispatchEvent(new Event('afterprint'));
            await waitFor(() => expect(doc.querySelector('#printContainer')).toBeNull());
            await waitFor(() => expect(doc.body).not.toHaveClass('printing-offline'));
            await userEvent.click(canvas.getByRole('button',{name:'Print'}));
            await userEvent.click(canvas.getByRole('button',{name:'Close'}));
            await expect(doc.body).not.toHaveClass('printing-offline');
            await expect(doc.querySelector('#printContainer')).toBeNull();
            await new Promise(resolve => win.setTimeout(resolve,150));
            await expect(print).toHaveBeenCalledOnce();
        } finally {win.print=original;}
    },
};
