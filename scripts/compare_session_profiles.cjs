const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,expect}=require('@playwright/test');
const {openApp,dismissOverlays}=require('../e2e/helpers/page_objects');
const [baseline,candidate,output] = process.argv.slice(2);
if (!output) throw new Error('Usage: node scripts/compare_session_profiles.cjs BASE_URL NEW_URL OUTPUT_DIR');
const builds = [
    {name:process.env.COMPARE_BASELINE_BUNDLE ? 'prior' : 'upstream',url:baseline,bundle:process.env.COMPARE_BASELINE_BUNDLE},
    {name:'candidate',url:candidate,bundle:process.env.COMPARE_CANDIDATE_BUNDLE},
];
const profiles=[{id:'default',name:'Association',has_pin:true,color:'#264f72'}, {id:'second',name:'Savings',has_pin:true,color:'#089974'}, {id:'free',name:'Free account',has_pin:false,color:'#835092'}];
async function compareProfileSession(browser,build,lang,width) {
    const {name:kind,url:baseURL,bundle}=build;
    const context=await browser.newContext({baseURL,viewport:{width,height:width===390?844:900},locale:lang,timezoneId:'Europe/Paris',reducedMotion:'reduce'});
    try {
        const page=await context.newPage();page.setDefaultNavigationTimeout(90000);
        let hits=0,active='default';const writes=[];
        if(bundle) await page.route(u=>u.pathname==='/static/js/react/omnibank.js',r=>{hits++;return r.fulfill({path:bundle,contentType:'text/javascript'});});
        if(kind==='candidate' && process.env.COMPARE_CANDIDATE_I18N)await page.route(u=>/^\/static\/i18n\/(fr|en)\.json$/.test(u.pathname),r=>r.fulfill({path:path.resolve(process.env.COMPARE_CANDIDATE_I18N,path.basename(new URL(r.request().url()).pathname)),contentType:'application/json'}));
        await openApp(page,{version:(await(await page.request.get('/api/version')).json()).version});
        await page.evaluate(lang=>window.app.setLanguage(lang),lang);await dismissOverlays(page);
        await page.route(u=>u.pathname==='/api/profiles/',r=>r.fulfill({json:{profiles,active_profile_id:active}}));
        await page.route(u=>u.pathname==='/api/profiles/lock',r=>r.fulfill({json:{ok:true}}));
        await page.route(u=>u.pathname==='/api/profiles/default/pin/recover',r=>{writes.push(['recover',r.request().postDataJSON()]);return r.fulfill({status:422,json:{detail:'Invalid recovery code'}});});
        await page.route(u=>/^\/api\/profiles\/[^/]+\/activate$/.test(u.pathname),r=>{
            const id=new URL(r.request().url()).pathname.split('/')[3],dto=r.request().postDataJSON();
            const valid=id==='free'||dto.pin==='2468';const changed=active!==id;writes.push([id,dto]);if(valid)active=id;return valid ? r.fulfill({json:{ok:true,reload_required:changed,session_token:'fixture-'+id}}) : r.fulfill({status:422,json:{detail:'Invalid PIN'}});
        });
        await page.evaluate(profiles=>{window.app.profiles=profiles;window.app.activeProfileId='default';window.app._renderProfileSelector();},profiles);
        const lock=page.locator('#appLockScreen');
        const shot=async(id,selector)=>{
            const dest=path.join(output,'session-pairs');await fs.mkdir(dest,{recursive:true});
            await page.locator(selector).screenshot({path:path.join(dest,[kind,id,lang,width].join('-')+'.png'),animations:'disabled'});
        };
        await page.locator('#profileBtn').click();await shot('selector','#profileDropdown');
        await page.locator('.profile-dropdown-item[data-profile-id="second"]').click();
        const modal=page.locator('#profilePinModal');await expect(modal).toBeVisible();
        await modal.locator('#profilePinInput').fill('1111');await modal.locator('#profilePinInput').press('Enter');
        await expect(modal.locator('#profilePinError')).toContainText('Invalid PIN');await shot('switch','#profilePinModal > :first-child');
        await modal.locator('button').first().click();await expect(modal).toBeHidden();
        await page.evaluate(()=>window.app.showLockScreen());
        await expect(lock).toBeVisible();
        await shot('locked','#lockScreenProfilesList');
        const first=lock.locator('[data-profile-id="default"]');
        if(kind==='candidate')await first.press('Enter');else await first.click();
        const input=lock.locator('#lockScreenPinInput');
        await expect(input).toBeFocused();await input.fill('1111');await input.press('Enter');
        await expect(lock.locator('#lockScreenError')).toContainText('Invalid PIN');
        assert.deepEqual(writes.at(-1),['default',{pin:'1111'}]);await shot('failure','#lockScreenPinForm');
        await lock.locator('#lockScreenPinForm > button').click();const form=lock.locator('#lockScreenRecoverForm');
        await expect(form.locator('#lockScreenRecoveryCode')).toBeFocused();
        await form.locator('#lockScreenRecoveryCode').fill('LOCAL-TEST');
        await form.locator('#lockScreenRecoverNewPin').fill('9876');await form.locator('button').last().click();
        await expect(lock.locator('#lockScreenError')).toContainText('Invalid recovery code');
        assert.deepEqual(writes.at(-1),['recover',{recovery_code:'LOCAL-TEST',new_pin:'9876'}]);
        await shot('recovery','#lockScreenRecoverForm');
        await form.locator('#lockScreenRecoverNewPin').fill('');
        await form.locator('button').last().click();
        await expect.poll(()=>writes.at(-1)).toEqual(['recover',{recovery_code:'LOCAL-TEST',new_pin:null}]);
        await form.locator('button').first().click();await expect(input).toBeFocused();
        await lock.locator('#lockScreenPinForm button').first().click();await expect(input).toBeHidden();
        await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),lock.locator('[data-profile-id="free"]').click()]);
        assert.ok(writes.some(([key,body])=>key==='free' && Object.keys(body).length===0));
        await page.waitForLoadState('load');
        if(bundle) assert.ok(hits>=2,'The requested bundle must serve both the initial navigation and the profile reload');
        console.log('PASS',kind,lang,width);
    } finally {await context.close();}
}
async function main() {
    const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || undefined});
    try {
        for (const width of [1440,390]) {
            for (const lang of ['fr','en']) {
                for (const build of builds) await compareProfileSession(browser,build,lang,width);
            }
        }
    } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
