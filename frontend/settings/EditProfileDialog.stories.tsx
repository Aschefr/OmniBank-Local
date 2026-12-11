import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {ProfileEditor} from './EditProfileDialog';

const dict=fr as Record<string,string>;
const t=(key:string)=>dict[key] ?? key;

export default {
    title:'Configuration/Paramètres du profil',
    component:ProfileEditor,
    beforeEach:()=>{
        const previous=window.i18n;
        window.i18n=Object.assign(Object.create(previous ?? null),{t,currentLang:'fr'}) as typeof window.i18n;
        return ()=>{window.i18n=previous;};
    },
    decorators:[Story=><div className="theme-sx"><Story/></div>],
    args:{
        profile:{id:'famille',name:'Famille',icon:'🏠',color:'#7cc49e',currency:'EUR',date_format:'DD/MM/YYYY',pay_cycle_day:28,has_pin:false},
        settings:{closeMasterProfileModal:fn(),submitMasterProfileModal:fn(async()=>{}),_showManagePinModal:fn(),downloadCurrentProfileBackup:fn()},
    },
} satisfies Meta<typeof ProfileEditor>;

// Fenêtre commune : titre, ✕ « Fermer », « Enregistrer » (et plus « Sûr ? ») ; l'aperçu suit l'icône choisie.
export const SaveFromCommonWindow:StoryObj<typeof ProfileEditor>={
    play:async ({canvas,userEvent,args})=>{
        await expect(canvas.getByRole('heading',{name:fr.profiles_edit_modal_title})).toBeVisible();
        const name=canvas.getByLabelText(fr.profiles_name_label);
        await userEvent.clear(name);
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_save}));
        await expect(canvas.getByRole('alert')).toHaveTextContent(fr.msg_name_required);
        await userEvent.type(name,'Maison');
        await userEvent.click(canvas.getByRole('button',{name:'🏢'}));
        await expect(canvas.getByText('🏢',{selector:'.mpf-avatar'})).toBeInTheDocument();
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_save}));
        await expect(args.settings.submitMasterProfileModal).toHaveBeenCalledWith('famille',
            {name:'Maison',icon:'🏢',color:'#7cc49e',currency:'EUR',date_format:'DD/MM/YYYY',pay_cycle_day:28});
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_close}));
        await expect(args.settings.closeMasterProfileModal).toHaveBeenCalled();
    },
};

// Profil protégé : modifier ou supprimer le PIN, et export de la sauvegarde.
export const ProtectedProfile:StoryObj<typeof ProfileEditor>={
    args:{profile:{id:'asso',name:'Association',icon:'🏢',color:'#60a5fa',currency:'CHF',date_format:'YYYY-MM-DD',pay_cycle_day:5,has_pin:true}},
    play:async ({canvas,userEvent,args})=>{
        await expect(canvas.getByText(fr.profiles_pin_status_protected)).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:fr.profiles_btn_remove_pin}));
        await expect(args.settings._showManagePinModal).toHaveBeenCalledWith('asso',true);
        await userEvent.click(canvas.getByRole('button',{name:fr.profiles_backup_quick_export}));
        await expect(args.settings.downloadCurrentProfileBackup).toHaveBeenCalled();
    },
};
