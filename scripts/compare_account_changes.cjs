// Run only against two disposable OmniBank databases. Creates a savings account on each.
const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
const { openApp, dismissOverlays } = require('../e2e/helpers/page_objects');

async function exercise(browser, baseURL, name) {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    try {
        const page = await context.newPage();
        await page.addInitScript(() => localStorage.setItem('omni_profile_id', 'default'));
        await openApp(page);
        await page.evaluate(() => window.app.loadView('accounts'));
        await page.locator('.acc-new-icon-btn').click();
        await page.locator('#accEditName').fill(name);
        await page.locator('#accEditType').selectOption('Livret');
        await page.locator('#accEditRate').fill('2.25');
        await page.locator('#accEditBalance').fill('100.37');
        await page.locator('#accEditModal .btn-primary').click();
        const row = page.locator('.acc-row').filter({ hasText: name });
        await expect(row).toContainText('100,37');
        const record = () => page.evaluate(async name => {
            const { initial_balance, current_balance, currency, type, interest_rate } = (await API.get('/api/accounts/')).find(a => a.name === name);
            return { initial_balance, current_balance, currency, type, interest_rate };
        }, name);
        const created = await record();
        assert.equal(created.initial_balance, 100.37);
        assert.equal(created.interest_rate, 2.25);

        const label = key => page.evaluate(key => window.i18n.t(key), key);
        async function openMenuItem(key) {
            const item = page.getByRole('menuitem', { name: await label(key) });
            await row.scrollIntoViewIfNeeded();
            await expect(async () => {
                if (!await item.isVisible()) await row.locator('.acc-more-btn').click();
                await expect(item).toBeVisible({ timeout: 600 });
                await item.click({ timeout: 900 });
            }).toPass({ timeout: 7000 });
        }
        await openMenuItem('tooltip_edit');
        await page.locator('#accEditTargetBal').fill('107.92');
        await page.getByRole('button', { name: await label('acc_realign_btn') }).click();
        await expect(page.locator('#accEditBalance')).toHaveValue('107.92');
        await page.locator('#accEditModal .btn-primary').click();
        await expect(row).toContainText('107,92');
        const adjusted = await record();
        assert.equal(adjusted.current_balance, 107.92);

        await openMenuItem('acc_btn_record_interest');
        await page.locator('#accInterestAmount').fill('3.17');
        await page.locator('#accInterestDate').fill(new Date().toISOString().slice(0, 10));
        const saved = page.waitForResponse(response => response.url().includes('/apply-interest') && response.request().method() === 'POST');
        await page.locator('#accInterestModal .btn-primary').click();
        const { transaction_id } = await (await saved).json();
        await expect(page.locator('#accInterestModal')).toHaveCount(0);
        const credited = await record();
        const interest = await page.evaluate(async id => {
            const tx = (await API.get('/api/transactions/?limit=500')).find(item => item.id === id);
            return { amount: tx.amount, date: tx.date_operation, type: tx.type, category: tx.category,
                description: tx.description, reconciled: tx.reconciliation_date != null };
        }, transaction_id);
        assert.equal(interest.amount, 3.17);
        assert.equal(interest.type, 'income');
        const displayed = await row.locator('.acc-cur').innerText();
        await page.reload();
        await dismissOverlays(page);
        await expect(row.locator('.acc-cur')).toHaveText(displayed);
        assert.deepEqual(await record(), credited);
        return { created, adjusted, credited, interest };
    } finally { await context.close(); }
}

(async () => {
    const [before, after] = process.argv.slice(2);
    if (!before || !after || before === after) throw new Error('Supply two distinct disposable database URLs');
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
    try {
        const name = 'Livret comparaison ' + Date.now();
        const results = await Promise.all([before, after].map(url => exercise(browser, url, name)));
        assert.deepEqual(results[1], results[0]);
        console.log('PASS account creation, mobile editing, realignment, interest credit and cold reload');
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
