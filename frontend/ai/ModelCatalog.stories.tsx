import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn} from 'storybook/test';
import {interpolate} from '../locale/I18nManager';
import {ModelCatalog} from './ModelCatalog';

export default {title:'AI/Model catalog', component:ModelCatalog} satisfies Meta<typeof ModelCatalog>;

const preset = {name:'local <model>', tier:'recommended', temperature:0.2, num_ctx:32768,
    typical_seconds:4, vram_gb:8, size_gb:6, percent:0};

export const CatalogActions: StoryObj<typeof ModelCatalog> = {
    args:{
        state:{opts:{current:preset.name, settings:() => ({temperature:1,num_ctx:8192}), showStudy:true},
            catalog:{downloadable:true, models:[{...preset, installed:true}, {...preset,name:'next'}]}},
        t:(_key, fallback, params) => interpolate(fallback,params), num:String, pick:fn(), pull:fn(),
    },
    play:async ({canvas,userEvent,args}) => {
        await userEvent.click(canvas.getByRole('button',{name:/Remettre ses réglages/}));
        await expect(args.pick).toHaveBeenCalledWith('local <model>');
        await userEvent.click(canvas.getByRole('button',{name:/Télécharger/}));
        await expect(args.pull).toHaveBeenCalledWith('next');
        await userEvent.click(canvas.getByText('Comment ces modèles ont été choisis'));
        await expect(canvas.getAllByRole('table')).toHaveLength(2);
    },
};
