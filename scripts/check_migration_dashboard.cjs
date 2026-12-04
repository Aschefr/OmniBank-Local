const {chromium, expect} = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {fileURLToPath, pathToFileURL} = require('node:url');

async function checkDashboard() {
    const root = path.resolve(__dirname, '..');
    const report = pathToFileURL(path.join(root,'docs/frontend-migration-report.html')).href;
    const [before, output] = process.argv.slice(2);
    const rows = fs.readFileSync(path.join(root,'docs/frontend-interactions.tsv'),'utf8').trim().split(/\r?\n/).slice(1)
        .map(line=>line.split('\t'));
    const reachableCount = rows.filter(row=>row[3]==='verified').length;
    const componentCount = rows.filter(row=>row[3]==='verified-component').length;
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
            if (width === 1440) {
                const files = await page.locator('img[src], a[href]').evaluateAll(nodes => Array.from(new Set(nodes.flatMap(node => {
                    const url = new URL(node.getAttribute(node.tagName === 'IMG' ? 'src' : 'href'), document.baseURI);
                    if (url.protocol !== 'file:' || !url.pathname.includes('/migration-screenshots/')) return [];
                    url.hash = '';
                    url.search = '';
                    return [url.href];
                }))));
                for (const file of files) assert.ok(fs.existsSync(fileURLToPath(file)), 'Missing report evidence ' + file);
                console.log('PASS ' + files.length + ' local evidence files');
            }
            const dashboard=page.locator('.migration-dashboard');
            await expect(dashboard).toBeVisible();
            assert.ok(await dashboard.evaluate(node=>node.previousElementSibling.tagName==='H1'));
            await expect(dashboard.locator('.dash-ownership strong')).toContainText(reachableCount.toLocaleString('en-US')+' / '+rows.length.toLocaleString('en-US'));
            await expect(dashboard.locator('.dash-legend span').filter({hasText:'Dormant React component tested'}).locator('b')).toHaveText(String(componentCount));
            await expect(dashboard.locator('.dash-legend span').filter({hasText:'Reachable React verified'}).locator('b')).toHaveText(String(reachableCount));
            await expect(dashboard).toContainText('The main count includes reachable React actions.');
            const componentBar = dashboard.locator('.dash-ownership .dash-verified-component');
            assert.ok(Math.abs(parseFloat(await componentBar.evaluate(el=>el.style.width))-100*componentCount/rows.length)<0.001);
            assert.equal(await dashboard.evaluate(node=>node.scrollWidth <= document.documentElement.clientWidth),true);
            for (const href of await dashboard.locator('a[href^="#"]').evaluateAll(links=>links.map(link=>link.hash))) {
                assert.ok(await page.evaluate(id=>!!document.getElementById(id),decodeURIComponent(href.slice(1))),href);
            }
            const library=page.locator('.report-library');
            const chapters=library.locator('.report-chapter');
            assert.ok(await chapters.count()>100);
            await expect(library).not.toHaveAttribute('open','');
            assert.equal(await library.locator('.report-chapter[open]').count(),0);
            const librarySummary=library.locator(':scope > summary');
            await librarySummary.focus();
            await page.keyboard.press('Enter');
            await expect(library).toHaveAttribute('open','');
            const chapter=chapters.first();
            const chapterSummary=chapter.locator(':scope > summary');
            await chapterSummary.click();
            await expect(chapter).toHaveAttribute('open','');
            assert.equal(await library.locator('.report-chapter[open]').count(),1);
            await chapterSummary.click();
            await expect(chapter).not.toHaveAttribute('open','');
            await librarySummary.click();
            await expect(library).not.toHaveAttribute('open','');
            await page.evaluate(()=>window.scrollTo(0,0));
            const routeLinks=dashboard.locator('.dash-route');
            assert.equal(await routeLinks.count(),15);
            if(output) await page.screenshot({fullPage:true,path:path.join(output,'dashboard-'+width+'-after.png')});
            for (const metric of await dashboard.locator('.dash-ownership,.dash-card').all()) {
                const hash=await metric.getAttribute('href');
                await metric.click();
                await expect(page.locator(hash)).toBeVisible();
                await expect(library).toHaveAttribute('open','');
            }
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
                assert.equal(await target.getByRole('cell',{name:'Dormant React component tested',exact:true}).count(),scoped.filter(row=>row[3]==='verified-component').length);
            }
            const gallery=dashboard.getByText('Test results and screenshot comparisons');
            await gallery.click();
            await expect(dashboard.locator('.dash-links a').first()).toBeVisible();
            const direct=await browser.newPage({viewport:{width,height:width===390?844:900},reducedMotion:'reduce'});
            await direct.goto(report+'#cockpit-account-and-chart-controls',{waitUntil:'domcontentloaded'});
            const section=direct.locator('#cockpit-account-and-chart-controls');
            await expect(section).toBeVisible();
            assert.equal(await direct.locator('.report-chapter[open]').count(),1);
            await expect(direct.locator('.report-library')).toHaveAttribute('open','');
            if(output) await direct.screenshot({path:path.join(output,'dashboard-'+width+'-expanded.png')});
            await direct.close();
            await page.close();
            console.log('PASS',width+' px, 15 route counts and disclosures, ownership totals, keyboard/pointer and evidence links');
        }
    } finally { await browser.close(); }
}
checkDashboard().catch(error=>{console.error(error);process.exitCode=1;});
