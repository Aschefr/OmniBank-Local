// Use separate disposable databases. This test creates one scenario and one event on each instance.
const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
const { openApp, dismissOverlays } = require('../e2e/helpers/page_objects');

async function exercise(browser, baseURL, name) {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    try {
        const page = await context.newPage();
        await openApp(page);
        await page.evaluate(() => window.app.loadView('simulator'));
        await page.waitForFunction(() => !!window.SimulatorView.chart && !window.SimulatorView.isLoading);
        await page.locator('#simulatorRoot .view-header-toolbar .toolbar-btn.btn-primary').click();
        await page.locator('#simScName').fill(name);
        await page.locator('#simScDesc').fill('  Projection de contrôle  ');
        await page.locator('#simScColor').fill('#165dac');
        await page.locator('#simScenarioModal button[type=submit]').click();
        const selection = page.locator('#simActiveScenarioSelect option:checked');
        await expect(selection).toContainText(name);
        await page.locator('.sim-events-card .sim-card-title button').click();
        await page.locator('#simEvLabel').fill('  Achat de contrôle  ');
        await page.locator('#simEvType').selectOption('recurring_expense');
        await page.locator('#simEvAmount').fill('12.34');
        await page.locator('#simEvDuration').fill('3');
        await page.locator('#simEvNotes').fill('Trois échéances');
        await page.locator('#simEventModal button[type=submit]').click();
        const row = page.locator('#simEventsContainer tr').filter({ hasText: 'Achat de contrôle' });
        await expect(row).toContainText('-12,34 €');
        const getRecord = () => page.evaluate(async name => {
            const sc = (await API.get('/api/simulator/scenarios')).find(s => s.name === name);
            return {
                name: sc.name, description: sc.description, color: sc.color,
                events: sc.events.map(({ label, amount, event_type, duration_months, start_date, notes, account_id, is_active }) =>
                    ({ label, amount, event_type, duration_months, start_date, notes, account_id, is_active })),
            };
        }, name);
        const created = await getRecord();
        assert.equal(created.description, 'Projection de contrôle');
        assert.equal(created.events[0].amount, 12.34);
        await row.locator('button').first().click();
        await page.locator('#simEvAmount').fill('21.09');
        await page.locator('#simEventModal button[type=submit]').click();
        await expect(row).toContainText('-21,09 €');
        await page.waitForFunction(() => !window.SimulatorView.isLoading);
        const edited = await getRecord();
        assert.equal(edited.events[0].duration_months, 3);
        assert.equal(edited.events[0].amount, 21.09);
        const figures = page.locator('#simKpiGridContainer .sim-card-val');
        const visible = (await figures.allInnerTexts()).map(s => s.trim());
        await page.reload();
        await dismissOverlays(page);
        await expect(row).toContainText('-21,09 €');
        await expect(selection).toContainText(name);
        await page.waitForFunction(() => !!window.SimulatorView.chart && !window.SimulatorView.isLoading);
        assert.deepEqual(await getRecord(), edited);
        assert.deepEqual((await figures.allInnerTexts()).map(s => s.trim()), visible);
        return { created, edited, visible };
    } finally { await context.close(); }
}

(async () => {
    const [before, after] = process.argv.slice(2);
    if (!before || !after || before === after) throw new Error('Supply two distinct disposable database URLs');
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
    try {
        const name = 'Scénario comparaison ' + Date.now();
        const [previous, current] = await Promise.all([before, after].map(url => exercise(browser, url, name)));
        assert.deepEqual(current, previous);
        console.log('PASS scenario creation, event creation and editing, balances and cold reload');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
