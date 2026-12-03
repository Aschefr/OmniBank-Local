import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn,waitFor,within} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {useState} from 'react';
import {SegmentPopover,segmentPopover} from './SegmentPopover';
import {SegmentMenu,type SegmentProps} from './SegmentMenu';

const tx = {id: 8, recurrence_id: 4, amount: -12.75, date_operation: '2026-02-01', description: 'Music & books'};
export default {
    title: 'Écrans/Récurrences/Options de l’échéance', component: SegmentMenu,
    args: {tx, closed:false, confirm:fn(), skip:fn(), reconcile:fn(), restore:fn(), edit:fn(), toggleClosed:fn(),
        money: value => value.toFixed(2), t: key => (en as Record<string,string>)[key] ?? key},
} satisfies Meta<typeof SegmentMenu>;

export const Review: StoryObj<typeof SegmentMenu> = {
    args: {tx:{...tx, reconciliation_date:'2026-02-02', needs_review:true, confidence_score:72}},
    play: async ({canvas, args, userEvent}) => {
        await expect(canvas.getByText(/72%/)).toBeVisible();
        await expect(canvas.queryByRole('button',{name:/skip/i})).toBeNull();
        await userEvent.click(canvas.getByRole('button',{name:/confirm/i}));
        await expect(args.confirm).toHaveBeenCalledOnce();
    },
};

export const SkippedClosedSeries: StoryObj<typeof SegmentMenu> = {
    args: {tx:{...tx, is_skipped:'true', comment:'Auto-skipped'}, closed:true},
    play: async ({canvas, args, userEvent}) => {
        await expect(canvas.queryByRole('button',{name:/reconcile/i})).toBeNull();
        await userEvent.click(canvas.getByRole('button',{name:/restore/i}));
        await expect(args.skip).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:/reopen/i}));
        await expect(args.toggleClosed).toHaveBeenCalledOnce();
    },
};

function SegmentExample(props:SegmentProps) {
    const [mounted,setMounted]=useState(true);
    return <>
        {mounted && <button onClick={e=>segmentPopover.current?.open(e.currentTarget,props)}>Occurrence</button>}
        <button onClick={event=>{event.stopPropagation();setMounted(false);}}>Remove anchor</button>
        <SegmentPopover/>
    </>;
}

export const OpenAndDismiss:StoryObj<typeof SegmentMenu>={
    render:args=><SegmentExample {...args}/>,
    play:async({canvas,canvasElement,userEvent,args})=>{
        const body=within(canvasElement.ownerDocument.body);
        const trigger=canvas.getByRole('button',{name:'Occurrence'});
        trigger.focus();
        await userEvent.keyboard('{Enter}');
        let dialog=await body.findByRole('dialog');
        await expect(within(dialog).getAllByRole('button')[0]).toHaveFocus();
        await userEvent.keyboard('{Escape}');
        await expect(trigger).toHaveFocus();
        await expect(body.queryByRole('dialog')).toBeNull();
        await userEvent.click(trigger);
        await userEvent.click(canvasElement);
        await expect(body.queryByRole('dialog')).toBeNull();
        await userEvent.click(trigger);
        dialog=await body.findByRole('dialog');
        await userEvent.click(within(dialog).getByRole('button',{name:/edit/i}));
        await expect(args.edit).toHaveBeenCalledOnce();
        await expect(body.queryByRole('dialog')).toBeNull();
        await userEvent.click(trigger);
        // Detach the opener without an outside click, as happens when a list is filtered.
        canvas.getByRole('button',{name:'Remove anchor'}).focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(()=>expect(body.queryByRole('dialog')).toBeNull());
    },
};