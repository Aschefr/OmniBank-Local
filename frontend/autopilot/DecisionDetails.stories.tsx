import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { DecisionDetails, amountChange, decisionHistory, type AuditDecision } from './DecisionDetails';
import { decisionRow } from './decisionRowModel';

const t = (key: string) => (fr as Record<string, string>)[key] ?? key;
const decision: AuditDecision = {
    decision_type: 'budget_suggestion',
    action: 'AUTO_COMMIT',
    amount: 45,
    label: 'Courses',
    details: {
        suggested_amount: 50.5,
        current_amount: 40,
        delta_pct: 26.25,
        needs_review: true,
        bank_tx: { smart_gateway_detail: { ref_description: 'Marchand <local>', day_gap: 5, same_amount: false } },
    },
    is_undone: true,
    history: [
        { kind: 'undone', at: '2026-01-08T12:00:00Z' },
        { kind: 'line_in_review', tx_id: 73 },
    ],
};
export default {
    title: 'Auto-Pilote/Détail de décision',
    component: DecisionDetails,
    args: {
        d: decision,
        lang: 'fr',
        changes: amountChange(decision, (n) => n.toFixed(2)),
        events: decisionHistory(decision, t, 'fr').events,
        score: 80,
        t,
    },
} satisfies Meta<typeof DecisionDetails>;

export const Budget: StoryObj<typeof DecisionDetails> = {
    play: async ({ canvas }) => {
        await expect(canvas.getByText('40.00')).toHaveProperty('tagName', 'S');
        await expect(canvas.getByText(/50.50 \(\+26.25 %\)/)).toBeVisible();
        await expect(canvas.getByText(/Marchand <local>/)).toBeVisible();
        await expect(canvas.getByText(fr.autopilot_detail_gateway_check)).toBeVisible();
        await expect(canvas.getByText(fr.autopilot_followup_in_review)).toBeVisible();
    },
};

const changedAmount: AuditDecision = {
    decision_type: 'reconciliation',
    action: 'AUTO_RECONCILED_DEVIANT_PENDING_REVIEW',
    amount: -21,
    label: 'Forfait mobile',
    details: {
        forecast_description: 'Forfait mobile',
        needs_review: true,
        match_rule: 'changed_amount',
        score_detail: { text: 25, date: 28, amount: 30 },
    },
};

export const LiaisonMontantChange: StoryObj<typeof DecisionDetails> = {
    args: { d: changedAmount, changes: undefined, events: [], score: 83 },
    play: async ({ canvas }) => {
        await expect(canvas.getByText(fr.autopilot_detail_why)).toBeVisible();
        await expect(
            canvas.getByText('Même créancier, montant changé · libellé 25/25, date 28/35, montant 30/40'),
        ).toBeVisible();
    },
};

export const LiaisonMontantExact: StoryObj<typeof DecisionDetails> = {
    args: {
        d: {
            ...changedAmount,
            action: 'AUTO_COMMIT',
            details: { match_rule: 'exact_amount', score_detail: { amount: 40, date: 35, text: 0, unique: 15 } },
        },
        changes: undefined,
        events: [],
        score: 90,
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Montant exact · libellé 0/25, date 35/35, montant 40/40, seul candidat +15')).toBeVisible();
    },
};

// Une liaison « montant changé » sous le seuil reste à vérifier dans le journal tant qu'elle n'est pas validée
export const StatutMontantChangeAVerifier: StoryObj<typeof DecisionDetails> = {
    args: { d: changedAmount, changes: undefined, events: [], score: 60 },
    play: async () => {
        const row = (action: string) =>
            decisionRow({ ...changedAmount, id: 1, action, confidence_score: 60 }, 'fr', t, (n) => n.toFixed(2));
        await expect(row('AUTO_RECONCILED_DEVIANT_PENDING_REVIEW').badge).toBe('badge-amber');
        await expect(row('AUTO_RECONCILED_DEVIANT').badge).toBe('badge-emerald');
    },
};
