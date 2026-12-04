const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,expect}=require('@playwright/test');
const {openApp,dismissOverlays}=require('../e2e/helpers/page_objects');
const [priorURL,upstreamURL,candidateURL,output]=process.argv.slice(2);
if(!output) throw new Error('Usage: node scripts/compare_application_activity.cjs PREVIOUS_URL UPSTREAM_URL CANDIDATE_URL OUTPUT');
const out=path.resolve(output);
const builds={
    prior:{url:priorURL,bundle:process.env.COMPARE_BASELINE_BUNDLE},
    upstream:{url:upstreamURL},
    candidate:{url:candidateURL,bundle:process.env.COMPARE_CANDIDATE_BUNDLE},
};
async function compareApplicationActivity(browser,kind,lang,width) {
    const {url,bundle}=builds[kind];
    const context=await browser.newContext({baseURL:url,viewport:{width,height:width===390?844:900},locale:lang,reducedMotion:'reduce'});
    try {
        const page=await context.newPage();let hits=0;
        if(bundle) await page.route(u=>u.pathname==='/static/js/react/omnibank.js',r=>{hits++;return r.fulfill({path:bundle,contentType:'text/javascript'});});
        if(kind==='candidate' && process.env.COMPARE_CANDIDATE_I18N)await page.route(u=>/^\/static\/i18n\/(fr|en)\.json$/.test(u.pathname),r=>r.fulfill({path:path.resolve(process.env.COMPARE_CANDIDATE_I18N,path.basename(new URL(r.request().url()).pathname)),contentType:'application/json'}));
        await openApp(page,{version:(await(await page.request.get('/api/version')).json()).version});
        await page.waitForFunction(()=>typeof window.app?.setLanguage==='function');
        await page.evaluate(lang=>window.app.setLanguage(lang),lang);
        await dismissOverlays(page);
        const dest=path.join(out,'activity-pairs');await fs.mkdir(dest,{recursive:true});
        async function capture(id,locator) {
            await expect(async () => {
                await locator.screenshot({path:path.join(dest,kind+'-'+id+'-'+lang+'-'+width+'.png'),animations:'disabled'});
            }).toPass({timeout:15000});
        }
        async function balance() {
            const first=page.locator('#timelineBody tr[data-id]').first();
            await expect(first).toBeVisible();
            const values=await first.locator('td').allTextContents();
            assert.ok(values.some(text=>/[0-9][.,][0-9]{2}/.test(text)),'Expected a financial amount with a fractional part');
            return values.map(text=>text.trim());
        }
        await page.evaluate(()=>window.app.loadView('dashboard'));
        const before=await balance();
        await page.evaluate(()=>{
            window.activityEffects={sidebar:0,active:0,notices:0};
            for(const [name,key] of [['refreshSidebar','sidebar'],['refreshActiveView','active'],['loadNotifications','notices']]){
                const run=window.app[name].bind(window.app);
                window.app[name]=(...args)=>{window.activityEffects[key]++;return run(...args);};
            }
            for(let i=0;i<3;i++)window.EventBus.emit('data:mutated',{endpoint:'/api/transactions'});
        });
        await expect.poll(()=>page.evaluate(()=>window.activityEffects.sidebar)).toBeGreaterThan(0);
        await expect.poll(()=>page.evaluate(()=>window.activityEffects.active)).toBeGreaterThan(0);
        assert.deepEqual(await balance(),before);
        const snapshot=await page.evaluate(()=>({...window.activityEffects}));
        await page.evaluate(()=>{
            window.app._bootTime=0;window.app._lastActiveViewRefreshAt=0;
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await expect.poll(()=>page.evaluate(()=>window.activityEffects.sidebar)).toBeGreaterThan(snapshot.sidebar);
        await expect.poll(()=>page.evaluate(()=>window.activityEffects.notices)).toBeGreaterThan(snapshot.notices);
        assert.deepEqual(await balance(),before);
        await capture('financial-refresh',page.locator('#timelineBody tr[data-id]').first());
        await page.evaluate(()=>window.app.loadView('history'));
        await page.evaluate(()=>window.app.loadView('dashboard'));assert.deepEqual(await balance(),before);
        await page.reload();await dismissOverlays(page);assert.deepEqual(await balance(),before);
        await capture('financial-reload',page.locator('#timelineBody tr[data-id]').first());
        if (kind!=='upstream') {
            // The public router normalizes unknown paths to the cockpit. Exercise the renderer's defensive fallback separately.
            await page.evaluate(()=>window.app.renderView('fixture_unavailable_route'));
            const fallback=page.locator('#mainContent');
            await expect(fallback.locator('h2')).toHaveText(await page.evaluate(()=>window.i18n.t('nav_fixture_unavailable_route')));
            await expect(fallback.locator('p')).toHaveText(await page.evaluate(()=>window.i18n.t('label_in_construction')));
            await page.evaluate(()=>window.app.loadView('history'));
            await page.evaluate(()=>window.app.loadView('dashboard'));
            assert.deepEqual(await balance(),before);
        }
        if(bundle) assert.ok(hits>=2,'Expected the selected bundle on initial navigation and reload');
        console.log('PASS',kind,lang,width);
    } finally {await context.close();}
}
(async()=>{const b=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || undefined});try{for(const width of [1440,390])for(const lang of ['fr','en'])for(const kind of ['prior','upstream','candidate'])await compareApplicationActivity(b,kind,lang,width);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
