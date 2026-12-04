const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium, expect} = require('@playwright/test');
const {openApp, dismissOverlays} = require('../e2e/helpers/page_objects');

const [baseline, candidate, output] = process.argv.slice(2);
if (!output) throw new Error('Usage: node scripts/compare_editor_review.cjs BASE_URL NEW_URL OUTPUT_DIR');

async function exercise(page, lang, width, state, capture) {
    await page.evaluate(() => window.app.loadView('all_operations'));
    await page.evaluate(async gateway => {
        await window.FormView.openEdit({
            id: 407, description: 'Marché', raw_description: gateway ? 'PAYPAL *MARCHE' : 'MARCHE LOCAL',
            amount: 1250.75, type: 'income', to_account_id: 1, is_salary: true,
            date_operation: '2024-02-28', date_saisie: '2024-02-15', reconciliation_date: '2024-03-01',
        });
    }, state === 'gateway');
    const modal = page.locator('#operationModal');
    await expect(modal).toBeVisible();
    const amount = modal.locator('#op_amount');
    const date = modal.locator('#op_date');
    const reconciliation = modal.locator('#op_recon_date');
    await expect(amount).toHaveValue('1250.75');
    await expect(date).toHaveValue('2024-02-28');
    await expect(modal.locator('#op_date_saisie')).toHaveValue('2024-02-15');
    await expect(reconciliation).toHaveValue('2024-03-01');
    if (width === 390 && !(await reconciliation.isVisible())) await modal.locator('#op_m_adv_toggle').click();
    const buttons = date.locator('..').locator('button');
    await buttons.nth(1).focus();
    await page.keyboard.press('Enter');
    await expect(date).toHaveValue('2024-02-29');
    await buttons.first().click();
    await expect(date).toHaveValue('2024-02-28');
    await reconciliation.locator('..').getByRole('button', {name:'✕'}).click();
    await expect(reconciliation).toHaveValue('');
    if (state === 'merchant') await capture('dates');
    async function toggle() {
        if (width === 390) {
            const menu = modal.locator('#op_m_menu');
            if (!(await menu.isVisible())) await modal.locator('#op_m_more').tap();
            await menu.locator('button').filter({hasText:/🤖|auto.pilot/i}).first().tap();
            if (await menu.isVisible()) await modal.locator('#op_m_more').tap();
        } else {
            await modal.locator('#op_autopilot_toggle_btn').focus();
            await page.keyboard.press('Enter');
        }
    }
    await toggle();
    const learn = modal.locator('#op_autopilot_learn_rule');
    if (state === 'gateway') {
        await expect(modal.locator('#op_autopilot_gateway_note')).toBeVisible();
        await expect(learn).toBeHidden();
        await modal.locator('#op_autopilot_gateway_note').scrollIntoViewIfNeeded();
    } else {
        await expect(learn).toBeVisible();
        await learn.uncheck();
        await expect(learn).not.toBeChecked();
        await learn.scrollIntoViewIfNeeded();
    }
    await capture(state);
    await toggle();
    await expect(modal.locator('#op_autopilot_learn_container')).toBeHidden();
    await expect(amount).toHaveValue('1250.75');
    const result = await Promise.all([date, reconciliation, amount].map(input => input.inputValue()));
    await page.evaluate(() => window.FormView.close());
    return result;
}

