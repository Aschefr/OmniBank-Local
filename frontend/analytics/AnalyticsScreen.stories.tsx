import {plotScale, balancePath} from './balancePlot';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { AnalyticsScreen } from './AnalyticsScreen';
export default { title: 'Écrans/Synthèse', component: AnalyticsScreen, args: {
    mode: 'tables', period: 'y2026', reconciled: 'all', years: ['2026','2025'], selectedYears: ['2026'],
    accounts: [{ id: 1, name: 'Courant' }, { id: 2, name: 'Épargne' }], selectedAccounts: [1],
    customAllowed: true, custom: { enabled: false, start: null, end: null }, t: key => (fr as Record<string,string>)[key] ?? key,
    actions: { setDisplayMode: fn(), changeFilter: fn(), toggleAccount: fn(), toggleAllAccounts: fn(), showExportModal: fn(),
        onYearToggle: fn(), onCustomRangeToggle: fn(), onCustomRangeChange: fn() },
} } satisfies Meta<typeof AnalyticsScreen>;
export const Filters: StoryObj<typeof AnalyticsScreen> = {
    play: async ({ args, canvas, userEvent }) => {
        await expect(canvas.getByRole('button', { name: 'Épargne' })).toHaveAttribute('aria-pressed', 'false');
        await userEvent.click(canvas.getByRole('button', { name: 'Épargne' }));
        await expect(args.actions.toggleAccount).toHaveBeenCalledWith(2);
        await userEvent.click(canvas.getByRole('button', { name: fr.analytics_btn_years }));
        await userEvent.click(canvas.getByLabelText('2025'));
        await expect(args.actions.onYearToggle).toHaveBeenCalledWith('2025', true);
        await userEvent.selectOptions(canvas.getAllByRole('combobox')[0], 'm6');
        await expect(args.actions.changeFilter).toHaveBeenCalledWith('period', 'm6');
        await userEvent.click(canvas.getByRole('button', { name: fr.analytics_mode_charts }));
        await expect(args.actions.setDisplayMode).toHaveBeenCalledWith('charts');
    },
};

export const ChartView: StoryObj<typeof AnalyticsScreen> = {
    args: {mode: 'charts'},
    play: async ({args, canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: fr.analytics_mode_tables}));
        await expect(args.actions.setDisplayMode).toHaveBeenCalledWith('tables');
    },
};

export const OpenPdfExport: StoryObj<typeof AnalyticsScreen> = {
    play:async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByRole('button',{name:fr.btn_export_pdf}));
        await expect(args.actions.showExportModal).toHaveBeenCalledOnce();
    },
};

export const CustomDateRange: StoryObj<typeof AnalyticsScreen> = {
    args: { custom: { enabled: true, start: '2026-01-01', end: '2026-03-31' } },
    play: async ({ canvas, args, userEvent }) => {
        const toggle = canvas.getByRole('checkbox', { name: fr.analytics_custom_range_toggle });
        await expect(toggle).toBeChecked();
        await expect(canvas.getByDisplayValue('2026-01-01')).toBeVisible();
        await expect(canvas.getByDisplayValue('2026-03-31')).toBeVisible();
        await userEvent.click(toggle);
        await expect(args.actions.onCustomRangeToggle).toHaveBeenCalledWith(false);
    },
};

export const BalanceGaps: StoryObj<typeof AnalyticsScreen> = {
    render: () => {
        const points = [10, null, -5, 0].map((balance, i) => ({date:`2026-01-0${i+1}`,balance}));
        const path = balancePath(points,[0,1,2,3],plotScale(0,3,0,90),plotScale(-10,10,80,0));
        return <svg viewBox="0 0 90 80" role="img" aria-label="Solde" width="180">
            <path d={path} stroke="currentColor" fill="none" /></svg>;
    },
    play: async ({canvas}) => {
        const line = canvas.getByRole('img',{name:'Solde'}).querySelector('path');
        await expect(line).toHaveAttribute('d','M 0.0 0.0 M 60.0 60.0 L 90.0 40.0 ');
        await expect(plotScale(0,0,10,90)(0)).toBe(50);
    },
};
