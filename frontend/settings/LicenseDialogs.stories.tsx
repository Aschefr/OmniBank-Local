import {useState} from 'react';
import type {Meta,StoryObj} from '@storybook/react-vite';
import {expect,fn,waitFor,within} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {LicenseDialogs} from './LicenseDialogs';
import {LicenseSummary} from './OrganizationPanels';
import {licenseManager} from './licenseManager';

const t = (key:string) => (en as Record<string,string>)[key] ?? key;
const license = {...licenseManager,activate:fn(async () => true),contract:fn(async () => '<h1>Article 1</h1>')};
function LicenseScreen() {
    const [active,setActive] = useState(false);
    return <><LicenseSummary t={t} status={{active}} activate={async () => {if (await license.open()) setActive(true);}}
        deactivate={() => setActive(false)}/><LicenseDialogs license={license}/></>;
}
export default {title:'Configuration/Licence organisation',component:LicenseScreen,
    beforeEach() {
        const original = window.i18n, toast = window.showToast;
        window.i18n = {...original,t} as typeof original;
        window.showToast = fn();
        return () => {license.close(); window.i18n = original; window.showToast = toast;};
    },
} satisfies Meta<typeof LicenseScreen>;
export const ContractAndActivation: StoryObj<typeof LicenseScreen> = {
    play:async ({canvas,userEvent}) => {
        await userEvent.click(canvas.getByRole('button',{name:en.license_btn_enter_key}));
        const dialog = within(await canvas.findByRole('dialog',{name:en.license_title}));
        const email=dialog.getByLabelText(en.license_email);
        await expect(email).toHaveFocus();
        await userEvent.click(dialog.getByRole('button',{name:en.license_btn_activate}));
        await expect(dialog.getByRole('alert')).toHaveTextContent(en.license_invalid);
        await userEvent.type(email,'member@example.invalid');
        await userEvent.type(dialog.getByLabelText(en.license_key),'LOCAL-KEY');
        await userEvent.click(dialog.getByRole('button',{name:en.license_btn_activate}));
        await expect(dialog.getByRole('alert')).toHaveTextContent(en.license_contract_required);
        await userEvent.click(dialog.getByRole('button',{name:en.license_btn_contract}));
        const contract = within(await canvas.findByRole('dialog',{name:en.license_contract_title}));
        await expect(await contract.findByRole('heading',{name:'Article 1'})).toBeVisible();
        await userEvent.click(contract.getByRole('button',{name:en.btn_close}));
        await expect(email).toHaveValue('member@example.invalid');
        await userEvent.click(dialog.getByRole('checkbox'));
        await userEvent.click(dialog.getByRole('button',{name:en.license_btn_activate}));
        await expect(license.activate).toHaveBeenCalledWith('member@example.invalid','LOCAL-KEY');
        await waitFor(() => expect(canvas.queryByRole('dialog')).toBeNull());
        await expect(canvas.getByText(en.license_active)).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:en.license_btn_deactivate}));
        await expect(canvas.getByText(en.license_inactive)).toBeVisible();
    },
};
