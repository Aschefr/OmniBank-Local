import type {Meta, StoryObj} from '@storybook/react-vite';
import {expect} from 'storybook/test';
import {BalanceHeader} from './BalanceHeader';

export default {title:'Banque/Ajustement du solde',component:BalanceHeader,args:{
    accountName:'Compte <test>', diffLabel:'Écart', bankLabel:'Solde banque', localLabel:'Solde rapproché actuel',
    bankBalance:100.25, localBalance:100, diffFormatted:'+0.25 €',
}} satisfies Meta<typeof BalanceHeader>;

export const Credit: StoryObj<typeof BalanceHeader> = {
    play:async ({canvas}) => {
        await expect(canvas.getByText('💳 Compte <test>')).toBeVisible();
        await expect(canvas.getByText('100.25 €')).toBeVisible();
        await expect(canvas.getByText(/Écart/)).toHaveTextContent('+0.25 €');
    },
};
export const DebitToZero: StoryObj<typeof BalanceHeader> = {
    args:{bankBalance:0, localBalance:0.25, diffFormatted:'-0.25 €'},
    play:async ({canvas}) => {
        await expect(canvas.getByText('0.00 €')).toBeVisible();
        await expect(canvas.getByText(/Écart/)).toHaveTextContent('-0.25 €');
    },
};
