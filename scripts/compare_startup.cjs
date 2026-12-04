const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,expect}=require('@playwright/test');
const [priorURL,upstreamURL,candidateURL,output]=process.argv.slice(2);
if (!output) throw new Error('Usage: node scripts/compare_startup.cjs PREVIOUS_URL UPSTREAM_URL CANDIDATE_URL OUTPUT');
const builds={prior:{url:priorURL,bundle:process.env.COMPARE_BASELINE_BUNDLE,html:process.env.COMPARE_BASELINE_HTML},upstream:{url:upstreamURL},
    candidate:{url:candidateURL,bundle:process.env.COMPARE_CANDIDATE_BUNDLE,html:process.env.COMPARE_CANDIDATE_HTML}};
const labels={};
for(const lang of ['fr','en']) labels[lang]=JSON.parse(require('node:fs').readFileSync(path.resolve('static/i18n',lang+'.json'),'utf8').replace(/^\uFEFF/,''));
async function compareStartup(browser,kind,lang,width,switching) {
    const build=builds[kind],t=labels[lang];
    const context=await browser.newContext({baseURL:build.url,viewport:{width,height:width===390?844:900},locale:lang,reducedMotion:'reduce'});
    try {
        const page=await context.newPage();let hits=0,htmlHits=0,allowVersion;
        const versionReady=new Promise(resolve=>allowVersion=resolve);
        const version=(await(await page.request.get('/api/version')).json()).version;
        await page.addInitScript(({lang,switching})=>{
            localStorage.setItem('site_lang',lang);
            if (!sessionStorage.getItem('seenStartFixture')) {
                sessionStorage.setItem('seenStartFixture','true');
                for(const prefix of ['', 'default_', 'demo_', 'admin_']) localStorage.setItem(prefix+'omni_last_seen_version','0.0.1');
                if(switching)sessionStorage.setItem('omni_switching_profile','true');
            }
        },{lang,switching});
        if(build.html) await page.route(u=>u.pathname==='/',r=>{htmlHits++;return r.fulfill({path:build.html,contentType:'text/html; charset=utf-8'});});
        if(build.bundle) await page.route(u=>u.pathname==='/static/js/react/omnibank.js',r=>{hits++;return r.fulfill({path:build.bundle,contentType:'text/javascript'});});
        if(kind==='candidate' && process.env.COMPARE_CANDIDATE_I18N)await page.route(u=>/^\/static\/i18n\/(fr|en)\.json$/.test(u.pathname),r=>r.fulfill({path:path.resolve(process.env.COMPARE_CANDIDATE_I18N,path.basename(new URL(r.request().url()).pathname)),contentType:'application/json'}));
        await page.route(u=>u.pathname==='/api/version',async r=>{await versionReady;return r.fulfill({json:{version}});});
        const dest=path.resolve(output,'startup-pairs');await fs.mkdir(dest,{recursive:true});
        try {
            await page.goto('/',{waitUntil:'domcontentloaded'});
            const mask=page.locator('#appInitLoader');
            const title=switching?'loader_switching_profile_title':'loader_initial_title';
            await expect(mask.locator('#appInitLoaderTitle')).toHaveText(t[title]);
            await expect(mask).toBeVisible();
            await page.screenshot({path:path.join(dest,kind+'-'+(switching?'switching':'loading')+'-'+lang+'-'+width+'.png'),animations:'disabled'});
        } finally {allowVersion();}
        await expect(page.locator('#appInitLoader')).toBeHidden({timeout:20000});
        await expect(page.locator('.app-container')).toHaveCSS('opacity','1');
        if (!switching) {
            const notes=page.locator('#changelogModal');await expect(notes).toBeVisible({timeout:15000});
            await notes.locator('button').last().click();
            await expect(notes).toBeHidden();
        }
        await page.evaluate(()=>window.app.loadView('dashboard'));
        const first=page.locator('#timelineBody tr[data-id]').first();
        await expect(first).toBeVisible();
        const values=await first.locator('td').allTextContents();
        assert.ok(values.some(text=>/[0-9][.,][0-9]{2}/.test(text)));
        await page.reload({waitUntil:'domcontentloaded'});await expect(page.locator('#appInitLoader')).toBeHidden({timeout:20000});
        await page.evaluate(()=>window.app.loadView('dashboard'));await expect(first).toBeVisible();
        assert.deepEqual(await first.locator('td').allTextContents(),values);
        if(build.bundle)assert.ok(hits>=2);
        if(build.html)assert.ok(htmlHits>=2);
        console.log('PASS',kind,switching?'switching':'loading',lang,width);
    } finally {await context.close();}
}
(async()=>{
    const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || undefined});
    try {for(const width of [1440,390])for(const lang of ['fr','en'])for(const [kind] of Object.entries(builds))
        for(const switching of [false,true])await compareStartup(browser,kind,lang,width,switching);
    } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
