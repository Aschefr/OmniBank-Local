const exactAssets=require('./exact-assets.cjs');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,expect}=require(process.cwd()+'/node_modules/@playwright/test');
const {openApp,dismissOverlays}=require(process.cwd()+'/e2e/helpers/page_objects');
(async()=>{
 const root=path.join(__dirname,'ownership-browser');await fs.mkdir(root,{recursive:true});
 const browser=await chromium.launch({channel:'msedge'}), out=[];
 try{
  for(const [lang,width] of [['fr',1440],['fr',390],['en',1440],['en',390]]){
   const c=await browser.newContext({baseURL:'http://127.0.0.1:19042',viewport:{width,height:width===390?844:900}});
   try{
    const assets=await exactAssets(c,19042);const p=await c.newPage(),writes=[];
    p.on('pageerror',error=>console.error('pageerror',error.message));
    p.on('console',m=>{if(m.type()==='error')console.error('console',m.text());});
    await p.addInitScript(()=>localStorage.setItem('omni_profile_id','default'));
    const item={csv_id:'tram-case',description:'Tram fixture',date_operation:'2026-03-01',amount:12.35,raw_amount:-12.35};
    await p.route('**/api/csv/import_to_pending',r=>r.fulfill({json:{file_balance:0,accounts:[{account_name:'Fixture',transactions:[item]}]}}));
    await p.route('**/api/bank-sync/last-statement?*',r=>r.fulfill({json:{accounts:[{account_name:'Fixture',transactions:[item]}],updated_at:'2026-03-02T12:00:00Z',total_count:1}}));
    await p.route('**/api/bank-sync/re-evaluate-preview',r=>{writes.push(r.request().postDataJSON());return r.fulfill({json:r.request().postDataJSON()});});
    await p.route('**/api/csv/save_account_mapping',r=>r.fulfill({json:{ok:true}}));
    await openApp(p);assets.verify();
    await p.evaluate(l=>window.app.setLanguage(l),lang);
    await p.evaluate(()=>{window.app.accounts=[{id:17,name:'Fixture account',balance:0}];});
    const picker=p.locator('#globalCsvFileInput');
    await picker.setInputFiles({name:'fixture.csv',mimeType:'text/csv',buffer:Buffer.from('date;amount\n2026-03-01;-12.35')});
    const review=p.locator('#bankSyncReviewModal');
    await expect(review).toBeVisible({timeout:20000});
    await expect(p.locator('#importDataModal')).toBeHidden();
    await expect(review.locator('#bankSyncReviewBody')).toContainText('Tram fixture');
    await review.locator('#reviewCsvAccountSelect').selectOption('17');
    await expect.poll(()=>writes.filter(preview=>preview.accounts[0].account_id===17).length).toBe(1);
    assert.equal(writes.at(-1).accounts[0].account_id,17);
    const button=review.locator('#btnSyncFilterAll');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed','true');
    const scores=review.locator('#btnSyncToggleScores');
    await scores.click();
    await expect(scores).toHaveAttribute('aria-pressed','true');
    await p.screenshot({path:path.join(root,lang+'-review-'+width+'.png')});
    await review.locator('#btnReviewModeStatement').click();
    await expect(review).toHaveClass(/mode-statement/);
    await expect(review.locator('#syncCheckAll')).toBeDisabled();
    await expect(review.locator('#btnCommitSync')).toBeHidden();
    await review.locator('#btnReviewModePending').click();
    await expect(review).toHaveClass(/mode-pending/);
    await review.locator('.review-btn-cancel').click();
    await expect(review).toBeHidden();
    out.push({lang,width,source:'normal file input',accountAssignment:17,matchedModes:true,filtered:true,scores:true});
    await fs.writeFile(path.join(root,'results.json'),JSON.stringify(out,null,2));console.log('PASS mounted review ownership',lang,width);
   }finally{await c.close();}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
