const {chromium, expect} = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

async function checkDashboard() {
    const root = path.resolve(__dirname, '..');
    const report = pathToFileURL(path.join(root,'docs/frontend-migration-report.html')).href;
    const [before, output] = process.argv.slice(2);
    const rows = fs.readFileSync(path.join(root,'docs/frontend-interactions.tsv'),'utf8').trim().split(/\r?\n/).slice(1)
        .map(line=>line.split('\t'));
    const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chromium'});
    try {
        for (const width of [1440,390]) {
            const page = await browser.newPage({viewport:{width,height:width===390?844:900},reducedMotion:'reduce'});
            if (before && output) {
                fs.mkdirSync(output,{recursive:true});
                await page.goto(pathToFileURL(path.resolve(before)).href,{waitUntil:'domcontentloaded'});
                await page.screenshot({path:path.join(output,'dashboard-'+width+'-before.png')});
            }
            await page.goto(report,{waitUntil:'domcontentloaded'});
            const dashboard=page.locator('.migration-dashboard');
            await expect(dashboard).toBeVisible();
            assert.ok(await dashboard.evaluate(node=>node.previousElementSibling.tagName==='H1'));
            await expect(dashboard.locator('.dash-ownership strong')).toContainText(rows.filter(row=>row[3]==='verified').length+' / '+rows.length);
            assert.equal(await dashboard.evaluate(node=>node.scrollWidth <= document.documentElement.clientWidth),true);
            for (const href of await dashboard.locator('a[href^="#"]').evaluateAll(links=>links.map(link=>link.hash))) {
                assert.ok(await page.evaluate(id=>!!document.getElementById(id),decodeURIComponent(href.slice(1))),href);
            }
            const routeLinks=dashboard.locator('.dash-route');
            assert.equal(await routeLinks.count(),15);
            if(output) await page.screenshot({path:path.join(output,'dashboard-'+width+'-after.png')});
            for(const link of await routeLinks.all()) {
                const id=(await link.getAttribute('href')).slice(1);
                const route=id.slice('route-evidence-'.length);
                const scoped=rows.filter(row=>row[0].split(',').includes(route));
                await expect(link.locator('b')).toHaveText(scoped.filter(row=>row[3]==='verified').length+' / '+scoped.length);
                await link.focus();
                if(width===390) await link.click(); else await page.keyboard.press('Enter');
                const target=page.locator('#'+id);
                await expect(target).toBeVisible();
                assert.equal(await target.locator('tbody tr').count(),scoped.length);
            }
            const gallery=dashboard.getByText('Test results and screenshot comparisons');
            await gallery.click();
            await expect(dashboard.locator('.dash-links a').first()).toBeVisible();
            await page.close();
            console.log('PASS',width+' px, 15 route counts and disclosures, ownership totals, keyboard/pointer and evidence links');
        }
    } finally { await browser.close(); }
}
checkDashboard().catch(error=>{console.error(error);process.exitCode=1;});
