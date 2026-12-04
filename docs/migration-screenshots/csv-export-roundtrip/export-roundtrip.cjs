const exactAssets=require('./exact-assets.cjs');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,expect}=require(process.cwd()+'/node_modules/@playwright/test');
const {openApp,dismissOverlays}=require(process.cwd()+'/e2e/helpers/page_objects');

(async()=>{
 const dir=path.join(__dirname,'export-evidence');
 await fs.mkdir(dir,{recursive:true});
 const source=await fs.readFile(path.join(process.cwd(),'tests/fixtures/migration_balances.csv'));
 let csv=source;
 const browser=await chromium.launch({channel:'msedge'}), runs=[];
 try {
  for(const [index,port] of [19046,19047].entries()){
   const context=await browser.newContext({baseURL:'http://127.0.0.1:'+port,viewport:index===0?{width:1440,height:900}:{width:390,height:844},acceptDownloads:true});
   try {
    const assets=await exactAssets(context,port);const page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('omni_profile_id','default'));
    await openApp(page);
    const imported=await page.request.post('/api/csv/import',{multipart:{file:{name:'balances.csv',mimeType:'text/csv',buffer:csv}}});
    assert(imported.ok(),await imported.text());const result=await imported.json();assert.equal(result.imported,3);assert.equal(result.skipped,0);
    const accounts=await (await page.request.get('/api/accounts/')).json();
    const balances=Object.fromEntries(accounts.map(a=>[a.name,Number(a.current_balance).toFixed(2)]));
    assert.deepEqual(balances,{'Compte test':'1032.45','Livret test':'200.05'});
    const lang=index===0?'fr':'en';
    await page.evaluate(l=>window.app.setLanguage(l),lang);
    await page.evaluate(()=>window.app.loadView('config'));
    await page.getByRole('tab',{name:await page.evaluate(()=>window.i18n.t('config_tab_data'))}).click();
    const text=await page.evaluate(()=>window.i18n.t('btn_export_csv'));
    const trigger=page.getByRole('button',{name:text});
    await trigger.click();
    const dialog=page.locator('#exportConfigModal');
    const boxes=dialog.getByRole('checkbox');
    await expect(boxes).toHaveCount(17);
    await boxes.first().uncheck();
    await page.evaluate(()=>window.ConfigView.exportCSV());
    await expect(boxes.first()).toBeChecked();
    await dialog.screenshot({path:path.join(dir,lang+'-csv-columns.png')});
    await page.evaluate(()=>{
     document.addEventListener('click',event=>{
      const link=event.target.closest('a[download]');
      if(link && new URL(link.href).pathname==='/api/csv/export')window.browserExportUrl=link.href;
     },true);
    });
    const [download]=await Promise.all([page.waitForEvent('download'),dialog.locator('.btn-primary').click()]);
    const columnNames=new URL(await page.evaluate(()=>window.browserExportUrl)).searchParams.get('cols').split(',');
    assert.equal(columnNames.length,17);
    const file=path.join(dir,'export-pass-'+(index+1)+'.csv');
    await download.saveAs(file);
    const exported=await fs.readFile(file);
    if(index===1)assert.deepEqual(exported,csv);
    const reference=await page.request.get('/api/csv/export');
    assert(reference.ok());assert.deepEqual(exported,await reference.body());
    await page.reload();await dismissOverlays(page);assets.verify(true);
    const cold=await (await page.request.get('/api/accounts/')).json();
    assert.deepEqual(Object.fromEntries(cold.map(a=>[a.name,Number(a.current_balance).toFixed(2)])),balances);
    runs.push({assets:assets.hashes,lang,viewport:page.viewportSize(),file:path.basename(file),bytes:exported.length,balances,columnNames,imported:result.imported,byteIdenticalToDefaultExport:true,byteIdenticalToPreviousExport:index===1});
    csv=exported;
   }finally{await context.close();}
  }
  await fs.writeFile(path.join(dir,'roundtrip.json'),JSON.stringify(runs,null,2));
  console.log('PASS 2 isolated profiles, 3 rows per pass, byte-identical export, balances 1032.45 and 200.05');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