async function rapidEntry(page, width, capture, candidateBuild) {
    const saves = [], deletes = [];
    await page.route(url => url.pathname==='/api/categories/',route=>route.fulfill({json:[{id:73,name:'Recette de test',type:'income',is_closed:false}]}));
    await page.route(url => url.pathname==='/api/chat/autocategorize', route=>{
        const body=route.request().postDataJSON();
        assert.equal(body.description,'Facture 9008');
        assert.equal(body.amount,1250.75);
        assert.equal(body.tx_type,'income');
        return route.fulfill({json:{category:'Recette de test'}});
    });
    await page.evaluate(()=>{window.app.config.enable_ai='true';});
    await page.route(url => /^\/api\/transactions\/(9008)?$/.test(url.pathname), async route => {
        if (route.request().method() === 'POST') {
            saves.push(route.request().postDataJSON());
            return route.fulfill({json:{id:9008,action_id:9008}});
        }
        if (route.request().method() === 'DELETE') {
            deletes.push(new URL(route.request().url()).pathname);
            return route.fulfill({json:{message:'OK'}});
        }
        await route.continue();
    });
    await page.evaluate(() => window.FormView.open());
    const modal=page.locator('#operationModal');
    const advanced=modal.locator('#op_m_adv_toggle');
    if (width===390) {
        await expect(modal.locator('#op_category')).not.toHaveAttribute('size',/.+/);
        const initial=await advanced.getAttribute('aria-expanded');
        await advanced.tap();
        await expect(advanced).toHaveAttribute('aria-expanded',initial==='true'?'false':'true');
        await advanced.tap();
        await expect(advanced).toHaveAttribute('aria-expanded',initial);
    }
    const keep=modal.locator('#op_keep_open');
    if (!(await keep.isChecked())) await modal.locator('#keepOpenLabel').click();
    await expect(keep).toBeChecked();
    if (width===1440) {
        const clear=modal.locator('#op_clear_after_save_container');
        await clear.click();
        await expect(clear).toContainText('✓');
    }
    await modal.locator('#op_to_account').selectOption('1');
    await modal.locator('#op_desc').fill('Facture 9008');
    await modal.locator('#op_amount').fill('1250.75');
    await modal.locator('#op_autocat_btn').click();
    await expect(modal.locator('#op_category')).toHaveValue('Recette de test');
    await modal.locator('#op_save_btn').click();
    await expect.poll(()=>saves.length).toBe(1);
    assert.equal(saves[0].amount,1250.75);
    assert.equal(saves[0].description,'Facture 9008');
    assert.equal(saves[0].category,'Recette de test');
    if (width===1440) await expect(modal.locator('#op_desc')).toHaveValue('');
    else await expect(modal.locator('#op_desc')).toHaveValue('Facture 9008');
    await expect(modal).toBeVisible();
    const undo=modal.locator('#op_undo_last_btn');
    await expect.poll(()=>undo.evaluate(node=>node.style.display)).toBe('inline-flex');
    let available=true;
    if (width===390) {
        const more=modal.locator('#op_m_more');
        if (await more.isVisible()) await more.tap();
        const item=modal.locator('#op_m_menu .is-danger');
        if (candidateBuild) await expect(item).toBeVisible();
        available=await item.isVisible();
        await capture('rapid-undo-menu');
        if (available) await item.tap();
        else console.log('BASELINE: the mobile action menu does not expose Undo after rapid entry',page.url());
    } else {
        await expect(undo).toBeVisible();
        await capture('rapid-saved');
        await undo.focus();
        await page.keyboard.press('Enter');
    }
    if (available) {
        await expect.poll(()=>deletes.length).toBe(1);
        assert.deepEqual(deletes,['/api/transactions/9008']);
    }
    await page.evaluate(()=>window.FormView.close());
    await page.reload();
    await dismissOverlays(page);
    await page.evaluate(()=>window.FormView.open());
    await expect(keep).toBeChecked();
    if (width===1440) await expect(modal.locator('#op_clear_after_save_container')).toContainText('✓');
    await page.evaluate(()=>window.FormView.close());
}

async function run() {
    const browser = await chromium.launch({channel: process.env.PLAYWRIGHT_CHANNEL || undefined});
    await fs.mkdir(output, {recursive:true});
    const rows = [];
    try {
        for (const width of [1440, 390]) for (const lang of ['fr', 'en']) {
            const results = [];
            for (const [index, baseURL] of [baseline, candidate].entries()) {
                const context = await browser.newContext({baseURL, viewport:{width,height:width===390?844:900},
                    hasTouch:width===390, locale:lang, timezoneId:'Europe/Paris', reducedMotion:'reduce'});
                try {
                    const page = await context.newPage();
                    const bundle = index ? process.env.COMPARE_CANDIDATE_BUNDLE : process.env.COMPARE_BASELINE_BUNDLE;
                    if (bundle) await page.route(url => url.pathname === '/static/js/react/omnibank.js',
                        route => route.fulfill({path:bundle,contentType:'text/javascript'}));
                    if (index && process.env.COMPARE_CANDIDATE_I18N) await page.route(url => /^\/static\/i18n\/(en|fr)\.json$/.test(url.pathname),
                        route => route.fulfill({path:path.join(process.env.COMPARE_CANDIDATE_I18N,path.basename(new URL(route.request().url()).pathname)),contentType:'application/json'}));
                    await page.route('**/api/smart-labels/simulate', route => route.fulfill({json:{is_gateway:route.request().postDataJSON().raw_label.startsWith('PAYPAL')}}));
                    await page.route('**/api/autopilot/transaction-decision/407*', route => route.fulfill({json:{has_decision:false}}));
                    await openApp(page,{version:(await (await page.request.get('/api/version')).json()).version});
                    await page.evaluate(lang => window.app.setLanguage(lang),lang);
                    await dismissOverlays(page);
                    const capture = state => page.screenshot({path:path.join(output,`review-${lang}-${width}-${state}-${index?'after':'before'}.png`),animations:'disabled'});
                    const warm = await exercise(page,lang,width,'merchant',capture);
                    await page.reload();
                    await dismissOverlays(page);
                    await expect(page.locator('html')).toHaveAttribute('lang',lang);
                    const cold = await exercise(page,lang,width,'gateway',capture);
                    assert.deepEqual(cold,warm);
                    if (process.env.COMPARE_RAPID_ENTRY) await rapidEntry(page,width,capture,index===1);
                    results.push(cold);
                } finally {await context.close();}
            }
            assert.deepEqual(results[0],results[1]);
            rows.push({width,lang,date:results[0][0],reconciliation:results[0][1],amount:results[0][2]});
        }
        await fs.writeFile(path.join(output,'results.json'),JSON.stringify(rows,null,2));
    } finally {await browser.close();}
}
run().catch(error => {console.error(error);process.exitCode=1;});
