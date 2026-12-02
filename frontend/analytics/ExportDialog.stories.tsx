import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {ExportDialog} from './ExportDialog';

export default {
    title:'Synthèse/Export PDF/Fenêtre',
    component:ExportDialog,
    args:{
        sections:{controls:{current:null},initialOrder:[],definitions:{},collapsed:() => true,saveCollapsed:fn(),saveOrder:fn(),enable:fn(),date:'',setDate:fn(),t:key => key},
        org:false,years:['2026','2025'],year:'2025',start:'2025-01-01',end:'2025-12-31',
        t:key => (fr as Record<string,string>)[key] ?? key, preset:fn(),pane:fn(),tab:fn(),changeYear:fn(),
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
