import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor, within} from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import {permissiveMatch} from '../common/format';
import {SmartLabelsPanel} from './SmartLabelsPanel';
import {smartLabels} from './smartLabels';

const actions: typeof smartLabels = {
    ...smartLabels,
    mappingState:'ready',
    mappings:[{id:17,raw_pattern:'CB <TRAM>',clean_description:'Pass tram',category:'Transports'}],
    categories:[{id:7,name:'Transports',type:'expense_var',is_closed:false},{id:8,name:'École',type:'expense_fixed',is_closed:false}],
    addMapping:fn(async () => true),
    saveEditModal:fn(async () => true as const),
    toggleManual:fn(async () => {}), toggleMultiMapping:fn(async () => {}),
    toggleMappingStatus:fn(async () => {}), deleteMapping:fn(async () => {}),
};
export default {
    title:'Configuration/Règles bancaires',component:SmartLabelsPanel,args:{actions},
    beforeEach() {
        const original = window.i18n;
        const matches = window.permissiveMatch;
        window.i18n = {...original,t:key => (fr as Record<string,string>)[key] ?? key} as typeof original;
        window.permissiveMatch = permissiveMatch;
        return () => { window.i18n = original; window.permissiveMatch = matches; };
    },
} satisfies Meta<typeof SmartLabelsPanel>;

export const SearchAndEdit: StoryObj<typeof SmartLabelsPanel> = {
    play:async ({canvas,userEvent}) => {
        const search = canvas.getByPlaceholderText(fr.smart_label_search_placeholder);
        await userEvent.type(search,'absent');
        await expect(canvas.queryByText('CB <TRAM>')).toBeNull();
        await userEvent.clear(search);
        await userEvent.type(search,'tram');
        await userEvent.dblClick(canvas.getByText('Pass tram'));
        const dialog = within(await canvas.findByRole('dialog'));
        await expect(dialog.getByLabelText(fr.smart_label_edit_clean)).toHaveFocus();
        const query = dialog.getByPlaceholderText(fr.smart_label_edit_cat_search_ph);
        await userEvent.type(query,'ecole{Escape}');
        await expect(query).toHaveValue('');
        await expect(query).toHaveFocus();
        await userEvent.type(query,'ecole{ArrowDown}');
        const list = dialog.getByRole('listbox');
        await expect(list).toHaveFocus();
        await expect(list).toHaveValue('École');
        await userEvent.dblClick(list);
        await expect(actions.saveEditModal).toHaveBeenCalledWith(actions.mappings[0],{
            clean_description:'Pass tram',category:'École',is_multi_category:false,is_manual:false,
        });
        await waitFor(() => expect(canvas.queryByRole('dialog')).toBeNull());
        await userEvent.click(canvas.getByTitle(fr.smart_label_btn_edit_tip));
        const reopened = within(await canvas.findByRole('dialog'));
        await userEvent.click(reopened.getByRole('button',{name:fr.smart_label_edit_cat_clear_btn}));
        await userEvent.click(reopened.getByLabelText(fr.smart_label_edit_manual));
        await userEvent.type(reopened.getByPlaceholderText(fr.smart_label_edit_cat_search_ph),'{Enter}');
        await expect(actions.saveEditModal).toHaveBeenLastCalledWith(actions.mappings[0],{
            clean_description:'Pass tram',category:null,is_multi_category:false,is_manual:true,
        });
        await waitFor(() => expect(canvas.queryByRole('dialog')).toBeNull());
        await expect(canvas.getByTitle(fr.smart_label_btn_edit_tip)).toHaveFocus();
    },
};
export const CreateAndActOnRules: StoryObj<typeof SmartLabelsPanel> = {
    play:async ({canvas,userEvent}) => {
        const raw = canvas.getByPlaceholderText(fr.smart_label_raw_placeholder);
        const clean = canvas.getByPlaceholderText(fr.smart_label_clean_placeholder);
        const category = canvas.getByRole('combobox',{name:fr.smart_label_edit_cat});
        await userEvent.type(raw,'CB ÉCOLE');
        await userEvent.type(clean,'École');
        await userEvent.selectOptions(category,'École');
        await userEvent.type(raw,'{Enter}');
        await expect(actions.addMapping).toHaveBeenCalledWith('map','CB ÉCOLE','École','École');
        await waitFor(() => expect(raw).toHaveValue(''));
        await userEvent.selectOptions(canvas.getByRole('combobox',{name:fr.smart_label_section_title}),'ignore');
        await expect(clean).toBeDisabled();
        await expect(category).toBeDisabled();
        for (const [title,action] of [
            [fr.smart_label_btn_promote_tip,actions.toggleManual],
            [fr.smart_label_btn_multi_tip,actions.toggleMultiMapping],
            [fr.smart_label_toggle_to_ignore,actions.toggleMappingStatus],
            [fr.btn_delete,actions.deleteMapping],
        ] as const) {
            await userEvent.click(within(canvas.getByRole('row',{name:/CB <TRAM>/}).querySelector<HTMLElement>('.col-actions')!).getByTitle(title));
            await expect(action).toHaveBeenCalledWith(17);
        }
    },
};
