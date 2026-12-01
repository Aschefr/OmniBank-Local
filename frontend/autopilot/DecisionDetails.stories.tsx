import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import fr from '../../static/i18n/fr.json';
import { DecisionDetails, amountChange, decisionHistory, type AuditDecision } from './DecisionDetails';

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
