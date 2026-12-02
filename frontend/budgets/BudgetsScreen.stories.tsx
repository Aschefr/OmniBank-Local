import {categoryConflicts} from './conflicts';
import {budgetSuggestions} from './suggestions';
import {suggestionImpact} from './autopilot';
import {envelopeBarFill} from './envelopeTotals';
import { calendarMonth, budgetStatusUrl } from './periods';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { BudgetsScreen } from './BudgetsScreen';

export default { title: 'Écrans/Budgets', component: BudgetsScreen, args: {
    org: false, t: key => (fr as Record<string,string>)[key] ?? key, back: fn(),
    actions: { selectedCategories: [], showAddForm: fn(), openBudgetAutomationsModal: fn(), openSuggestions: fn(),
        openDisplayPrefs: fn(), openBulkDelete: fn(), closeUnifiedModal: fn(), showEditSection: fn(), toggleType: fn(),
        onPeriodChange: fn(), renderCatCheckboxes: fn(), toggleCloseFromModal: fn(), hideEditSection: fn(), saveForm: fn() },
} } satisfies Meta<typeof BudgetsScreen>;
export const Tools: StoryObj<typeof BudgetsScreen> = {
    play: async ({ canvas, args, userEvent }) => {
        const tools = canvas.getByRole('button', { name: fr.bv_tools });
        await userEvent.click(tools);
        await expect(tools).toHaveAttribute('aria-expanded','true');
        await userEvent.keyboard('{Escape}');
        await expect(canvas.queryByRole('menu')).toBeNull();
        await userEvent.click(tools);
        await userEvent.click(canvas.getByRole('menuitem', { name: fr.bv_prefs_menu }));
        await expect(args.actions.openDisplayPrefs).toHaveBeenCalledOnce();
        await expect(tools).toHaveAttribute('aria-expanded','false');
    },
};

export const LeapYearBudget: StoryObj<typeof BudgetsScreen> = {
    play: async () => {
        const dates = calendarMonth(new Date(2028, 1, 10));
        await expect(dates).toEqual({firstDay:'2028-02-01', endDay:'2028-02-29'});
        const custom = {enabled:true, start:dates.firstDay, end:dates.endDay};
        await expect(budgetStatusUrl('monthly', custom, -1, 2027)).toBe('/api/budgets/status?period_filter=monthly&date_start=2028-02-01&date_end=2028-02-29');
        await expect(budgetStatusUrl('yearly', custom, -1, 2027)).toBe('/api/budgets/status?period_filter=yearly&year=2027');
    },
};

export const PlannedSpendingBar: StoryObj = {
    render: () => <div className="bv-tone-near"><div className="bv-env-bar" role="img" aria-label="90 %"
        dangerouslySetInnerHTML={{__html: envelopeBarFill(90, 25)}} /></div>,
    play: async ({canvas}) => {
        const bar = canvas.getByRole('img', {name:'90 %'});
        await expect(bar.querySelector<HTMLElement>('.bv-env-fill')?.style.width).toBe('90%');
        const preview = bar.querySelector<HTMLElement>('.bv-env-planned');
        await expect(preview?.style.left).toBe('90%');
        await expect(preview?.style.width).toBe('10%');
    },
};

export const RecommendationImpact: StoryObj = {
    render: () => {
        const impact = suggestionImpact([
            {type:'creation', suggested_amount:24.75},
            {type:'recalibration', current_amount:90, suggested_amount:65.50},
        ]);
        return <dl><dt>Création</dt><dd>{impact.creationsTotal.toFixed(2)} €</dd>
            <dt>Ajustement</dt><dd>{impact.recalibDelta.toFixed(2)} €</dd>
            <dt>Impact net</dt><dd>{impact.netTotalImpact.toFixed(2)} €</dd></dl>;
    },
    play: async ({canvas}) => {
        await expect(canvas.getByText('24.75 €')).toBeVisible();
        await expect(canvas.getByText('-24.50 €')).toBeVisible();
        await expect(canvas.getByText('0.25 €')).toBeVisible();
    },
};

export const AnnualProposal: StoryObj = {
    render: () => {
        const p = budgetSuggestions._sgNormalize({categories:['Voyage'],suggested_period:'yearly',suggested_amount:147.75});
        return <p>{p.name} · {p.amount} € / an · {budgetSuggestions._sgMonthly(p).toFixed(2)} € / mois</p>;
    },
    play: async ({canvas}) => {
        await expect(canvas.getByText('Voyage · 147.75 € / an · 12.31 € / mois')).toBeVisible();
    },
};

export const CategoryOverlap: StoryObj = {
    render: () => {
        const conflicts = categoryConflicts([
            {id:1,name:'Trajets',categories:['Train'],account_ids:[1],period:'custom',start_date:'2026-01-01',end_date:'2026-01-31'},
            {id:2,name:'Autre compte',categories:['Train'],account_ids:[2]},
            {id:3,name:'Ancienne',categories:['Bus'],is_closed:true},
        ], {period:'custom',start:'2026-01-31',end:'2026-02-28',accounts:[1]});
        return <ul>{Object.entries(conflicts).map(([category,owners]) =>
            <li key={category}>{category} · {owners.join(', ')}</li>)}</ul>;
    },
    play: async ({canvas}) => {
        await expect(canvas.getAllByRole('listitem')).toHaveLength(1);
        await expect(canvas.getByText('Train · Trajets')).toBeVisible();
    },
};
