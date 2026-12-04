import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect, fn, waitFor} from 'storybook/test';
import en from '../../static/i18n/en.json';
import {CurrencySettings} from './CurrencySettings';
import {exchangeRates, type ExchangeRate} from './exchangeRates';
import {settingsState, useSettingsState} from './settingsState';

const labels = (key: string) => (en as Record<string,string>)[key] ?? key;
function CurrencyFixture() {
    const {values,rates,ratesFailed,ready} = useSettingsState();
    return <CurrencySettings base={values.base_currency} rates={rates ?? []} failed={ratesFailed ?? false} ready={ready} t={labels} service={exchangeRates}/>;
}

let rows: ExchangeRate[] = [];
const posted = fn(async (url:string,data:Record<string,string | number>) => {
    if (url === '/api/config/exchange-rates') rows.push({id:2, from_currency:String(data.from_currency), to_currency:String(data.to_currency), rate:Number(data.rate)});
    return {updated: rows.length};
});
const removed = fn(async (url:string) => { rows = rows.filter(row => !url.endsWith('/'+row.id)); });

export default {
    title:'Configuration/Taux de change', component:CurrencyFixture,
    beforeEach() {
        const original = {API:window.API,showToast:window.showToast,i18n:window.i18n,app:window.app,base:window.appBaseCurrency};
        rows = [{id:1,from_currency:'EUR',to_currency:'USD',rate:1.0625}];
        settingsState.load({base_currency:'EUR'});
        settingsState.rates([...rows]);
        Object.assign(window,{API:{post:posted,get:async () => [...rows],del:removed},showToast:fn(),i18n:{t:labels,tp:labels},app:{refreshAll:fn()}});
        return () => {
            Object.assign(window,{API:original.API,showToast:original.showToast,i18n:original.i18n,app:original.app,appBaseCurrency:original.base});
            settingsState.load({});
        };
    },
} satisfies Meta<typeof CurrencyFixture>;
type Story = StoryObj<typeof CurrencyFixture>;

export const EditFilterAndRemove: Story = {
    play:async ({canvas,userEvent}) => {
        await userEvent.selectOptions(canvas.getByLabelText(en.config_base_currency_label),'CHF');
        await expect(posted).toHaveBeenCalledWith('/api/config/', {base_currency:'CHF'});
        await expect(canvas.getByLabelText(en.config_base_currency_label)).toHaveValue('CHF');
        await userEvent.click(canvas.getByText(en.config_rates_summary,{selector:'summary'}));
        const from = canvas.getByLabelText(en.config_rate_from_placeholder);
        await userEvent.type(from,'eur');
        await userEvent.type(canvas.getByLabelText(en.config_rate_to_placeholder),'chf');
        await userEvent.type(canvas.getByLabelText(en.config_rate_val_placeholder),'0.95273{Enter}');
        await expect(posted).toHaveBeenCalledWith('/api/config/exchange-rates',{from_currency:'EUR',to_currency:'CHF',rate:0.95273});
        await expect(from).toHaveValue('');
        const search = canvas.getByLabelText(en.config_rate_search_placeholder);
        await userEvent.type(search,'EUR/CHF');
        await expect(canvas.queryByText('1.0625')).toBeNull();
        await expect(canvas.getByText('0.95273')).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:en.btn_delete}));
        await expect(removed).toHaveBeenCalledWith('/api/config/exchange-rates/2');
        await expect(canvas.getByText(en.config_rates_no_match)).toBeVisible();
        await userEvent.clear(search);
        await expect(canvas.getByText('1.0625')).toBeVisible();
        await userEvent.click(canvas.getByRole('button',{name:en.config_btn_fetch_online}));
        await waitFor(() => expect(posted).toHaveBeenCalledWith('/api/config/exchange-rates/fetch-online',{}));
    },
};
