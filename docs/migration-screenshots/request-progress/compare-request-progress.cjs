const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const assert = require('node:assert/strict');
const {chromium,expect} = require(process.cwd() + '/node_modules/@playwright/test');
const {openApp,dismissOverlays} = require(process.cwd() + '/e2e/helpers/page_objects');

const [prior,candidate,upstream,output] = process.argv.slice(2);
const builds = [
    ['prior',19051,prior,'1.13.0'],
    ['candidate',19052,candidate,'1.13.0'],
    ['upstream',19053,upstream,'1.15.0'],
];
const sha = buffer => createHash('sha256').update(buffer).digest('hex');

async function pin(context,root,name) {
    const hashes = {};
    const assets = [['html','/', 'static/index.html','text/html; charset=utf-8']];
    if (name === 'upstream') assets.push(['javascript','/static/js/common.js','static/js/common.js','text/javascript']);
    else assets.push(['javascript','/static/js/react/omnibank.js','static/js/react/omnibank.js','text/javascript']);
    for (const [key,url,file,contentType] of assets) {
        const body = await fs.readFile(path.join(root,file));
        hashes[key]=sha(body);
        await context.route(request=>request.pathname===url,route=>route.fulfill({body,contentType}));
    }
    return hashes;
}

async function verify(browser, name, port, source, version, language, width) {
    const context = await browser.newContext({baseURL:'http://127.0.0.1:'+port,viewport:{width,height:width===390?844:900},reducedMotion:'reduce'});
    try {
        const hashes = await pin(context,source,name);
        const page = await context.newPage();
        await page.addInitScript(()=>{localStorage.setItem('omni_profile_id','default');});
        const bar=page.locator('#globalProgressBar');
        let bootRequested=false;
        let continueBoot;
        const bootGate=new Promise(resolve=>{continueBoot=resolve;});
        const holdBoot=async route=>{bootRequested=true;await bootGate;return route.continue();};
        await page.route(url=>url.pathname==='/api/config/',holdBoot);
        await openApp(page,{autoDismiss:false,version});
        await expect.poll(()=>bootRequested).toBe(true);
        await expect(page.locator('#appInitLoader')).toBeVisible();
        await page.evaluate(()=>window.GlobalProgress.start());
        await page.waitForTimeout(160);
        await expect(bar.locator('xpath=self::*[contains(@class,"is-active")]')).toHaveCount(0);
        await page.evaluate(()=>window.GlobalProgress.done());
        continueBoot();
        await dismissOverlays(page);
        await expect(page.locator('#appInitLoader')).toBeHidden();
        await page.evaluate(lang=>window.app.setLanguage(lang),language);
        await expect.poll(()=>page.evaluate(()=>window.GlobalProgress._activeCount)).toBe(0);
        await page.waitForTimeout(780);

        const clockBase=new Date('2026-12-03T19:00:00Z');
        await page.clock.install({time:clockBase});
        await page.clock.pauseAt(new Date(+clockBase+1000));
        const tick=ms=>page.clock.runFor(ms);
        const read=()=>bar.evaluateAll(nodes=>nodes.length ? {phase:nodes[0].className,width:parseFloat(nodes[0].style.width)} : null);
        const phase=async (state,widthValue)=>{
            const expected = {phase:'global-progress-bar'+(state?' is-'+state:''),width:widthValue};
            await expect.poll(read).toEqual(expected);
            return expected;
        };
        const states=[];
        const start=()=>page.evaluate(()=>window.GlobalProgress.start());
        const done=()=>page.evaluate(()=>window.GlobalProgress.done());
        const isActive=()=>bar.evaluateAll(nodes=>nodes.some(node=>node.classList.contains('is-active')));
        await start();
        await tick(119);
        assert.equal(await isActive(),false);
        await done();
        await tick(180);
        assert.equal(await isActive(),false);

        let releaseRequest;
        let requestHits=0;
        const gate=new Promise(resolve=>{releaseRequest=resolve;});
        await page.route('**/api/request-progress-proof/**',async route=>{
            requestHits++;
            if (!route.request().url().endsWith('/silent')) await gate;
            return route.fulfill({json:{ok:true}});
        });
        await page.evaluate(async ()=>{await fetch('/api/request-progress-proof/silent',{headers:{'X-Silent':'true'}});});
        assert.equal(await page.evaluate(()=>window.GlobalProgress._activeCount),0);
        assert.equal(await isActive(),false);
        await page.evaluate(()=>{window.progressProofRequest=fetch('/api/request-progress-proof/tracked');});
        await expect.poll(()=>requestHits).toBe(2);
        await tick(119);
        assert.equal(await isActive(),false);
        await tick(1);
        states.push(await phase('active',18));
        await page.addStyleTag({content:'#globalProgressBar{animation:none!important;transition:none!important}'});
        const crop = stage=>page.screenshot({path:path.join(output,name+'-'+language+'-'+width+'-'+stage+'.png'),clip:{x:0,y:0,width,height:64}});
        await crop('active');
        await start();
        releaseRequest();
        await page.evaluate(()=>window.progressProofRequest);
        assert.equal(await page.evaluate(()=>window.GlobalProgress._activeCount),1);
        await tick(179);
        states.push(await phase('active',18));
        await tick(1);
        states.push(await phase('active',26.04));
        await done();
        await tick(179);
        states.push(await phase('active',26.04));
        await tick(1);
        states.push(await phase('active',100));
        await crop('completed');
        await tick(180);
        states.push(await phase('done',100));
        await tick(400);
        states.push(await phase('',0));
        await crop('reset');
        const style=await bar.evaluate(node=>({body:node.parentNode===document.body,position:getComputedStyle(node).position,pointer:getComputedStyle(node).pointerEvents}));
        assert.deepEqual(style,{body:true,position:'fixed',pointer:'none'});
        console.log('PASS',name,language,width);
        return {name,language,width,hashes,states};
    } finally {
        await context.close();
    }
}

(async()=>{
    await fs.mkdir(output,{recursive:true});
    const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'msedge'});
    try {
        const results=[];
        for (const [name,port,source,version] of builds) {
            for (const language of ['fr','en']) for (const width of [1440,390]) {
                results.push(await verify(browser,name,port,source,version,language,width));
                await fs.writeFile(path.join(output,'results.json'), JSON.stringify(results,null,2));
            }
        }
    } finally {
        await browser.close();
    }
})().catch(error=>{console.error(error);process.exitCode=1;});

