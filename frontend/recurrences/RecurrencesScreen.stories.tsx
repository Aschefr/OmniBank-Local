import {RecurrenceEffects} from './recurrenceEffects';
import {showReopenSeries} from './ReopenSeries';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { RecurrencesScreen } from './RecurrencesScreen';

import { recurrenceSummary, seriesSearchFields } from './recurrenceSummary';
import { permissiveMatch } from '../common/format';

const summary = recurrenceSummary([{ id: 1, amount: -300.15 }, { id: 2, amount: -300.15 }],
    [1, 2, 3, 4].map(month => ({ recurrence_id: month % 2 + 1, amount: -300.15, date_operation: '2026-0' + month + '-01',
        reconciliation_date: month <= 2 ? '2026-03-01' : null, is_skipped: month === 3 })), 2026);
const money = (value: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(value);

export default { title: 'Écrans/Récurrences', component: RecurrencesScreen, args: {
    t: key => (fr as Record<string, string>)[key] ?? key, back: true, year: 2026,
    duration: 'all', period: 'all', mode: 'table', frequencies: ['monthly', 'yearly'],
    stats: { ...summary, annual: money(summary.annual), monthly: money(summary.monthly) },
    actions: { goBack: fn(), openAutomationsModal: fn(), changeYear: fn(), applyFilter: fn(), resetAllFilters: fn(), clearFocus: fn(),
        setDurationFilter: fn(), setPeriodFilter: fn(), setViewMode: fn() },
} } satisfies Meta<typeof RecurrencesScreen>;
export const AnnualSummary: StoryObj<typeof RecurrencesScreen> = {
    play: async ({ canvas, args, userEvent }) => {
        await expect(canvas.getByText('-100,05 €')).toBeVisible();
        await expect(canvas.getByText('(3/4)')).toBeVisible();
        await userEvent.click(canvas.getByRole('button', { name: fr.rec_monthly }));
        await expect(args.actions.setPeriodFilter).toHaveBeenCalledWith('monthly');
        await userEvent.click(canvas.getByRole('button', { name: fr.rec_filter_limited }));
        await expect(args.actions.setDurationFilter).toHaveBeenCalledWith('limited');
        await userEvent.click(canvas.getByRole('button', { name: fr.rec_view_timeline }));
        await expect(args.actions.setViewMode).toHaveBeenCalledWith('timeline');
        await userEvent.click(canvas.getByRole('button', { name: '>' }));
        await expect(args.actions.changeYear).toHaveBeenCalledWith(1);
    },
};

// Venue du Cockpit (échéances en retard) : la liste réduite aux récurrences concernées se rouvre en entier
export const CockpitFocus: StoryObj<typeof RecurrencesScreen> = {
    args: { focus: 2 },
    play: async ({canvas,args,userEvent}) => {
        await expect(canvas.getByRole('status')).toHaveTextContent(fr.rec_focus_label.replace('{count}', '2'));
        await userEvent.click(canvas.getByRole('button',{name:fr.rec_focus_show_all}));
        await expect(args.actions.clearFocus).toHaveBeenCalledOnce();
    },
};

export const RouteControls: StoryObj<typeof RecurrencesScreen> = {
    play: async ({canvas,args,userEvent}) => {
        await userEvent.click(canvas.getByTitle(fr.btn_back));
        await expect(args.actions.goBack).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByTitle(fr.rec_automations_title));
        await expect(args.actions.openAutomationsModal).toHaveBeenCalledOnce();
        const search=canvas.getByPlaceholderText(fr.ph_search_recurrence);
        await userEvent.type(search,'train');
        await expect(args.actions.applyFilter).toHaveBeenLastCalledWith('train');
        await userEvent.clear(search);
        await expect(args.actions.applyFilter).toHaveBeenLastCalledWith('');
        await userEvent.click(canvas.getByRole('button',{name:fr.rec_filter_all}));
        await expect(args.actions.resetAllFilters).toHaveBeenCalledOnce();
        await userEvent.click(canvas.getByRole('button',{name:'<'}));
        await expect(args.actions.changeYear).toHaveBeenCalledWith(-1);
    },
};

export const CleanupOnLeave: StoryObj<typeof RecurrencesScreen> = {
    play: async ({args}) => {
        const effects=new RecurrenceEffects();
        const stale=fn();
        const save=fn(async()=>true);
        effects.frame(stale);
        effects.delay(stale,1);
        const pending=showReopenSeries({t:args.t,save},effects.signal);
        await expect(document.querySelector('#reopenRecurrenceModal,[role="dialog"]')).toBeInTheDocument();
        effects.dispose();
        await pending;
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
        await expect(document.querySelector('[role="dialog"]')).toBeNull();
        await expect(stale).not.toHaveBeenCalled();
        await expect(save).not.toHaveBeenCalled();
    },
};

// La croix efface le filtre ; un montant payé un mois de l'année (« 14 » pour 14,99 €) retrouve sa série,
// même si son dernier montant est différent (série « Abonnement Mobile », données inventées)
export const SearchClearAndYearAmounts: StoryObj<typeof RecurrencesScreen> = {
    play: async ({ canvas, args, userEvent }) => {
        const search = canvas.getByPlaceholderText(fr.ph_search_recurrence);
        await expect(canvas.queryByRole('button', { name: fr.btn_clear })).toBeNull();
        await userEvent.type(search, '14');
        await userEvent.click(canvas.getByRole('button', { name: fr.btn_clear }));
        await expect(args.actions.applyFilter).toHaveBeenLastCalledWith('');
        await expect(search).toHaveValue('');
        const { rows } = recurrenceSummary([{ id: 7, amount: 20.99, description: 'Abonnement Mobile', category: 'Telecoms', frequency: 'Monthly' }],
            [['2026-08-20', 14.99], ['2026-09-20', 39.99], ['2026-11-20', 20.99]].map(([date, amount]) =>
                ({ recurrence_id: 7, amount: amount as number, date_operation: date as string, reconciliation_date: date as string })), 2026);
        const fields = seriesSearchFields(rows[0]);
        await expect(permissiveMatch(fields, '14')).toBe(true);
        await expect(permissiveMatch(fields, '39,99')).toBe(true);
        await expect(permissiveMatch(fields, '55')).toBe(false);
    },
};
