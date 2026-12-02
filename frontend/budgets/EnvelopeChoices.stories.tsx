import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import {AccountChoices,CategoryChoices,SelectedCategories} from './EnvelopeChoices';

export default {title:'Budgets/Choix de l’enveloppe',component:CategoryChoices,
    args:{groups:[{title:'Dépenses',options:[{name:'Tram <A>',average:'35,75 €/mois',checked:false}]},
        {title:'Ailleurs',taken:true,options:[{name:'Sport',owners:'Club',checked:false},{name:'Expo',owners:'Musée',checked:true}]}],
        more:'Autres catégories',empty:'Aucun résultat',takenHint:'Déjà suivie',change:fn(),showMore:fn()},
} satisfies Meta<typeof CategoryChoices>;

export const Conflicts:StoryObj<typeof CategoryChoices>={
    play:async({canvas,args,userEvent})=>{
        await expect(canvas.getByRole('checkbox',{name:/Sport/})).toBeDisabled();
        await userEvent.click(canvas.getByRole('checkbox',{name:/Expo/}));
        await expect(args.change).toHaveBeenCalledWith('Expo',false);
        await userEvent.click(canvas.getByRole('checkbox',{name:/Tram <A>/}));
        await expect(args.change).toHaveBeenCalledWith('Tram <A>',true);
        await userEvent.click(canvas.getByRole('button',{name:args.more}));
        await expect(args.showMore).toHaveBeenCalledOnce();
    },
};
const changed=fn(),average=fn(),remove=fn();
export const AccountsAndCeiling:StoryObj<typeof CategoryChoices>={
    render:()=><><AccountChoices accounts={[{id:1,name:'Courant',color:'#3366ff'},{id:2,name:'Épargne'},{id:3,name:'Clos',is_closed:true}]}
        selected={[1]} change={changed}/><SelectedCategories chips={[{name:'Tram <A>',removeLabel:'Retirer Tram'}]} hint="" average="25,50 €" averageHint="Moyenne"
        useLabel="Utiliser le plafond" useAverage={average} remove={remove}/></>,
    play:async({canvas,userEvent})=>{
        await expect(canvas.queryByRole('checkbox',{name:'Clos'})).toBeNull();
        await userEvent.click(canvas.getByRole('checkbox',{name:'Épargne'}));
        await expect(changed).toHaveBeenCalledWith([1,2]);
        await userEvent.click(canvas.getByRole('button',{name:'Utiliser le plafond'}));
        await expect(average).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:'Retirer Tram'}));
        await expect(remove).toHaveBeenCalledWith('Tram <A>');
    },
};
