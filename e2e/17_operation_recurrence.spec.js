const { test, expect } = require('@playwright/test');
const { openApp, dismissOverlays } = require('./helpers/page_objects');

test.use({ timezoneId: 'America/Los_Angeles' });

test('Recurring expense preserves its calendar day and applies edits to the chosen scope', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('omni_profile_id', 'default'));
    await openApp(page);
    const description = 'Cotisation ' + Date.now();
    const date = new Date().getFullYear() + '-12-10';
    const account = await page.evaluate(name => API.post('/api/accounts/', {
        name, type:'Courant', initial_balance:1000,
    }), description);

    await page.evaluate(() => window.FormView.open());
    await page.locator('#op_desc').fill(description);
    await page.locator('#op_amount').fill('18.45');
    await page.locator('#op_from_account').selectOption(String(account.id));
    await page.locator('#op_date').fill(date);
    await page.locator('label:has(#op_is_recurrent)').click();
    await page.locator('#op_rec_freq').selectOption('Monthly');
    await page.locator('#op_rec_limit').fill('3');
    await page.locator('#op_save_btn').click();
    const modal = page.locator('#operationModal');
    await expect(modal).toBeHidden();

    const reload = async () => { await page.reload(); await dismissOverlays(page); };
    const getTemplate = id => page.evaluate(async id => (await API.get('/api/recurrences/')).find(t => t.id === id), id);
    await reload();
    const original = await page.evaluate(async ({description, date}) =>
        (await API.get('/api/transactions/?limit=10000')).find(tx => tx.description === description && tx.date_operation === date), {description, date});
    expect(original).toBeDefined();
    expect(await getTemplate(original.recurrence_id)).toMatchObject({day_of_month:10, frequency:'Monthly', max_occurrences:3});

    const readOccurrence = () => page.evaluate(async id =>
        (await API.get('/api/transactions/?limit=10000')).find(tx => tx.id === id), original.id);
    async function changeAmount(amount, button, limit) {
        await page.evaluate(tx => window.FormView.openEdit(tx), await readOccurrence());
        await expect(page.locator('#op_is_recurrent')).toBeDisabled();
        await page.locator('#op_amount').fill(amount);
        if (limit) await page.locator('#op_rec_limit').fill(limit);
        await page.locator('#op_save_btn').click();
        await page.locator('#propagateConfirmModal').locator(button).click();
    }

    await changeAmount('21.30', '.btn-danger');
    await expect(modal).toBeVisible();
    await reload();
    expect(Math.abs((await readOccurrence()).amount)).toBe(18.45);

    await changeAmount('22.70', '#btnPropagateAll', '4');
    await expect(modal).toBeHidden();
    await reload();
    const updated = await getTemplate(original.recurrence_id);
    expect(updated.max_occurrences).toBe(4);
    expect(Math.abs(updated.amount)).toBe(22.70);

    await changeAmount('24.19', '#btnPropagateSingle');
    await expect(modal).toBeHidden();
    await reload();
    const single = await readOccurrence();
    expect(Math.abs(single.amount)).toBe(24.19);
    expect(single.recurrence_id).toBe(original.recurrence_id);
    expect(Math.abs((await getTemplate(original.recurrence_id)).amount)).toBe(22.70);

    await changeAmount('29.95', '#btnPropagateNewSeries');
    await expect(modal).toBeHidden();
    await reload();
    const split = await readOccurrence();
    expect(split.recurrence_id).not.toBe(original.recurrence_id);
    const newSeries = await getTemplate(split.recurrence_id);
    expect(newSeries).toMatchObject({frequency:'Monthly', day_of_month:10, max_occurrences:4});
    expect(Math.abs(newSeries.amount)).toBe(29.95);
    expect(Math.abs((await getTemplate(original.recurrence_id)).amount)).toBe(22.70);
});
