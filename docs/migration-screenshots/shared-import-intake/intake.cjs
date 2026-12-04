const exactAssets=require('./exact-assets.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,expect}=require(process.cwd()+'/node_modules/@playwright/test');
const {openApp,dismissOverlays}=require(process.cwd()+'/e2e/helpers/page_objects');
(async()=>{
 const browser=await chromium.launch({channel:'msedge'}), records=[];
 try {
  for(const [port,revision] of [[19041,'bank-before'],[19042,'intake-after']]) for(const lang of ['fr','en']) for(const width of [390,1440]){
   const ctx=await browser.newContext({baseURL:'http://127.0.0.1:'+port,viewport:{width,height:width===390?844:900}});
   try {
    const assets=await exactAssets(ctx,port);const page=await ctx.newPage(),posts=[]; page.on('pageerror',error=>console.error(revision,lang,width,error.message));
    await page.addInitScript(()=>localStorage.setItem('omni_profile_id','default'));
    await page.route('**/api/csv/import_to_pending',route=>{
      posts.push(route.request().postDataBuffer().toString());return route.fulfill({status:422,json:{detail:'Local statement intake fixture'}});
    });
    await openApp(page,{version:revision==='b077853d'?'1.15.0':'1.13.0'});
    await page.evaluate(l=>window.app.setLanguage(l),lang);
    await page.evaluate(()=>window.app.loadView('accounts'));
    const file={name:'fixture.csv',mimeType:'text/csv',buffer:Buffer.from('date;amount\n2026-03-01;-12.35')};
    const picker=page.locator('#globalCsvFileInput');
    for(let i=0;i<2;i++){
     await picker.setInputFiles(file);
     await expect(page.locator('#importDataDesc')).toContainText('Local statement intake fixture');
     await expect.poll(()=>posts.length).toBe(i+1);
     await expect(picker).toHaveValue('');
    }
    assert(posts.every(p=>p.includes('fixture.csv')&&p.includes('-12.35')));
    await expect(page.locator('#importDataTable')).toBeHidden();
    const item={csv_id:'tram-case',description:'Tram proof',date_operation:'2026-03-01',amount:12.35,raw_amount:-12.35};
    await page.route('**/api/bank-sync/last-statement?*',r=>r.fulfill({json:{accounts:[{account_name:'Fixture',transactions:[item]}],updated_at:'2026-03-02T12:00:00Z',total_count:1}}));
    await page.route('**/api/bank-sync/re-evaluate-preview',r=>r.fulfill({json:r.request().postDataJSON()}));
    const dest=path.join(__dirname,'intake-evidence');fs.mkdirSync(dest,{recursive:true});
    await page.locator('#importDataModal .modal').screenshot({path:path.join(dest,revision+'-'+lang+'-'+width+'-error.png')});
    await page.evaluate(async()=>{await window.ImportWizard.renderImportTable([{date:'2026-03-01',description:'Market',amount:'-12.35'},{date:'2026-03-02',description:'Train',amount:'-1.05'}]);});
    const amt=page.locator('.import-amt').first();
    await amt.fill('-18.75');
    await page.locator('.import-date').first().fill('2026-03-05');
    await page.locator('.import-desc').first().fill('Market <A>');
    await page.locator('.import-desc').first().blur();
    await expect(amt).toHaveValue('-18.75');
    await page.locator('#importDataModal .modal').screenshot({path:path.join(dest,revision+'-'+lang+'-'+width+'-controller-preview.png')});
    await page.unroute('**/api/csv/import_to_pending');
await page.route('**/api/csv/import_to_pending',route=>route.fulfill({json:{file_balance:0,accounts:[{account_name:'Fixture',transactions:[item]}]}}));
await picker.setInputFiles(file);
await expect(page.locator('#bankSyncReviewModal')).toBeVisible({timeout:20000});
await expect(page.locator('#importDataModal')).toBeHidden();
await expect(page.locator('#bankSyncReviewBody')).toContainText('Tram proof');
await page.locator('#bankSyncReviewModal .review-modal-card').screenshot({path:path.join(dest,revision+'-'+lang+'-'+width+'-unified-review.png')});
await page.reload();await dismissOverlays(page);assets.verify(true);
await expect(page.locator('#bankSyncReviewModal')).toBeHidden();
await expect.poll(()=>page.evaluate(()=>window.app?.currentView)).toBe('accounts');
records.push({assets:assets.hashes,revision,lang,width,unifiedReview:true,requests:posts.length,nativePickerReset:true,previewReachability:'Explicit controller call renderImportTable after a synthetic failed upload. Normal upload did not display the legacy editor.',previewValues:{amount:'-18.75',date:'2026-03-05',description:'Market <A>'}});
    fs.writeFileSync(path.join(dest,'results.json'),JSON.stringify(records,null,2));console.log('PASS',revision,lang,width);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
