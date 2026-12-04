const exactAssets=require('./exact-assets.cjs');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,expect}=require(process.cwd()+'/node_modules/@playwright/test');
const {openApp,dismissOverlays}=require(process.cwd()+'/e2e/helpers/page_objects');
(async()=>{
 const folder=path.join(__dirname,'csv-previous');await fs.mkdir(folder,{recursive:true});
 const browser=await chromium.launch({channel:'msedge'}), results=[];
 try {
  for (const lang of ['fr','en']) for(const width of [1440,390]){
   const cases=await Promise.all([19042,19043].map(async(port,i)=>{
    const side=i?'after':'before',context=await browser.newContext({baseURL:'http://127.0.0.1:'+port,viewport:{width,height:width===390?844:900},acceptDownloads:true});
    try {
     const assets=await exactAssets(context,port);const page=await context.newPage();await page.addInitScript(()=>localStorage.setItem('omni_profile_id','default'));await openApp(page);
     await page.evaluate(l=>window.app.setLanguage(l),lang);await page.evaluate(()=>window.app.loadView('config'));
     const label=key=>page.evaluate(k=>window.i18n.t(k),key);
     await page.getByRole('tab',{name:await label('config_tab_data')}).click();
     const open=()=>page.getByRole('button',{name:labelForOpen}).click();
     const labelForOpen=await label('btn_export_csv');
     await open();
     const modal=page.locator('#exportConfigModal'), inputs=modal.getByRole('checkbox');
     await expect(inputs).toHaveCount(17);
     const defaults=await inputs.evaluateAll(nodes=>nodes.map(n=>[n.value,n.parentElement.textContent.trim(),n.checked]));
     await inputs.first().uncheck();
     await modal.locator('.modal').screenshot({path:path.join(folder,'csv-'+lang+'-'+width+'-'+side+'.png')});
     const selected=await inputs.evaluateAll(nodes=>nodes.filter(n=>n.checked).map(n=>n.value));
     await page.evaluate(()=>{
      document.addEventListener('click',event=>{
       const link=event.target.closest('a[download]');
       if(link && new URL(link.href).pathname==='/api/csv/export')window.clickedCsvExport=link.href;
      },true);
     });
     const [download]=await Promise.all([page.waitForEvent('download'),modal.locator('.btn-primary').click()]);await expect(modal).toBeHidden();
     const url=new URL(await page.evaluate(()=>window.clickedCsvExport));
     assert.equal(url.searchParams.get('cols'),selected.join(','));
     const csv=await fs.readFile(await download.path(),'utf8');
     if (csv.trim()) assert.equal(csv.replace(/^\uFEFF/,'').split(/\r?\n/,1)[0],selected.join(';'));
     await open();await expect(inputs.first()).toBeChecked();
     await modal.locator('.btn-secondary').click();await expect(modal).toBeHidden();
     await page.reload();await dismissOverlays(page);assets.verify(true);
     await expect.poll(()=>page.evaluate(()=>window.app?.currentView)).toBe('config');
     await page.getByRole('tab',{name:await label('config_tab_data')}).click();await open();
     await expect(inputs).toHaveCount(17);await expect(inputs.first()).toBeChecked();
     return {defaults,selected,filename:download.suggestedFilename(),csv};
    } finally {await context.close();}
   }));
   assert.deepEqual(cases[0],cases[1]);results.push({lang,width,...cases[1]});
   await fs.writeFile(path.join(folder,'results.json'),JSON.stringify(results,null,2));console.log('PASS CSV previous/current',lang,width);
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
