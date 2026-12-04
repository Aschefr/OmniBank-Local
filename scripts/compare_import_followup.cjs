const {chromium,expect} = require(process.cwd()+'/node_modules/@playwright/test');
const {openApp} = require(process.cwd()+'/e2e/helpers/page_objects');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');

const [prior,candidate,upstream,output] = process.argv.slice(2);
const builds = [['prior',19052,prior],['candidate',19054,candidate],['upstream',19053,upstream]];
const fixture={csv_id:'tram-import-proof',description:'Tram import proof',date_operation:'2026-03-01',amount:12.35,raw_amount:-12.35};
const preview={accounts:[{account_name:'Fixture',transactions:[fixture]}]};

async function testCase(browser,[build,port,root],lang,width) {
 const context=await browser.newContext({baseURL:'http://127.0.0.1:'+port,viewport:{width,height:width===390?844:900}});
 try {
    const hashes={};
    const scripts=build==='upstream'?['static/js/views/import_wizard.js','static/js/views/all_operations.js']:['static/js/react/omnibank.js'];
    for (const asset of ['static/index.html',...scripts]) {
        const body=await fs.readFile(path.join(root,asset));
        hashes[asset]=createHash('sha256').update(body).digest('hex');
        await context.route(url=>url.pathname===(asset==='static/index.html'?'/':'/'+asset),route=>route.fulfill({body,contentType:asset.endsWith('.html')?'text/html; charset=utf-8':'text/javascript'}));
    }
    const page=await context.newPage(), ai=[], failed=[]; page.setDefaultTimeout(8000); console.log('CASE',build,lang,width);
    let direct=0, inspected=0;
    const endpoint='/api/ai/import_csv';
    page.on('requestfailed',request=>{if(new URL(request.url()).pathname===endpoint)failed.push(request.failure()?.errorText);});
    await page.addInitScript(()=>localStorage.setItem('omni_profile_id','default'));
    await page.route(url=>url.pathname==='/api/csv/import_to_pending',route=>{
        direct++;
        return route.fulfill({status:422,json:{detail:'Synthetic import retry fixture'}});
    });
    await page.route(url=>url.pathname==='/api/csv/inspect_file',route=>{
        inspected++;
        return route.fulfill({json:{sections:['section-one','section-two'],recommended_section:'section-one',confidence:25}});
    });
    await page.route(url=>url.pathname===endpoint,async route=>{
        let release;
        const response=new Promise(resolve=>{release=resolve;});
        ai.push({release,payload:route.request().postData()});
        await response;
        await route.fulfill({json:{...preview,file_balance:12.35}}).catch(()=>{});
    });
    await page.route('**/api/bank-sync/last-statement?*',route=>route.fulfill({json:{...preview,updated_at:'2026-03-02T12:00:00Z',total_count:1}}));
    await page.route('**/api/bank-sync/re-evaluate-preview',route=>route.fulfill({json:route.request().postDataJSON()}));
    await openApp(page,{version:build==='upstream'?'1.15.0':'1.13.0'});
    await page.evaluate(async language=>{
        await window.app.setLanguage(language);
        window.app.config.enable_ai='true';
        await window.app.loadView('all_operations');
    },lang);
    const launcher=page.locator('#btnImportStatement');
    const revealLauncher=async()=>{if (!(await launcher.isVisible())) await page.locator('#historyHeader .mobile-actions-toggle').click();};
    const activateLauncher=async()=>{await revealLauncher();await launcher.click();};
    const modal=page.locator('#importDataModal');
    const shot=(locator,state)=>locator.screenshot({path:path.join(output,[build,lang,width,state].join('-')+'.png'),animations:'disabled'});
    const upload=async()=>{
        const picker=page.locator('#globalCsvFileInput');
        await picker.evaluate(node=>{node.dataset.proofPicked='false';node.addEventListener('click',()=>{node.dataset.proofPicked='true';},{once:true});});
        await activateLauncher();
        await expect(picker).toHaveAttribute('data-proof-picked','true');
        await picker.setInputFiles({name:'fixture.csv',mimeType:'text/csv',buffer:Buffer.from('date;amount\n2026-03-01;-12.35')});
        await expect(modal.locator('#importDataDesc')).toContainText('Synthetic import retry fixture');
    };
    const startAI=async count=>{
        await modal.locator('#importDataDesc button').click();
        await expect.poll(()=>ai.length).toBe(count);
        await expect(launcher).toHaveClass(/btn-ai-working/);
        await expect(modal.locator('#btnImportHide')).toBeVisible();
        assert.match(ai.at(-1).payload,/fixture\.csv/);
    };

    console.log('UPLOAD',build,lang,width); await upload();
    await expect(modal.locator('#importAccountSelect')).toBeVisible();
    await expect(modal.locator('#importAccountSelect option')).toHaveCount(1);
    await expect(modal.locator('#importAccountSelect')).toHaveValue('');
    await expect(modal.locator('#importSectionSelect')).toBeHidden();
    assert.equal(inspected,0);
    await shot(modal.locator('.modal'),'direct-error');
    await modal.locator('#btnAnalyzeDirect').click();
    await expect.poll(()=>direct).toBe(2);
    await expect(modal.locator('#importDataDesc')).toContainText('Synthetic import retry fixture');

    console.log('CANCEL',build,lang,width); await startAI(1);
    await modal.locator('#btnImportCancel').click();
    await expect.poll(()=>failed.length).toBe(1);
    await expect(modal).toBeHidden();
    await expect(launcher).not.toHaveClass(/btn-ai-working/);
    ai[0].release();

    console.log('UPLOAD',build,lang,width); await upload();
    console.log('REOPEN',build,lang,width); await startAI(2);
    await shot(modal.locator('.modal'),'ai-loading');
    await modal.locator('#btnImportHide').click();
    await expect(modal).toBeHidden();
    await expect(launcher).toHaveClass(/btn-ai-working/);
    await activateLauncher();
    await expect(modal).toBeVisible();
    assert.equal(ai.length,2);
    await modal.locator('#btnImportHide').click();
    await expect(modal).toBeHidden();
    ai[1].release();
    await expect(launcher).toHaveClass(/btn-ai-ready/);
    await revealLauncher();
    await shot(launcher,'background-ready');
    await activateLauncher();
    await expect(launcher).not.toHaveClass(/btn-ai-ready/);
    const review=page.locator('#bankSyncReviewModal');
    await expect(review).toBeVisible();
    await expect(review.locator('#bankSyncReviewBody')).toContainText('Tram import proof');
    await shot(review.locator('.review-modal-card'),'completed-review');
    console.log('PASS',build,lang,width);
    return {build,lang,width,hashes,heuristicRequests:direct,aiRequests:ai.length,cancelledRequests:failed,
        destinationPlaceholderOnly:true,sectionVisible:false,sectionInspectionRequests:inspected,backgroundReopens:['working','ready']};
 } finally {await context.close();}
}

(async()=>{
 await fs.mkdir(output,{recursive:true});
 const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'msedge'});
 try {
    const results=[];
    for (const build of builds) {
        for (const [lang,width] of [['fr',1440],['fr',390],['en',1440],['en',390]]) {
            results.push(await testCase(browser,build,lang,width));
            await fs.writeFile(path.join(output,'results.json'),JSON.stringify(results,null,2));
        }
    }
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

