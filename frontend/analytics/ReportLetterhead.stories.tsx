import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {ReportLetterhead} from './ReportLetterhead';

export default {
    title:'Synthèse/Export PDF/En-tête',
    component:ReportLetterhead,
    args:{title:'AG',changeTitle:fn(),logo:null,left:true,right:false,t:key => (fr as Record<string,string>)[key] ?? key,
        save:fn(),remove:fn(),upload:(_input,done) => done('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>')},
} satisfies Meta<typeof ReportLetterhead>;

export const ChangeLogo: StoryObj<typeof ReportLetterhead> = {
    play:async ({args,canvas,canvasElement,userEvent}) => {
        await userEvent.click(canvas.getByLabelText(fr.export_logo_position_right));
        await expect(args.save).toHaveBeenCalledWith('print_logo_right',true);
        const input = canvasElement.querySelector<HTMLInputElement>('input[type=file]')!;
        await userEvent.upload(input,new File(['logo'],'logo.png',{type:'image/png'}));
        await userEvent.click(canvas.getByRole('button',{name:fr.export_header_logo_remove}));
        await expect(args.remove).toHaveBeenCalledOnce();
        await expect(canvas.queryByRole('button',{name:fr.export_header_logo_remove})).toBeNull();
    },
};

const cancelRead=fn();
export const ReplacePendingUpload: StoryObj<typeof ReportLetterhead> = {
    args:{logo:'data:image/png;base64,',upload:() => cancelRead},
    play:async ({canvasElement,canvas,userEvent}) => {
        const input=canvasElement.querySelector<HTMLInputElement>('input[type=file]')!;
        await userEvent.upload(input,new File(['1'],'one.png',{type:'image/png'}));
        await userEvent.upload(input,new File(['2'],'two.png',{type:'image/png'}));
        await expect(cancelRead).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:fr.export_header_logo_remove}));
        await expect(cancelRead).toHaveBeenCalledTimes(2);
    },
};
