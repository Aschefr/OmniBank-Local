import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, mocked, waitFor} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {ExportDialog} from './ExportDialog';

export default {
    title:'Synthèse/Export PDF/Fenêtre',
    component:ExportDialog,
    args:{
        sections:{controls:{current:null},initialOrder:[],definitions:{},collapsed:() => true,saveCollapsed:fn(),saveOrder:fn(),enable:fn(),date:'',setDate:fn(),t:key => key},
        org:false,years:['2026','2025'],year:'2025',start:'2025-01-01',end:'2025-12-31',
        t:key => (fr as Record<string,string>)[key] ?? key, preset:fn(),refreshPreview:fn(),initialPeriod:'year',changePeriod:fn(),changeYear:fn(),
        changeDates:fn(),addBreak:fn(),print:fn(),fitPreview:fn(),close:fn(),
    },
} satisfies Meta<typeof ExportDialog>;

export const Organization: StoryObj<typeof ExportDialog> = {
    args:{org:true},
    play:async ({canvas,userEvent,args}) => {
        await userEvent.click(canvas.getByRole('button',{name:fr.export_preset_btn_ag}));
        await expect(args.preset).toHaveBeenCalledWith('ag');
        const year = canvas.getByLabelText(fr.export_select_year);
        await expect(year).toHaveValue('2025');
        await userEvent.selectOptions(year,'2026');
        await expect(args.changeYear).toHaveBeenCalledWith('2026');
        await userEvent.click(canvas.getByRole('button',{name:/✂️/}));
        await expect(args.addBreak).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:/🖨️/}));
        await expect(args.print).toHaveBeenCalledOnce();
    },
};

export const PreviewSettings: StoryObj<typeof ExportDialog> = {
    play: async ({canvasElement,canvas,userEvent,args}) => {
        const calls = mocked(args.refreshPreview);
        const config = canvasElement.querySelector<HTMLButtonElement>('#togglePaneConfig')!;
        const preview = canvasElement.querySelector<HTMLButtonElement>('#togglePanePreview')!;
        // La feuille responsive masque les onglets sur ordinateur.
        preview.click();
        await waitFor(() => expect(preview).toHaveAttribute('aria-pressed','true'));
        await expect(canvasElement.querySelector('#exportPreviewPane')).toHaveClass('active-pane');
        await expect(args.refreshPreview).toHaveBeenCalled();
        config.click();
        await waitFor(() => expect(config).toHaveAttribute('aria-pressed','true'));
        const previous = calls.mock.calls.length;
        await userEvent.selectOptions(canvas.getByLabelText(fr.export_select_year),'2026');
        await expect(calls.mock.calls.length).toBeGreaterThan(previous);
    },
};

export const CustomPeriod: StoryObj<typeof ExportDialog> = {
    args:{initialPeriod:'custom'},
    play: async ({canvas,userEvent,args}) => {
        const year = canvas.getByRole('button',{name:fr.export_full_year});
        const custom = canvas.getByRole('button',{name:fr.export_custom_range});
        await expect(custom).toHaveAttribute('aria-pressed','true');
        year.focus();
        await userEvent.keyboard('{Enter}');
        await expect(canvas.getByLabelText(fr.export_select_year)).toBeVisible();
        await expect(args.changePeriod).toHaveBeenCalledWith('year');
        await userEvent.click(custom);
        await expect(canvas.getByLabelText(fr.export_date_start)).toBeVisible();
        await expect(canvas.getByLabelText(fr.export_select_year)).not.toBeVisible();
        await expect(args.changePeriod).toHaveBeenCalledWith('custom');
    },
};
