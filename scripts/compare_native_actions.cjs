const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,expect}=require('@playwright/test');
const {openApp,dismissOverlays}=require('../e2e/helpers/page_objects');
const [priorURL,upstreamURL,candidateURL,output]=process.argv.slice(2);
if(!output) throw new Error('Usage: node scripts/compare_native_actions.cjs PREVIOUS_URL UPSTREAM_URL CANDIDATE_URL OUTPUT');
const out=path.resolve(output);
const builds={
    prior:{url:priorURL,bundle:process.env.COMPARE_BASELINE_BUNDLE},
    upstream:{url:upstreamURL},
    candidate:{url:candidateURL,bundle:process.env.COMPARE_CANDIDATE_BUNDLE},
};
async function compare(browser,kind,lang,width) {
    const {url,bundle}=builds[kind];
    const context=await browser.newContext({baseURL:url,viewport:{width,height:width===390?844:900},locale:lang,reducedMotion:'reduce'});
    try {
        const page=await context.newPage();let hits=0;
        if(bundle) await page.route(u=>u.pathname==='/static/js/react/omnibank.js',r=>{hits++;return r.fulfill({path:bundle,contentType:'text/javascript'});});
        if(kind==='candidate' && process.env.COMPARE_CANDIDATE_I18N)await page.route(u=>/^\/static\/i18n\/(fr|en)\.json$/.test(u.pathname),r=>r.fulfill({path:path.resolve(process.env.COMPARE_CANDIDATE_I18N,path.basename(new URL(r.request().url()).pathname)),contentType:'application/json'}));
        // Valid empty ZIP archive, sufficient to check byte-for-byte native downloads.
        const zip=Buffer.alloc(22);zip.writeUInt32LE(0x06054b50);
        const requests=[];
        await page.route(u=>['/api/backup/download','/api/backup/download-all'].includes(u.pathname),r=>{
            requests.push(new URL(r.request().url()).pathname);
            return r.fulfill({body:zip,contentType:'application/zip'});
        });
        await page.route(u=>u.pathname==='/api/bank-sync/connections',r=>r.fulfill({json:[{id:301,backend:'fixture_bank',label:'Bank fixture',last_sync_status:'error',last_error:'LOCAL-DIAGNOSTIC'}]}));
        await openApp(page,{version:(await(await page.request.get('/api/version')).json()).version});
        await page.evaluate(lang=>window.app.setLanguage(lang),lang);await dismissOverlays(page);
        const dest=path.join(out,'native-pairs');await fs.mkdir(dest,{recursive:true});
        async function capture(id,locator){await locator.screenshot({path:path.join(dest,kind+'-'+id+'-'+lang+'-'+width+'.png'),animations:'disabled'});}
        await page.evaluate(()=>window.app.loadView('config'));await page.locator('#configTabsBar [data-tab=data]').click();
        const backup=page.locator('[data-i18n=btn_download_backup]').first().locator('..');
        const global=page.locator('[data-i18n=profiles_backup_all]').first().locator('..');
        await capture('downloads',backup.locator('..'));
        for(const [button,endpoint,prefix,gesture] of [[backup,'/api/backup/download','omnibank_backup_','key'],[global,'/api/backup/download-all','omnibank_GLOBAL_backup_','pointer']]){
            const [download]=await Promise.all([page.waitForEvent('download'),gesture==='key'?button.press('Enter'):button.click()]);
            assert.ok(download.suggestedFilename().toLowerCase().startsWith(prefix.toLowerCase()));
            assert.deepEqual(await fs.readFile(await download.path()),zip);assert.equal(requests.at(-1),endpoint);
            await expect(page.locator('body > a[download]')).toHaveCount(0);
        }
        async function openBank(){
            await dismissOverlays(page);await page.evaluate(()=>window.app.loadView('bank_sync'));
            await page.evaluate(()=>window.BankSyncView.loadConnections());
            const card=page.locator('.bank-connection-item').filter({hasText:'Bank fixture'});
            await expect(card).toContainText('LOCAL-DIAGNOSTIC');
            return card;
        }
        const card=await openBank();
        await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.nativeCopy=text;}}}));
        await card.locator('button.btn-diag-action').first().click();
        await expect.poll(()=>page.evaluate(()=>window.nativeCopy)).toContain('LOCAL-DIAGNOSTIC');
        await capture('clipboard',card);
        const label=await card.locator('h4').innerText();await page.reload();const cold=await openBank();
        assert.equal(await cold.locator('h4').innerText(),label);
        if(bundle) assert.ok(hits>=2,'Expected the selected bundle on initial navigation and reload');
        console.log('PASS',kind,lang,width);
    } finally {await context.close();}
}
(async()=>{const b=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || undefined});try{for(const width of [1440,390])for(const lang of ['fr','en'])for(const kind of ['prior','upstream','candidate'])await compare(b,kind,lang,width);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
