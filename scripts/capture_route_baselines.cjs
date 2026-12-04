// Use two isolated servers populated by importing the same round-trip CSV fixture.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium, expect} = require('@playwright/test');
const {openApp, dismissOverlays} = require('../e2e/helpers/page_objects');

const routes = ['overview','dashboard','recurrences','categories','accounts','config','chat',
    'all_operations','analytics','budgets','simulator','history','bank_sync','autopilot'];
const [upstream,candidate,output] = process.argv.slice(2);

async function checkBalances(page) {
    const values = [];
    for (const [name,amount] of [['Compte test','1032.45'],['Livret test','200.05']]) {
        const row = page.locator('.acc-row').filter({hasText:name});
        const balance = row.locator('.acc-cur');
        await expect.poll(async () => {
            const text = (await balance.textContent()).replace(/[€$\s]/g,'');
            const match = text.match(/^(-?)(\d+|\d{1,3}(?:[.,]\d{3})+)[.,](\d{2})$/);
            return match && match[1]+match[2].replace(/[.,]/g,'')+'.'+match[3];
        }).toBe(amount);
        values.push((await balance.textContent()).trim());
    }
    return values;
}

async function waitForRoute(page, route) {
    await page.waitForFunction(route => window.app.currentView === route &&
        document.querySelector('#mainContent')?.innerText.trim().length > 0,route);
    if (route === 'simulator') await page.waitForFunction(() =>
        window.Chart?.getChart?.('simChartCanvas')?.data.datasets[0]?.data.length);
    if (route === 'overview' && page.viewportSize().width >= 768) await page.waitForFunction(() =>
        [...document.querySelectorAll('#mainContent canvas')].some(canvas => window.Chart?.getChart?.(canvas)));
    if (route === 'autopilot') await expect(page.locator('#kpiAccuracy')).toHaveText(/\d/);
    // loadView may return while a route's debounced requests are still pending.
    await page.locator('#mainContent').evaluate(main => new Promise(resolve => {
        let timer;
        const observer = new MutationObserver(settle);
        function settle() {
            clearTimeout(timer);
            timer = setTimeout(() => { observer.disconnect(); resolve(); }, 750);
        }
        observer.observe(main,{childList:true,subtree:true,characterData:true});
        settle();
    }));
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
}

async function financialSnapshot(page) {
    return page.locator('#mainContent').evaluate(main => {
        const visible = node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
        const tokens = text => text.match(/[+−-]?\d[\d.,\u00a0\u202f ]*\s*(?:€|%|EUR|CHF|USD|CAD|GBP)|[$£]\s*[−-]?\d[\d.,]*/g) ?? [];
        // React may put the amount and its unit in separate text nodes.
        const values = main.innerText.split(/\r?\n|\t/).flatMap(tokens);
        const charts = [...main.querySelectorAll('canvas')].filter(visible).flatMap(canvas => {
            const chart = window.Chart?.getChart?.(canvas);
            return chart ? [chart.data.datasets.map(series => series.data)] : [];
        });
        return {values,charts};
    });
}

async function capture(page, route, file) {
    await page.evaluate(route => window.app.loadView(route),route);
    await waitForRoute(page,route);
    const before = await financialSnapshot(page);
    const balances = route === 'accounts' ? await checkBalances(page) : null;
    await page.reload();
    await dismissOverlays(page);
    await waitForRoute(page,route);
    if (balances) assert.deepEqual(await checkBalances(page),balances);
    await page.screenshot({path:file,animations:'disabled'});
    const cold = await financialSnapshot(page);
    return {before,cold,matches:JSON.stringify(before) === JSON.stringify(cold)};
}

async function expandedProjection(page, file) {
    await page.evaluate(() => window.app.loadView('simulator'));
    await waitForRoute(page, 'simulator');
    const body = page.locator('#simTableBody');
    const header = page.locator('.sim-collapsible-header').filter({has: page.locator('#simTableChevron')});
    const open = await body.evaluate(el => el.classList.contains('open'));
    if (!open) await header.click();
    try {
        await expect(body.locator('tbody tr').first()).toBeVisible();
        const rows = await body.locator('tr').evaluateAll(rows =>
            rows.map(row => [...row.cells].map(cell => cell.innerText.trim())));
        await body.locator('tfoot').scrollIntoViewIfNeeded();
        await page.screenshot({path: file, animations:'disabled'});
        return rows;
    } finally {
        if (!open) await header.click();
    }
}

async function main() {
    if (!output || [upstream,candidate].some(url => !['localhost','127.0.0.1'].includes(new URL(url).hostname))) {
        throw new Error('Expected two local fixture server URLs and an output directory.');
    }
    await fs.mkdir(output,{recursive:true});
    const results = [];
    const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL});
    try {
        for (const [width,height] of [[1440,900],[390,844]]) {
            for (const lang of ['fr','en']) {
                const contexts = await Promise.all([upstream,candidate].map(baseURL => browser.newContext({
                    baseURL,viewport:{width,height},locale:lang === 'fr' ? 'fr-FR' : 'en-US',
                    timezoneId:'Europe/Paris',reducedMotion:'reduce',
                })));
                try {
                    const pages = await Promise.all(contexts.map(context => context.newPage()));
                    await Promise.all(pages.map(async page => {
                        const response = await page.request.get('/api/version');
                        assert.ok(response.ok(), 'expected the fixture app version');
                        await openApp(page, {version: (await response.json()).version});
                        await page.waitForFunction(() => typeof window.app?.setLanguage === 'function');
                        await page.evaluate(lang => window.app.setLanguage(lang),lang);
                        await dismissOverlays(page);
                    }));
                    if (process.env.COMPARE_EXPANDED_PROJECTION === '1') {
                        const name = 'expanded-projection-'+lang+'-'+width;
                        const [previous,current] = await Promise.all(pages.map((page,index) =>
                            expandedProjection(page,path.join(output,name+'-'+(index ? 'after' : 'before')+'.png'))));
                        assert.deepEqual(current, previous, name+' monthly cells');
                        console.log('Matched '+name+', '+current.length+' rows including header and totals');
                        continue;
                    }
                    for (const route of routes) {
                        const name = route+'-'+lang+'-'+width;
                        const [previous,current] = await Promise.all(pages.map((page,index) => capture(page,route,
                            path.join(output,name+'-'+(index ? 'after' : 'before')+'.png'))));
                        results.push({name,upstream:previous,candidate:current});
                        console.log('Captured '+name);
                    }
                } finally { await Promise.all(contexts.map(context => context.close())); }
            }
        }
    } finally {
        if (results.length) await fs.writeFile(path.join(output,'reload-results.json'),JSON.stringify(results,null,2));
        await browser.close();
    }
    for (const row of results) {
        for (const build of ['upstream', 'candidate']) {
            assert.ok(row[build].matches, build+' financial values changed after reload: '+row.name);
        }
    }
}
main().catch(error => {console.error(error); process.exitCode = 1;});
