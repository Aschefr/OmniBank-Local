// Compare two running local builds backed by separate copies of the same test database.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');
const { openApp, dismissOverlays } = require('../e2e/helpers/page_objects');

const [baseline, candidate, output] = process.argv.slice(2);
if (!baseline || !candidate || !output) throw new Error('Usage: node scripts/compare_frontends.cjs BASE_URL NEW_URL OUTPUT_DIR');

async function compareRouteAppearance(pages,pairs,id,width,lang) {
    const status=url=>url.pathname==='/api/autopilot/status';
    const labels=await Promise.all(pages.map(async (page,index)=>{
        const response=await page.request.get('/api/autopilot/status');
        assert.ok(response.ok());
        const fixture={...await response.json(),review_queue_count:5,unseen_review_count:2};
        let reads=0;
        await page.route(status,route=>{reads++;return route.fulfill({json:fixture});});
        await page.evaluate(async ()=>{
            await window.app.loadView('dashboard');
            window.app.config.enable_ai='false';
            window.app.config.enable_simulator='false';
            window.app.updateNavToggles();
            window.API._invalidateInflight();
            await window.app.updateAutopilotBadge();
        });
        for(const name of ['chat','simulator']) {
            await expect(page.locator('.main-nav [data-view="'+name+'"]')).toHaveClass(/is-hidden/);
            await expect(page.locator('.mobile-nav [data-view="'+name+'"]')).toHaveClass(/is-hidden/);
        }
        const pilot=page.locator('.mobile-nav [data-view="autopilot"]');
        await expect.poll(async()=>{
            await page.evaluate(async()=>{window.API._invalidateInflight(); await window.app.updateAutopilotBadge();});
            return pilot.getAttribute('title');
        }).toMatch(/2/);
        assert.ok(reads>0,'Badge requested the intercepted status');
        const title=await pilot.getAttribute('title');
        if((index===1 || process.env.COMPARE_BASELINE_I18N) && lang==='en') assert.match(title,/2 new transaction/);
        else assert.match(title,/2 nouvelle/);
        if(width===390) await page.locator('.tabbar-more').click();
        return title;
    }));
    if(lang==='fr') assert.equal(labels[0],labels[1]);
    await capturePair(pages,pairs,id+'-filters',width===390?'.mobile-nav':'.main-nav');
    await Promise.all(pages.map(async page=>{
        if(width===390) await page.locator('#sidebarCloseBtn').click();
        await page.evaluate(async ()=>{
            window.app.config.enable_ai='true';
            window.app.config.enable_simulator='true';
            window.app.updateNavToggles();
            await window.app.loadView('autopilot');
            window.API._invalidateInflight();
            await window.app.updateAutopilotBadge();
        });
        const active=page.locator('.main-nav [data-view="autopilot"]');
        await expect(active).toHaveClass(/active/);
        await expect(active).toHaveAttribute('title',/5/);
        await page.reload();
        await dismissOverlays(page);
        await expect(active).toHaveClass(/active/);
        await expect.poll(()=>page.evaluate(()=>window.app.currentView)).toBe('autopilot');
        await page.unroute(status);
    }));
    console.log('PASS',id);
}

async function comparePickerCreation(pages,pairs,id) {
    const endpoint=url=>url.pathname==='/api/categories/';
    const writes=[[],[]];
    await Promise.all(pages.map(async(page,index)=>{
        const response=await page.request.get('/api/categories/');
        assert.ok(response.ok());
        const categories=await response.json();
        await page.route(endpoint,route=>{
            if(route.request().method()==='POST'){
                const payload=route.request().postDataJSON();
                writes[index].push(payload);
                const category={...payload,id:623188,is_closed:false};
                categories.push(category);
                return route.fulfill({json:category});
            }
            return route.fulfill({json:categories});
        });
        await page.evaluate(()=>window.app.loadView('autopilot'));
        await expect.poll(()=>page.evaluate(()=>window.app.currentView)).toBe('autopilot');
        await page.evaluate(()=>window.AutopilotView.openOverrideModal(7,'Transport test','',-12.75));
        await page.locator('#overrideCategory_trigger').click();
        await page.locator('#categoryPickerPopover .cat-picker-new-btn').click();
        await expect(page.locator('#promptInput')).toBeFocused();
        await page.locator('#promptInput').fill('Local 12.75');
    }));
    await capturePair(pages,pairs,id+'-prompt','#inlinePrompt .modal');
    await Promise.all(pages.map(async(page,index)=>{
        await page.locator('#promptInput').press('Enter');
        await expect.poll(()=>writes[index].length).toBe(1);
        assert.equal(writes[index][0].name,'Local 12.75');
        await expect(page.locator('#overrideCategory')).toHaveValue('Local 12.75');
        await expect(page.locator('#overrideAmount')).toHaveValue('12.75');
    }));
    assert.deepEqual(writes[0],writes[1]);
    await capturePair(pages,pairs,id+'-selected','#overrideCategoryContainer');
    await Promise.all(pages.map(async page=>{
        await page.keyboard.press('Escape');
        await page.unroute(endpoint);
        await page.reload();
        await dismissOverlays(page);
    }));
    console.log('PASS',id);
}

async function compareCommonOverlays(pages, pairs, id) {
    const financialText = await Promise.all(pages.map(page => page.evaluate(() => formatCurrency(12.75))));
    assert.equal(financialText[0], financialText[1]);
    await Promise.all(pages.map(async (page,index) => {
        await page.evaluate(value => { window.overlayAnswer = showInlinePrompt('Local',value); }, financialText[index]);
        await expect(page.locator('#promptInput')).toBeFocused();
        await expect(page.locator('#promptInput')).toHaveValue(financialText[index]);
        await page.locator('#promptInput').fill('1250.75');
    }));
    await capturePair(pages,pairs,id+'-prompt','#inlinePrompt .modal');
    await Promise.all(pages.map(async page => {
        await page.locator('#promptInput').press('Enter');
        assert.equal(await page.evaluate(() => window.overlayAnswer),'1250.75');
        await page.evaluate(() => { window.overlayAnswer = showInlinePrompt('Local',''); });
        await page.locator('#promptCancel').click();
        assert.equal(await page.evaluate(() => window.overlayAnswer),null);
        await page.evaluate(() => { window.overlayAnswer = showInlineConfirm('Local','1250.75'); });
        await expect(page.locator('#confirmMessage')).toHaveText('1250.75');
    }));
    await capturePair(pages,pairs,id+'-confirm','#inlineConfirm .modal');
    await Promise.all(pages.map(async page => {
        await page.locator('#confirmOk').press('Enter');
        assert.equal(await page.evaluate(() => window.overlayAnswer),true);
        await page.evaluate(() => {
            window.overlayClicks=0;
            showToast('Local 1250.75','info',60000,{action:{text:'OK',callback:()=>window.overlayClicks++}});
        });
        await expect(page.locator('.app-toast').filter({hasText:'Local 1250.75'})).toBeVisible();
    }));
    await capturePair(pages,pairs,id+'-toast','.app-toast:has-text("Local 1250.75")');
    await Promise.all(pages.map(async page => {
        const notice=page.locator('.app-toast').filter({hasText:'Local 1250.75'});
        await notice.getByRole('button',{name:'OK'}).press('Enter');
        await expect(notice).toHaveCount(0);
        assert.equal(await page.evaluate(()=>window.overlayClicks),1);
        await page.evaluate(()=>showToast('Local 34.58','info',60000));
        const dismissal=page.locator('.app-toast').filter({hasText:'Local 34.58'});
        await dismissal.click();
        await expect(dismissal).toHaveCount(0);
    }));
    console.log('PASS',id);
}

async function compareCategoryDialogs(pages, pairs, id, width) {
    const collection = url => url.pathname === '/api/categories/';
    const deletion = url => url.pathname === '/api/categories/91';
    await Promise.all(pages.map(async page => {
        const rows = ['Bus', 'Train'].map((name, index) => ({id: 91 + index, name, type: 'expense_var', is_closed: false}));
        await page.route(collection, route => route.fulfill({json: rows}));
        await page.route(deletion, route => {
            assert.equal(route.request().method(), 'DELETE');
            assert.equal(new URL(route.request().url()).searchParams.get('reallocate_to'), 'Train');
            rows.splice(0, 1);
            return route.fulfill({json: {action_id: 0}});
        });
        await page.evaluate(async () => {
            await window.app.loadView('history');
            window.API._invalidateInflight();
            await window.app.loadView('categories');
        });
        const row = page.locator('.cat-row').filter({hasText: 'Bus'});
        if (width === 390) {
            await row.locator('.cat-more').click();
            await page.locator('.acc-menu-item.is-danger:visible').click();
        } else {
            await row.locator('.cat-action-btn.btn-danger').focus();
            await page.keyboard.press('Enter');
        }
        await page.locator('#del_reallocate_target').selectOption('Train');
    }));
    await capturePair(pages, pairs, id + '-reallocation', '#catDeleteModal .modal');
    await Promise.all(pages.map(async page => {
        await page.locator('#catDeleteModal .btn-danger').click();
        await expect(page.locator('.cat-row').filter({hasText: 'Bus'})).toHaveCount(0);
        await expect(page.locator('.cat-row').filter({hasText: 'Train'})).toBeVisible();
        await page.reload();
        await dismissOverlays(page);
        await expect(page.locator('.cat-row').filter({hasText: 'Train'})).toBeVisible();
        await expect(page.locator('.cat-row').filter({hasText: 'Bus'})).toHaveCount(0);
        await page.unroute(collection);
        await page.unroute(deletion);
    }));
}

async function compareHistoryActions(pages, pairs, id) {
    const listUrl = url => url.pathname === '/api/history';
    const purgeUrl = url => url.pathname === '/api/history/purge';
    const entries = Array.from({length:51}, (_, index) => ({
        id:index+1, action_type:'UPDATE', entity_type:'transaction', entity_id:index+1,
        user_name:'Camille '+(index+1), timestamp:'2026-02-11T12:00:00', is_undone:false,
        previous_state:JSON.stringify({description:'Transport',amount:12.05}),
        new_state:JSON.stringify({description:'Transport',amount:19.95}),
    }));
    await Promise.all(pages.map(async page => {
        await page.route(listUrl, route => {
            const offset = Number(new URL(route.request().url()).searchParams.get('offset'));
            return route.fulfill({json:entries.slice(offset,offset+50)});
        });
        await page.evaluate(async () => {
            await window.app.loadView('dashboard');
            window.API._invalidateInflight?.();
            await window.app.loadView('history');
        });
        await expect(page.locator('#historyTableBody tr')).toHaveCount(50);
        await page.locator('#btnNextHistory').click();
        await expect(page.locator('#historyTableBody tr')).toHaveCount(1);
        await expect(page.locator('#historyTableBody')).toContainText('Camille 51');
        await expect(page.locator('#btnNextHistory')).toBeDisabled();
        await page.locator('#btnPrevHistory').press('Enter');
        await expect(page.locator('#historyTableBody tr')).toHaveCount(50);
        await expect(page.locator('#btnPrevHistory')).toBeDisabled();
        if (page.viewportSize().width <= 768) {
            await page.locator('#historyPhoneList .plist-more').first().click();
            await expect(page.locator('.phone-sheet, .acc-sheet').first()).toBeVisible();
        }
    }));
    const phone = pages[0].viewportSize().width <= 768;
    await capturePair(pages,pairs,id+'-actions',phone ? '.acc-sheet' : 'div:has(> #btnPrevHistory)');
    await Promise.all(pages.map(async (page,index) => {
        if (phone) await page.keyboard.press('Escape');
        let deletes = 0;
        await page.route(purgeUrl, route => {
            assert.equal(route.request().method(),'DELETE');
            assert.equal(new URL(route.request().url()).searchParams.get('older_than_days'),'90');
            deletes++;
            return route.fulfill({json:{ok:true}});
        });
        try {
            const trigger = page.locator('#mainContent .view-header-toolbar button').first();
            for (const accept of [false,true]) {
                if (index === 0) page.once('dialog', dialog => accept ? dialog.accept() : dialog.dismiss());
                await trigger.click();
                if (index === 1) {
                    const modal = page.locator('#inlineConfirm:visible');
                    await expect(modal).toContainText('90');
                    await modal.locator(accept ? '#confirmOk' : '#confirmCancel').click();
                    await expect(modal).toBeHidden();
                }
                await expect.poll(() => deletes).toBe(Number(accept));
            }
        } finally {
            await page.unroute(purgeUrl);
            await page.unroute(listUrl);
        }
    }));
    console.log('PASS',id);
}

async function compareBackgroundSync(pages, pairs, id) {
    const connections = url => url.pathname === '/api/bank-sync/connections';
    const bankStatus = url => url.pathname === '/api/bank-sync/status';
    const pilotStatus = url => url.pathname === '/api/autopilot/status';
    for (const page of pages) {
        const pilot = await (await page.request.get('/api/autopilot/status')).json();
        const running = () => page.evaluate(() => !!window.syncFixture?.calls && window.BankSyncView?._syncState === 'syncing');
        await page.route(pilotStatus, async route => route.fulfill({json:{...pilot, is_syncing:await running()}}));
        await page.route(bankStatus, async route => route.fulfill({json:{is_running:await running()}}));
        await page.route(connections, route => route.fulfill({json:[
            {id:79, bank_name:'Banque locale', backend_name:'fixture', is_active:true},
        ]}));
    }
    for (const route of ['overview', 'dashboard', 'all_operations', 'bank_sync']) {
        await Promise.all(pages.map(async page => {
            await page.evaluate(route => window.app.loadView(route), route);
            const button = page.locator('#mainContent .overview-bank-sync-btn').first();
            await expect(button).toBeAttached();
            await page.evaluate(() => {
                const bank = window.BankSyncView;
                window.syncFixture = {run:bank.triggerBackgroundSyncNow, connections:bank.connections, calls:0};
                bank.connections = [{id:79, is_active:true}];
                bank.triggerBackgroundSyncNow = () => {
                    ++window.syncFixture.calls;
                    bank.setButtonsState('syncing');
                    bank._updateSyncProgress({total:2, done:1, current:'Banque <locale>', phase:'account', account:'Livret'});
                };
                bank.applySyncButtonsState();
            });
            try {
                if (page.viewportSize().width <= 768 && ['dashboard','all_operations'].includes(route)) {
                    await page.locator('#mainContent .mobile-actions-toggle').click();
                }
                await expect(button).toBeVisible();
                await button.press('Enter');
                await expect(button).toBeDisabled();
                await expect(button).toContainText('Banque <locale> · Livret');
                await expect.poll(() => button.evaluate(el => el.style.getPropertyValue('--sync-progress'))).toBe('50%');
                if (!(await button.isVisible()) && page.viewportSize().width <= 768 && ['dashboard','all_operations'].includes(route)) {
                    await page.locator('#mainContent .mobile-actions-toggle').click();
                }
            } catch (error) {
                throw new Error(route+' background sync: '+error.message, {cause:error});
            }
        }));
        await capturePair(pages,pairs,id+'-'+route,'#mainContent .overview-bank-sync-btn');
        await Promise.all(pages.map(async page => {
            await page.evaluate(() => window.BankSyncView.setButtonsState('success'));
            const button = page.locator('#mainContent .overview-bank-sync-btn').first();
            await expect(button).toHaveClass(/is-success/);
            await button.click();
            await expect.poll(() => page.evaluate(() => window.syncFixture.calls)).toBe(2);
            await page.evaluate(() => {
                const bank = window.BankSyncView;
                bank.triggerBackgroundSyncNow = window.syncFixture.run;
                bank.connections = window.syncFixture.connections;
                bank.setButtonsState('idle');
                delete window.syncFixture;
            });
        }));
    }
    await Promise.all(pages.map(async page => {
        for (const endpoint of [connections, bankStatus, pilotStatus]) await page.unroute(endpoint);
        await page.reload();
        await dismissOverlays(page);
    }));
    console.log('PASS',id);
}

async function compareBankDialogs(pages,pairs,id) {
    const snapshots=await Promise.all(pages.map(async page=>{
        await page.evaluate(()=>window.app.loadView('bank_sync'));
        const values=await inspect(page,'bank_sync');
        await page.evaluate(()=>{
            window.vaultAnswer='pending';
            void window.BankSyncView.promptMasterPassword(null,null,true)
                .then(value=>{window.vaultAnswer=value;});
        });
        await expect(page.locator('#masterPwModalInput')).toBeVisible();
        return values;
    }));
    assert.deepEqual(snapshots[0],snapshots[1]);
    await capturePair(pages,pairs,id+'-vault','#masterPasswordModal > :first-child');
    await Promise.all(pages.map(async(page,index)=>{
        await page.locator('#masterPasswordModal button').first().click();
        await expect.poll(()=>page.evaluate(()=>window.vaultAnswer)).toBe(null);
        await page.evaluate(()=>{
            window.confirmation='pending';
            void window.BankSyncView.confirmAction('Remove local test connection','Confirmation only')
                .then(value=>{window.confirmation=value;});
        });
        await expect(page.locator('#confirmDeleteTitle')).toHaveText('Remove local test connection');
        await expect(page.locator('#confirmDeleteModal')).toBeVisible();
    }));
    await capturePair(pages,pairs,id+'-confirm','#confirmDeleteModal > :first-child');
    await Promise.all(pages.map(async(page,index)=>{
        await page.locator('#confirmDeleteModal button').first().click();
        await expect.poll(()=>page.evaluate(()=>window.confirmation)).toBe(false);
        await page.evaluate(async ()=>{
            class FixtureStream extends EventTarget {
                close(){window.streamClosed=true;}
            }
            const OriginalStream=window.EventSource;
            try {
                window.streamClosed=false;
                window.EventSource=FixtureStream;
                await window.BankSyncView.startSyncStream(97,null);
                window.BankSyncView.eventSource.dispatchEvent(new MessageEvent('progress',{data:JSON.stringify({step:'auth',message:'Canal 125.75'})}));
            } finally {window.EventSource=OriginalStream;}
        });
        await expect(page.locator('#syncProgressMsg')).toHaveText('Canal 125.75');
    }));
    await capturePair(pages,pairs,id+'-progress','#syncProgressModal > :first-child');
    await Promise.all(pages.map(async(page,index)=>{
        await page.locator('#syncProgressModal button').click();
        await expect(page.locator('#syncProgressModal')).toBeHidden();
        assert.equal(await page.evaluate(()=>window.streamClosed),true);
        await page.evaluate(()=>window.app.loadView('history'));
        await page.evaluate(()=>window.app.loadView('bank_sync'));
        assert.deepEqual(await inspect(page,'bank_sync'),snapshots[index]);
        await page.reload();
        await dismissOverlays(page);
        assert.deepEqual(await inspect(page,'bank_sync'),snapshots[index]);
    }));
    console.log('PASS',id);
}

async function compareBankDialogs(pages,pairs,id) {
    const snapshots=await Promise.all(pages.map(async page=>{
        await page.evaluate(()=>window.app.loadView('bank_sync'));
        const values=await inspect(page,'bank_sync');
        await page.evaluate(()=>{
            window.vaultAnswer='pending';
            void window.BankSyncView.promptMasterPassword(null,null,true)
                .then(value=>{window.vaultAnswer=value;});
        });
        await expect(page.locator('#masterPwModalInput')).toBeVisible();
        return values;
    }));
    assert.deepEqual(snapshots[0],snapshots[1]);
    await capturePair(pages,pairs,id+'-vault','#masterPasswordModal > :first-child');
    await Promise.all(pages.map(async(page,index)=>{
        await page.locator('#masterPasswordModal button').first().click();
        await expect.poll(()=>page.evaluate(()=>window.vaultAnswer)).toBe(null);
        await page.evaluate(()=>{
            window.confirmation='pending';
            void window.BankSyncView.confirmAction('Remove local test connection','Confirmation only')
                .then(value=>{window.confirmation=value;});
        });
        await expect(page.locator('#confirmDeleteTitle')).toHaveText('Remove local test connection');
        await expect(page.locator('#confirmDeleteModal')).toBeVisible();
    }));
    await capturePair(pages,pairs,id+'-confirm','#confirmDeleteModal > :first-child');
    await Promise.all(pages.map(async(page,index)=>{
        await page.locator('#confirmDeleteModal button').first().click();
        await expect.poll(()=>page.evaluate(()=>window.confirmation)).toBe(false);
        await page.evaluate(async ()=>{
            class FixtureStream extends EventTarget {
                close(){window.streamClosed=true;}
            }
            const OriginalStream=window.EventSource;
            try {
                window.streamClosed=false;
                window.EventSource=FixtureStream;
                await window.BankSyncView.startSyncStream(97,null);
                window.BankSyncView.eventSource.dispatchEvent(new MessageEvent('progress',{data:JSON.stringify({step:'auth',message:'Canal 125.75'})}));
            } finally {window.EventSource=OriginalStream;}
        });
        await expect(page.locator('#syncProgressMsg')).toHaveText('Canal 125.75');
    }));
    await capturePair(pages,pairs,id+'-progress','#syncProgressModal > :first-child');
    await Promise.all(pages.map(async(page,index)=>{
        await page.locator('#syncProgressModal button').click();
        await expect(page.locator('#syncProgressModal')).toBeHidden();
        assert.equal(await page.evaluate(()=>window.streamClosed),true);
        await page.evaluate(()=>window.app.loadView('history'));
        await page.evaluate(()=>window.app.loadView('bank_sync'));
        assert.deepEqual(await inspect(page,'bank_sync'),snapshots[index]);
        await page.reload();
        await dismissOverlays(page);
        assert.deepEqual(await inspect(page,'bank_sync'),snapshots[index]);
    }));
    console.log('PASS',id);
}

async function compareBankConnection(pages, pairs, id) {
    const banks = [
        {name:'fixture_a',description:'Banque Saphir'},
        {name:'fixture_b',description:'Banque Ambre'},
    ];
    const backendList = url => url.pathname === '/api/bank-sync/backends';
    await Promise.all(pages.map(page => page.route(backendList, route => route.fulfill({json:banks}))));
    async function open(page,index) {
        await page.evaluate(() => window.app.loadView('bank_sync'));
        const finances = await inspect(page, 'bank_sync');
        await page.evaluate(async banks => {
            await window.BankSyncView.loadBackends();
            window.BankSyncView.backends = banks;
            window.BankSyncView.openAddModal();
        },banks);
        const online = await page.evaluate(() => window.i18n.t('bank_link_method_online_title'));
        await page.locator('#stepChooseMethod').getByText(online,{exact:false}).first().click();
        await page.locator('#bankSearchInput').fill('saphir');
        const choices = page.locator('#backendsGrid .backend-card');
        await expect(choices).toHaveCount(1);
        await expect(choices).toContainText('Banque Saphir');
        if (index) await choices.press('Enter');
        else await choices.click();
        await expect(page.locator('#connLabelInput')).toHaveValue('Banque Saphir');
        return finances;
    }
    const before = await Promise.all(pages.map(open));
    assert.deepEqual(before[0],before[1]);
    await capturePair(pages,pairs,id,'#addBankModal > :first-child');
    await Promise.all(pages.map(async (page,index) => {
        await page.locator('#connLabelInput').fill('Brouillon');
        if (index) await page.locator('#connLabelInput').press('Escape');
        else await page.locator('#addBankModal .modal-close-btn').click();
        await expect(page.locator('#addBankModal')).toBeHidden();
        await page.evaluate(() => window.app.loadView('history'));
        await expect(page.locator('#bankConnectionsList')).toHaveCount(0);
        assert.deepEqual(await open(page,index),before[index]);
        await page.locator('#addBankModal .modal-close-btn').click();
        await page.reload();
        await dismissOverlays(page);
        assert.deepEqual(await inspect(page,'bank_sync'),before[index]);
        assert.deepEqual(await open(page,index),before[index]);
        await page.locator('#addBankModal .modal-close-btn').click();
    }));
    await Promise.all(pages.map(page => page.unroute(backendList)));
    console.log('PASS '+id);
}

async function compareReviewDisclosure(pages, pairs, id) {
    const section = '#apReviewSection';
    async function enter(page) {
        await page.evaluate(() => window.app.loadView('autopilot'));
        await expect(page.locator('#kpiAccuracy')).toHaveText('97.4%');
    }
    const snapshots = await Promise.all(pages.map(async (page,index) => {
        await enter(page);
        const panel = page.locator(section);
        const toggle = panel.locator('.ap-collapsible-header');
        if (await panel.evaluate(node => node.classList.contains('collapsed'))) await toggle.click();
        const values = () => panel.locator('.privacy-blur:visible').evaluateAll(nodes =>
            nodes.map(node => node.textContent.trim()));
        await expect(panel.locator('.privacy-blur:visible').first()).toBeVisible();
        const before = await values();
        if (index) await toggle.press('Enter');
        else await toggle.click();
        await expect(panel).toHaveClass(/collapsed/);
        await page.evaluate(() => window.app.loadView('history'));
        await expect(panel).toHaveCount(0);
        await enter(page);
        await expect(panel).toHaveClass(/collapsed/);
        await page.reload();
        await dismissOverlays(page);
        await expect(panel).toHaveClass(/collapsed/);
        if (index) await toggle.press('Space');
        else await toggle.click();
        await expect.poll(values).toEqual(before);
        return before;
    }));
    assert.deepEqual(snapshots[1], snapshots[0]);
    await capturePair(pages,pairs,id,section);
    console.log('PASS '+id);
}

async function compareChangelog(pages,pairs,id,lang,width) {
    const endpoint = url => url.pathname === '/api/changelog';
    const versions=await Promise.all(pages.map(async page=>(await (await page.request.get('/api/version')).json()).version));
    const fixture = {history:[
        {version:'Unreleased',notes:'## Budget · 125,75 €\n\n**Prévision** <iframe title="Removed by sanitizer"></iframe>'},
        {version:'1.12.0',notes:'## 19,55 €',date:'2026-11-30'},
    ]};
    const modal = '#changelogModal';
    const body = '#changelogBody';
    const close = '#changelogModal .btn-primary';
    const reopen = async page => {
        await page.evaluate(() => {delete window.app.showChangelog;});
        const badge = page.locator('#appVersionBadge');
        if (width >= 1024 && page === pages[0]) {
            await badge.click();
        } else if (width >= 1024) {
            await badge.focus();
            await page.keyboard.press('Enter');
        } else {
            // Le badge est masqué sur mobile. La mise à jour appelle la même entrée.
            await page.evaluate(() => {void window.app.showChangelog();});
        }
        await expect(page.locator(body+' h2').first()).toHaveText('Budget · 125,75 €');
        await expect(page.locator(body+' iframe')).toHaveCount(0);
        await expect(page.locator(close)).toHaveText(lang==='fr' ? 'Fermer' : 'Close');
    };
    const read = async page => ({
        title:await page.locator('#changelogTitle').innerText(),
        version:await page.locator('#changelogVersion').innerText(),
        amounts:await page.locator(body+' h2').allInnerTexts(),
        unreleased:await page.locator(body+' h4').first().innerText(),
    });

    try {
        const before = await Promise.all(pages.map(async (page,index) => {
            await page.route(endpoint,route => {
                assert.equal(new URL(route.request().url()).searchParams.get('lang'),lang);
                return route.fulfill({json:{...fixture,version:versions[index]}});
            });
            await page.reload();
            await dismissOverlays(page);
            await page.evaluate(() => window.app.loadView('overview'));
            const finances = await inspect(page,'overview');
            await reopen(page);
            return {finances,changelog:await read(page)};
        }));
        before.forEach((entry,index)=>assert.equal(entry.changelog.version,'v'+versions[index]));
        const comparable=entry=>({finances:entry.finances,title:entry.changelog.title,amounts:entry.changelog.amounts,unreleased:entry.changelog.unreleased});
        assert.deepEqual(comparable(before[1]),comparable(before[0]));
        await capturePair(pages,pairs,id,modal+' > .modal');
        await Promise.all(pages.map(async (page,index) => {
            await page.locator(close).click();
            await expect(page.locator(modal)).toBeHidden();
            await page.evaluate(async () => {
                await window.app.loadView('accounts');
                await window.app.loadView('overview');
            });
            assert.deepEqual(await inspect(page,'overview'),before[index].finances);
            await page.reload();
            await dismissOverlays(page);
            assert.deepEqual(await inspect(page,'overview'),before[index].finances);
            await reopen(page);
            assert.deepEqual(await read(page),before[index].changelog);
            if (index === 1) {
                await page.keyboard.press('Escape');
                if (width >= 1024) await expect(page.locator('#appVersionBadge')).toBeFocused();
            } else {
                await page.locator(modal+' button').first().click();
            }
            await expect(page.locator(modal)).toBeHidden();
        }));
        console.log('PASS '+id);
    } finally {
        await Promise.all(pages.map(page=>page.unroute(endpoint)));
    }
}

async function inspectBalancePoint(page,spot,dataset,width) {
    await spot.scrollIntoViewIfNeeded();
    const box = await spot.boundingBox();
    const point = await spot.evaluate((node, dataset)=> {
        const chart = Chart.getChart(node);
        const actual = chart.getDatasetMeta(dataset).data[0];
        return {x:actual.x,y:actual.y};
    },dataset);
    if (width>768) {
        await page.mouse.move(box.x+point.x,box.y+point.y);
    } else {
        const cdp = await page.context().newCDPSession(page);
        try {
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+point.x,y:box.y+point.y}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        } finally {
            await cdp.detach();
        }
    }
}

async function compareForecastTracking(pages,pairs,id,width) {
    const endpoint = url => url.pathname === '/api/simulator/forecast-tracking';
    const draft = {
        available:true, kind:'period', status:'below', period_start:'2026-12-01', is_first_day:false,
        gap:25.25, created_on:'2026-12-01', recent_history:false,
        real:[{date:'2026-12-01',balance:125.75},{date:'2026-12-02',balance:152.15}],
        points:[{date:'2026-12-01',balance:151,tolerance:5},{date:'2026-12-02',balance:160.50,tolerance:5}],
    };
    const panel = '#ovCockpitTracking';
    const canvas = '#ovTrackingCanvas';
    const toggle = page => page.locator('.cockpit-tracking-toggle');
    const series = page => page.locator(canvas).evaluate(node => Chart.getChart(node).data.datasets.slice(2).map(set=>set.data));
    const expected = [[151,160.50],[125.75,152.15]];
    const inspectChart = async page => {
        await expect(page.locator(canvas)).toBeVisible();
        await expect.poll(() => series(page)).toEqual(expected);
    };

    try {
        const snapshots = await Promise.all(pages.map(async page => {
            await page.route(endpoint,route=>route.fulfill({json:draft}));
            await page.evaluate(() => window.ProfileStorage.remove('ov_tracking_open'));
            await page.reload();
            await dismissOverlays(page);
            await page.evaluate(() => window.app.loadView('overview'));
            await expect(toggle(page)).toHaveAttribute('aria-expanded',width>768 ? 'true' : 'false');
            const help = page.locator('.cockpit-tracking-info');
            await help.press('Enter');
            await expect(page.locator('.cockpit-tracking-hint')).toBeVisible();
            await help.click();
            await expect(page.locator('.cockpit-tracking-hint')).toBeHidden();
            if (width>768) await toggle(page).click();
            await expect(page.locator(canvas)).toBeHidden();
            await toggle(page).press('Enter');
            await inspectChart(page);
            return {finances:await inspect(page,'overview'), tracking:await page.locator(panel).innerText()};
        }));
        assert.deepEqual(snapshots[1],snapshots[0]);
        await capturePair(pages,pairs,id,panel);
        await Promise.all(pages.map(async (page,index) => {
            const spot = page.locator(canvas);
            await inspectBalancePoint(page,spot,3,width);
            await expect.poll(() => spot.evaluate(node => Chart.getChart(node).tooltip.dataPoints?.map(item => item.parsed.y)))
                .toEqual(expect.arrayContaining([151,125.75]));

        }));
        await capturePair(pages,pairs,id+'-inspected-balance',canvas);
        await Promise.all(pages.map(async (page,index) => {
            const spot=page.locator(canvas);
            const element = await spot.elementHandle();
            await page.evaluate(() => window.app.loadView('accounts'));
            await expect(spot).toHaveCount(0);
            assert.equal(await element.evaluate(node=>Boolean(Chart.getChart(node))),false);
            await page.evaluate(() => window.app.loadView('overview'));
            await inspectChart(page);
            assert.deepEqual(await inspect(page,'overview'),snapshots[index].finances);
            await page.reload();
            await dismissOverlays(page);
            await inspectChart(page);
            assert.deepEqual(await inspect(page,'overview'),snapshots[index].finances);
        }));
        console.log('PASS '+id);
    } finally {
        await Promise.all(pages.map(page=>page.unroute(endpoint)));
    }
}

async function compareBudgetEditorPersistence(pages,pairs,id) {
    const records=url=>url.pathname==='/api/budgets/';
    const update=url=>url.pathname==='/api/budgets/73';
    const stats=url=>url.pathname==='/api/budgets/status';
    const writes=pages.map(()=>[]);
    const totals=page=>page.locator('[data-budget-id="73"] .bv-env-figures').first().innerText();
    try {
        await Promise.all(pages.map(async (page,i)=>{
            const item={id:73,name:'Mobilité',period:'monthly',monthly_amount:125.05,categories:['Transports'],account_ids:[],is_closed:false};
            await page.route(records,route=>route.fulfill({json:[item]}));
            await page.route(update,route=>{
                assert.equal(route.request().method(),'PUT');
                const payload=route.request().postDataJSON();
                writes[i].push(payload);
                Object.assign(item,payload);
                return route.fulfill({json:{...item,action_id:0}});
            });
            await page.route(stats,route=>{
                const empty={budgets:[]};
                const monthly={budgets:[{...item,budget_amount:item.monthly_amount,spent:50,spent_to_date:27.59,planned:12.05,status:'ok'}]};
                return route.fulfill({json:{period:{kind:'month',start:'2026-12-01',end:'2026-12-31',days_elapsed:1,days_total:31,days_left:30},
                    statusByType:{monthly,yearly:empty,custom:empty,indefinite:empty}}});
            });
            await page.evaluate(()=>{window.app.config.enable_org_mode='true';return window.app.loadView('budgets');});
            await page.locator('.bv-btn-new').click();
            const period=page.locator('#newBudgetPeriod');
            await period.selectOption('custom');
            await page.locator('#newBudgetStartDate').fill('2028-02-01');
            await page.locator('#newBudgetEndDate').fill('2028-02-29');
            await page.locator('label:has(#budgetTypeSavings)').click();
            await page.locator('label:has(#budgetTypeCategory)').click();
            await expect(period).toHaveValue('custom');
            await expect(page.locator('#newBudgetStartDate')).toHaveValue('2028-02-01');
            await expect(page.locator('#newBudgetEndDate')).toHaveValue('2028-02-29');
        }));
        await capturePair(pages,pairs,id+'-custom-dates','#budgetCustomDates');
        const summaries=await Promise.all(pages.map(async page=>{
            await page.keyboard.press('Escape');
            await expect(page.locator('#budgetUnifiedModal')).toBeHidden();
            await page.evaluate(async ()=>{
                window.API._invalidateInflight();
                const view=window.BudgetsView;
                await view.loadBudgets();
                if(!view.budgets.some(item=>item.id===73)) throw Error('Editable budget fixture missing');
                view.editBudget(73);
            });
            await page.locator('#newBudgetAmount').fill('125.75');
            await page.locator('#budgetSaveBtn').click();
            await expect(page.locator('#budgetUnifiedModal')).toBeHidden();
            const card=page.locator('.bv-env[data-budget-id="73"]');
            await expect(card).toContainText(/125[,.]75/);
            const saved=await totals(page);
            await page.evaluate(()=>window.app.loadView('dashboard'));
            await page.evaluate(()=>window.app.loadView('budgets'));
            await expect(card).toContainText(/125[,.]75/);
            assert.equal(await totals(page),saved);
            await page.reload();
            await dismissOverlays(page);
            await expect(card).toContainText(/125[,.]75/);
            assert.equal(await totals(page),saved);
            return saved;
        }));
        if (id.startsWith('budget_focus-')) {
            const card='.bv-env[data-budget-id="73"]';
            await Promise.all(pages.map(async page=>{
                await page.evaluate(()=>window.app.scrollToBudget(73));
                await expect.poll(()=>page.locator(card).evaluate(node=>getComputedStyle(node).boxShadow)).toMatch(/0px 0px (?:2[0-9]|[0-9]+\.[0-9]+)px/);
            }));
            await capturePair(pages,pairs,id+'-envelope',card);
            const total='[data-budget-period-sub="monthly-__global__"]';
            await Promise.all(pages.map(async page=>{
                await page.evaluate(()=>window.app.scrollToBudgetSection('monthly'));
                await expect(page.locator(total).first()).toBeVisible();
                await expect.poll(()=>page.locator(total).first().evaluate(node=>getComputedStyle(node).boxShadow)).not.toBe('none');
            }));
            await capturePair(pages,pairs,id+'-total',total);
        }
        assert.equal(summaries[1],summaries[0]);
        assert.deepEqual(writes[1],writes[0]);
        assert.equal(writes[1].length,1);
        assert.equal(writes[1][0].monthly_amount,125.75);
    } finally {
        await Promise.all(pages.map(async page=>{
            for(const pattern of [records,update,stats]) await page.unroute(pattern);
            await page.reload();
            await dismissOverlays(page);
        }));
    }
}

async function compareChatEntities(pages,pairs,id) {
    const read=url=>url.pathname==='/api/chat/sessions/73/messages';
    const message={id:906,role:'assistant',content:['Compte voyage','Transport test','Train régional','Pass annuel','Librairie'].join('\n\n'),entity_snapshots:{
        'category:Librairie':{snapshot_date:'2026-11-30',recent_txs:[{id:961,description:'Roman',amount:14.75,is_income:false,date:'2026-11-28'}]},
        'recurrence:Pass annuel':{id:962,amount:120.50,frequency:'yearly',day_of_month:12,category:'Transport',from_account:'Courant'},
        'transaction:Train régional':{id:963,amount:-22.75,date_operation:'2026-11-29',from_account:'Courant',category:'Transport',is_reconciled:true},
        'account:Compte voyage':{id:31,balance_reconciled:125.25,balance_projected:250.50,snapshot_date:'2026-11-30'},
        'budget:Transport test':{id:21,limit:250,spent:85.50,balance:164.5,period:'yearly',snapshot_year:2026},
    }};
    const kinds={account:[/125[.,]25/,/250[.,]50/],budget:[/250/,/85[.,]50/],category:[/14[.,]75/],recurrence:[/120[.,]50/],transaction:[/22[.,]75/]};
    const panel=page=>page.locator('#aiEntityPopover');
    const badge=(page,kind)=>page.locator('#msg-row-906 [data-entity-type="'+kind+'"]');
    try {
        await Promise.all(pages.map(async page=>{
            await expect(page.locator('.app-toast')).toHaveCount(0,{timeout:15000});
            await page.route(read,route=>route.fulfill({json:{messages:[message]}}));
            await page.evaluate(()=>window.ChatView.loadMessages());
        }));
        const first=[];
        for(const stage of ['open','navigate','reload']) {
            if(stage!=='open') await Promise.all(pages.map(async page=>{
                if(stage==='navigate') {
                    await page.evaluate(()=>window.app.loadView('dashboard'));
                    await page.evaluate(()=>window.app.loadView('chat'));
                } else {
                    await page.reload();
                    await dismissOverlays(page);
                }
            }));
            for(const [kind,amounts] of Object.entries(kinds)) {
                const values=await Promise.all(pages.map(async page=>{
                    await badge(page,kind).evaluate(el=>el.click());
                    // v1.13.0 falls back to the budget name because its renderer reads a block-scoped variable.
                    if(kind==='budget' && page===pages[0] && !process.env.COMPARE_BASELINE_BUNDLE) {
                        await expect(panel(page)).toHaveText('🏷️ Transport test');
                    } else for(const amount of amounts) await expect(panel(page)).toContainText(amount);
                    return (await panel(page).innerText()).replace(/\s+/g,' ').trim();
                }));
                if(kind!=='budget' || process.env.COMPARE_BASELINE_BUNDLE) assert.equal(values[1],values[0]);
                if(stage==='open') {
                    first.push(values[1]);
                    await capturePair(pages,pairs,id+'-'+kind+'-snapshot','#aiEntityPopover');
                } else assert.equal(values[1],first[Object.keys(kinds).indexOf(kind)]);
            }
        }
        await Promise.all(pages.map(page=>page.evaluate(()=>document.body.click())));
        const current=pages[1];
        await expect(panel(current)).toBeHidden();
        await badge(current,'account').press('Enter');
        await expect(panel(current)).toContainText(/125[.,]25/);
        await current.keyboard.press('Escape');
        await expect(badge(current,'account')).toBeFocused();
        await expect(panel(current)).toBeHidden();
        for(const page of pages) {
            const calls=await page.evaluate(()=>{
                const view=window.ChatView;
                const old=view.loadMessages;
                let count=0;
                try {
                    view.loadMessages=()=>{count++;};
                    for(const session_id of [-1,view.activeSessionId]) {
                        window.dispatchEvent(new CustomEvent('chat:variant_ready',{detail:{session_id}}));
                        if(session_id===-1 && count) throw Error('unrelated session refreshed');
                    }
                } finally {view.loadMessages=old;}
                return count;
            });
            assert.equal(calls,1);
        }
    } finally {
        await Promise.all(pages.map(async page=>{await page.unroute(read);await page.evaluate(()=>window.ChatView.loadMessages());}));
    }
}

async function compareOverrideCorrection(pages,pairs,id) {
    const requestUrl='**/api/smart-labels/simulate';
    const values=await Promise.all(pages.map(async page => {
        const requests=[];
        await page.route(requestUrl,route => {
            requests.push(route.request().postDataJSON());
            return route.fulfill({json:{category:'Transports',source:'rule'}});
        });
        try {
            const open=() => page.evaluate(() => window.AutopilotView.openOverrideModal(7,'Transport test','',-12.75));
            await open();
            const description=page.locator('#overrideDescription');
            await expect(description).toBeFocused();
            await expect(page.locator('#overrideAmount')).toHaveValue('12.75');
            await expect(page.locator('#overrideLearnRule')).toBeChecked();
            await description.fill('Train régional');
            await page.locator('#overrideAmount').fill('17.35');
            await page.locator('#btnOverrideAiClassify').click();
            await expect(page.locator('#overrideCategory')).toHaveValue('Transports');
            await page.locator('#overrideLearnRule').uncheck();
            await page.keyboard.press('Escape');
            await expect(page.locator('#apOverrideModal')).toBeHidden();
            await open();
            await expect(description).toHaveValue('Transport test');
            await expect(page.locator('#overrideLearnRule')).toBeChecked();
            await expect(page.locator('#overrideAmount')).toHaveValue('12.75');
            await expect(page.locator('.app-toast')).toHaveCount(0,{timeout:15000});
            return requests;
        } finally {
            await page.unroute(requestUrl);
        }
    }));
    assert.deepEqual(values[1],values[0]);
    assert.equal(values[1].length,1);
    assert.equal(values[1][0].raw_label,'Train régional');
    assert.equal(values[1][0].amount,17.35);
    await capturePair(pages,pairs,id+'-correction-panel','#apOverrideModal > :first-child');
    await capturePair(pages,pairs,id+'-typed-correction','#apOverrideModal .ap-override-footer');
    await Promise.all(pages.map(async page => {
        const overlay=page.locator('#apOverrideModal');
        if(await page.evaluate(() => document.elementFromPoint(1,1)?.id === 'apOverrideModal')) {
            await page.mouse.click(1,1);
        } else {
            await page.keyboard.press('Escape');
        }
        await expect(overlay).toBeHidden();
    }));
}

async function compareOrganizationReportPresets(pages,pairs,id) {
    const previous = await Promise.all(pages.map(page => page.evaluate(() => {
        const mode = window.app.config.enable_org_mode;
        window.app.config.enable_org_mode = 'true';
        window.AnalyticsView.showExportModal();
        return mode;
    })));
    const state = page => page.evaluate(() => ({
        title:document.querySelector('#exportHeaderTitle').value,
        order:[...document.querySelectorAll('.export-section-card')].map(card => card.dataset.sectionId),
        sections:[...document.querySelectorAll('.sec-enable-cb:checked')].map(input => input.id),
        columns:[...document.querySelectorAll('.export-col-cb:checked')].map(input => input.value),
    }));
    try {
        for (const preset of ['ledger','ag']) {
            await Promise.all(pages.map(async page => {
                const name = await page.evaluate(preset => window.i18n.t('export_preset_btn_'+preset),preset);
                const button = page.getByRole('button',{name,exact:true});
                if (preset === 'ledger') await button.press('Enter');
                else await button.click();
                const title = await page.evaluate(preset => window.i18n.t('export_preset_'+preset+'_title'),preset);
                await expect(page.locator('#exportHeaderTitle')).toHaveValue(title);
                await expect(page.locator('#sec_enable_transactions_list')).toBeChecked({checked:preset === 'ledger'});
                await expect(page.locator('#sec_enable_quitus_ag')).toBeChecked({checked:preset === 'ag'});
                await expect(page.locator('.export-col-cb:not(:checked)')).toHaveCount(0);
            }));
            const results = await Promise.all(pages.map(state));
            assert.deepEqual(results[1],results[0]);
            assert.ok(results[1].columns.includes('amount'));
            if (preset === 'ag') {
                await Promise.all(pages.map(async page => {
                    if (!await page.locator('#exportHeaderTitle').isVisible()) {
                        await page.evaluate(() => window.AnalyticsView._toggleSectionCard('header'));
                    }
                    await expect(page.locator('.app-toast')).toHaveCount(0,{timeout:15000});
                }));
                await capturePair(pages,pairs,id+'-assembly-letterhead','#sec_body_header');
                await Promise.all(pages.map(async page => {
                    await page.reload();
                    await dismissOverlays(page);
                    await page.waitForFunction(() => window.AnalyticsView?.data?.by_type);
                    await page.evaluate(() => {
                        window.app.config.enable_org_mode = 'true';
                        window.AnalyticsView.showExportModal();
                    });
                }));
                assert.deepEqual(await Promise.all(pages.map(state)),results);
            }
        }
    } finally {
        await Promise.all(pages.map(async (page,i) => {
            await page.locator('#exportPdfModal .modal-actions .btn-secondary').click();
            await page.evaluate(mode => {window.app.config.enable_org_mode = mode;},previous[i]);
        }));
    }
}

async function compareRecurrenceMenus(pages,pairs,id) {
    const timelines = await Promise.all(pages.map(async page => {
        await page.locator('#viewModeTimeline').click();
        const segments = await page.locator('.gantt-segment[data-tx-id]').evaluateAll(nodes =>
            nodes.map(node => [node.textContent, node.className, node.title]));
        assert.equal(segments.length, 2);
        const anchor=page.locator('.gantt-segment[data-tx-id]').first();
        if(page===pages[1]) {
            await anchor.press('Enter');
            await expect(page.locator('#ganttPopoverActive button').first()).toBeFocused();
            await page.keyboard.press('Escape');
            await expect(anchor).toBeFocused();
            await expect(page.locator('#ganttPopoverActive')).toHaveCount(0);
        }
        await anchor.click();
        await expect(page.locator('#ganttPopoverActive')).toContainText(await anchor.locator('.gantt-segment-label span').last().innerText());
        // Both historical builds install the document click listener after 50 ms.
        if(page===pages[0]) await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,60)));
        await page.locator('#recYearDisplay').click();
        await expect(page.locator('#ganttPopoverActive')).toHaveCount(0);
        await page.locator('#viewModeTable').click();
        await page.locator('[data-filter-duration="limited"]').click();
        await expect(page.locator('#rec-row-92')).toHaveCount(0);
        await page.locator('.btn-filter-reset').click();
        await expect(page.locator('#rec-row-92')).toBeAttached();
        return segments;
    }));
    assert.deepEqual(timelines[1], timelines[0], id + ' timeline');
    await Promise.all(pages.map(async page => {
        await page.locator('#rec-row-92 .rec-c-desc').click();
        await expect(page.locator('#rec_date_1')).toBeDisabled();
        await expect(page.locator('#rec_amount_2')).toBeEnabled();
    }));
    await Promise.all(pages.map(page=>expect(page.locator('.app-toast')).toHaveCount(0,{timeout:15000})));
    await capturePair(pages, pairs, id + '-annual-details', '#details_content_92');
    for (const [row, state] of [[0, 'reconciled'], [1, 'pending']]) {
        await Promise.all(pages.map(page => page.locator('#details_content_92 .badge').nth(row).click()));
        const labels = await Promise.all(pages.map(page => page.locator('#ganttPopoverActive button').allTextContents()));
        assert.deepEqual(labels[1], labels[0], id + ' ' + state + ' actions');
        await capturePair(pages, pairs, id + '-menu-' + state, '#ganttPopoverActive');
        await Promise.all(pages.map(async page => {
            await page.locator('#recYearDisplay').click();
            await expect(page.locator('#ganttPopoverActive')).toHaveCount(0);
        }));
    }
}

async function compareReplyVersions(pages,pairs,id) {
    const read=url=>url.pathname==='/api/chat/sessions/73/messages';
    const switchVersion=url=>url.pathname==='/api/chat/messages/902/variant';
    const remove=url=>url.pathname==='/api/chat/messages/902/variants/1';
    const counts=pages.map(()=>({patch:0,deletes:0}));
    try {
        await Promise.all(pages.map(async (page,i)=>{
            const variants=[{origin:'initial',content:'Transport 12,75 €'},{origin:'auto_correction',content:'Transport 19,55 €',critique:'Budget 30,25 €'}];
            let active=0;
            const response=()=>({active_variant_index:active,content:variants[active].content});
            await page.route(read,route=>route.fulfill({json:{messages:[{id:902,role:'assistant',variants,...response()}]}}));
            await page.route(switchVersion,route=>{
                assert.equal(route.request().method(),'PATCH');
                assert.deepEqual(route.request().postDataJSON(),{variant_index:1});
                active=1;
                counts[i].patch++;
                return route.fulfill({json:response()});
            });
            await page.route(remove,route=>{
                assert.equal(route.request().method(),'DELETE');
                counts[i].deletes++;
                variants.pop();
                active=0;
                return route.fulfill({json:response()});
            });
            await page.evaluate(()=>window.app.loadView('chat'));
            const row=page.locator('#msg-row-902');
            await expect(row).toContainText('Transport 12,75 €');
            await row.locator('.chat-variant-tab').nth(1).press('Enter');
            await expect(row).toContainText('Transport 19,55 €');
            await page.evaluate(()=>window.app.loadView('dashboard'));
            await page.evaluate(()=>window.app.loadView('chat'));
            await expect(row).toContainText('Budget 30,25 €');
            await page.reload();
            await dismissOverlays(page);
            await expect(row).toContainText('Transport 19,55 €');
            const confirmText=await page.evaluate(()=>window.i18n.t('chat_variant_delete_confirm'));
            const cancel=page.waitForEvent('dialog').then(async dialog=>{
                const prompt=dialog.message();
                await dialog.dismiss();
                assert.equal(prompt,confirmText);
            });
            await Promise.all([cancel,row.locator('.chat-variant-delete-btn').click()]);
            assert.deepEqual(counts[i],{patch:1,deletes:0});
        }));
        await capturePair(pages,pairs,id,'#msg-row-902 .chat-bubble');
        await Promise.all(pages.map(async (page,i)=>{
            const row=page.locator('#msg-row-902');
            const confirmed=page.waitForEvent('dialog').then(dialog=>dialog.accept());
            await Promise.all([confirmed,row.locator('.chat-variant-delete-btn').click()]);
            await expect(row.locator('.chat-variant-tab')).toHaveCount(0);
            await expect(row).toContainText('Transport 12,75 €');
            await page.reload();
            await dismissOverlays(page);
            await expect(row).toContainText('Transport 12,75 €');
            await expect(row.locator('.chat-variant-delete-btn')).toHaveCount(0);
            assert.deepEqual(counts[i],{patch:1,deletes:1});
        }));
        console.log('PASS',id);
    } finally {
        await Promise.all(pages.map(async page=>{await page.unroute(read);await page.unroute(switchVersion);await page.unroute(remove);}));
    }
}
async function compareMessageChanges(pages,pairs,id) {
    const read=url=>url.pathname==='/api/chat/sessions/73/messages';
    const write=url=>url.pathname==='/api/chat/messages/42';
    const initial='Transport 12,75 €', edited='Transport 19,55 €', reply='Solde 30,25 €';
    const messages=pages.map(()=>[{id:41,role:'user',content:'Budget 42,00 €'},{id:42,role:'user',content:initial}]);
    const methods=[[],[]];
    try {
        await Promise.all(pages.map(async (page,i)=>{
            await page.route(read,route=>route.fulfill({json:{messages:messages[i]}}));
            await page.route(write,route=>{
                const method=route.request().method();
                methods[i].push(method);
                if(method==='DELETE') {
                    messages[i]=messages[i].slice(0,messages[i].findIndex(message=>message.id===42));
                    return route.fulfill({json:{ok:true}});
                }
                assert.equal(method,'PUT');
                assert.deepEqual(route.request().postDataJSON(),{content:edited});
                messages[i][1].content=edited;
                messages[i].push({id:43,role:'assistant',content:reply});
                return route.fulfill({contentType:'text/event-stream',body:'data: '+JSON.stringify({content:reply})+'\n\ndata: [DONE]\n\n'});
            });
            await page.evaluate(()=>window.app.loadView('chat'));
            const row=page.locator('#msg-row-42');
            await expect(row.locator('.chat-bubble')).toHaveText(initial);
            await row.hover();
            await row.locator('.chat-message-action-btn').first().press('Enter');
            const editor=row.locator('textarea');
            await expect(editor).toBeFocused();
            await editor.fill('  '+edited+'  ');
            await row.locator('.chat-bubble-edit-container .btn-primary').click();
            await expect(page.locator('#msg-row-43 .chat-bubble')).toContainText(reply);
            await expect(row.locator('.chat-bubble')).toHaveText(edited);
            await page.evaluate(()=>window.app.loadView('dashboard'));
            await page.evaluate(()=>window.app.loadView('chat'));
            await expect(row.locator('.chat-bubble')).toHaveText(edited);
            await page.reload();
            await dismissOverlays(page);
            await expect(row.locator('.chat-bubble')).toHaveText(edited);
            await row.hover();
            await row.locator('.chat-message-action-btn').last().click({force:true});
            await expect(row.locator('.chat-delete-confirm-text')).toBeVisible();
        }));
        await capturePair(pages,pairs,id,'#msg-row-42');
        await Promise.all(pages.map(async (page,i)=>{
            const row=page.locator('#msg-row-42');
            await row.locator('.chat-message-action-btn').last().click();
            assert.deepEqual(methods[i],['PUT']);
            await row.hover();
            await row.locator('.chat-message-action-btn').last().click({force:true});
            await row.locator('.chat-delete-confirm-btn').click();
            await expect(row).toHaveCount(0);
            await page.reload();
            await dismissOverlays(page);
            await expect(page.locator('#msg-row-41')).toContainText('Budget 42,00 €');
            await expect(row).toHaveCount(0);
            await expect(page.locator('#msg-row-43')).toHaveCount(0);
            assert.deepEqual(methods[i],['PUT','DELETE']);
        }));
        console.log('PASS',id);
    } finally {
        await Promise.all(pages.map(async page=>{await page.unroute(read);await page.unroute(write);}));
    }
}
async function compareContextSummary(pages,pairs,id) {
    const endpoint = name => url => url.pathname === '/api/chat/sessions/73/'+name;
    const read=endpoint('messages'), edit=endpoint('context'), remove=endpoint('compressed-context');
    const initial='Transport 12,75 €', updated='Transport 19,55 €';
    const notes=[initial,initial], writes=[[],[]];
    try {
        await Promise.all(pages.map(async (page,i)=>{
            await page.route(read,route=>route.fulfill({json:{messages:[{id:10,role:'user',content:'Budget 30,25 €'}],
                compressed_context:notes[i],last_compressed_message_id:10}}));
            await page.route(edit,route=>{
                assert.equal(route.request().method(),'PUT');
                notes[i]=route.request().postDataJSON().compressed_context;
                writes[i].push(notes[i]);
                return route.fulfill({json:{ok:true}});
            });
            await page.route(remove,route=>{
                assert.equal(route.request().method(),'DELETE');
                notes[i]=null;
                writes[i].push(null);
                return route.fulfill({json:{ok:true}});
            });
            await page.evaluate(()=>window.app.loadView('chat'));
            const bubble=page.locator('#context-bubble');
            const title=bubble.locator('.context-bubble-title');
            if(i===1) await title.press('Enter');
            else await bubble.locator('.context-bubble-header').click();
            await expect(bubble.locator('.context-bubble-text')).toBeVisible();
            await expect(bubble.locator('.context-bubble-text')).toHaveText(initial);
            await bubble.locator('.context-action-btn').first().click();
            await bubble.locator('textarea').fill('  '+updated+'  ');
            if (i===1) {
                await page.evaluate(()=>{
                    window.ChatView.messages.push({id:11,role:'assistant',content:'30,25 €'});
                    window.ChatView.renderHistory();
                });
                await expect(bubble.locator('textarea')).toHaveValue('  '+updated+'  ');
            }
        }));
        await capturePair(pages,pairs,id,'#context-bubble');
        await Promise.all(pages.map(async (page,i)=>{
            const bubble=page.locator('#context-bubble');
            await bubble.locator('.context-bubble-body .btn-primary').click();
            await expect(bubble.locator('.context-bubble-text')).toHaveText(updated);
            await page.evaluate(()=>window.app.loadView('dashboard'));
            await page.evaluate(()=>window.app.loadView('chat'));
            await expect(bubble.locator('.context-bubble-text')).toHaveText(updated);
            await page.reload();
            await dismissOverlays(page);
            await expect(bubble.locator('.context-bubble-text')).toHaveText(updated);
            await bubble.locator('.context-action-btn.danger').click();
            await bubble.locator('.context-action-btn').last().click();
            assert.deepEqual(writes[i],[updated]);
            await bubble.locator('.context-action-btn.danger').click();
            await bubble.locator('.context-action-btn.danger').click();
            await expect(bubble).toHaveCount(0);
            assert.deepEqual(writes[i],[updated,null]);
            await expect(page.locator('#chatMessages')).toContainText('Budget 30,25 €');
        }));
        console.log('PASS',id);
    } finally {
        await Promise.all(pages.map(async page=>{await page.unroute(read);await page.unroute(edit);await page.unroute(remove);}));
    }
}
async function compareContextDialog(pages,pairs,id,lang) {
    const read = url => url.pathname === '/api/chat/sessions/73/messages';
    const other = url => url.pathname === '/api/chat/sessions/74/messages';
    const write = url => url.pathname === '/api/chat/sessions/73/regenerate-compressed-context';
    const notes = pages.map(() => 'Transport 12,75 €');
    const attempts = [0,0];
    const instruction = '  Vérifier 19,55 €  ';
    let release;
    const gate = new Promise(resolve => {release = resolve;});
    try {
        await Promise.all(pages.map(async (page,i) => {
            await page.route(read,route => route.fulfill({json:{messages:[{id:10,role:'user',content:'Budget 19,55 €'}],
                compressed_context:notes[i],last_compressed_message_id:10}}));
            await page.route(write,async route => {
                assert.deepEqual(route.request().postDataJSON(),{instruction:instruction.trim()});
                assert.equal(new URL(route.request().url()).searchParams.get('lang'),lang);
                if (++attempts[i] === 1) {
                    await gate;
                    await route.fulfill({status:503,json:{detail:'Fixture'}});
                } else {
                    notes[i]='Transport 12,75 € · Budget 19,55 €';
                    await route.fulfill({json:{compressed_context:notes[i]}});
                }
            });
            await page.evaluate(() => window.app.loadView('chat'));
            const open = page.locator('#context-bubble .context-action-btn').last();
            await open.click();
            const dialog = page.locator('#contextRegenerateModal');
            await expect(dialog).toBeVisible();
            if (i===1) {
                await expect(dialog.locator('p')).toHaveText(lang==='en' ? 'The new summary will replace the current one.' : 'Le résumé actuel sera remplacé par le nouveau résumé généré.');
                await page.keyboard.press('Escape');
                await expect(open).toBeFocused();
                await open.press('Enter');
            }
            const field = page.locator('#contextRegenerateInstruction');
            await field.fill(instruction);
            await page.locator('#contextRegenerateSubmitBtn').click();
            await expect(page.locator('#contextRegenerateSubmitBtn')).toBeDisabled();
        }));
        await capturePair(pages,pairs,id,'#contextRegenerateModal > div');
        release();
        await Promise.all(pages.map(async (page,i) => {
            const submit = page.locator('#contextRegenerateSubmitBtn');
            await expect(submit).toBeEnabled();
            await expect(page.locator('#contextRegenerateInstruction')).toHaveValue(instruction);
            await submit.click();
            await expect(page.locator('#contextRegenerateModal')).toBeHidden();
            await expect(page.locator('#context-bubble .context-bubble-text')).toHaveText(notes[i]);
            await page.reload();
            await dismissOverlays(page);
            await expect(page.locator('#context-bubble .context-bubble-text')).toHaveText('Transport 12,75 € · Budget 19,55 €');
            assert.equal(attempts[i],2);
        }));
        // A late response belongs to the session which requested regeneration.
        const candidate = pages[1];
        await candidate.route(other,route => route.fulfill({json:{messages:[{id:11,role:'user',content:'Autre budget'}],compressed_context:'Autre résumé 30,25 €'}}));
        let finishLate;
        const delayed = new Promise(resolve => {finishLate=resolve;});
        await candidate.route(write,async route => {
            await delayed;
            await route.fulfill({json:{compressed_context:'Réponse tardive 19,55 €'}});
        });
        try {
            await candidate.locator('#context-bubble .context-action-btn').last().click();
            await Promise.all([candidate.waitForRequest(req => write(new URL(req.url()))),candidate.locator('#contextRegenerateSubmitBtn').click()]);
            await candidate.locator('#contextRegenerateCancelBtn').click();
            await candidate.evaluate(() => window.ChatView.selectSession(74));
            await expect(candidate.locator('#context-bubble .context-bubble-text')).toHaveText('Autre résumé 30,25 €');
            const delivered = candidate.waitForResponse(response => write(new URL(response.url())));
            finishLate();
            await (await delivered).finished();
            await candidate.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            await expect(candidate.locator('#context-bubble .context-bubble-text')).toHaveText('Autre résumé 30,25 €');
            await candidate.evaluate(() => window.ChatView.selectSession(73));
        } finally {
            finishLate();
            await candidate.unroute(other);
        }
        console.log('PASS',id);
    } finally {
        release();
        await Promise.all(pages.map(async page => {await page.unroute(read); await page.unroute(write);}));
    }
}

async function compareStreamControls(pages,pairs,id) {
    const prefix = '/api/chat/sessions/73/';
    const messages = url => url.pathname === prefix+'messages';
    const writes = url => ['stop','system-message','cancel-notify-on-complete'].some(name => url.pathname === prefix+name);
    const original = [{id:11,role:'user',content:'Budget 19,55 €'}];
    const saved = pages.map(() => [...original]);
    const stopRequests = [0,0];
    try {
        await Promise.all(pages.map(async (page,i) => {
            await page.route(messages,route => route.fulfill({json:{messages:saved[i],token_usage:{used:42,limit:100,num_ctx:256}}}));
            await page.route(writes,route => {
                const name = new URL(route.request().url()).pathname.slice(prefix.length);
                if (name === 'stop') stopRequests[i]++;
                if (name === 'system-message') saved[i] = [...original,{id:12,role:'user',content:'Calcul 12,75 €'},{id:13,...route.request().postDataJSON()}];
                return route.fulfill({json:{ok:true}});
            });
            await page.evaluate(() => window.app.loadView('chat'));
            await expect(page.locator('#chatMessages')).toContainText('Budget 19,55 €');
            await page.evaluate(() => {
                const originalFetch = window.fetch;
                window.restoreChatFetch = () => {window.fetch = originalFetch;};
                window.fetch = function(url,options) {
                    if (!String(url).endsWith('/api/chat/sessions/73/message')) return originalFetch.call(window,url,options);
                    const body = new ReadableStream({start(controller) {
                        window.chatTestChunk = event => controller.enqueue(new TextEncoder().encode('data: '+JSON.stringify(event)+'\n\n'));
                        window.chatTestChunk({compressing:true});
                    }});
                    return Promise.resolve(new Response(body,{headers:{'Content-Type':'text/event-stream'}}));
                };
            });
            await page.locator('#chatInput').fill('Calcul 12,75 €');
            await page.locator('#chatSendBtn').click();
            await expect(page.locator('#chatInput')).toBeDisabled();
            await expect(page.locator('#chatSendBtn')).toHaveClass(/btn-stop/);
            await expect(page.locator('#chatTimelineIndicator')).toBeVisible();
            await expect(page.locator('.chat-bubble.pending')).toContainText('Calcul 12,75 €');
            await expect(page.locator('#chatTokenIndicator')).toBeHidden();
        }));
        await capturePair(pages,pairs,id+'-compressing','.chat-main');
        await Promise.all(pages.map(async (page,i) => {
            await page.evaluate(() => {
                window.chatTestChunk({compressing:false});
                window.chatTestChunk({token_usage:{used:91,limit:100,num_ctx:256}});
                window.chatTestChunk({content:'Solde 12,75 €'});
            });
            await expect(page.locator('#chatMessages')).toContainText('Solde 12,75 €');
            await expect(page.locator('#chatTokenIndicator')).toContainText('91%');
            await expect(page.locator('#chatTimelineIndicator')).toBeHidden();
            await page.locator('#chatSendBtn').press('Enter');
            await expect.poll(() => stopRequests[i]).toBe(1);
            await expect(page.locator('#chatInput')).toBeEnabled();
            await expect(page.locator('#chatInput')).toBeFocused();
            await expect(page.locator('#chatSendBtn')).not.toHaveClass(/btn-stop/);
            await expect.poll(() => saved[i].length).toBe(3);
            await page.reload();
            await dismissOverlays(page);
            await expect(page.locator('#chatMessages')).toContainText('Solde 12,75 €');
            await expect(page.locator('#chatTokenIndicator')).toContainText('42%');
        }));
        console.log('PASS',id);
    } finally {
        await Promise.all(pages.map(async page => {
            await page.evaluate(() => window.restoreChatFetch?.());
            await page.unroute(messages);
            await page.unroute(writes);
        }));
    }
}

async function compareReportDraft(pages,pairs,id,lang) {
    const byPath = pathname => url => url.pathname === pathname;
    const sessions = byPath('/api/chat/sessions');
    const notifications = byPath('/api/notifications');
    const point = byPath('/api/point');
    const routes = [sessions,notifications,point];
    const report = {id:811,type:'ai_report',title:'Budget test',content:'Rapport',detailed_content:'Solde 19,55 €',is_read:true,created_at:'2026-01-06T11:30:00Z'};
    const messages = byPath('/api/chat/sessions/741/messages');
    const save = byPath('/api/chat/sessions/741/system-message');
    const generate = byPath('/api/chat/sessions/741/generating');
    const send = byPath('/api/chat/sessions/741/message');
    const cancel = byPath('/api/chat/sessions/741/cancel-notify-on-complete');
    routes.push(messages,save,generate,send,cancel);
    try {
        for (const source of ['notification','overview']) {
            const questions = await Promise.all(pages.map(async page => {
                let title, content;
                await page.route(sessions,route => {
                    if (route.request().method() === 'POST') {
                        const body = route.request().postDataJSON();
                        assert.equal(body.role,'advisor');
                        title = body.title;
                        return route.fulfill({json:{id:741}});
                    }
                    return route.fulfill({json:[{id:741,title:title || 'Budget test',role:'advisor',created_at:'2026-01-06'}]});
                });
                await page.route(save,route => {
                    const body = route.request().postDataJSON();
                    assert.equal(body.role,'assistant');
                    content = body.content;
                    return route.fulfill({json:{id:52}});
                });
                await page.route(messages,route => route.fulfill({json:{messages:[{id:52,role:'assistant',content}]}}));
                await page.route(send,route => route.fulfill({contentType:'text/event-stream',body:'data: [DONE]\n\n'}));
                await page.route(cancel,route => route.fulfill({json:{ok:true}}));
                await page.route(generate,route => route.fulfill({json:{generating:false}}));
                await page.route(notifications,route => route.fulfill({json:new URL(route.request().url()).searchParams.get('archived') === 'true' ? [] : [report]}));
                await page.route(point,route => route.fulfill({json:{available:true,summary:'Solde 19,55 €',markdown:'Solde 19,55 €',ai:{enabled:true}}}));
                await page.evaluate(() => window.app.loadView('overview'));
                if (source === 'notification') {
                    await page.evaluate(() => Object.assign(window.app.config,{enable_ai:'true',ollama_model:'fixture'}));
                    await page.locator('#notifBellBtn').click();
                    await page.locator('#notifMenu .btn-notif-action-main').filter({hasText:await page.evaluate(() => window.i18n.t('notif_btn_deepen'))}).click();
                } else {
                    await page.locator('#ovPoint button').filter({hasText:await page.evaluate(() => window.i18n.t('point_deepen'))}).click();
                }
                const input = page.locator('#chatInput');
                await expect(input).toHaveValue(/.{20,}/);
                await expect(input).toBeFocused();
                await expect(page.locator('#chatMessages')).toContainText('19,55 €');
                assert.ok(title && content.includes('19,55 €'));
                if (page === pages[1]) {
                    const caret = await input.evaluate(el => ({
                        start:el.selectionStart,end:el.selectionEnd,length:el.value.length,
                    }));
                    assert.equal(caret.start,caret.length);
                    assert.equal(caret.end,caret.length);
                }
                return input.evaluate(el => ({question:el.value,scroll:el.scrollTop}));
            }));
            assert.equal(questions[0].question,questions[1].question);
            if (process.env.COMPARE_DRAFT_SCROLL !== '0') assert.ok(Math.abs(questions[0].scroll-questions[1].scroll) <= 1,JSON.stringify(questions));
            await capturePair(pages,pairs,id+'-'+source,'.chat-main');
            await Promise.all(pages.map(async page => {
                const input = page.locator('#chatInput');
                await input.press('End');
                await input.press('Shift+Enter');
                await input.pressSequentially('12.34');
                await expect(input).toHaveValue(/12\.34/);
                if (source === 'overview') {
                    const content = await input.inputValue();
                    const [request] = await Promise.all([
                        page.waitForRequest(req => req.method() === 'POST' && send(new URL(req.url()))),
                        input.press('Enter'),
                    ]);
                    assert.deepEqual(request.postDataJSON(),{content:content.trim(),lang});
                    await expect(input).toHaveValue('');
                    await expect(input).toBeEnabled();
                }
                await page.reload();
                await dismissOverlays(page);
                await expect(page.locator('#chatMessages')).toContainText('19,55 €');
                await expect(input).toHaveValue('');
                for (const path of routes) await page.unroute(path);
            }));
        }
        console.log('PASS',id);
    } finally {
        await Promise.all(pages.map(async page => {for (const path of routes) await page.unroute(path);}));
    }
}

async function compareNotificationFilters(pages, pairs, id) {
    const path = url => url.pathname === '/api/notifications';
    const transfers = url => url.pathname === '/api/cross-profile/pending';
    const writes = [[],[]];
    const bulk = url => ['/api/notifications/read-all','/api/notifications/archive-all','/api/notifications/archives/clear'].includes(url.pathname);
    const notice = {id:8101,type:'system',title:'Dépôt',content:'19,55 €',created_at:'2026-01-06T11:30:00Z',is_read:true};
    const open = async page => {
        await page.locator('#notifBellBtn').click();
        await expect(page.locator('#notifMenu')).toBeVisible();
        await expect(page.locator('.notif-card-content').filter({hasText:'19,55 €'})).toBeVisible();
    };
    try {
        await Promise.all(pages.map(async page => {
            await page.route(bulk,route => {
                writes[pages.indexOf(page)].push([route.request().method(),new URL(route.request().url()).pathname]);
                return route.fulfill({json:{ok:true}});
            });
            await page.route(path, route => route.fulfill({json:new URL(route.request().url()).searchParams.get('archived') === 'true'
                ? [{...notice,id:8103,title:'Archive',content:'27,15 €'}]
                : [notice,{...notice,id:8102,title:'Transport',content:'12,34 €'}]}));
            await page.route(transfers,route => route.fulfill({json:[]}));
            await page.reload();
            await dismissOverlays(page);
            await page.evaluate(() => window.app.loadView('accounts'));
            await open(page);
            const search = page.locator('#notifSearchInput');
            await search.fill('depot 19.55');
            await expect(page.locator('.notif-card')).toHaveCount(1);
            await expect(page.locator('.notif-card-content')).toHaveText('19,55 €');
            await page.locator('#notifGroupToggleBtn').click();
            const group = page.locator('.notif-group-header').first();
            await group.click();
            await expect(page.locator('.notif-card-content')).toBeHidden();
            if (page === pages[1]) await group.press('Enter');
            else await group.click();
            await expect(page.locator('.notif-card-content')).toBeVisible();
        }));
        await capturePair(pages,pairs,id,'#notifMenu');
        await Promise.all(pages.map(async page => {
            await page.locator('#notifSearchInput').fill('');
            await page.locator('#notifTabArchived').click();
            await expect(page.locator('.notif-card-content')).toHaveText('27,15 €');
            await page.reload();
            await dismissOverlays(page);
            await open(page);
            await expect(page.locator('.notif-card-content')).toHaveText(['19,55 €','12,34 €']);
            await page.locator('#notifTabArchived').click();
            await expect(page.locator('.notif-card-content')).toHaveText('27,15 €');
            const requests = writes[pages.indexOf(page)];
            const clear = page.locator('#clearArchivesBtn');
            await clear.click();
            assert.equal(requests.length,0);
            if (page === pages[0] && await clear.isHidden()) await page.locator('#notifBellBtn').click();
            await expect(clear).toBeVisible();
            await clear.click();
            await expect.poll(() => requests.length).toBe(1);
            await page.locator('#notifTabActive').click();
            await page.locator('#archiveAllNotifsBtn').click();
            await expect.poll(() => requests.length).toBe(2);
            assert.deepEqual(requests,[['DELETE','/api/notifications/archives/clear'],['PUT','/api/notifications/archive-all']]);
            await page.evaluate(() => window.app.closeNotificationsMenu());
        }));
        console.log('PASS',id);
    } finally {
        await Promise.all(pages.map(async page => {
            await page.unroute(bulk);
            await page.unroute(path);
            await page.unroute(transfers);
        }));
    }
}

async function inspectPhoneMenu(page, trigger) {
    if (page.viewportSize().width >= 768) return null;
    await trigger.click();
    const menu = page.getByRole('menu');
    const text = (await menu.innerText()).trim().replace(/\s+/g, ' ');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
    return text;
}

async function inspectPayPeriod(page) {
    const widget = page.locator('#timelinePaycheckWidget');
    const toggle = page.locator('#btnMobilePeriodToggle');
    const phone = page.viewportSize().width < 768;
    if (phone && await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    const description = widget.locator('#paycheckWidgetDesc');
    await expect(widget.locator('.paycheck-widget-title')).toBeVisible();
    if (phone) await expect(description).toBeHidden();
    else await expect(description).toBeVisible();
    const fields = await widget.locator('.paycheck-widget-title, #paycheckWidgetDesc, .paycheck-widget-actions').allTextContents();
    const select = page.locator('#timelineReconciledPeriod');
    const filterButton = page.locator('#timelineHeader .mobile-filters-toggle');
    const expandFilters = phone && !await select.isVisible();
    if (expandFilters) await filterButton.click();
    await select.selectOption('plus_5');
    fields.push(await description.textContent());
    await select.selectOption('current');
    if (expandFilters) await filterButton.click();
    if (phone) await toggle.click();
    return fields.map(text => text.trim().replace(/\s+/g, ' '));
}

async function inspect(page, view, cold = false) {
    if (view === 'dashboard' || view === 'all_operations') {
        const prefix = view === 'dashboard' ? 'timeline' : 'history';
        const header = page.locator('#' + prefix + 'Header');
        const open = header.locator('button[data-i18n="btn_columns"]');
        const list = page.locator(view === 'dashboard' ? '#timelineBody' : '#allOperationsBody');
        await list.locator('tr[data-id]').first().waitFor({ state: 'attached' });
        const search = header.locator('#' + prefix + 'Search');
        const filterButton = header.locator('.mobile-filters-toggle');
        const expand = await filterButton.isVisible() && await filterButton.getAttribute('aria-expanded') !== 'true';
        if (expand) await filterButton.click();
        await search.fill('19,55 abonnement');
        await expect(list.locator('tr[data-id]')).toHaveCount(1);
        await expect(list.locator('tr[data-id]')).toContainText('Abonnement test');
        await search.fill('');
        await expect(list.locator('tr[data-id]')).toHaveCount(2);
        const categories = header.locator('#' + prefix + 'CategoryFilter');
        await categories.locator('.multi-select-trigger').click();
        await categories.locator('.ms-search').fill('transport');
        await categories.getByRole('checkbox', { name:'Transports', exact:true }).check();
        await expect(categories.locator('.ms-label')).toHaveText('Transports');
        await expect(filterButton.locator('.mobile-filters-count')).toHaveText('1');
        await expect(list.locator('tr[data-id]')).toHaveCount(2);
        await categories.locator('.ms-all input').check();
        await categories.locator('.multi-select-trigger').click();
        let filterChoices;
        if (view === 'all_operations') {
            const account = header.locator('#historyAccountFilter');
            const month = header.locator('#historyMonthFilter');
            const options = select => select.locator('option').evaluateAll(items => items.map(item => [item.value, item.label, item.closest('optgroup')?.label]));
            filterChoices = [await options(account), await options(month)];
            const selectedMonth = filterChoices[1][1][0];
            await month.selectOption(selectedMonth);
            await account.selectOption('1');
            await page.evaluate(() => window.AllOperationsView.loadData());
            await expect(month).toHaveValue(selectedMonth);
            await expect(account).toHaveValue('1');
            await expect(filterButton.locator('.mobile-filters-count')).toHaveText('2');
            await expect(list.locator('tr[data-id]')).toHaveCount(2);
            await account.selectOption('');
            await month.selectOption('');
        }
        if (expand) await filterButton.click();
        const amounts = await list.locator('tr[data-id]').evaluateAll(rows => rows.map(row => [
            row.dataset.id, row.querySelector('.col-amount')?.textContent.trim(), row.querySelector('.col-desc')?.textContent.trim(),
        ]));
        const cells = await list.locator('tr[data-id]').evaluateAll(rows => rows.map(row => [...row.cells].map(cell =>
            [cell.className, cell.classList.contains('col-actions') ? Array.from(cell.querySelectorAll('button'), b => [b.textContent.trim(),b.title]) :
                cell.textContent.trim().replace(/\s+/g, ' '), cell.title])));
        const footer = view === 'all_operations'
            ? await page.locator('#historyTotalsFooter strong').allTextContents()
            : await inspectPayPeriod(page);
        await expect(header).toBeVisible();
        if (!await open.isVisible()) {
            await header.locator('.mobile-actions-toggle').click();
            // The phone layout uses fixed transaction cards and hides the column chooser.
            if (!await open.isVisible()) return {
                columnsHidden: true, amounts, cells, footer, filterChoices,
                actions: (await header.locator('.view-header-toolbar button:visible').allTextContents()).map(label => label.trim().replace(/\s+/g, ' ')),
            };
        }
        await open.click();
        const modal = page.locator('#' + prefix + 'ColsModal');
        const checkboxes = modal.locator('input:visible');
        await expect(checkboxes.first()).toBeVisible();
        if (!cold) await checkboxes.first().click();
        const fields = await checkboxes.evaluateAll(inputs => inputs.map(input => [input.id, input.parentElement.textContent.trim(), input.checked]));
        return { fields, amounts, cells, footer, filterChoices };
    }
    if (view === 'simulator') {
        const cards = page.locator('#simKpiGridContainer .sim-card');
        await expect(cards.first()).toContainText('987,65');
        const horizon = page.locator('#simHorizonSelect');
        if (!cold) {
            const changed = page.waitForResponse(res => res.url().endsWith('/api/simulator/run') &&
                res.request().postDataJSON().horizon_months === 18);
            await horizon.selectOption('18');
            await changed;
            await page.waitForFunction(() => window.app.config.sim_horizon === '18');
        }
        await expect(horizon).toHaveValue('18');
        await expect(page.locator('#simEventsContainer tr')).toContainText('15,03');
        const table = page.locator('#simMonthlyTableContainer table');
        if (!await page.locator('#simTableBody').evaluate(el => el.classList.contains('open'))) {
            await page.locator('#simTableChevron').click();
        }
        await expect(table.locator('tbody tr')).toHaveCount(18);
        const tableToggle = page.locator('.sim-collapsible-header').filter({ has: page.locator('#simTableChevron') });
        if (await tableToggle.getAttribute('tabindex') === '0') {
            await tableToggle.press('Enter');
            await expect(tableToggle).toHaveAttribute('aria-expanded', 'false');
            await tableToggle.press('Space');
            await expect(tableToggle).toHaveAttribute('aria-expanded', 'true');
        }
        const toolbar = page.locator('#simulatorRoot .view-header-toolbar');
        await toolbar.locator('.toolbar-btn.btn-primary').click();
        await expect(page.locator('#simScName')).toBeVisible();
        const color = await page.locator('#simScColor').inputValue();
        await page.locator('#simScenarioModal .modal-close-btn').click();
        await toolbar.locator('.toolbar-btn.btn-secondary').click();
        await expect(page.locator('#simPresetsModal')).toBeVisible();
        const templates = await page.locator('#simPresetsModal .preset-card').allInnerTexts();
        await page.locator('#simPresetsModal .modal-close-btn').click();
        await page.locator('#simEventsContainer [title]').filter({ hasText: '✏️' }).click();
        const form = page.locator('#simEventModal');
        await form.locator('#simEvType').selectOption('one_off_income');
        const event = await form.locator('input,select').evaluateAll(fields => fields.map(f => [f.id, f.value]));
        const update = '**/api/simulator/events/71';
        await page.route(update, route => route.fulfill({ json: route.request().postDataJSON() }));
        let payload;
        try {
            await form.locator('#simEvAmount').fill('16.42');
            const request = page.waitForRequest(req => req.method() === 'PUT' && req.url().endsWith('/api/simulator/events/71'));
            await form.locator('button[type=submit]').click();
            payload = (await request).postDataJSON();
            await expect(form).toHaveCount(0);
            await page.waitForFunction(() => !window.SimulatorView.isLoading);
            assert.equal(payload.amount, 16.42);
        } finally { await page.unroute(update); }
        const canvas = page.locator('#simChartCanvas');
        await page.waitForFunction(() => window.SimulatorView.chart?.getDatasetMeta(0).data[0]?.x > 0);
        const point = await page.evaluate(() => {
            const { x, y } = window.SimulatorView.chart.getDatasetMeta(0).data[0];
            return { x, y };
        });
        await canvas.scrollIntoViewIfNeeded();
        if (page.viewportSize().width < 768) {
            const bounds = await canvas.boundingBox();
            const session = await page.context().newCDPSession(page);
            try {
                await session.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{
                    x:bounds.x + point.x, y:bounds.y + point.y,
                }]});
                await session.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
            } finally { await session.detach(); }
        } else {
            await canvas.hover({ position: point });
        }
        await expect.poll(() => page.evaluate(() => window.SimulatorView.chart.tooltip.dataPoints[0]?.dataIndex)).toBe(0);
        const tooltip = await page.evaluate(() => window.SimulatorView.chart.tooltip.body.flatMap(item => item.lines));
        return {
            color, event, payload, tooltip, templates: templates.map(label => label.replace(/\s+/g, ' ').trim()),
            advice: (await page.locator('#simBreakEvenBannerContainer').innerText()).replace(/\s+/g, ' ').trim(),
            sources: await page.locator('#simSourcesBody > div > span').evaluateAll(nodes =>
                nodes.map(node => node.textContent.replace(/\s+/g, ' ').trim())),
            advanced: await page.locator('#simScenarioReadout > div').evaluateAll(nodes =>
                nodes.map(node => [node.querySelector('dt').textContent, node.querySelector('dd').textContent])),
            chart: await page.evaluate(() => window.SimulatorView.chart.data.datasets.map(series => ({
                label: series.label, values: Array.from(series.data), colors: series.pointBackgroundColor,
            }))),
            monthly: await table.locator('tbody tr, tfoot tr').evaluateAll(rows =>
                rows.map(row => Array.from(row.cells, cell => cell.innerText.replace(/\s+/g, ' ').trim()))),
            events: await page.locator('#simEventsContainer tr').evaluateAll(rows => rows.map(row =>
                Array.from(row.cells, cell => cell.innerText.replace(/\s+/g, ' ').trim()))),
            projections: await cards.evaluateAll(nodes => nodes.map(node => node.innerText.replace(/\s+/g, ' ').trim())),
            selectors: await page.locator('#simulatorRoot .view-header-bar select').evaluateAll(nodes =>
                nodes.map(node => [node.value, Array.from(node.options, option => option.textContent)])),
        };
    }
    if (view === 'autopilot') {
        await expect(page.locator('#kpiAccuracy')).toHaveText('97.4%');
        const review = page.locator('#apReviewSection');
        if (await review.evaluate(node => node.classList.contains('collapsed'))) await review.locator('.ap-collapsible-header').click();
        const reviewRows = review.locator(page.viewportSize().width < 768 ? '.ap-review-card' : '.ap-review-desktop-table tbody tr');
        await expect(reviewRows).toHaveCount(1);
        const reviewRow = reviewRows.first();
        const reviewData = await reviewRow.locator('.privacy-blur, .badge, .account-badge').allTextContents();
        const decisionFilter = page.locator('#feedFilterType');
        const filterLabels = await decisionFilter.locator('option').allTextContents();
        // Each option selects a distinct collection in the fixture. Wait for the rendered results,
        // including responses shared with a concurrent background refresh by the request cache.
        for (const [value, count] of [['type:new_entry', 1], ['action:AUTO_COMMIT', 2], ['', 3]]) {
            await expect(async () => {
                if (await decisionFilter.inputValue() !== value) await decisionFilter.selectOption(value);
                await expect(decisionFilter).toHaveValue(value);
                await expect(page.locator('#apDecisionsFeed .apl-row')).toHaveCount(count, {timeout:1500});
            }).toPass({timeout:10000});
        }
        const batches = page.locator('#apDecisionsFeed .ap-batch-card');
        await expect(batches).toHaveCount(2);
        const batch = batches.first();
        const mobile = page.viewportSize().width < 768;
        const batchTitle = batch.locator(mobile ? '.ap-mbatch-title' : '.apl-batch-title');
        await batchTitle.click();
        await expect(batch).toHaveClass(/collapsed/);
        await batchTitle.click();
        await expect(batch).not.toHaveClass(/collapsed/);
        let decisionDetail;
        if (mobile) {
            await batch.locator('.ap-mrow button.ap-mbtn-more').first().click();
            decisionDetail = await page.locator('.phone-sheet').innerText();
            await page.keyboard.press('Escape');
        } else {
            const row = batch.locator('.apl-row').first();
            await row.focus();
            await row.press('Enter');
            await expect(row).toHaveAttribute('aria-expanded', 'true');
            decisionDetail = await batch.locator('.apl-detail:visible').innerText();
            await row.press('Space');
            await expect(row).toHaveAttribute('aria-expanded', 'false');
        }
        if (mobile) {
            await batch.locator('.ap-mrow button.ap-mbtn-more').nth(1).click();
            await page.getByRole('menuitem').nth(1).click();
        } else {
            await batch.locator('.apl-row').nth(1).locator('.ap-btn-action').click();
        }
        const confirmation = page.locator('#inlineConfirm');
        await expect(confirmation).toBeVisible();
        const unpointMessage = await confirmation.locator('#confirmMessage').innerText();
        await confirmation.locator('#confirmCancel').click();
        const batchData = await batches.evaluateAll(cards => cards.map(card => ({
            id: card.dataset.batchId, title: card.querySelector('.apl-batch-title').textContent,
            count: card.querySelector('.ap-mbatch-count').textContent,
            amounts: [...card.querySelectorAll('.ap-mrow-amt')].map(el => el.textContent),
            actions: [...card.querySelectorAll('.apl-batch-actions button')].map(el => el.textContent.trim()),
        })));
        if (mobile) {
            await batch.locator('.ap-mbatch-head button').click();
            await page.getByRole('menuitem').first().click();
        } else {
            await batch.locator('.apl-tb[data-point-id]').click();
        }
        await expect(page.locator('input[name="apRestorePoint"]:checked')).toHaveValue('second');
        await page.locator('#confirmCancel').click();
        const restoreButton = page.locator('.ap-feed-filters-bar button').first();
        await restoreButton.click();
        const modal = page.locator('#inlineConfirm');
        const choices = modal.locator('input[name="apRestorePoint"]');
        await expect(choices).toHaveCount(2);
        await expect(choices.first()).toBeChecked();
        const restoreLabels = await choices.locator('..').allTextContents();
        await modal.locator('#confirmCancel').click();
        await restoreButton.click();
        await choices.last().check();
        await modal.locator('#apRestoreReplay').uncheck();
        await modal.locator('#confirmCancel').click();
        const header = page.locator('#apWorkshopSection .ap-collapsible-header');
        if (cold) await expect(page.locator('#apWorkshopSection')).not.toHaveClass(/collapsed/);
        if (await page.locator('#apWorkshopSection.collapsed').count()) await header.click();
        const rows = page.locator('#apLearnedRulesList tbody tr');
        await expect(rows).toHaveCount(15);
        await page.locator('.ap-header-btn:has([data-i18n="autopilot_settings_short"])').click();
        const switches = page.locator('#apSubtogglesDrawerList input');
        await expect(switches).toHaveCount(15);
        const options = await switches.evaluateAll(nodes => nodes.map(input => ({
            label: input.closest('label').previousElementSibling.innerText.replace(/\s+/g, ' ').trim(), checked: input.checked,
        })));
        const slider = page.locator('#thresholdSlider');
        const original = Number(await slider.inputValue());
        const adjacent = original === 99 ? original - 1 : original + 1;
        for (const threshold of [adjacent, original]) {
            const saved = page.waitForResponse(r => r.request().method() === 'PUT' && r.url().endsWith('/api/autopilot/threshold'));
            await slider.press(threshold > Number(await slider.inputValue()) ? 'ArrowRight' : 'ArrowLeft');
            await saved;
            await expect(page.locator('#thresholdValBadge')).toHaveText(threshold + '%');
            await expect(page.locator('#previewStatsText')).toContainText('37');
        }
        const applied = page.waitForRequest(r => r.url().endsWith('/api/autopilot/threshold') && r.postDataJSON()?.apply_to_existing);
        await page.locator('#btnApplyThresholdToExisting').click();
        assert.equal((await applied).postDataJSON().threshold, original);
        for (const [button, name] of [['#btnPresetFull', 'full'], ['.ap-drawer-footer button:first-child', 'balanced']]) {
            const changed = page.waitForRequest(r => r.url().endsWith('/api/autopilot/preset'));
            await page.locator(button).click();
            assert.equal((await changed).postDataJSON().preset, name);
            await expect(page.locator('#apCurrentPresetBadge')).toHaveText(await page.evaluate(key => window.i18n.t('autopilot_preset_' + key), name));
        }
        const previous = await switches.first().isChecked();
        try {
            for (const enabled of [!previous, previous]) {
                const [request] = await Promise.all([
                    page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/api/autopilot/subtoggle')),
                    switches.first().locator('..').click(),
                ]);
                assert.deepEqual(request.postDataJSON(), {key:'auto_reconcile_transactions', enabled});
                await expect(switches.first()).toBeChecked({checked:enabled});
            }
        } finally {
            await page.keyboard.press('Escape');
            await expect(page.locator('#apSettingsDrawer')).toBeHidden();
        }
        return {
            options, filterLabels, batchData, unpointMessage, reviewData:reviewData.map(label => label.trim().replace(/\s+/g, ' ')), decisionDetail: decisionDetail.replace(/\s+/g, ' ').trim(), restoreLabels: restoreLabels.map(label => label.trim()),
            metrics: await page.locator('.ap-hero-kpi-card, .ap-sec-kpi-item').evaluateAll(nodes =>
                nodes.map(node => node.innerText.replace(/\s+/g, ' ').trim())),
            count: await page.locator('#apWorkshopSummaryPill').innerText(),
            rules: await rows.evaluateAll(nodes => nodes.map(row => Array.from(row.cells, (cell, i) =>
                i === 3 ? ['Manuel','Manual'].includes(cell.textContent.trim()) : cell.textContent.trim()))),
        };
    }
    if (view === 'config') {
        const tabs = page.locator('#configTabsBar');
        await expect(tabs).toBeVisible();
        if (cold) await expect(tabs.locator('.active')).toHaveAttribute('data-tab', 'advanced');
        await tabs.locator('[data-tab="ai"]').click();
        await expect(page.locator('#conf_enable_ai')).toBeChecked();
        await expect(page.locator('#ollamaSettings')).toBeVisible();
        await tabs.locator('[data-tab="general"]').click();
        const themes = page.locator('#themeConfigGrid .theme-card');
        await themes.nth(1).click();
        await expect(themes.nth(1)).toHaveClass(/active/);
        await themes.first().click();
        const search = page.locator('#configSearchInput');
        await search.fill('Ollama');
        const matches = await page.locator('.config-card:visible').evaluateAll(cards => cards.map(card => card.id));
        await tabs.locator('[data-tab="advanced"]').click();
        await expect(search).toHaveValue('');
        return { matches, tabs: await tabs.locator('button').allInnerTexts(), themes: (await themes.locator('.theme-card-title').allTextContents()).map(name => name.replace(/\s/g, '')) };
    }
    if (view === 'overview') {
        await expect(page.locator('#ovCockpitCards .cockpit-card-value').first()).toBeVisible();
        await page.waitForFunction(() => !window.OverviewView._initInFlight);
        return page.evaluate(() => ({
            account: document.querySelector('#ovAccountTriggerLabel').textContent,
            gauges: document.querySelector('#ovCockpitGauges').innerText.trim(),
            cards: [...document.querySelectorAll('#ovCockpitCards .cockpit-card-value')].map(node => node.textContent.trim()),
            tracking: document.querySelector('#ovCockpitTracking .cockpit-tracking-status')?.textContent ?? '',
        }));
    }
    if (view === 'budgets') {
        await expect(page.locator('#budgetStatusContainer p, #budgetStatusContainer .bv-icon-btn').first()).toBeAttached();
        await expect(page.locator('#budgetStatusContainer')).toContainText('Mobilité');
        await page.locator('.bv-btn-new').click();
        await expect(page.locator('#newBudgetName')).toBeVisible();
        const fields = [];
        for (const type of ['Category','Project','Savings']) {
            await page.locator('label:has(#budgetType' + type + ')').click();
            fields.push(await page.locator('#budgetFormSection input:visible, #budgetFormSection select:visible').evaluateAll(inputs => inputs.map(input => [input.id, input.value])));
        }
        await page.locator('#budgetUnifiedModal .bv-icon-btn').first().click();
        return { fields, figures: await page.locator('#budgetStatusContainer .bv-period, #budgetStatusContainer .bv-section').allInnerTexts() };
    }
    if (view === 'analytics') {
        await page.waitForFunction(() => window.AnalyticsView._cachedQueryKey && document.querySelector('#analyticsContainer table, #analyticsContainer p'));
        await expect(page.locator('#analyticsContainer')).toContainText('Transports');
        return page.evaluate(() => ({
            accounts: [...document.querySelectorAll('#analyticsAccountBar button')].map(b => b.textContent.trim()),
            period: document.querySelector('#analyticsPeriod').value,
            options: [...document.querySelector('#analyticsPeriod').options].map(o => o.text),
            status: document.querySelector('#analyticsReconciled').value,
            values: [...document.querySelectorAll('#analyticsContainer > [data-type]')].map(card=>({
                heading:card.querySelector('.analytics-card-header').innerText.trim(),
                rows:[...card.querySelectorAll('.analytics-table-scroll-container:not(.floating-head) tr')]
                    .filter(row=>row.offsetHeight).map(row=>[...row.cells].map(cell=>cell.innerText.trim())),
            })),
        }));
    }
    if (view === 'recurrences') {
        await expect(page.locator('#rec-row-92')).toBeAttached();
        return page.evaluate(() => ({
            year: document.querySelector('#recYearDisplay').textContent,
            summary: [...document.querySelectorAll('#recurrenceStatsGrid strong')].map(el => el.textContent.trim()),
            buttons: [...document.querySelectorAll('.rec-filter-bar button')].map(el => [el.textContent.trim(), el.classList.contains('active')]),
            row: [...document.querySelector('#rec-row-92').cells].map(cell => cell.querySelector('select')?.value ?? cell.innerText.trim()),
        }));
    }
    if (view === 'chat') {
        await expect(page.locator('#chatSessionActiveTitle')).toHaveText('Budget familial');
        await expect(page.locator('#chatMessages')).toContainText('Prévision mensuelle');
        return page.evaluate(() => ({
            sessions: [...document.querySelectorAll('.chat-session-title-inner')].map(node => node.textContent),
            active: document.querySelector('.chat-session-item.active .chat-session-title-inner').textContent,
            role: document.querySelector('#chatRoleSelect').value,
            roles: [...document.querySelector('#chatRoleSelect').options].map(option => option.text),
            placeholder: document.querySelector('#chatInput').placeholder,
            send: document.querySelector('#chatSendBtn').textContent.trim(),
        }));
    }
    if (view === 'bank_sync') {
        await expect(page.locator('#bankConnectionsList h4').first()).toBeVisible();
        return page.locator('#bankConnectionsList').evaluate(list => ({
            labels: [...list.querySelectorAll('h4, p, button')].map(el => el.textContent.trim().replace(/\s+/g, ' ')),
            status: [...list.querySelectorAll('.bank-connection-status-badge')].map(el => el.textContent.trim()),
        }));
    }
    if (view === 'accounts') {
        const body = page.locator('#accountsBody');
        const accounts = await page.evaluate(async () => (await API.get('/api/accounts/')).map(account => ({
            name: account.name, balance: formatCurrency(account.current_balance ?? account.initial_balance, account.currency || 'EUR'),
        })));
        await expect(body.locator('.acc-row')).toHaveCount(accounts.length);
        for (const account of accounts) {
            const row = body.locator('.acc-row').filter({ has: page.getByText(account.name, { exact: true }) });
            await expect(row.locator('.acc-cur')).toHaveText(account.balance);
        }
        return body.locator('tr').evaluateAll(rows => rows.map(row =>
            [...row.querySelectorAll('.acc-group-title, .acc-group-label, .acc-group-total b, .acc-name, .acc-closed-badge, .acc-sub, .acc-src, .acc-init, .acc-cur, .acc-empty span')]
                .map(field => field.textContent.trim().replace(/\s+/g, ' '))));
    }
    if (view === 'categories') {
        // Wait for the app to finish loading the collection (empty databases are valid).
        await page.waitForSelector('#categoriesContainer .category-group-card tbody tr', { state: 'attached' });
        const menu = await inspectPhoneMenu(page, page.locator('.cat-row .cat-more').first());
        const groups = await page.locator('#categoriesContainer .category-group-card').evaluateAll(cards => cards.map(card => ({
            group: card.dataset.catType, heading: card.querySelector('h4').textContent.trim().replace(/\s+/g, ' '),
            rows: [...card.querySelectorAll('.cat-row')].map(row =>
                [row.querySelector('strong').textContent, row.querySelector('.cat-status-badge').textContent]),
        })));
        return { groups, menu };
    }
    await page.waitForFunction(() =>
        document.querySelector('#historyPhoneList .plist-row, #historyPhoneList .plist-empty') &&
        document.querySelector('#historyTableBody')?.textContent.trim() !== window.i18n.t('loading'));
    const menu = await inspectPhoneMenu(page, page.locator('#historyPhoneList .plist-more').first());
    const history = await page.locator('#historyTableBody tr').evaluateAll(rows => rows.map(row =>
        [...row.cells].map(cell => cell.classList.contains('col-history-actions')
            ? [...cell.children].map(child => child.textContent.trim())
            : cell.textContent.trim())));
    return { history, menu };
}

function comparePilotBaselines(actual, archived, lang, id) {
    const reference = require('../e2e/fixtures/autopilot_upstream.json')[lang];
    for (const key of ['options']) {
        assert.deepEqual(archived[key], reference[key].upstream, id + ' upstream ' + key);
        assert.deepEqual(actual[key], reference[key].previous, id + ' previous release ' + key);
    }
    const common = snapshot => Object.fromEntries(Object.entries(snapshot).filter(([key]) => !(key in reference)));
    assert.deepEqual(common(actual), common(archived), id);
}

async function checkPilotReturnAndReload(page) {
    async function readings() {
        await expect(page.locator('#kpiAccuracy')).toHaveText('97.4%');
        await expect(page.locator('#apDecisionsFeed .apl-row')).toHaveCount(3);
        return page.evaluate(() => ({
            metrics: ['kpiAccuracy','kpiHoursSaved','kpiReconciled','kpiCommitted','kpiRecurrences','kpiBudgets']
                .map(id => document.getElementById(id).textContent.trim()),
            amounts: Array.from(document.querySelectorAll('#apDecisionsFeed .apl-row .apl-amt'),cell => cell.textContent.trim()),
        }));
    }
    const original = await readings();
    assert.deepEqual(original.metrics,['97.4%','1.5 h','12','4','2','3']);
    assert.equal(original.amounts.length,3);
    await page.evaluate(() => window.app.loadView('overview'));
    await expect(page.locator('#apDecisionsFeed')).toHaveCount(0);
    await page.evaluate(() => window.app.loadView('autopilot'));
    assert.deepEqual(await readings(),original,'Auto-Pilot return');
    await page.reload();
    assert.deepEqual(await readings(),original,'Auto-Pilot cold reload');
}

async function compareBankSchedule(pages,pairs,id) {
    const states=pages.map(() => ({enabled:false,interval_hours:7}));
    const balances = async page => {
        const response=await page.request.get(new URL('/api/accounts/',page.url()).href);
        assert.equal(response.status(),200);
        return (await response.json()).map(({current_balance}) => Math.round(current_balance*100));
    };
    const initialBalances=await Promise.all(pages.map(balances));
    assert.deepEqual(initialBalances[0],initialBalances[1]);
    assert.equal(initialBalances[0].length,2);
    const writes=pages.map(() => []);
    const pathIs = path => url => url.pathname===path;
    const schedule = pathIs('/api/bank-sync/settings/auto-sync');
    const connections = pathIs('/api/bank-sync/connections');
    const vault = pathIs('/api/bank-sync/vault/status');
    const pilot = pathIs('/api/autopilot/status');
    const bank='#bankSyncAutoSyncCompact', header='#apAutoSyncCompact';
    async function navigate(page,route) {
        await page.evaluate(name => window.app.loadView(name),route);
    }
    async function controls(page,selector,enabled,hours) {
        const widget=page.locator(selector);
        await expect(widget).toBeVisible();
        await expect(widget.locator('select')).toHaveValue(String(hours));
        if (enabled) await expect(widget.locator('input')).toBeChecked();
        else await expect(widget.locator('input')).not.toBeChecked();
        return widget;
    }
    try {
        await Promise.all(pages.map(async (page,index) => {
            await page.route(schedule,async route => {
                if (route.request().method()==='POST') {
                    const change=route.request().postDataJSON();
                    writes[index].push(change);
                    Object.assign(states[index],change);
                }
                await route.fulfill({json:states[index]});
            });
            await page.route(connections,route => route.fulfill({json:[{id:9801,backend:'demo',label:'Compte test',accounts:[],is_active:true}]}));
            await page.route(vault,route => route.fulfill({json:{is_unlocked:false,server_unlocked:false,remaining_seconds:0}}));
            await page.route(pilot,route => route.fulfill({json:{is_enabled:true,managed_subtoggles:{},bank_auto_sync_enabled:true,vault_unlocked:false}}));
            // Les réponses synthétiques s'appliquent dès le démarrage de la route bancaire.
            await navigate(page,'bank_sync');
            await expect(page.locator(bank)).toHaveCount(1);
            await Promise.all([
                page.waitForResponse(response => connections(new URL(response.url())) && response.ok()),
                page.waitForResponse(response => schedule(new URL(response.url())) && response.ok()),
                page.reload(),
            ]);
            await dismissOverlays(page);
            const widget=await controls(page,bank,false,7);
            await widget.locator('input').focus();
            await widget.locator('input').press('Space');
            await controls(page,bank,true,7);
            await expect.poll(() => writes[index].length).toBe(1);
            await widget.locator('select').selectOption('48');
            await expect.poll(() => states[index].interval_hours).toBe(48);
            await controls(page,bank,true,48);
        }));
        await capturePair(pages,pairs,id+'-bank',bank);
        await Promise.all(pages.map(async page => {
            await navigate(page,'autopilot');
            const widget=await controls(page,header,true,48);
            await expect(widget.locator('button')).toBeVisible();
            await page.evaluate(() => {
                window.scheduleUnlockPrompts=0;
                window.schedulePreviousPrompt=window.BankSyncView.promptMasterPassword;
                window.BankSyncView.promptMasterPassword=async () => {window.scheduleUnlockPrompts++;return null;};
            });
            try {await widget.locator('button').click();await expect.poll(() => page.evaluate(() => window.scheduleUnlockPrompts)).toBe(1);}
            finally {await page.evaluate(() => {window.BankSyncView.promptMasterPassword=window.schedulePreviousPrompt;delete window.schedulePreviousPrompt;delete window.scheduleUnlockPrompts;});}
        }));
        await capturePair(pages,pairs,id+'-pilot',header);
        const accountWidget='.acc-sync-zone '+bank;
        await Promise.all(pages.map(async (page,index)=>{
            await navigate(page,'accounts');
            const widget=await controls(page,accountWidget,true,48);
            await widget.locator('select').selectOption('24');
            await expect.poll(()=>states[index].interval_hours).toBe(24);
            await controls(page,accountWidget,true,24);
            await page.evaluate(()=>{
                window.scheduleUnlockPrompts=0;window.schedulePreviousPrompt=window.BankSyncView.promptMasterPassword;
                window.BankSyncView.promptMasterPassword=async()=>{window.scheduleUnlockPrompts++;return null;};
            });
            try {await widget.locator('button').press('Enter');await expect.poll(()=>page.evaluate(()=>window.scheduleUnlockPrompts)).toBe(1);}
            finally {await page.evaluate(()=>{window.BankSyncView.promptMasterPassword=window.schedulePreviousPrompt;delete window.schedulePreviousPrompt;delete window.scheduleUnlockPrompts;});}
            await widget.locator('input').press('Space');await controls(page,accountWidget,false,24);
            await widget.locator('input').click();await controls(page,accountWidget,true,24);
            await widget.locator('select').selectOption('48');await controls(page,accountWidget,true,48);
            await page.reload();await controls(page,accountWidget,true,48);
        }));
        await capturePair(pages,pairs,id+'-accounts',accountWidget);
        await Promise.all(pages.map(async (page,index) => {
            await navigate(page,'autopilot');await controls(page,header,true,48);
            await page.reload();await controls(page,header,true,48);
            await navigate(page,'bank_sync');
            await controls(page,bank,true,48);
            await page.locator(bank+' input').click();
            await expect.poll(() => states[index].enabled).toBe(false);
            await controls(page,bank,false,48);
            await page.reload();
            await controls(page,bank,false,48);
            assert.deepEqual(writes[index].map(({enabled,interval_hours})=>[enabled,interval_hours]),[[true,7],[true,48],[true,24],[false,24],[true,24],[true,48],[false,48]]);
        }));
        await capturePair(pages,pairs,id+'-reload',bank);
        assert.deepEqual(await Promise.all(pages.map(balances)),initialBalances,id+' account balances');
        console.log('PASS',id);
    } finally {
        await Promise.all(pages.map(async page => {for(const path of [schedule,connections,vault,pilot]) await page.unroute(path);}));
    }
}

async function compareBankMapping(pages,pairs,id) {
    const remotes=[{id:'checking',label:'Checking',type:'checking',balance:70.25,currency:'EUR'},
        {id:'save',label:'Savings',type:'savings',balance:-7.13,currency:'CHF'}];
    const locals=[{id:5,name:'Checking',type:'Compte courant'},{id:6,name:'Other',type:'Livret'}];
    const accountUrl=url=>url.pathname==='/api/accounts/',mappingUrl=url=>url.pathname==='/api/bank-sync/connections/9832';
    const listUrl=url=>url.pathname==='/api/bank-sync/connections';
    const writes=pages.map(()=>[]),stream=url=>url.pathname.endsWith('/9832/test-stream');
    const open=async(page,reset=true)=>{
        await page.waitForFunction(()=>!window.BankSyncView?._savingMapping);
        await page.evaluate(async({remotes,locals,reset})=>{
            const bank=window.BankSyncView;bank.ensureModalsExist();
            const c={id:9832,backend:'demo',label:'Synthetic bank',is_active:true,account_mapping:JSON.stringify(reset?{checking:5}:{checking:6,save:53})};
            bank.connections=[c];bank.localAccounts=locals;bank.saveCachedRemoteAccounts(c,remotes);
            await bank.openMappingModal(c.id);
        },{remotes,locals,reset});
        await expect(page.locator('.mapping-select[data-remote-id=checking]')).toHaveValue(reset?'5':'6');
    };
    try {
        await Promise.all(pages.map(async(page,i)=>{
            await page.route(listUrl,route=>route.fulfill({json:[{id:9832,backend:'demo',label:'Synthetic bank',is_active:true,account_mapping:JSON.stringify({checking:6,save:53})}]}));
            await page.route(accountUrl,async route=>{
                if(route.request().method()!=='POST')return route.fulfill({json:locals.map(account=>({...account,current_balance:0,initial_balance:0,currency:'EUR'}))});
                writes[i].push(route.request().postDataJSON());await route.fulfill({json:{id:53,...route.request().postDataJSON()}});
            });
            await page.route(mappingUrl,async route=>{writes[i].push(route.request().postDataJSON());await route.fulfill({json:{}});});
            await open(page);
            await page.locator('.mapping-select[data-remote-id=checking]').selectOption('6');
            await page.locator('.mapping-create-btn').last().press('Enter');
            const form=page.locator('.mapping-quick-create-box:visible');
            await expect(form.locator('input[type=text]')).toBeFocused();
            await form.locator('input[type=text]').fill('Reserve <local>');
            await form.locator('select').selectOption('PEA');
            await form.locator('input[type=number]').fill('-7.13');
        }));
        await capturePair(pages,pairs,id+'-custom','#mappingModal > div');
        await Promise.all(pages.map(async(page,i)=>{
            await page.locator('.mapping-quick-create-box:visible button.btn-primary').click();
            await expect.poll(()=>writes[i].length).toBe(2);
            assert.deepEqual(writes[i][0],{name:'Reserve <local>',type:'PEA',initial_balance:-7.13,currency:'CHF'});
            assert.deepEqual(writes[i][1],{account_mapping:{checking:6,save:53}});
            await expect(page.locator('#mappingModal')).toBeHidden();
            await open(page);
            await page.locator('.mapping-bulk-cb[data-remote-id=save]').check();
            await expect(page.locator('#mappingBulkBtn')).toBeEnabled();
        }));
        await capturePair(pages,pairs,id+'-bulk','#mappingRowsContainer');
        await Promise.all(pages.map(async(page,i)=>{
            await page.locator('#mappingBulkBtn').click();
            await expect.poll(()=>writes[i].length).toBe(4);
            assert.equal(writes[i][2].initial_balance,-7.13);assert.equal(writes[i][2].currency,'CHF');
            assert.deepEqual(writes[i][3],{account_mapping:{checking:5,save:53}});
            await page.evaluate(()=>window.app.loadView('accounts'));
            await page.waitForSelector('.accounts-table-card');await open(page);
            const first=await page.locator('#mappingRowsContainer').innerText();
            await page.locator('#mappingModal .modal-close-btn').click();
            await page.reload();await page.waitForFunction(()=>window.BankSyncView && window.i18n?.t('bank_sync_mapping_title')!=='bank_sync_mapping_title');
            await open(page);assert.equal(await page.locator('#mappingRowsContainer').innerText(),first);
            await page.locator('.mapping-select[data-remote-id=checking]').selectOption('6');
            await page.locator('#mappingModal .modal-footer-pinned button.btn-primary').press('Enter');
            await expect.poll(()=>writes[i].length).toBe(5);assert.deepEqual(writes[i][4],{account_mapping:{checking:6}});
            await open(page);
            await page.evaluate(()=>{
                window.BankSyncView.clearCachedRemoteAccounts(window.BankSyncView.connections.find(connection=>connection.id===9832));
                window.oldMappingPassword=window.BankSyncView.promptMasterPassword;window.BankSyncView.promptMasterPassword=async()=>'fixture';
            });
            let attempts=0;
            await page.route(stream,async route=>{
                attempts++;
                const event=attempts===1?'error':'accounts',data=event==='error'?{message:'Mapping fixture unavailable'}:{accounts:remotes};
                await route.fulfill({status:200,contentType:'text/event-stream',body:'event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n'});
            });
            try {
                await page.evaluate(()=>window.BankSyncView.openMappingModal(9832,true));
                await expect(page.locator('#mappingRowsContainer')).toContainText('Mapping fixture unavailable');
                await page.locator('#mappingRowsContainer button.btn-primary').press('Enter');
                await expect(page.locator('.mapping-select[data-remote-id=checking]')).toBeVisible();
                assert.equal(attempts,2);
                await page.locator('#mappingModal .modal-close-btn').click();
                assert.equal(await page.evaluate(()=>window.BankSyncView.mappingEventSource),null);
            } finally {await page.evaluate(()=>{window.BankSyncView.promptMasterPassword=window.oldMappingPassword;delete window.oldMappingPassword;});await page.unroute(stream);}

        }));
        console.log('PASS',id);
    } finally {await Promise.all(pages.map(async page=>{await page.unroute(accountUrl);await page.unroute(mappingUrl);await page.unroute(listUrl);}));}
}

async function comparePendingBank(pages,pairs,id,width) {
    const ghost={csv_id:'react-ghost',account_id:4,account_name:'Checking',description:'Tram <bank>',category:'Transport',amount:12.75,raw_amount:-12.75,date_operation:'2026-12-01'};
    const match={...ghost,csv_id:'react-match',description:'Confirmed train',matched_db_id:78,is_reconciled:true};
    const state=()=>({total_confirmed_matches:1,total_matches:1,total_new:1,matches_by_tx_id:{78:match},accounts:[{account_id:4,account_name:'Checking',connection_id:11,bank_balance:87.25,local_reconciled_balance:100,transactions:[ghost,match]}]});
    const snapshots=pages.map(state),writes=pages.map(()=>[]);
    const endpoint=url=>url.pathname.startsWith('/api/bank-sync/') && ['pending','commit-ghost','commit-all-ghosts','reconcile-all-pending','purge-pending','react-ghost'].includes(url.pathname.split('/').pop());
    const apply=async(page,route,fresh=false)=>{
        if(fresh)await page.reload();
        else await page.evaluate(name=>window.app.loadView(name),route);
        await dismissOverlays(page);
        await page.waitForFunction(journal=>document.querySelector(journal?'#timelineGhostBox':'#bankPendingSyncBox'),route==='dashboard');
        await page.evaluate(async journal=>{
            const bank=window.BankSyncView;
            if(bank._inFlightPendingSyncPromise)await bank._inFlightPendingSyncPromise;
            window.API._invalidateInflight?.();
            await bank.loadPendingSync(true);
            if(journal)window.BankSyncView.renderGhostBox(document.getElementById('timelineGhostBox'));
        },route==='dashboard');
    };
    const banner='#bankPendingSyncBox';
    try {
        await Promise.all(pages.map(async(page,i)=>{
            await page.route(endpoint,async route=>{
                const path=new URL(route.request().url()).pathname.split('/').pop();
                if(path==='pending')return route.fulfill({json:snapshots[i]});
                const body=route.request().postData();writes[i].push({path,body:body?JSON.parse(body):null});
                return route.fulfill({json:{reconciled_count:1,committed_count:1,result:{created_ids:[78]},created_ids:[78]}});
            });
            await apply(page,'accounts');
            const header=page.locator(banner);
            await expect.poll(async()=>({
                dom:await header.count(),buttons:await header.getByRole('button').count(),
                amount:await page.evaluate(()=>window.BankSyncView._lastPendingSyncData?.total_new),page:i
            })).toEqual({dom:1,buttons:4,amount:1,page:i});
            await header.getByRole('button',{name:/⚡/}).hover();
            await expect(header.locator('.overview-bulk-tooltip').first()).toContainText('Confirmed train');
        }));
        await capturePair(pages,pairs,id+'-accounts',banner);
        await Promise.all(pages.map(async(page,i)=>{
            await apply(page,'bank_sync');
            const header=page.locator(banner);
            await header.getByRole('button',{name:/⚡/}).press('Enter');
            await expect.poll(()=>writes[i].filter(x=>x.path==='reconcile-all-pending').length).toBe(1);
            await header.getByRole('button',{name:/🗑/}).click();
            await page.locator('#confirmCancel').click();
            assert.ok(writes[i].every(x=>x.path!=='purge-pending'));
            await header.getByRole('button',{name:/🗑/}).click();
            await page.locator('#confirmOk').click();
            await expect.poll(()=>writes[i].filter(x=>x.path==='purge-pending').length).toBe(1);
            await apply(page,'bank_sync',true);
            await expect(header.getByRole('button',{name:/⚡/})).toContainText('(1)');
        }));
        await capturePair(pages,pairs,id+'-bank',banner);
        await Promise.all(pages.map(async(page)=>{
            await apply(page,'dashboard');
            await expect(page.locator(width<768?'#ghostCard_react-ghost':'#ghostRow_react-ghost')).toContainText('- 12.75 €');
        }));
        if(width<768){
            const more='#timelineHeader .mobile-actions-toggle',menu='#btnTimelinePendingMenu';
            await Promise.all(pages.map(async page=>{
                await page.locator(more).click();
                await expect(page.locator(menu)).toBeVisible();
            }));
            await capturePair(pages,pairs,id+'-journal',menu);
            await Promise.all(pages.map(async page=>{
                await page.locator(menu).click();
                await expect(page.locator('#bankSyncReviewModal').filter({visible:true})).toHaveCount(1);
                await apply(page,'dashboard',true);
                await page.locator(more).click();
                await expect(page.locator(menu)).toBeVisible();
            }));
            console.log('PASS',id);return;
        }
        const row='#ghostRow_react-ghost';
        await capturePair(pages,pairs,id+'-journal',row);
        await Promise.all(pages.map(async(page,i)=>{
            const labels=await page.evaluate(()=>Object.fromEntries(['ghost_link_single','ghost_edit_single','ghost_dismiss_single','ghost_validate_single'].map(key=>[key,window.i18n.t(key)])));
            await page.locator(row).getByTitle(labels.ghost_link_single).click();
            await expect(page.locator('#linkGhostSourceSummary')).toContainText('Tram <bank>');
            await page.locator('#linkGhostModal .modal-close-btn').click();
            await page.locator(row).getByTitle(labels.ghost_edit_single).click();
            await expect(page.locator('#operationModal')).toBeVisible();
            const amount=page.locator('#operationModal input').filter({visible:true});
            await expect.poll(()=>amount.evaluateAll(inputs=>inputs.some(input=>Number(input.value)===12.75))).toBe(true);
            await page.evaluate(()=>window.FormView.close());
            await page.locator(row).getByRole('button',{name:new RegExp(labels.ghost_validate_single)}).click();
            await expect.poll(()=>writes[i].filter(x=>x.path==='commit-ghost').length).toBe(1);
            const posted=writes[i].find(x=>x.path==='commit-ghost').body;
            assert.equal(posted.transaction.csv_id,ghost.csv_id);assert.equal(posted.transaction.raw_amount,-12.75);assert.equal(posted.connection_id,11);
            await apply(page,'dashboard');
            await page.locator(row).getByTitle(labels.ghost_dismiss_single).click();
            await expect.poll(()=>writes[i].filter(x=>x.path===ghost.csv_id).length).toBe(1);
            await apply(page,'dashboard',true);
            await expect(page.locator(row)).toContainText('- 12.75 €');
            const commit=page.locator('#ghostRowsBox .overview-bulk-wrapper button').filter({hasText:'📥'});
            await commit.click();await page.locator('#confirmOk').click();
            await expect.poll(()=>writes[i].filter(x=>x.path==='commit-all-ghosts').length).toBe(1);
        }));
        console.log('PASS',id);
    } finally {await Promise.all(pages.map(page=>page.unroute(endpoint)));}
}

async function compareGhostLink(pages,pairs,id) {
    const target={id:42,description:'Ticket <local>',category:'Ticket',amount:17.50,date_operation:'2026-12-01',from_account_id:4};
    const ghost={csv_id:'local-1',description:'Bus <online>',raw_description:'TRANSIT TERMINAL',category:'Transport',account_id:4,account_name:'Checking',date_operation:'2026-12-01',raw_amount:-18.25,amount:18.25};
    const list=url=>url.pathname==='/api/transactions/' && url.searchParams.get('limit')==='40';
    const detail=url=>url.pathname==='/api/transactions/42';
    const submit=url=>url.pathname==='/api/bank-sync/link-ghost';
    const writes=pages.map(()=>[]),lookups=pages.map(()=>[]);
    async function submitLink(page,index) {
        const button=page.locator('#btnSubmitLinkGhost');
        await expect(button).toBeEnabled();await button.press('Enter');
        // The prior React button retained disabled=true in its props after a controller enabled its DOM node.
        if(index===0 && process.env.COMPARE_BASELINE_BUNDLE){
            await expect(page.locator('#linkGhostModal')).toBeVisible();
            await page.evaluate(()=>window.BankSyncView.submitGhostLink());
        }
        await expect(page.locator('#linkGhostModal')).toBeHidden();
    }
    const open=async(page,review)=> {
        await page.evaluate(({ghost,review})=>{
            const bank=window.BankSyncView;
            window.app.categoriesList=['Ticket','Transport','Other'].map(name=>({name,type:'expense_var'}));
            if(review){
                bank.activeConnId=12;bank.currentAccountIndex=0;
                bank.previewData={accounts:[{account_name:'Checking',account_id:4,transactions:[{...ghost}]}]};
                return bank.openLinkFromReview(ghost.csv_id);
            }
            bank.ghostTransactions=[{...ghost}];
            return bank.openLinkGhostModal(ghost.csv_id);
        },{ghost,review});
        await expect(page.locator('#linkGhostSourceSummary')).toContainText(ghost.description);
        await expect(page.locator('#linkGhostResultsList')).toContainText(target.description);
    };
    try {
        await Promise.all(pages.map(async(page,index)=>{
            await page.route(list,route=>{lookups[index].push(new URL(route.request().url()).searchParams);return route.fulfill({json:[target]});});
            await page.route(detail,route=>route.fulfill({json:target}));
            await page.route(submit,route=>{writes[index].push(route.request().postDataJSON());return route.fulfill({json:{}});});
            await open(page,false);
            await page.locator('#linkGhostSearchInput').fill('Ticket');
            await expect.poll(()=>lookups[index].some(q=>q.get('search')==='Ticket' && q.get('unreconciled_only')==='true')).toBe(true);
            await page.locator('#linkGhostUnrecOnly').uncheck();
            await expect.poll(()=>lookups[index].some(q=>q.get('search')==='Ticket' && !q.has('unreconciled_only'))).toBe(true);
            await page.locator('#linkGhostResultsList').getByText(target.description,{exact:true}).click();
            await expect(page.locator('#linkFinalDesc')).toHaveValue(target.description);
            await expect(page.locator('#linkFinalAmount')).toHaveValue('18.25');
            await page.locator('#linkPillAmountDb').click();await expect(page.locator('#linkFinalAmount')).toHaveValue('17.50');
            await page.locator('#linkPillDescOnline').click();await expect(page.locator('#linkFinalDesc')).toHaveValue(ghost.description);
            await page.locator('#linkPillCatOnline').click();await expect(page.locator('#linkFinalCategory')).toHaveValue('Transport');
            await page.locator('#linkFinalAmount').fill('0');await page.locator('#linkFinalReconDate').fill('2026-12-02');
        }));
        await capturePair(pages,pairs,id+'-pending','#linkGhostModal > div');
        await Promise.all(pages.map(async(page,index)=>{
            await submitLink(page,index);
            assert.deepEqual(writes[index],[{csv_id:ghost.csv_id,target_tx_id:42,description:ghost.description,amount:index===0 && !process.env.COMPARE_BASELINE_BUNDLE?17.5:0,category:'Transport',is_coming:false,reconciliation_date:'2026-12-02'}]);
            await page.evaluate(()=>window.app.loadView('overview'));await open(page,true);
            await page.locator('#linkGhostResultsList').getByText(target.description,{exact:true}).click();
            await expect(page.locator('#linkFinalCategory')).toHaveValue(target.category);
        }));
        await capturePair(pages,pairs,id+'-review','#linkGhostModal > div');
        await Promise.all(pages.map(async(page,index)=>{
            const before=await page.locator('#linkGhostSourceSummary').innerText();
            await submitLink(page,index);
            const tx=await page.evaluate(()=>window.BankSyncView.previewData.accounts[0].transactions[0]);
            assert.equal(tx.matched_db_id,42);assert.equal(tx.amount,18.25);assert.equal(tx.is_reconciled,true);
            await page.reload();await page.waitForFunction(()=>window.BankSyncView && window.i18n?.t('ghost_link_modal_title')!=='ghost_link_modal_title' && window.app);
            await open(page,true);assert.equal(await page.locator('#linkGhostSourceSummary').innerText(),before);
            await page.locator('#linkGhostModal .modal-close-btn').click();assert.equal(writes[index].length,1);
        }));
        console.log('PASS',id);
    } finally {await Promise.all(pages.map(async page=>{await page.unroute(list);await page.unroute(detail);await page.unroute(submit);}));}
}

async function compareBalanceAdjustment(pages,pairs,id) {
    const writes=pages.map(() => []);
    const endpoint=url => url.pathname==='/api/accounts/4/reconcile-balance-delta';
    const modal='#balanceAdjustModal';
    const open=async (page,credit) => {
        await page.evaluate(credit => {
            window.app.categoriesList=['Intérêts','Épargne','Frais bancaires','Autre <local>'];
            window.BankSyncView.openBalanceAdjustModal(4,'Checking <local>',credit?113:100.25,112.8,credit?0.2:-12.55);
        },credit);
        await expect(page.locator(modal)).toBeVisible();
    };
    try {
        await Promise.all(pages.map(async (page,index) => {
            await page.route(endpoint,async route => {writes[index].push(route.request().postDataJSON());await route.fulfill({json:{}});});
            await open(page,false);
            await expect(page.locator('#balanceAdjustModalHeader')).toContainText('100.25 €');
            await expect(page.locator('#balanceAdjustModalHeader')).toContainText('112.80 €');
            await expect(page.locator('#btnAdjustCreateTx')).toContainText('-12.55 €');
            await page.locator('#balanceAdjustTxDesc').fill('Fee <bank>');
            await page.locator('#balanceAdjustTxCategory').selectOption('Autre <local>');
        }));
        await capturePair(pages,pairs,id+'-debit',modal+' > div');
        await Promise.all(pages.map(async (page,index) => {
            await page.locator('#btnAdjustCreateTx').press('Enter');
            await expect(page.locator(modal)).toBeHidden();
            await expect.poll(() => writes[index].length).toBe(1);
            assert.deepEqual(writes[index][0],{mode:'transaction',delta:-12.55,transaction_date:new Date().toISOString().slice(0,10),transaction_description:'Fee <bank>',transaction_category:'Autre <local>'});
            await open(page,true);
            await expect(page.locator('#btnAdjustInitialBalance')).toContainText('+0.20 €');
            await expect(page.locator('#balanceAdjustTxCategory')).toHaveValue('Intérêts');
        }));
        await capturePair(pages,pairs,id+'-credit',modal+' > div');
        await Promise.all(pages.map(async (page,index) => {
            await page.locator('#btnAdjustInitialBalance').click();
            await expect(page.locator(modal)).toBeHidden();
            assert.equal(writes[index][1].mode,'initial_balance');
            assert.equal(writes[index][1].delta,0.2);
            await page.evaluate(() => window.app.loadView('overview'));
            await open(page,false);
            const before=await page.locator('#balanceAdjustModalHeader').innerText();
            await page.locator(modal+' .modal-close-btn').click();
            await page.reload();
            await page.waitForFunction(() => window.BankSyncView && window.i18n?.t('modal_adjust_header_bank_bal') !== 'modal_adjust_header_bank_bal' && window.app);
            await open(page,false);
            assert.equal(await page.locator('#balanceAdjustModalHeader').innerText(),before);
            await page.locator(modal+' .modal-close-btn').click();
            assert.equal(writes[index].length,2);
        }));
        console.log('PASS',id);
    } finally {await Promise.all(pages.map(page => page.unroute(endpoint)));}
}

async function checkReviewWrites(page) {
    await page.reload();
    await dismissOverlays(page);
    const reviewRow = page.locator(page.viewportSize().width < 768 ? '.ap-review-card' : '.ap-review-desktop-table tbody tr').first();
    const queue = url => url.pathname === '/api/autopilot/review-queue';
    const writes = '**/api/autopilot/review/87/**';
    const fixture = await page.evaluate(async () => (await API.get('/api/autopilot/review-queue'))[0]);
    let items = [fixture];
    await page.route(queue, route => route.fulfill({json:items}));
    await page.route(writes, route => {
        items = route.request().url().includes('/link') ? [{...fixture, description:'Vérification suivante', candidate_forecasts:[]}] : [];
        return route.fulfill({json:{message:'OK'}});
    });
    try {
        const linkArea = reviewRow.locator('.candidate-forecast-action');
        await linkArea.locator('button').click();
        await linkArea.locator('button').last().click();
        await linkArea.locator('button').click();
        const [linkRequest] = await Promise.all([
            page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/api/autopilot/review/87/link')),
            linkArea.locator('button.btn-success').click(),
        ]);
        assert.deepEqual(linkRequest.postDataJSON(), { target_forecast_id: 93, learn_rule: true });
        await expect(reviewRow).toContainText('Vérification suivante');
        const validateRequest = page.waitForRequest(req => req.method() === 'POST' && req.url().includes('/review/87/validate?force_keep_current=true'));
        await reviewRow.locator('button.btn-secondary').filter({ hasText: await page.evaluate(() => window.i18n.t('autopilot_review_btn_confirm')) }).click();
        assert.deepEqual((await validateRequest).postDataJSON(), {});
        await expect(page.locator('#apReviewListContainer [data-i18n="autopilot_review_empty"]')).toBeVisible();
    } finally {
        await page.unroute(queue);
        await page.unroute(writes);
    }
}

async function checkRestoreWrite(page) {
    await page.locator('.ap-feed-filters-bar button').first().click();
    const modal = page.locator('#inlineConfirm');
    await modal.locator('input[name="apRestorePoint"]').last().check();
    await modal.locator('#apRestoreReplay').uncheck();
    const [post] = await Promise.all([
        page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/api/autopilot/restore-points/second/restore')),
        page.waitForEvent('domcontentloaded'),
        modal.locator('#confirmOk').click(),
    ]);
    assert.deepEqual(post.postDataJSON(), {replay:false});
    await expect(page.locator('#apReviewSection')).toBeVisible();
}

async function leaveChatDuringGeneration(page) {
    let release;
    const paused = new Promise(resolve => { release = resolve; });
    const stream = '**/api/chat/sessions/73/message';
    const notify = '**/api/chat/sessions/73/notify-on-complete';
    await page.route(stream, async route => {
        await paused;
        await route.fulfill({ contentType: 'text/event-stream', body: 'data: [DONE]\n\n' });
    });
    await page.route(notify, route => route.fulfill({ json: { ok: true } }));
    try {
        await page.locator('#chatInput').fill('Comparaison locale');
        await page.locator('#chatInput').press('Enter');
        await expect(page.locator('#chatSendBtn')).toHaveClass(/btn-stop/);
        const notified = page.waitForRequest(notify);
        await page.evaluate(() => window.app.loadView('categories'));
        await notified;
        release();
        await page.waitForFunction(() => !window.ChatView.isStreaming);
        await expect(page.locator('#chatMessages')).toHaveCount(0);
        await expect(page.locator('#categoriesContainer')).toBeVisible();
    } finally {
        release();
        await page.unroute(stream);
        await page.unroute(notify);
    }
}

async function compareAnalyticsControls(pages, pairs, id) {
    const names = Array.from({length:16}, (_,i) => 'Catégorie <' + (i+1) + '>');
    const year = new Date().getFullYear();
    const month = year + '-01';
    const byName = make => Object.fromEntries(names.map((name,i) => [name,make(16-i)]));
    const categories = {months:[month],years:[year],transfer_flow:{in:{[month]:19.55},out:{[month]:12.75}},by_type:{expense_var:{
        grand_total:136,totals_per_cat:byName(x=>x),categories:byName(x=>({[month]:x})),
        annual_by_cat:byName(x=>({[year]:x})),annual_totals_per_year:{[year]:136},totals_per_month:{[month]:136},
    }}};
    const history = [year-2,year-1,year].flatMap((y,i) => [
        {date:y+'-01-01',balance:(i+1)*100-12.75},{date:y+'-01-02',balance:(i+1)*100+19.55},
    ]);
    const stats = '**/api/stats/categories_by_month?*';
    const balances = '**/api/stats/trends/**';
    const rhythm = '**/api/stats/rhythm?*';
    const fixtures = [
        [stats,r=>r.fulfill({json:categories})],
        [balances,r=>r.fulfill({json:{history}})],
        [rhythm,r=>r.fulfill({json:{income:365.25,fixed:12,variable:24,nbDays:31}})],
    ];
    const keys = ['analytics_display_mode','analytics_period','analytics_breakdown_style','analytics_balance_compare','analytics_rhythm_granularity','omni_current_view'];
    const previous = await Promise.all(pages.map(page => page.evaluate(keys =>
        Object.fromEntries(keys.map(key => [key, window.ProfileStorage.get(key)])), keys)));
    try {
        await Promise.all(pages.map(async page => {
            for (const [pattern,handle] of fixtures) await page.route(pattern,handle);
            await page.evaluate(year => {
                for (const [key,value] of Object.entries({analytics_display_mode:'charts', analytics_period:'y'+year,
                    analytics_breakdown_style:'bars', analytics_balance_compare:'0',analytics_rhythm_granularity:'month'})) {
                    window.ProfileStorage.set(key,value);
                }
                window.ProfileStorage.set('omni_current_view','analytics');
            },year);
            await page.evaluate(() => window.app.loadView('analytics'));
            await page.reload();
            await dismissOverlays(page);
            await expect(page.locator('.an-rank-row:visible')).toHaveCount(12);
            await page.locator('.an-rank-more').click();
            await expect(page.locator('.an-rank-row:visible')).toHaveCount(16);
            await page.locator('[data-style="ring"]').click();
            const other = page.locator('.an-legend-row.is-other');
            await other.focus();
            await page.keyboard.press('Enter');
            await expect(page.locator('.an-other-list')).toContainText('Catégorie <16>');
            await expect(page.locator('.an-other-list')).toBeVisible();
            await page.locator('[data-gran="day"]').click();
            await page.locator('#anCompareWrap').click();
            await expect(page.locator('#anCompareCheck')).toBeChecked();
            await expect(page.locator('#anBalanceLegend')).toContainText(String(year-1));
        }));
        async function inspectMonth(page) {
            const group=page.locator('#anBarsWrap .an-month').first();
            await group.dispatchEvent('pointerdown',{pointerType:'touch'});
            const tip=page.locator('#anBarsWrap .an-tip');
            await expect(tip).toBeVisible();
            const actual=await tip.locator('b').allTextContents();
            const expected=await page.evaluate(()=>[0,19.55,136,12.75,-129.2].map(v=>window.formatCurrency(v)));
            assert.deepEqual(actual,expected);
            return actual;
        }
        const selected=await Promise.all(pages.map(inspectMonth));
        assert.deepEqual(selected[0],selected[1]);
        await capturePair(pages,pairs,id+'-monthly-tooltip','.an-card-bars');
        await Promise.all(pages.map(async(page,i)=>{
            await page.locator('#anBarsTitle').dispatchEvent('pointerdown',{pointerType:'touch'});
            const tip=page.locator('#anBarsWrap .an-tip');
            await expect(tip).toBeHidden();
            if (i===1) {
                const group=page.locator('#anBarsWrap .an-month').first();
                await group.focus();
                await expect(tip).toBeVisible();
                await group.press('Escape');
                await expect(tip).toBeHidden();
            }
        }));
        await capturePair(pages,pairs,id+'-expanded','.an-card-break');
        await capturePair(pages,pairs,id+'-comparison','.an-card-balance');
        async function traceBalance(page) {
            const plot=page.locator('#anBalanceWrap svg');
            const tip=page.locator('#anBalanceWrap .an-tip');
            await page.locator('.an-card-balance').evaluate(card=>card.scrollIntoView({block:'center',behavior:'instant'}));
            await expect(plot.locator('.an-line')).toHaveCount(3);
            const rect=await plot.boundingBox();
            await plot.dispatchEvent('pointerdown',{pointerType:'touch',clientX:rect.x+1,buttons:1});
            await expect(tip).toBeVisible();
            const start=await tip.locator('b').allTextContents();
            assert.deepEqual(start,await page.evaluate(()=>[287.25,187.25,87.25].map(v=>window.formatCurrency(v))));
            await plot.dispatchEvent('pointermove',{pointerType:'touch',clientX:rect.x+rect.width-1,buttons:1});
            const end=await page.evaluate(()=>[319.55,219.55,119.55].map(v=>window.formatCurrency(v)));
            await expect(tip.locator('b').first()).toHaveText(end[0]);
            assert.deepEqual(await tip.locator('b').allTextContents(),end);
            return {
                table:await page.locator('#anBalanceTable td').allTextContents(),
                paths:await plot.locator('.an-line').evaluateAll(nodes=>nodes.map(n=>[n.getAttribute('d'),getComputedStyle(n).stroke])),
                dots:await plot.locator('.an-dot').count(),
            };
        }
        const traces=await Promise.all(pages.map(traceBalance));
        assert.deepEqual(traces[1],traces[0]);
        assert.equal(traces[1].dots,3);
        await Promise.all(pages.map(page=>page.locator('.an-card-balance').evaluate(card=>card.scrollIntoView({block:'center',behavior:'instant'}))));
        await capturePair(pages,pairs,id+'-balance-trace','.an-card-balance');
        const snapshots = await Promise.all(pages.map(async page => {
            const values = () => page.locator('#anRhythmIncome,#anRhythmNet,#anBalanceLegend').allInnerTexts();
            const before = await values();
            await page.reload();
            await dismissOverlays(page);
            await expect(page.locator('#anCompareCheck')).toBeChecked();
            await expect(page.locator('#anBalanceLegend')).toContainText(String(year-1));
            await expect(page.locator('[data-gran="day"]')).toHaveAttribute('aria-pressed','true');
            await expect(page.locator('[data-style="ring"]')).toHaveAttribute('aria-pressed','true');
            assert.deepEqual(await traceBalance(page),traces[0]);
            await page.locator('#anCompareWrap').click();
            await expect(page.locator('#anBalanceTable tbody')).toHaveCount(0);
            await expect(page.locator('#anBalanceWrap .an-line')).toHaveCount(1);
            await page.locator('#anCompareWrap').click();
            await page.evaluate(()=>window.app.loadView('dashboard'));
            await page.evaluate(()=>window.app.loadView('analytics'));
            await expect(page.locator('#anCompareCheck')).toBeChecked();
            await expect(page.locator('#anBalanceLegend')).toContainText(String(year-1));
            assert.deepEqual(await traceBalance(page),traces[0]);
            assert.deepEqual(await inspectMonth(page),selected[0]);
            assert.deepEqual(await values(), before);
            return before;
        }));
        assert.deepEqual(snapshots[1],snapshots[0]);
        console.log('PASS',id);
    } finally {
        await Promise.all(pages.map(async (page,index) => {
            for (const [pattern,handle] of fixtures) await page.unroute(pattern,handle);
            await page.evaluate(saved => {
                for (const [key,value] of Object.entries(saved)) {
                    if (value === null) window.ProfileStorage.remove(key);
                    else window.ProfileStorage.set(key,value);
                }
            },previous[index]);
            await page.reload();
            await dismissOverlays(page);
        }));
    }
}

async function compareThemeMenu(pages,pairs,id,width) {
    const mobile = width === 390;
    const menu = mobile ? '#mobileThemeList' : '#themeMenu';
    const button = mobile ? '.tabbar-more' : '#themeToggle';
    const options = mobile ? '.mobile-theme-item' : '.theme-menu-option';
    const originals = await Promise.all(pages.map(async page => {
        const initial = await page.evaluate(() => window.ThemeManager.currentThemeId);
        await page.locator(button).click();
        if (!mobile) {
            await page.locator('.logo').click();
            await expect(page.locator(menu)).toBeHidden();
            await page.locator(button).click();
        }
        await page.locator(menu+' '+options).nth(2).click();
        await expect(page.locator('body')).toHaveClass(/theme-titanium-dark/);
        if (!mobile) await page.locator(button).click();
        await expect(page.locator(menu+' '+options).nth(2)).toHaveClass(/active/);
        return initial;
    }));
    await capturePair(pages,pairs,id+'-selected',menu);
    await Promise.all(pages.map(async (page,index) => {
        await page.reload();
        await dismissOverlays(page);
        await expect(page.locator('body')).toHaveClass(/theme-titanium-dark/);
        await page.locator(button).click();
        await expect(page.locator(menu+' '+options).nth(2)).toHaveClass(/active/);
        const original = await page.evaluate(id => window.ThemeManager.getThemes().findIndex(theme => theme.id === id), originals[index]);
        await page.locator(menu+' '+options).nth(original).click();
        if (mobile) await page.locator('#sidebarCloseBtn').click();
    }));
}

async function compareLanguageMenu(pages, pairs, lang, width) {
    const mobile = width === 390;
    const other = lang === 'fr' ? 'en' : 'fr';
    const label = code => code === 'fr' ? 'Français' : 'English';
    const menu = mobile ? '#mobileLangList' : '#langMenu';
    async function verify(page, code) {
        await expect(page.locator('html')).toHaveAttribute('lang', code);
        await expect(page.locator('#currentLangFlag')).toHaveClass(new RegExp('fi-' + (code === 'fr' ? 'fr' : 'gb')));
        for (const selector of ['#mobileLangList', '#langMenu']) {
            await expect(page.locator(selector + ' .active')).toContainText(label(code));
        }
        assert.equal(await page.evaluate(() => localStorage.getItem('omni_lang')), code);
    }
    async function open(page) {
        await page.locator(mobile ? '.tabbar-more' : '#langToggleBtn').click();
        await expect(page.locator(menu)).toBeVisible();
    }
    await Promise.all(pages.map(async page => {
        await open(page);
        if (!mobile) {
            await page.locator('.logo').click();
            await expect(page.locator(menu)).toBeHidden();
            await open(page);
        }
        await page.locator(menu).getByText(label(other), {exact:true}).click();
        await verify(page, other);
        if (!mobile) {
            await expect(page.locator(menu)).toBeHidden();
            await open(page);
        }
    }));
    const id = 'language_menu-' + lang + '-' + width;
    await capturePair(pages, pairs, id, menu);
    await Promise.all(pages.map(async page => {
        await page.reload();
        await dismissOverlays(page);
        await verify(page, other);
        await open(page);
        await page.locator(menu).getByText(label(lang), {exact:true}).click();
        await verify(page, lang);
        if (mobile) await page.locator('#sidebarCloseBtn').click();
    }));
    console.log('PASS', id);
}

async function compareDisplayPreferences(pages, pairs, id, width) {
    const mobile = width === 390;
    async function toggle(page) {
        if (mobile) await page.locator('.tabbar-more').click();
        for (const [key, label] of [['compact', 'compact'], ['privacy', 'privacy']]) {
            const button = mobile ? page.locator('.mobile-quick-btn').filter({has:page.locator('[data-i18n="mobile_action_' + label + '"]')}) : page.locator('#' + key + 'Toggle');
            await button.click();
        }
    }
    async function verify(page, enabled) {
        for (const key of ['privacy', 'compact']) {
            await expect.poll(() => page.evaluate(key => document.body.classList.contains(key + '-mode'), key)).toBe(enabled);
            assert.equal(await page.evaluate(key => window.ProfileStorage.get('omni_' + key), key), String(enabled));
        }
        await expect(page.locator('#compactToggle rect')).toHaveCount(enabled ? 4 : 3);
        await expect(page.locator('#privacyToggle')).toHaveText(enabled ? '🙈' : '👁️');
    }
    await Promise.all(pages.map(async page => { await toggle(page); await verify(page, true); }));
    await capturePair(pages, pairs, id, mobile ? '.mobile-quick-actions-grid' : '.header-actions');
    await Promise.all(pages.map(async page => {
        await page.reload();
        await dismissOverlays(page);
        await verify(page, true);
        await toggle(page);
        await verify(page, false);
        if (mobile) await page.locator('#sidebarCloseBtn').click();
    }));
    console.log('PASS', id);
}

async function compareNavigation(pages, pairs, id, width) {
    const mobile = width === 390;
    const targets = await Promise.all(pages.map(async page => {
        await page.evaluate(() => window.app.loadView('dashboard'));
        if (mobile) {
            await page.locator('.tabbar-more').click();
            await expect(page.locator('#sidebar')).toHaveClass(/mobile-open/);
            await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('hidden');
            await page.locator('#sidebarCloseBtn').click();
            await expect(page.locator('#sidebar')).not.toHaveClass(/mobile-open/);
            await page.locator('.tabbar-more').click();
            await page.locator('#sidebarOverlay').dispatchEvent('click');
            await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
            await page.locator('.tabbar-more').click();
            return 'config';
        }
        const more = page.locator('.main-nav .nav-more-btn');
        await expect(more).toBeVisible();
        await expect(page.locator('.main-nav .active')).toBeVisible();
        await more.click();
        const hidden = page.locator('.main-nav .nav-overflowed');
        const labels = await hidden.locator('[data-i18n]').allTextContents();
        assert.deepEqual(await page.locator('.nav-more-item [data-i18n]').allTextContents(), labels);
        await page.keyboard.press('Escape');
        await expect(page.locator('.nav-more-menu')).toBeHidden();
        await more.click();
        await page.locator('#timelineHeader h2').click();
        await expect(page.locator('.nav-more-menu')).toBeHidden();
        await more.click();
        return hidden.last().getAttribute('data-view');
    }));
    assert.equal(targets[1], targets[0]);
    const target = targets[0];
    await capturePair(pages, pairs, id, mobile ? '.mobile-nav' : '.nav-more-menu');
    await Promise.all(pages.map(async (page,index) => {
        if (mobile) await page.locator('.mobile-nav [data-view="'+target+'"]').click();
        else await page.locator('.nav-more-item').last().click();
        await expect.poll(() => page.evaluate(() => window.app.currentView)).toBe(target);
        if (mobile) await expect(page.locator('#sidebar')).not.toHaveClass(/mobile-open/);
        else {
            await expect(page.locator('.nav-more-menu')).toBeHidden();
            await expect(page.locator('.main-nav .active[data-view="'+target+'"]')).toBeVisible();
            const hidden = page.locator('.main-nav .nav-overflowed');
            const initialCount = await hidden.count();
            await page.setViewportSize({width:1920,height:900});
            await expect.poll(() => hidden.count()).toBeLessThan(initialCount);
            await expect(page.locator('.main-nav .active')).toBeVisible();
            await page.setViewportSize({width,height:900});
        }
        await page.reload();
        await dismissOverlays(page);
        await expect.poll(() => page.evaluate(() => window.app.currentView)).toBe(target);
        if (index === 1) assert.ok(page.url().includes(target));
        if (mobile) {
            const journal = page.locator('.mobile-tabbar [data-view="dashboard"]');
            await journal.click();
            await expect.poll(() => page.evaluate(() => window.app.currentView)).toBe('dashboard');
            await page.reload();
            await dismissOverlays(page);
            await expect.poll(() => page.evaluate(() => window.app.currentView)).toBe('dashboard');
        }
    }));
    console.log('PASS',id);
}

async function compareChatBankSync(pages, pairs, id) {
    const endpoint = '**/api/chat/apply-action';
    const feedback = '**/api/chat/sessions/*/system-message';
    const button = 'button[data-action-id="act_msg_9801_0"]';
    const requests = [[], []];
    const release = [];
    const feedbackWrites = [0, 0];
    await Promise.all(pages.map(async (page, index) => {
        await page.route(endpoint, async route => {
            const request = route.request();
            requests[index].push({body:request.postDataJSON(), token:request.headers()['x-omnibank-vault-token']});
            if (requests[index].length === 1) return route.fulfill({status:503, json:{detail:'fixture indisponible'}});
            await new Promise(resolve => { release[index] = resolve; });
            return route.fulfill({json:{}});
        });
        await page.route(feedback, route => { feedbackWrites[index]++; return route.fulfill({json:{}}); });
        await page.evaluate(() => window.app.loadView('chat'));
        await expect(page.locator('#chatMessages')).toBeVisible();
        await expect(page.locator('#chatMessages')).toContainText('Prévision mensuelle');
        await page.evaluate(() => {
            const chat = window.ChatView, bank = window.BankSyncView;
            window.syncTest = {prompts:0, polls:0, unlocked:false};
            bank.loadVaultStatus = async () => { bank.vaultStatus = {is_unlocked:window.syncTest.unlocked}; };
            bank.promptMasterPassword = () => {
                window.syncTest.prompts++;
                return new Promise(resolve => { window.syncTest.cancel = () => resolve(null); });
            };
            bank.getVaultToken = () => window.syncTest.unlocked ? 'fixture-token' : null;
            bank._startSyncPollingTracker = () => { window.syncTest.polls++; };
            bank.setButtonsState = () => {};
            chat.loadMessages = async () => {};
            chat.messages.push({role:'assistant',id:9801,content:'{"action":"trigger_bank_sync","params":{}}'});
            chat.renderHistory();
        });
        const trigger = page.locator(button);
        await trigger.click();
        await expect.poll(() => page.evaluate(() => window.syncTest.prompts)).toBe(1);
        if (index === 1) {
            await expect(trigger).toBeDisabled();
            await trigger.evaluate(node => node.click());
            assert.equal(await page.evaluate(() => window.syncTest.prompts),1);
        }
        await page.evaluate(() => window.syncTest.cancel());
        await expect(trigger).toBeEnabled();
        assert.equal(requests[index].length, 0);
        await page.evaluate(() => {window.syncTest.unlocked = true;});
        await trigger.click();
        await expect(page.locator('#confirmMessage')).toContainText('fixture indisponible');
        await page.locator('#confirmOk').click();
        await expect(trigger).toHaveText(/🏦/);
        await expect(trigger).toContainText(await page.evaluate(() => window.i18n.t('chat_btn_sync_retry')));
        await trigger.click();
        await expect(trigger).toBeDisabled();
        await expect(trigger).toContainText(await page.evaluate(() => window.i18n.t('chat_sync_in_progress')));
        await expect.poll(() => typeof release[index]).toBe('function');
    }));
    await capturePair(pages, pairs, id+'-pending', button);
    release.forEach(resume => resume());
    await Promise.all(pages.map(async (page,index) => {
        await expect(page.locator(button)).toContainText(await page.evaluate(() => window.i18n.t('chat_sync_success_btn')));
        await expect(page.locator(button)).toBeDisabled();
        assert.equal(requests[index].length,2);
        for (const {body,token} of requests[index]) {
            assert.equal(body.action, 'trigger_bank_sync');
            assert.equal(body.message_id,9801);
            assert.equal(body.action_id,'act_msg_9801_0');
            assert.equal(token,'fixture-token');
        }
        await expect.poll(() => feedbackWrites[index]).toBe(1);
        assert.equal(await page.evaluate(() => window.syncTest.polls),1);
    }));
    await capturePair(pages, pairs, id+'-started', button);
    await Promise.all(pages.map(async page => {
        await page.unroute(endpoint);
        await page.unroute(feedback);
        await page.reload();
        await dismissOverlays(page);
    }));
    console.log('PASS',id);
}

async function compareChatConfirmation(pages, pairs, id) {
    const endpoint = '**/api/chat/apply-action';
    const tx = '**/api/transactions/42';
    const requests = [[], []];
    await Promise.all(pages.map(async (page, index) => {
        await page.route(tx, route => route.fulfill({json:{id:42, amount:9.5, description:'Courses <A>'}}));
        await page.route(endpoint, route => {
            requests[index].push(route.request().postDataJSON());
            return route.fulfill({json:{already_applied:true}});
        });
        await page.evaluate(async () => {
            window.ChatView.pendingActions[42] = {id:42, updates:{amount:12.75}};
            await window.ChatView.openActionModal(42);
        });
        await expect(page.locator('#aiActionDetails')).toContainText('Courses <A>');
        await expect(page.locator('#aiActionDetails')).toContainText('12.75');
    }));
    await capturePair(pages, pairs, id, '#aiActionModal .modal');
    await Promise.all(pages.map(async (page, index) => {
        await page.locator('#aiActionModal .btn-secondary').click();
        await expect(page.locator('#aiActionModal')).toBeHidden();
        assert.equal(requests[index].length, 0);
        await page.evaluate(() => window.ChatView.openActionModal(42));
        await page.locator('#aiActionConfirmBtn').click();
        await expect(page.locator('#aiActionModal')).toBeHidden();
        assert.equal(requests[index].length, 1);
        assert.equal(requests[index][0].action, 'apply_transaction_correction');
        assert.deepEqual(requests[index][0].params, {transaction_id:42, updates:{amount:12.75}});
        await page.unroute(tx);
        await page.unroute(endpoint);
        await page.evaluate(() => { delete window.ChatView.pendingActions[42]; });
    }));
    console.log('PASS', id);
}

async function compareMemberEdits(page) {
    await page.locator('#newOrgUserName').fill('Membre test');
    await page.locator('#configOrgUsersPanel').locator('button[data-i18n="btn_add_user"], form button').first().click();
    await expect(page.locator('#orgUserName_6')).toHaveText('Membre test');
    const row = page.locator('.org-user-row').filter({has: page.locator('#orgUserName_6')});
    const acceptPrompt = dialog => dialog.accept('Membre renommé');
    page.once('dialog', acceptPrompt);
    await row.locator('button').first().click();
    const editor = page.locator('#renameOrgUserInput');
    if (await editor.isVisible()) {
        page.off('dialog', acceptPrompt);
        await editor.fill('Membre renommé');
        await editor.press('Enter');
    }
    await expect(page.locator('#orgUserName_6')).toHaveText('Membre renommé');
    await row.locator('button').last().click();
    await expect(row.locator('.org-user-status')).toHaveClass(/inactive/);
}

async function compareOrganisationMode(page) {
    await page.locator('#configTabsBar [data-tab="general"]').click();
    await page.locator('#conf_enable_org_mode').evaluate(input => input.closest('label').click());
    await expect(page.locator('#conf_enable_org_mode')).toBeChecked();
    await page.locator('#configTabsBar [data-tab="profiles"]').click();
    await expect(page.locator('#orgUsersList .org-user-row')).toHaveCount(2);
    await expect(page.locator('#orgUserName_4')).toHaveText("D'Artagnan & Co");
}

async function compareProfileCreationDialog(page) {
    await page.locator('#configProfilesCard button').first().click();
    const form = page.locator('#masterProfileModal:visible, #createProfileModal:visible');
    await form.locator('input[type=text]').first().fill('Profil synthétique');
    await form.locator('select').first().selectOption('CHF');
}

async function compareFeatureSettings(page, writes) {
    const states = {};
    for (const name of ['enable_bimonthly', 'enable_attachments', 'enable_check_slips', 'enable_simulator']) {
        const input = page.locator('#conf_' + name);
        states[name] = !(await input.isChecked());
        if (name === 'enable_attachments') {
            await input.locator('xpath=ancestor::label').click();
        } else {
            await input.press('Space');
        }
        await expect.poll(() => writes.at(-1)?.[name]).toBe(String(states[name]));
        await expect(input).toBeChecked({checked: states[name]});
    }
    return states;
}

async function compareScheduledSettings(page, kind, writes) {
    const report = kind === 'report';
    const prefix = report ? 'ai_reports_' : 'auto_backup_';
    const endpoint = report ? '/api/notifications/generate-ai-report' : '/api/backup/auto/trigger';
    const url = value => value.pathname === endpoint;
    const enabled = page.locator('#conf_'+prefix+'enabled');
    if (!(await enabled.isChecked())) await enabled.locator('xpath=ancestor::label').click();
    const frequency = page.locator('#conf_'+prefix+'frequency');
    await expect(frequency).toBeVisible();
    const next = await frequency.inputValue() === 'monthly' ? 'weekly' : 'monthly';
    await frequency.selectOption(next);
    await expect.poll(() => writes.at(-1)?.[prefix+'frequency']).toBe(next);
    if (!report) {
        const retention = page.locator('#conf_auto_backup_max_count');
        const count = await retention.inputValue() === '20' ? '10' : '20';
        await retention.selectOption(count);
        await expect.poll(() => writes.at(-1)?.auto_backup_max_count).toBe(count);
    }
    let calls = 0;
    await page.route(url, route => {
        assert.equal(route.request().method(),'POST');
        calls++;
        return route.fulfill({json:{ok:true}});
    });
    try {
        await page.locator(report ? '#btnTriggerAIReport' : '#btnTriggerAutoBackup').click();
        await expect.poll(() => calls).toBe(1);
    } finally { await page.unroute(url); }
}

async function verifyFeatureSettings(page, states) {
    for (const [name, checked] of Object.entries(states)) {
        await expect(page.locator('#conf_' + name)).toBeChecked({checked});
    }
}

async function compareOrganizationUsers(pages, pairs, id) {
    const usersUrl = url => url.pathname === '/api/org_users/';
    const configUrl = url => url.pathname === '/api/config/';
    const users = [{name:'Alex', is_active:true}, {name:"L'équipe <A>", is_active:true}, {name:'Inactive', is_active:false}];
    await Promise.all(pages.map(async page => {
        await page.route(usersUrl, route => route.fulfill({json:users}));
        await page.route(configUrl, async route => {
            const response = await route.fetch();
            await route.fulfill({response, json:{...await response.json(), enable_org_mode:'true'}});
        });
        await page.evaluate(() => {
            window.app.config.enable_org_mode = 'true';
            window.app.currentUser = 'Alex';
            window.app._initUserSwitcher();
            window.organizationSelections = [];
            window.EventBus.on('user_changed', ({user}) => window.organizationSelections.push(user));
        });
        await page.locator('#userSwitcherBtn').dispatchEvent('click');
        await expect(page.locator('.user-switcher-item[data-user]')).toHaveCount(2);
        await expect(page.locator('.user-switcher-item.active')).toHaveAttribute('data-user','Alex');
    }));
    if (await pages[0].locator('#userSwitcherMenu').isVisible()) {
        await capturePair(pages, pairs, id+'-menu', '#userSwitcherMenu');
    }
    await Promise.all(pages.map(async page => {
        await page.locator('.user-switcher-item[data-user]').nth(1).dispatchEvent('click');
        await expect(page.locator('#currentUserLabel')).toHaveText(users[1].name);
        await page.locator('#userSwitcherBtn').dispatchEvent('click');
        await page.locator('#userSwitcherLockBtn').dispatchEvent('click');
        await expect(page.locator('.user-picker-badge')).toHaveCount(2);
        assert.equal(await page.evaluate(() => window.ProfileSessionStorage.getItem('omni_current_user')), null);
    }));
    await capturePair(pages, pairs, id+'-picker', '#userPickerBadges');
    await Promise.all(pages.map(async page => {
        await page.locator('.user-picker-badge').first().click();
        await expect(page.locator('#userPickerOverlay')).toBeHidden();
        await expect.poll(() => page.evaluate(() => window.organizationSelections)).toEqual([users[1].name,'Alex']);
        await page.reload();
        await dismissOverlays(page);
        await expect(page.locator('#currentUserLabel')).toHaveText('Alex');
        await expect(page.locator('#userPickerOverlay')).toBeHidden();
        await page.unroute(usersUrl);
        await page.unroute(configUrl);
        await page.evaluate(() => window.ProfileSessionStorage.removeItem('omni_current_user'));
        await page.reload();
        await expect(page.locator('#userSwitcher')).toBeHidden();
    }));
    console.log('PASS', id);
}

async function capturePair(pages, pairs, id, selector) {
    const files = [id + '-before.png', id + '-after.png'];
    if (!id.endsWith('-inspected-balance')) await Promise.all(pages.map(page => page.mouse.move(0, 0)));
    if (selector) await Promise.all(pages.map(page => page.locator(selector).evaluate(async node => {
        await document.fonts.ready;
        const transitions = node.getAnimations({subtree:true}).filter(animation => animation instanceof CSSTransition);
        await Promise.allSettled(transitions.map(animation => animation.finished));
    })));
    const images = await Promise.all(pages.map(async (page, i) => {
        const target = selector ? page.locator(selector) : page;
        const options = {path:path.join(output, files[i]), animations:'disabled'};
        try {
            return await target.screenshot(options);
        } catch (error) {
            // L’aperçu PDF remplace ses feuilles à la réception des données.
            const replacedSheet = selector?.startsWith('#exportPaperContainer ') &&
                String(error).includes('Node is either not visible or not an HTMLElement');
            if (!selector || (!String(error).includes('Element is not attached') && !replacedSheet)) throw error;
            await expect(target).toBeVisible();
            return target.screenshot(options);
        }
    }));
    pairs.push({ id, files });
    // La branche amont possède un bandeau historique supplémentaire. Mesurer les deux
    // écarts avec l'amont et appliquer le seuil visuel au changement entre les deux versions locales.
    if (selector === '.op-automations-modal' && process.env.COMPARE_AUTOMATION_PREVIOUS_IMAGES) {
        const previous = await fs.readFile(path.join(process.env.COMPARE_AUTOMATION_PREVIOUS_IMAGES,files[0]));
        const measurements = await pages[0].evaluate(async sources => {
            const bitmaps = await Promise.all(sources.map(async source => {
                const img = new Image();
                img.src = 'data:image/png;base64,' + source;
                await img.decode();
                return img;
            }));
            const width = Math.max(...bitmaps.map(img=>img.width));
            const height = Math.max(...bitmaps.map(img=>img.height));
            const pixels = bitmaps.map(img=>{
                const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
                const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
                return ctx.getImageData(0,0,width,height).data;
            });
            function changed(left,right) {
                let amount=0;
                for(let i=0;i<left.length;i+=4) {
                    if ([0,1,2,3].some(channel=>Math.abs(left[i+channel]-right[i+channel])>12)) amount++;
                }
                return amount/(width*height);
            }
            return {sizes:bitmaps.map(img=>[img.width,img.height]),oldGap:changed(pixels[0],pixels[1]),newGap:changed(pixels[0],pixels[2])};
        },[images[0],previous,images[1]].map(image=>image.toString('base64')));
        assert.deepEqual(measurements.sizes[1],measurements.sizes[2],id+' local dialog geometry');
        assert.ok(Math.abs(measurements.newGap-measurements.oldGap)<.001,id+' changed upstream pixel difference');
        await fs.writeFile(path.join(output,id+'-reference.json'),JSON.stringify(measurements,null,2));
        images[0]=previous;
    }
    // Le journal utilise un jeu de données fixe, la même police locale et le même moteur de rendu.
    if (['#propagateConfirmModal .modal', '#op_rec_options', '#pendingCrossList', '.op-automations-modal', '#op_desc', '#apDecisionsFeed', '#apReviewListContainer', '#accountsList', '.sidebar-accounts-card #valNetWorth'].includes(selector) && !images[0].equals(images[1])) {
        const fraction = await pages[0].evaluate(async encoded => {
            const [before, after] = await Promise.all(encoded.map(async png => {
                const img = new Image();
                img.src = 'data:image/png;base64,' + png;
                await img.decode();
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0);
                return ctx.getImageData(0, 0, img.width, img.height);
            }));
            if (before.width !== after.width || before.height !== after.height) return 1;
            let changed = 0;
            for (let i = 0; i < before.data.length; i += 4) {
                if ([0, 1, 2].some(c => Math.abs(before.data[i+c] - after.data[i+c]) > 12)) changed++;
            }
            return changed / (before.width * before.height);
        }, images.map(buffer => buffer.toString('base64')));
        assert.ok(fraction < 0.001, id + ' visual difference ' + (fraction * 100).toFixed(3) + '%');
    }
}

async function comparePendingTransfers(pages, pairs, id) {
    const read = url => url.pathname === '/api/cross-profile/pending';
    const write = url => url.pathname.startsWith('/api/cross-profile/validate/');
    const snapshots = await Promise.all(pages.map(async page => {
        const tx = { description:'Voyage <été>', date_operation:'2026-12-01', amount:29.55, original_amount:30, original_currency:'USD', cross_profile_label:'Association' };
        let remaining = ['premier', 'second'].map(link => ({...tx, cross_profile_link_id:link}));
        const decisions = [];
        await page.route(read, route => route.fulfill({json:remaining}));
        await page.route(write, route => {
            const link = new URL(route.request().url()).pathname.split('/').at(-1);
            const {action} = route.request().postDataJSON();
            decisions.push([link, action]);
            remaining = remaining.filter(tx => tx.cross_profile_link_id !== link);
            return route.fulfill({json:{action}});
        });
        await page.evaluate(() => API._invalidateInflight());
        await page.evaluate(() => window.FormView.openPendingModal());
        const list = page.locator('#pendingCrossList');
        await expect(list.locator('button')).toHaveCount(4);
        return {content:await list.innerText(), decisions};
    }));
    assert.equal(snapshots[1].content, snapshots[0].content);
    await capturePair(pages, pairs, id, '#pendingCrossList');
    await Promise.all(pages.map(async (page, i) => {
        const list = page.locator('#pendingCrossList');
        await list.locator('button.btn-primary').first().click();
        await expect(list.locator('button')).toHaveCount(2);
        await list.locator('button.btn-secondary').click();
        await expect(list.locator('button')).toHaveCount(0);
        assert.deepEqual(snapshots[i].decisions, [['premier','accept'],['second','reject']]);
        await page.reload();
        await dismissOverlays(page);
        await page.evaluate(() => window.FormView.openPendingModal());
        await expect(list).toHaveText(await page.evaluate(() => window.i18n.t('cross_profile_pending_empty')));
        await page.locator('#pendingCrossModal button').first().click();
        await page.unroute(read);
        await page.unroute(write);
    }));
    console.log('PASS', id);
}

async function compareOperationAutomations(pages, pairs, id) {
    const configUrl = url => url.pathname === '/api/config/';
    const historyUrl = url => url.pathname === '/api/transactions/autopilot/history';
    async function open(page,view='all_operations') {
        await page.evaluate(next => window.app.loadView(next),view);
        const header=page.locator(view==='dashboard' ? '#timelineHeader' : '#historyHeader');
        const button=header.locator(view==='dashboard' ? '#btnTimelineAutomations' : '#btnOperationsAutomations');
        if (!await button.isVisible()) await header.locator('.mobile-actions-toggle').click();
        await button.click();
    }
    const writes = [[], []];
    await Promise.all(pages.map(async (page, i) => {
        const config = { auto_pilot_enabled:'true', auto_reconcile_transactions:'true' };
        await page.route(configUrl, async route => {
            if (route.request().method() === 'POST') {
                const payload = route.request().postDataJSON();
                writes[i].push(payload);
                Object.assign(config, payload);
                return route.fulfill({json:config});
            }
            const response = await route.fetch();
            await route.fulfill({response, json:{...await response.json(), ...config, auto_close_empty_import_sas:'false',
                auto_commit_incoming_transactions:config.auto_commit_incoming_transactions ?? 'false'}});
        });
        await page.route(historyUrl, route => route.fulfill({json:[{label:'Achat <test>', amount:-9.75, decision_type:'reconciliation'}]}));
        await page.evaluate(() => API._invalidateInflight());
        await open(page);
        await expect(page.locator('#opRecentAutomationsList')).toContainText('Achat <test>');
        await expect(page.locator('#cfg_auto_reconcile_transactions')).toBeChecked();
        await expect(page.locator('#opRecentAutomationsList')).toContainText('-9.75 €');
    }));
    await capturePair(pages, pairs, id, '.op-automations-modal');
    await Promise.all(pages.map(async (page, i) => {
        await page.locator('#cfg_auto_commit_incoming_transactions').check();
        await page.keyboard.press('Escape');
        await expect(page.locator('#operationsAutomationsModal')).toHaveCount(0);
        assert.equal(writes[i].length, 0);
        await open(page,'dashboard');
        const commit = page.locator('#cfg_auto_commit_incoming_transactions');
        await expect(commit).not.toBeChecked();
        await commit.check();
        await page.locator('#opAutomationsForm button[type="submit"]').click();
        await expect(page.locator('#operationsAutomationsModal')).toHaveCount(0);
        assert.deepEqual(writes[i], [{ auto_reconcile_transactions:'true', auto_commit_incoming_transactions:'true', auto_close_empty_import_sas:'false' }]);
        await page.reload();
        await dismissOverlays(page);
        await open(page,'dashboard');
        await expect(commit).toBeChecked();
        await expect(page.locator('#opRecentAutomationsList')).toContainText('-9.75 €');
    }));
    await capturePair(pages,pairs,id+'-saved-reload','.op-automations-modal');
    await Promise.all(pages.map(async page=>{
        await page.keyboard.press('Escape');
        await page.unroute(configUrl);
        await page.unroute(historyUrl);
    }));
    console.log('PASS', id);
}

async function compareOperationSchedule(pages, pairs, id) {
    const templates = url => url.pathname === '/api/recurrences/' && !url.searchParams.has('include_closed');
    const tx = { id:1001, recurrence_id:92, is_yearly:true, from_account_id:1, description:'Cotisation annuelle',
        type:'expense_fixed', amount:15, date_operation:'2026-12-01' };
    async function exercise(page) {
        await page.evaluate(async () => {
            window.app.config.enable_bimonthly = true;
            await window.FormView.open();
        });
        await page.locator('#op_from_account').selectOption('1');
        const toggle = page.locator('label:has(#op_is_recurrent)');
        if (!await toggle.isVisible()) await page.locator('#op_m_adv_toggle').click();
        await toggle.click();
        await expect(page.locator('#op_tx_type')).toHaveValue('expense_fixed');
        await page.locator('#op_rec_freq').selectOption('Bi-Monthly');
        await page.locator('#op_rec_day_1').fill('31');
        await expect(page.locator('#op_rec_day_2')).toHaveValue('16');
        await page.locator('#op_rec_limit').fill('4');
        await expect(page.locator('#op_rec_limit_badge')).toHaveAttribute('data-i18n','rec_limit_limited');
        await expect(page.locator('#op_tx_type')).toHaveValue('expense_var');
    }
    await Promise.all(pages.map(async page => {
        await page.route(templates, route => route.fulfill({json:[{id:92, max_occurrences:3}]}));
        // L'ancienne option bi-mensuelle conserve sa langue de création. Partir du même état traduit.
        await page.reload();
        await dismissOverlays(page);
        await exercise(page);
    }));
    await capturePair(pages, pairs, id, '#op_rec_options');
    await Promise.all(pages.map(async page => {
        await page.evaluate(() => window.FormView.close());
        await page.reload();
        await dismissOverlays(page);
        await exercise(page);
        await page.evaluate(() => window.FormView.close());
        await page.evaluate(tx => window.FormView.openEdit(tx), tx);
        await expect(page.locator('#op_is_recurrent')).toBeDisabled();
        await expect(page.locator('#op_rec_freq')).toHaveValue('Yearly');
        await expect(page.locator('#op_rec_limit')).toHaveValue('3');
        await expect(page.locator('#op_rec_edit_hint button:visible')).toHaveCount(2);
        await page.locator('#op_save_btn').click();
        await expect(page.locator('#btnPropagateAll')).toBeVisible();
        await expect(page.locator('#btnPropagateSingle')).toBeVisible();
        await expect(page.locator('#btnPropagateNewSeries')).toBeVisible();
    }));
    await capturePair(pages, pairs, id + '-propagation', '#propagateConfirmModal .modal');
    await Promise.all(pages.map(async page => {
        await page.locator('#propagateConfirmModal .btn-danger').click();
        await expect(page.locator('#propagateConfirmModal')).toBeHidden();
        await expect(page.locator('#operationModal')).toBeVisible();
        await page.evaluate(() => window.FormView.close());
        await page.evaluate(tx => window.FormView.openDuplicate(tx), tx);
        await expect(page.locator('#op_is_recurrent')).not.toBeChecked();
        await page.evaluate(() => window.FormView.close());
        await page.unroute(templates);
    }));
    console.log('PASS', id);
}

async function compareEditorFields(pages, pairs, id) {
    const fixtures = {
        '**/api/accounts/?*': [{ id:1, name:'Courant', currency:'EUR' }, { id:2, name:'Archives', is_closed:true }, { id:3, name:'Épargne', currency:'CHF' }],
        '**/api/categories/?*': [{ name:'Courses', type:'expense_var' }, { name:'Salaire', type:'income' }],
        '**/api/budgets/?*': [{id:7, name:'Voyage', is_project:true}, {id:8, name:'Réserve', envelope_type:'savings'}, {id:9, name:'Fermé', is_project:true, is_closed:true}],
        '**/api/transactions/descriptions?*': { 'Marché <bio>':{ from_account_id:1, to_account_id:null, category:'Courses' } },
    };
    const tx = { id:1001, description:'Archives', raw_description:'Marché <bio>', budget_id:7, amount:10, date_operation:'2026-11-30', from_account_id:2, category:'Courses', type:'expense_var' };
    const exercise = async page => {
        await page.evaluate(() => window.FormView.open());
        await expect(page.locator('#op_from_account option[value="2"]')).toHaveCount(0);
        await page.locator('#op_desc').fill('Marché <bio>');
        await expect(page.locator('#op_from_account')).toHaveValue('1');
        await expect(page.locator('#op_category')).toHaveValue('Courses');
        await expect(page.locator('#op_tx_type')).toHaveValue('expense_var');
        await page.evaluate(() => window.FormView.close());
        for (const method of ['openEdit', 'openDuplicate']) {
            await page.evaluate(([method, tx]) => window.FormView[method](tx), [method, tx]);
            await expect(page.locator('#op_from_account')).toHaveValue('2');
            await expect(page.locator('#op_to_account option[value="2"]')).toHaveCount(0);
            await expect(page.locator('#op_desc')).toHaveValue('Archives');
            await expect(page.locator('#op_budget_id')).toHaveValue('7');
            await expect(page.locator('#op_budget_id optgroup option')).toHaveText(['Voyage','🏦 Réserve']);
            if (method === 'openEdit') {
                await page.locator('#op_raw_desc_hint button').click();
                await expect(page.locator('#op_desc')).toHaveValue('Marché <bio>');
                await expect(page.locator('#op_from_account')).toHaveValue('1');
            }
            await page.evaluate(() => window.FormView.close());
        }
        await page.evaluate(() => window.FormView.openGhost({ description:'Salaire', raw_amount:25, account_id:1, category:'Salaire' }));
        await expect(page.locator('#op_to_account')).toHaveValue('1');
        await expect(page.locator('#op_category')).toHaveValue('Salaire');
        await expect(page.locator('#op_tx_type')).toHaveValue('income');
    };
    await Promise.all(pages.map(async page => {
        for (const [url, json] of Object.entries(fixtures)) await page.route(url, route => route.fulfill({json}));
        await page.evaluate(() => API._invalidateInflight());
        await exercise(page);
    }));
    await capturePair(pages, pairs, id, '#op_desc');
    await capturePair(pages, pairs, id+'-react-editor', '#operationModal .modal');
    await Promise.all(pages.map(async page => {
        await page.reload();
        await dismissOverlays(page);
        await page.evaluate(() => API._invalidateInflight());
        await exercise(page);
        await page.evaluate(() => window.FormView.close());
        const profiles = url => url.pathname === '/api/profiles/';
        const remote = url => url.pathname.startsWith('/api/cross-profile/') && url.pathname.endsWith('/accounts');
        await page.route(profiles, route => route.fulfill({json:{ active_profile_id:'local', profiles:[
            {id:'local',name:'Local'}, {id:'family',name:'Famille'}, {id:'club',name:'Club'},
        ]}}));
        await page.route(remote, route => {
            const club = new URL(route.request().url()).pathname.includes('/club/');
            return route.fulfill({json:[{id:club ? 32 : 31, name:club ? 'Cotisations' : 'Commun', type:'Courant'}]});
        });
        await page.evaluate(() => API._invalidateInflight());
        await page.evaluate(() => window.FormView.open());
        await page.locator('#op_from_account').selectOption('1');
        await page.locator('#op_cross_profile_toggle_wrapper').click();
        await expect(page.locator('#op_target_account')).toHaveValue('31');
        await page.locator('#op_target_profile').selectOption('club');
        await expect(page.locator('#op_target_account')).toHaveValue('32');
        await expect(page.locator('#op_cross_profile_warning')).toContainText('Club');
        await expect(page.locator('#op_tx_type')).toHaveValue('transfer');
        await page.locator('#op_cross_profile_toggle_wrapper').click();
        await expect(page.locator('#op_tx_type')).toHaveValue('expense_var');
        await page.unroute(remote);
        await page.unroute(profiles);
        await page.evaluate(() => window.FormView.close());
        for (const url of Object.keys(fixtures)) await page.unroute(url);
    }));
    const lookup=url=>url.pathname==='/api/autopilot/link-candidates/1001';
    const link=url=>url.pathname==='/api/autopilot/review/1001/link';
    const posted=[[],[]];
    await Promise.all(pages.map(async(page,index)=>{
        await page.route(lookup,route=>{
            const query=new URL(route.request().url()).searchParams.get('search');
            return route.fulfill({json:query && query!=='Tram'?[]:[{id:74,description:'Tram <A>',category:'Tickets',amount:-14.95,
                planned_amount:-10.01,holds_bank_line:true,date_operation:'2026-01-04'}]});
        });
        await page.route(link,route=>{posted[index].push(route.request().postDataJSON());return route.fulfill({json:{message:'OK'}});});
        await page.evaluate(tx=>window.FormView.openEdit(tx,{autopilotContext:{isReview:true,txId:tx.id}}),tx);
        await page.locator('#op_link_toggle_btn').click();
        await page.locator('#op_link_search_input').fill('absent');
        await expect(page.locator('#op_link_results')).not.toContainText('Tram');
        await page.locator('#op_link_search_input').fill('Tram');
        await expect(page.locator('.candidate-link-card')).toContainText('-10.01 €');
        await expect(page.locator('.candidate-link-card')).toContainText('-14.95 €');
    }));
    await capturePair(pages,pairs,id+'-link-candidate','#op_link_results');
    await Promise.all(pages.map(async page=>{
        await page.locator('.candidate-link-card button').click();
        await expect(page.locator('#op_link_confirm_desc')).toContainText('Tram <A>');
        await page.locator('#op_link_adjust_amount').uncheck();
    }));
    await capturePair(pages,pairs,id+'-link-confirm','#op_link_confirm_box');
    await Promise.all(pages.map(async page=>{
        await page.locator('#op_link_confirm_btn').click();
        await expect(page.locator('#operationModal')).toBeHidden();
        await page.unroute(lookup);await page.unroute(link);
    }));
    for(const writes of posted) assert.deepEqual(writes,[{target_forecast_id:74,adjust_amount:false,learn_rule:true,amount:-10.01}]);
    const phone = pages[0].viewportSize().width <= 768;
    const rates = url => url.pathname === '/api/config/exchange-rates';
    const online = url => url.pathname === '/api/config/exchange-rates/fetch-online';
    const fxToggle = page => page.locator('[data-i18n="op_link_foreign_currency"]');
    const fxTx = {...tx, amount:1126.34, original_amount:1234.56, original_currency:'USD', from_account_id:1};
    const openFrom = async (page, view) => {
        await page.evaluate(async ([view, operation]) => {
            await window.app.loadView(view);
            await window.FormView.openEdit(operation);
        }, [view,fxTx]);
        await expect(page.locator('#operationModal')).toBeVisible();
        const state = await Promise.all(['#op_amount','#op_original_amount','#op_original_currency','#op_from_account'].map(
            selector => page.locator(selector).inputValue()));
        assert.deepEqual(state, ['1126.34','1234.56','USD','1']);
        return state;
    };
    const snapshots = await Promise.all(pages.map(async (page,index) => {
        await page.route(rates, route => route.fulfill({json:[
            {from_currency:'GBP',to_currency:'EUR',rate:1.125678},
            {from_currency:'CHF',to_currency:'GBP',rate:0.8},
        ]}));
        let onlineRefreshes = 0;
        await page.route(online, route => { onlineRefreshes++; return route.fulfill({json:{updated:1}}); });
        await page.route('**/api/accounts/?*', route => route.fulfill({json:fixtures['**/api/accounts/?*']}));
        await page.evaluate(() => API._invalidateInflight());
        const initial = await openFrom(page, 'dashboard');
        await fxToggle(page).press('Enter');
        await expect(page.locator('#op_original_amount')).toBeHidden();
        await fxToggle(page).click();
        await page.locator('#op_original_currency').selectOption('GBP');
        await expect(page.locator('#op_amount')).toHaveValue('1389.72');
        await page.locator('#op_to_account').selectOption('3');
        await expect(page.locator('#op_tx_type')).toHaveValue('transfer');
        await page.locator('#op_from_account').selectOption('3');
        if (index === 1) await expect(page.locator('#op_amount')).toHaveValue('1543.20');
        await page.locator('#op_rate_refresh_btn').click();
        await expect(page.locator('#op_amount')).toHaveValue('1543.20');
        await expect(page.locator('#op_custom_rate')).toHaveValue('1.2500');
        if (index === 1) assert.equal(onlineRefreshes,0);
        return initial;
    }));
    assert.deepEqual(snapshots[1],snapshots[0]);
    await capturePair(pages,pairs,id+'-fx-refreshed','#op_foreign_currency_box');
    await Promise.all(pages.map(async page => {
        if (phone) await page.locator('#op_m_close').press('Enter');
        else await page.evaluate(() => window.FormView.close());
        await expect(page.locator('#operationModal')).toBeHidden();
        const navigated = await openFrom(page, 'all_operations');
        if (!phone) {
            const toggle = page.locator('#op_autopilot_toggle_btn');
            await toggle.press('Enter');
            await expect(page.locator('#op_link_container')).toBeVisible();
            await toggle.click();
            await expect(page.locator('#op_link_container')).toBeHidden();
        }
        await page.reload();
        await dismissOverlays(page);
        await page.evaluate(() => API._invalidateInflight());
        const cold = await openFrom(page, 'all_operations');
        assert.deepEqual(cold,navigated);
    }));
    await capturePair(pages,pairs,id+'-fx-cold','#operationModal .modal');
    await Promise.all(pages.map(async page => {
        if (phone) await page.locator('#op_m_close').click();
        else await page.evaluate(() => window.FormView.close());
        await expect(page.locator('#operationModal')).toBeHidden();
        const endpoint = url => url.pathname === '/api/transactions/1001';
        const writes = [];
        await page.route(endpoint, route => {
            if (route.request().method() !== 'PUT') return route.fallback();
            const {amount, original_amount, original_currency, from_account_id} = route.request().postDataJSON();
            writes.push({amount, original_amount, original_currency, from_account_id});
            return route.fulfill({json:{id:1001, action_id:71}});
        });
        await openFrom(page, 'all_operations');
        await page.locator('#op_save_btn').click();
        await expect.poll(() => writes).toEqual([{
            amount:1126.34, original_amount:1234.56, original_currency:'USD', from_account_id:1,
        }]);
        await expect(page.locator('#operationModal')).toBeHidden();
        await page.unroute(endpoint);
        await page.unroute(rates);
        await page.unroute(online);
        await page.unroute('**/api/accounts/?*');
    }));
    await Promise.all(pages.map(async page => {
        await page.evaluate(tx => window.FormView.openEdit(tx), tx);
        const more = page.locator('#op_m_more');
        if (!phone) {await expect(more).toBeHidden(); return;}
        await more.click();
        await expect(page.locator('#op_m_menu .is-danger')).toBeVisible();
        await page.locator('#op_modal_title').click();
        await expect(page.locator('#op_m_menu')).toBeHidden();
        await more.click();
    }));
    await capturePair(pages,pairs,id+'-operation-menu',phone ? '#op_m_menu' : '#op_modal_title');
    await Promise.all(pages.map(async page => {
        if (!phone) {await page.evaluate(() => window.FormView.close()); return;}
        const endpoint = url => url.pathname === '/api/transactions/1001';
        const writes = [];
        await page.route(endpoint, route => {
            writes.push(route.request().method());
            return route.fulfill({json:{ok:true}});
        });
        try {
            const danger = page.locator('#op_m_menu .is-danger');
            await danger.click();
            if (await page.locator('#op_m_menu').isHidden()) await page.locator('#op_m_more').click();
            await expect(danger).toContainText(/Confirm(?:er)?/);
            assert.deepEqual(writes,[]);
            await danger.click();
            await expect(page.locator('#operationModal')).toBeHidden();
            assert.deepEqual(writes,['DELETE']);
        } finally {
            await page.unroute(endpoint);
        }
    }));
    console.log('PASS', id);
}

async function compareOperationAttachments(pages, pairs, id) {
    const open = page => page.evaluate(() => window.FormView.openEdit({
        id:1001, description:'Abonnement test', type:'expense_fixed', amount:19.55,
        date_operation:'2026-11-30', from_account_id:1, attachments:'dossier/reçu.pdf,archives/facture.txt',
    }));
    await Promise.all(pages.map(async page => {
        await page.route('**/api/upload', route => route.fulfill({json:{path:'dossier/nouveau.txt'}}));
        await open(page);
        const list = page.locator('#op_attachments_list');
        await expect(list.getByRole('link')).toHaveText(['reçu.pdf','facture.txt']);
        await list.getByText('❌').first().click();
        await expect(page.locator('#op_attachments')).toHaveValue('archives/facture.txt');
        await page.locator('#op_file_upload').setInputFiles({name:'nouveau.txt', mimeType:'text/plain', buffer:Buffer.from('Exemple')});
        await expect(page.locator('#op_attachments')).toHaveValue('archives/facture.txt,dossier/nouveau.txt');
        await expect(list.getByRole('link')).toHaveText(['facture.txt','nouveau.txt']);
    }));
    await capturePair(pages, pairs, id, '#op_attachments_container');
    await Promise.all(pages.map(async page => {
        await page.evaluate(() => window.FormView.close());
        await page.reload();
        await dismissOverlays(page);
        await open(page);
        await expect(page.locator('#op_attachments_list a')).toHaveText(['reçu.pdf','facture.txt']);
        await page.evaluate(() => window.FormView.close());
        await page.unroute('**/api/upload');
    }));
    console.log('PASS', id);
}

function assertLedgerBaseline(data, view, width, lang, id) {
    if (process.env.COMPARE_LEDGER_UPSTREAM !== '1' || width !== 390 || !['dashboard','all_operations'].includes(view) || !data[0].actions) {
        assert.deepEqual(data[1], data[0], id);
        return;
    }
    const oldLabel = '⚙️ ' + (lang === 'fr' ? 'Auto-Pilote' : 'Auto-Pilot');
    const newLabel = '⚙️ ' + (lang === 'fr' ? 'Automatismes' : 'Automations');
    assert.ok(data[0].actions.includes(oldLabel), id + ' upstream automation label');
    assert.ok(data[1].actions.includes(newLabel), id + ' React automation label');
    const prior = {...data[0], actions:data[0].actions.map(label => label === oldLabel ? newLabel : label)};
    assert.deepEqual(data[1], prior, id);
}

async function compareTransactionScrolling(pages, pairs, width, lang) {
    const url = url => url.pathname === '/api/transactions/' && url.searchParams.has('limit');
    const date = new Date().toISOString().slice(0, 10);
    const items = Array.from({length:420}, (_, i) => ({
        id:10000 + i, description:'Opération ' + i, type:'expense_var', amount:i + 0.35, category:'Divers',
        date_saisie:date, date_operation:date, from_account_id:1,
    }));
    const handler = route => route.fulfill({json:items});
    try {
        await Promise.all(pages.map(async page => {
            await page.route(url, handler);
            await page.reload();
            await dismissOverlays(page);
        }));
        for (const [view, body, controller] of [['dashboard','timelineBody','TimelineView'], ['all_operations','allOperationsBody','AllOperationsView']]) {
            await Promise.all(pages.map(async page => {
                await page.evaluate(view => window.app.loadView(view), view);
                await page.waitForFunction(controller => window[controller].transactions.length === 420, controller);
                const rows = page.locator('#' + body + ' tr[data-id]');
                if (width < 768) await expect(rows).toHaveCount(items.length);
                else {
                    await expect(page.locator('#' + body + ' .vt-spacer').first()).toBeAttached();
                    assert.ok(await rows.count() < items.length);
                }
                await page.evaluate(controller => window[controller].highlightRow(10203), controller);
                const target = rows.locator('xpath=self::tr[@data-id="10203"]');
                await expect(target).toBeInViewport();
                await expect(target.locator('.col-desc')).toHaveText('Opération 203');
                assert.equal((await target.locator('.col-amount').textContent()).trim(), await page.evaluate(() => formatCurrency(203.35)));
            }));
            await capturePair(pages,pairs,`transaction_scrolling-${lang}-${width}-${view}`,'#'+body+' tr[data-id="10203"]');
        }
    } finally {
        await Promise.all(pages.map(async page => {
            await page.unroute(url, handler);
            await page.reload();
            await dismissOverlays(page);
        }));
    }
    console.log('PASS transaction_scrolling-' + lang + '-' + width);
}

async function compareQuickPay(pages, pairs, id, width) {
    const configUrl = url => url.pathname === '/api/config/';
    const statsUrl = url => url.pathname === '/api/stats/dashboard';
    const snapshots = await Promise.all(pages.map(async page => {
        const state = {...await (await page.request.get('/api/config/')).json(), enable_org_mode:'false',enable_bimonthly:'true',
            base_pay_type:'monthly',base_pay_day:'4',base_pay_day_2:'18',pay_threshold_percent:'30'};
        let lastWrite;
        await page.route(configUrl, route => {
            if (route.request().method() === 'POST') {
                lastWrite=route.request().postDataJSON();
                Object.assign(state,lastWrite);
            }
            return route.fulfill({json:state});
        });
        await page.route(statsUrl, async route => {
            const response=await route.fetch();
            return route.fulfill({response,json:{...await response.json(),next_pay_date:'2026-12-05',next_pay_amount:2010.03,
                unreconciled_expenses:20.61,rest_to_live:34.58,unreconciled_income:4.11,rest_to_live_with_income:38.69}});
        });
        await page.reload();
        await dismissOverlays(page);
        // Le jour de paie se règle dans Réglages → Général (il n'est plus dans le panneau de gauche)
        await page.evaluate(async () => {await window.app.loadView('dashboard'); await window.app.refreshSidebar(); await window.app.loadView('config');});
        await expect(page.locator('#quickPayType')).toBeVisible();
        await page.evaluate(() => {
            const save = window.app.saveQuickPay.bind(window.app);
            window.app.saveQuickPay = (...args) => (window.quickPayFixtureWrite = save(...args));
        });
        const settle = () => page.evaluate(() => window.quickPayFixtureWrite);
        const type=page.locator('#quickPayType');
        await type.selectOption('bimonthly');
        await expect.poll(() => lastWrite?.base_pay_type).toBe('bimonthly');
        await settle();
        await expect(page.locator('#quickPayDay2')).toBeVisible();
        for(const [selector,key,value] of [['#quickPayDay','base_pay_day','7'],['#quickPayDay2','base_pay_day_2','22'],['#quickPayThreshold','pay_threshold_percent','35']]){
            const field=page.locator(selector);
            await field.fill(value);
            await field.press('Tab');
            await expect.poll(() => lastWrite?.[key]).toBe(value);
            await settle();
        }
        await page.evaluate(async () => {await window.app.loadView('dashboard'); await window.app.refreshSidebar();});
        if (width === 390) await page.locator('.tabbar-more').click();
        const values = async () => Promise.all(['#valNextPayAmount','#valRestToLive','#valRestToLiveSub','#valUnreconciled'].map(selector=>page.locator(selector).innerText()));
        const navigation=await values();
        await expect(page.locator('#valNextPayAmount')).toContainText(/2.?010[,.]03/);
        await page.reload();
        await dismissOverlays(page);
        await page.evaluate(() => window.app.loadView('config'));
        await expect(type).toHaveValue('bimonthly');
        await expect(page.locator('#quickPayDay2')).toHaveValue('22');
        await page.evaluate(async () => {await window.app.loadView('dashboard'); await window.app.refreshSidebar();});
        if (width === 390) await page.locator('.tabbar-more').click();
        assert.deepEqual(await values(),navigation);
        if (width === 390) await page.locator('.tabbar-more').click();
        await page.evaluate(() => window.app.loadView('config'));
        return navigation;
    }));
    assert.deepEqual(snapshots[1],snapshots[0]);
    await capturePair(pages,pairs,id+'-schedule','#configPayCard');
    await Promise.all(pages.map(async page => {
        await page.locator('[data-i18n-title="tooltip_correct_prediction"]').click();
        await expect(page.locator('#overridePayAmount')).toHaveValue('2010.03');
        await page.locator('#overridePayDate').fill('2026-12-09');
        await page.locator('#overridePayAmount').fill('2000.97');
    }));
    await capturePair(pages,pairs,id+'-override','#payOverrideModal .modal');
    await Promise.all(pages.map(async page => {
        const sent=page.waitForRequest(request=>new URL(request.url()).pathname==='/api/stats/override_paycheck' && request.method()==='POST');
        await page.route('**/api/stats/override_paycheck',route=>route.fulfill({json:{ok:true}}));
        await page.locator('#payOverrideModal .btn-primary').click();
        assert.deepEqual((await sent).postDataJSON(),{date:'2026-12-09',amount:2000.97});
        await expect(page.locator('#payOverrideModal')).toBeHidden();
        if(width===390) {
            await page.locator('.mobile-quick-actions-grid button').filter({hasText:/Serveur|Server/}).click();
            await expect(page.locator('#serverConfigModal')).toBeVisible();
        }
        await page.unroute(configUrl);
        await page.unroute(statsUrl);
        await page.unroute('**/api/stats/override_paycheck');
        await page.reload();
        await dismissOverlays(page);
    }));
    console.log('PASS',id);
}

async function compareSidebar(pages, pairs, id) {
    const payHistory = [
        {logical_period:'2026-11',date:'2026-11-30',amount:null,is_placeholder:true},
        {logical_period:'2026-10',date:'2026-10-29',amount:3110.07,is_override:true,description:''},
        {logical_period:'2026-09',date:'2026-09-30',amount:0,is_override:true,description:'Période forcée'},
        {logical_period:'2026-08',date:'2026-08-31',amount:2010.03,id:501,description:'Paie <été> & Cie'},
    ];
    const accounts = url => url.pathname === '/api/stats/accounts';
    const dashboard = url => url.pathname === '/api/stats/dashboard';
    const read = page => page.locator('.sidebar-accounts-card').evaluate(node =>
        ['#sidebarAccountsLabel', '#accountsList', '#sidebarTotalLabel', '#valNetWorth'].map(selector =>
            node.querySelector(selector).textContent.replace(/\s+/g, ' ').trim()));
    async function show(page) {
        await page.evaluate(() => window.app.loadView('dashboard'));
        if (page.viewportSize().width < 768) await page.locator('.tabbar-more').click();
        await expect(page.locator('#sidebarAccNextBtn')).toBeVisible();
    }
    try {
        await Promise.all(pages.map(async page => {
            await page.route(accounts, route => route.fulfill({json:[
                {id:1, name:'Compte courant', balance:-153.26, currency:'EUR'},
                {id:2, name:'Prêt', balance:-512.04, currency:'EUR', interest_rate:2.5, is_loan:true},
                {id:3, name:'Clôturé', balance:231.04, is_closed:true},
            ]}));
            const dashboardResponse = await page.request.get(new URL('/api/stats/dashboard', page.url()).href);
            assert.ok(dashboardResponse.ok());
            const dashboardFixture = await dashboardResponse.json();
            await page.route(dashboard, async route => {
                await route.fulfill({json:{...dashboardFixture, loan_total:501.03, liquid_net_worth:0, pay_history:payHistory,
                    overdraft_warning:{transaction_id:73,date:'2026-12-19',transaction_description:'Loyer & Cie',projected_balance:-19.97,
                        covered_by_income:true,planned_income_before_risk:21.03},
                    budget_display:{show_totals:true,period_kind:'cycle',fixed_excluded:{monthly:1}},
                    budget_pinned:[{id:32,name:'Courses <locales>',budget_amount:100,spent_to_date:90.03,planned:5,status:'near'}],
                    budget_summary:{monthly:{accounts:{team:{account_names:['Famille & Cie'],accent_color:'#108453',target:250,expenses:110.03,reconciled_expenses:100.03}}}},
                    savings_overflow:{total_savings:500,overflow_amount:120},
                    savings_details:[{id:31,name:'Vacances',balance:200,goal:500}],
}});
            });
            await page.reload();
            await dismissOverlays(page);
            await show(page);
            await expect(page.locator('#accountsList')).toContainText('Compte courant');
        }));
        const liquid = await Promise.all(pages.map(read));
        assert.deepEqual(liquid[0], liquid[1], id + ' liquid');
        await Promise.all(pages.map(page => page.locator('#sidebarAccNextBtn').click()));
        const loans = await Promise.all(pages.map(read));
        assert.deepEqual(loans[0], loans[1], id + ' loans');
        assert.match(loans[1][1], /512[,.]04/);
        assert.match(loans[1][3], /501[,.]03/);
        await capturePair(pages, pairs, id, '.sidebar-accounts-card');
        await capturePair(pages, pairs, id + '-accounts', '#accountsList');
        await capturePair(pages, pairs, id + '-total', '.sidebar-accounts-card #valNetWorth');
        const savings = '[data-sidebar-budget-id="31"]';
        const savingsModels = await Promise.all(pages.map(async page => {
            await expect(page.locator(savings)).toContainText('152');
            return page.locator(savings).evaluate(node => ({
                text:node.innerText, bars:[...node.querySelectorAll('.bv-env-fill')].map(el => [el.style.width,getComputedStyle(el).backgroundColor]),
            }));
        }));
        assert.deepEqual(savingsModels[1], savingsModels[0]);
        await capturePair(pages,pairs,id+'-savings-overflow',savings);

        const envelopes = '#sidebarBudgetBars .sb-envs:first-child';
        const envelopeModels = await Promise.all(pages.map(async page => {
            const section = page.locator(envelopes);
            await expect(section).toContainText('Courses <locales>');
            await expect(section).toContainText(/90[,.]03/);
            await expect(section).toContainText('Famille & Cie');
            return page.evaluate(() => {
                const app = window.app, originalBudget = app.scrollToBudget, originalSection = app.scrollToBudgetSection;
                const calls = [];
                try {
                    app.scrollToBudget = (...args) => calls.push(args);
                    app.scrollToBudgetSection = (...args) => calls.push(args);
                    for (const button of document.querySelectorAll('#sidebarBudgetBars button')) button.click();
                } finally {
                    app.scrollToBudget = originalBudget;
                    app.scrollToBudgetSection = originalSection;
                }
                return {calls, items:app.sidebarBudgetItems, bars:[...document.querySelectorAll('#sidebarBudgetBars .bv-env-bar span')].map(el => [el.className,el.style.width,el.style.left])};
            });
        }));
        assert.deepEqual(envelopeModels[1],envelopeModels[0]);
        assert.deepEqual(envelopeModels[1].calls,[[32,'budgets'],['monthly','team'],[31,'budgets']]);
        await capturePair(pages,pairs,id+'-budget-envelopes',envelopes);

        const warnings=await Promise.all(pages.map(async page=>{
            const box=page.locator('#overdraftBox');
            await expect(box).toContainText(/19[,.]97/);
            await expect(box).toContainText(/21[,.]03/);
            await expect(box).toContainText('Loyer & Cie');
            const result=await page.evaluate(()=>{
                const app=window.app, ops=window.AllOperationsView, saved=app.loadView;
                const previous=[ops._pendingHighlightTxId,ops._pendingHighlightCssClass];
                let destination;
                try {
                    app.loadView=key=>{destination=key;};
                    document.getElementById('btnLocateOverdraft').click();
                    return [destination,ops._pendingHighlightTxId,ops._pendingHighlightCssClass];
                } finally {
                    app.loadView=saved;
                    [ops._pendingHighlightTxId,ops._pendingHighlightCssClass]=previous;
                }
            });
            assert.deepEqual(result,['all_operations',73,'overdraft-flash']);
            return box.innerText();
        }));
        assert.deepEqual(warnings[1],warnings[0]);
        await capturePair(pages,pairs,id+'-overdraft-warning','#overdraftBox');
        const historyRows = await Promise.all(pages.map(async page => {
            const changes = [];
            await page.route(url => url.pathname === '/api/stats/override_paycheck', route => {
                changes.push([route.request().method(), new URL(route.request().url()).searchParams.get('clear_validation')]);
                return route.fulfill({json:{}});
            });
            await page.route(url => url.pathname === '/api/transactions/501', route => {
                changes.push([route.request().method(), route.request().postDataJSON(), new URL(route.request().url()).searchParams.get('propagate')]);
                return route.fulfill({json:{}});
            });
            await page.route(url => url.pathname === '/api/stats/pay_candidates', route => route.fulfill({json:{
                period:'2026-11', candidates:[
                    {id:17,date:'2026-11-30',description:'Paie <novembre>',amount:2150.35,is_salary:false},
                    {id:19,date:'2026-11-28',description:'Virement',amount:300,is_salary:true},
                ],
            }}));
            await page.evaluate(() => {
                const remove = window.app.deletePayOverride.bind(window.app);
                window.app.deletePayOverride = (...args) => window.__comparisonRestore = remove(...args);
                window.app.showPayHistoryModal();
            });
            const history = page.locator('#payHistoryTableBody tr');
            await expect(history).toHaveCount(4);
            await expect(history.nth(3)).toContainText('Paie <été> & Cie');
            await expect(history.nth(3)).toContainText(/2.?010[,.]03/);
            for (const index of [1,2]) {
                await history.nth(index).getByRole('button').click();
                await expect.poll(() => changes.length).toBe(index);
                await page.evaluate(() => window.__comparisonRestore);
            }
            assert.deepEqual(changes,[['DELETE',null],['DELETE','true']]);
            await expect(history.nth(3)).toContainText('Paie <été> & Cie');
            await expect(history.last()).toBeVisible();
            return history.evaluateAll(rows => rows.map(row => [...row.cells].map(cell => cell.innerText.trim())));
        }));
        assert.deepEqual(historyRows[0],historyRows[1]);
        await capturePair(pages,pairs,id+'-pay-history','#payHistoryModal .modal');
        const candidateRows = await Promise.all(pages.map(async page => {
            const rejected = page.waitForRequest(req => new URL(req.url()).pathname === '/api/transactions/501' && req.method() === 'PUT');
            const reject = page.locator('.btn-reject-pay');
            await reject.click();
            await expect(reject).not.toHaveText('❌');
            await reject.click();
            const request = await rejected;
            assert.deepEqual(request.postDataJSON(),{is_salary:false});
            assert.equal(new URL(request.url()).searchParams.get('propagate'),'false');
            await page.locator('#payCandidatesModal .btn-secondary').click();
            await page.evaluate(() => window.app.showPayHistoryModal());
            const selection = page.waitForRequest(req => new URL(req.url()).searchParams.get('period') === '2026-11');
            await page.locator('#payHistoryTableBody tr').first().getByRole('button').click();
            await selection;
            const rows = page.locator('#payCandidatesTableBody tr');
            await expect(rows).toHaveCount(2);
            await expect(page.locator('#payCandidatesModal')).toBeVisible();
            return rows.evaluateAll(rows => rows.map(row => [...row.cells].map(cell => cell.innerText.trim())));
        }));
        assert.deepEqual(candidateRows[1], candidateRows[0]);
        await capturePair(pages, pairs, id + '-pay-candidates','#payCandidatesModal .modal');
        await Promise.all(pages.map(async page => {
            const mutations = [];
            await page.route(url => url.pathname === '/api/stats/validate_pay_period', route => {
                const url = new URL(route.request().url());
                mutations.push([route.request().method(),url.searchParams.get('action'),url.searchParams.get('period')]);
                return route.fulfill({json:{}});
            });
            const force = page.locator('#btnForceMissedPeriod');
            await force.click();
            await expect(force).toContainText('⚠️');
            assert.equal(mutations.length,0);
            await force.click();
            await expect(page.locator('#payCandidatesModal')).toBeHidden();
            assert.deepEqual(mutations,[['POST','force','2026-11']]);
        }));


        await Promise.all(pages.map(async page => {
            await page.reload();
            await dismissOverlays(page);
            await show(page);
            await expect(page.locator('#accountsList')).toContainText('Prêt');
            assert.deepEqual(await read(page), loans[0], id + ' reload');
            await page.locator('#sidebarAccPrevBtn').click();
            assert.deepEqual(await read(page), liquid[0], id + ' previous');
            if (page.viewportSize().width < 768) await page.locator('#sidebarCloseBtn').click();
        }));
    } finally {
        await Promise.all(pages.map(async page => { await page.unroute(accounts); await page.unroute(dashboard); }));
    }
    console.log('PASS', id);
}

async function compareCockpitHealth(pages,pairs,id) {
    const endpoint=url=>url.pathname==='/api/stats/dashboard';
    const selector='#ovHealthBadge';
    try {
        const observed=await Promise.all(pages.map(async page=>{
            const response=await page.request.get('/api/stats/dashboard');
            assert.ok(response.ok());
            const stats=await response.json();
            await page.route(endpoint,route=>route.fulfill({json:{...stats,rest_to_live:1032.45,overdraft_warning:{
                date:'2026-12-03',covered_by_income:true,planned_income_before_risk:200.05,projected_balance:-12.55}}}));
            await page.evaluate(()=>window.app.loadView('overview'));
            await page.reload();
            await dismissOverlays(page);
            async function inspect() {
                const badge=page.locator(selector);
                await expect(badge).toHaveClass(/badge-warning/);
                await expect(badge).toHaveAttribute('title',/200[,.]05/);
                const title=await badge.getAttribute('title');
                assert.match(title,/12[,.]55/);
                return {label:await badge.innerText(),title};
            }
            const original=await inspect();
            await page.evaluate(()=>window.app.loadView('dashboard'));
            await page.evaluate(()=>window.app.loadView('overview'));
            assert.deepEqual(await inspect(),original);
            await page.reload();
            await dismissOverlays(page);
            assert.deepEqual(await inspect(),original);
            await page.locator(selector).hover();
            return original;
        }));
        assert.deepEqual(observed[0],observed[1]);
        await capturePair(pages,pairs,id+'-covered',selector);
        console.log('PASS',id);
    } finally {
        await Promise.all(pages.map(page=>page.unroute(endpoint)));
    }
}

async function compareOverviewAccounts(pages,pairs,id) {
    const config=url=>url.pathname==='/api/config/';
    await Promise.all(pages.map(async page=>{
        await page.route(config,route=>route.request().method()==='POST'?route.fulfill({json:{}}):route.fallback());
        await page.locator('.overview-acc-trigger').click();
        await expect(page.locator('#ovAccountMenu .overview-acc-group .overview-acc-item').first()).toBeVisible();
    }));
    const options=await Promise.all(pages.map(page=>page.locator('#ovAccountMenu .overview-acc-item-name').allTextContents()));
    assert.deepEqual(options[1],options[0]);
    await capturePair(pages,pairs,id+'-account-menu','#ovAccountMenu');
    const selected=await Promise.all(pages.map(async page=>{
        const account=page.locator('#ovAccountMenu .overview-acc-group .overview-acc-item').first();
        const name=await account.locator('.overview-acc-item-name').innerText();
        await account.click();
        await expect(page.locator('#ovAccountTriggerLabel')).toContainText(name);
        const trigger=await page.locator('#ovAccountTriggerLabel').innerText();
        await expect(page.locator('#ovAccountMenu')).toBeHidden();
        return trigger;
    }));
    assert.equal(selected[1],selected[0]);
    await capturePair(pages,pairs,id+'-account-selected','.overview-acc-trigger');
    await Promise.all(pages.map(async(page,index)=>{
        await page.reload();
        await dismissOverlays(page);
        await expect(page.locator('#ovAccountTriggerLabel')).toHaveText(selected[index]);
        await page.locator('.overview-acc-trigger').click();
        await page.locator('#ovAccountMenu .overview-acc-item').first().click();
        await expect(page.locator('#ovAccountTriggerLabel')).toHaveText(options[index][0]);
        await page.unroute(config);
    }));
}

async function compareRecurrenceReviews(pages,pairs,id) {
    for(const [kind,method,endpoint,apply] of [
        ['orphan','cleanOrphanRecurrences','orphan_recurrences','cleanup'],
        ['convert','convertZeroedToSkipped','convert_zeroed_to_skipped','apply'],
    ]) {
        const groups=[41,42].map(k=>({template_id:k,template_description:'Club <'+k+'>',is_closed:true,fallback_amount:32.45,
            transactions:[{id:k+10,date_operation:'2026-11-01',description:'Billet '+k,category:'Sport',amount:kind==='orphan'?-32.45:0}]}));
        const preview='**/api/maintenance/'+endpoint+'/preview*',commit='**/api/maintenance/'+endpoint+'/'+apply+'*',
            close='**/api/maintenance/close_template/41*';
        const actions=[[],[]];
        await Promise.all(pages.map(async(page,index)=>{
            await page.route(preview,r=>r.fulfill({json:{count:2,groups}}));
            await page.route(commit,r=>{actions[index].push(r.request().postDataJSON());return r.fulfill({json:{deleted:1,converted:1}});});
            await page.route(close,r=>{actions[index].push('close41');return r.fulfill({json:{}});});
            const open=()=>page.evaluate(method=>{window.API._invalidateInflight();void window.ConfigView[method]();},method);
            await open();
            await expect(page.locator('.'+kind+'-tx-cb')).toHaveCount(2);
            await page.locator('#confirmCancel').click();
            assert.deepEqual(actions[index],[]);
            await open();
            await expect(page.locator('#confirmMessage')).toContainText('Club <42>');
            if(kind==='convert') {
                const closeButton = page.locator('.wizard-close-tpl-btn').first();
                // v1.13.0 enables this action in a timer after displaying the modal.
                if (index === 0) await expect.poll(() => closeButton.evaluate(btn => typeof btn.onclick)).toBe('function');
                await closeButton.click();
                await expect(page.locator('#wizard-group-41')).toHaveCount(0);
            } else {
                await page.locator('.orphan-tx-cb').first().uncheck();
            }
        }));
        await capturePair(pages,pairs,id+'-legacy-'+kind,'#inlineConfirm .modal');
        await Promise.all(pages.map(async(page,index)=>{
            await page.locator('#confirmOk').click();
            await expect.poll(()=>actions[index]).toEqual(kind==='convert'?['close41',[52]]:[[52]]);
            await page.unroute(preview);await page.unroute(commit);await page.unroute(close);
        }));
    }
}

async function compareBudgetSettings(pages, pairs, id) {
    const config = url => url.pathname === '/api/config/';
    const status = url => url.pathname === '/api/budgets/autopilot/status';
    const activate = url => url.pathname === '/api/budgets/autopilot/auto-create/activate';
    const writes = [[], []];
    await Promise.all(pages.map(async (page,index) => {
        await page.route(status, route => route.fulfill({json:{is_enabled:true,is_cold_start:false,
            last_run_at:'2026-01-04T12:00:00Z',active_envelopes_count:3}}));
        await page.route(config, async route => {
            if (route.request().method() === 'POST') {
                writes[index].push(route.request().postDataJSON());
                return route.fulfill({json:{}});
            }
            const response=await route.fetch();
            await route.fulfill({json:{...await response.json(), enable_budget_creation_suggestions:'true',
                auto_create_budget_envelopes:'false', enable_budget_recalibration_suggestions:'true',
                auto_apply_budget_suggestions:'true', budget_suggestion_engine:'deterministic', budget_minimum_threshold:'1'}});
        });
        await page.route(activate, route => {writes[index].push('activate');return route.fulfill({json:{}});});
        await page.evaluate(()=>{window.API._invalidateInflight();return window.BudgetsView.openBudgetAutomationsModal();});
        await expect(page.locator('#cfg_auto_create_budget_envelopes')).not.toBeChecked();
    }));
    await capturePair(pages,pairs,id+'-automation-settings','.budget-automations-modal');
    await Promise.all(pages.map(async (page,index) => {
        await page.locator('#cfg_auto_create_budget_envelopes').check();
        await page.locator('#cfg_enable_budget_recalibration_suggestions').uncheck();
        await expect(page.locator('#cfg_auto_apply_budget_suggestions')).toBeDisabled();
        await page.locator('#cfg_budget_minimum_threshold').fill('12');
        await page.locator('#budgetAutomationsForm button[type="submit"]').click();
        await expect(page.locator('#budgetAutomationsModal')).toHaveCount(0);
        await expect.poll(()=>writes[index].length).toBe(2);
        await page.unroute(status);
        await page.unroute(config);
        await page.unroute(activate);
    }));
    const expected=[{enable_budget_creation_suggestions:'true',auto_create_budget_envelopes:'true',
        enable_budget_recalibration_suggestions:'false',auto_apply_budget_suggestions:'false',
        budget_suggestion_engine:'deterministic',budget_minimum_threshold:'12'},'activate'];
    for (const actual of writes) assert.deepEqual(actual,expected);
}

async function compareBudgetHistory(pages,pairs,id) {
    const api=url=>url.pathname.startsWith('/api/budgets/autopilot/');
    const writes=[[],[]];
    await Promise.all(pages.map(async (page,index)=>{
        let dismissed=[{decision_id:71,type:'recalibration',name:'Sport <local>',current_amount:32.45,suggested_amount:42.75,justification:'Écart <test>'},
            {decision_id:72,type:'creation',name:'Tram',suggested_amount:19.95,categories:['Tram','Bus']}];
        await page.route(api,route=>{
            const req=route.request(),path=new URL(req.url()).pathname;
            if(path.endsWith('/history')) return route.fulfill({json:[{type:'enrichment',name:'Club <local>',amount:32.45,engine:'ai',is_autonomous:false}]});
            if(req.method()!=='GET') {
                writes[index].push([req.method(),path]);
                if(path.endsWith('/71/reactivate')) dismissed=dismissed.filter(d=>d.decision_id!==71);
                else if(path.endsWith('/dismissed') && req.method()==='DELETE') dismissed=[];
                else throw Error('Unexpected budget history request '+path);
                return route.fulfill({json:{}});
            }
            if(path.endsWith('/dismissed')) return route.fulfill({json:dismissed});
            return route.fallback();
        });
        await page.evaluate(()=>{window.API._invalidateInflight();return window.BudgetsView.openDismissedSuggestionsModal('executed');});
        await expect(page.locator('#executedListContainer')).toContainText('Club <local>');
        await expect(page.locator('#tabCount_executed')).toHaveText('(1)');
        await expect(page.locator('#tabCount_dismissed')).toHaveText('(2)');
    }));
    await capturePair(pages,pairs,id+'-history-executed','.budget-history-modal');
    await Promise.all(pages.map(async page=>{
        await page.locator('#tabBtn_dismissed').click();
        await expect(page.locator('#dismissedRow_71')).toContainText('Sport <local>');
        await page.locator('#dismissedRow_71 button').click();
        await expect(page.locator('#tabCount_dismissed')).toHaveText('(1)');
        await page.locator('#btnClearDismissedHistory').click();
        await expect(page.locator('#btnClearDismissedHistory')).toHaveText(/Confirmer/);
    }));
    assert.ok(writes.every(requests=>requests.length===1));
    await capturePair(pages,pairs,id+'-history-confirm','.budget-history-modal');
    await Promise.all(pages.map(async page=>{
        await page.locator('#btnClearDismissedHistory').click();
        await expect(page.locator('#tabCount_dismissed')).toHaveText('(0)');
        const clear = page.locator('#btnClearDismissedHistory');
        // The release can leave its disabled purge button visible on a phone.
        if (page === pages[0] && page.viewportSize().width < 768 && await clear.isVisible()) {
            await expect(clear).toBeDisabled();
        } else {
            await expect(clear).toBeHidden();
        }
        await page.keyboard.press('Escape');
        await expect(page.locator('#budgetDismissedSuggestionsModal')).toHaveCount(0);
        await page.unroute(api);
    }));
    assert.deepEqual(writes[1],writes[0]);
    assert.deepEqual(writes[1],[['POST','/api/budgets/autopilot/suggestions/71/reactivate'],['DELETE','/api/budgets/autopilot/suggestions/dismissed']]);
}

async function compareBudgetStatus(pages,pairs,id) {
    const configUrl=url=>url.pathname==='/api/config/';
    const results=await Promise.all(pages.map(async page=>{
        await page.evaluate(()=>{
            const v=window.BudgetsView;
            window.app.config.budget_update_notice='true';
            v.statusData={budgets:[{id:981,name:'Assurance',period:'yearly',budget_amount:420.75,spent:90.35,planned:12.65,
                is_fixed_charges:true,categories:['Assurance']}]};
            window.ProfileStorage.set('budget_fixed_open','false');
            v.renderStatus();
        });
        const fold=page.locator('details.bv-fold');
        await expect(page.locator('.bv-notice li')).toHaveCount(4);
        await fold.locator('summary').click();
        await expect(fold).toHaveAttribute('open','');
        await expect.poll(()=>page.evaluate(()=>window.ProfileStorage.get('budget_fixed_open'))).toBe('true');
        await page.evaluate(()=>window.BudgetsView.renderStatus());
        await expect(fold).toHaveAttribute('open','');
        const summary=await fold.locator('summary').innerText();
        await page.route(configUrl,route=>route.request().method()==='POST' ? route.fulfill({json:{}}) : route.fallback());
        const write=page.waitForRequest(req=>new URL(req.url()).pathname==='/api/config/' && req.method()==='POST');
        await page.locator('.bv-notice button').click();
        const payload=(await write).postDataJSON();
        await expect(page.locator('.bv-notice')).toHaveCount(0);
        await page.unroute(configUrl);
        return {summary,payload};
    }));
    assert.deepEqual(results[1],results[0]);
    assert.deepEqual(results[1].payload,{budget_update_notice:'false'});
    await capturePair(pages,pairs,id+'-fixed-expanded','details.bv-fold');
    await Promise.all(pages.map(async page=>{
        await page.evaluate(()=>{
            window.app.config.enable_org_mode='true';
            const v=window.BudgetsView;
            v.accounts=[{id:401,name:'Compte <Club>',color:'#987654'}];
            v.statusData={budgets:[{id:981,name:'Sport',period:'monthly',budget_amount:510,spent:190,account_ids:[401],categories:['Sport']}]};
            v.renderStatus();
        });
        await expect(page.locator('[data-budget-period="org"] h3')).toHaveText('Compte <Club>');
        await expect(page.locator('[data-budget-period="org"] .bv-env-name strong')).toHaveText('Sport');
    }));
    await capturePair(pages,pairs,id+'-organization-total','[data-budget-period="org"]');
    await Promise.all(pages.map(async page=>{await page.reload();await dismissOverlays(page);}));
}

async function compareEnvelopeCards(pages,pairs,id) {
    const results=await Promise.all(pages.map(async page=>{
        await expect(page.locator('article[data-budget-id="73"]')).toBeAttached();
        await page.route('**/api/budgets/autopilot/suggestions?*',route=>route.fulfill({json:[{type:'recalibration',budget_id:991,suggested_amount:120}]}));
        await page.evaluate(()=>window.BudgetsView.loadAutopilotSuggestions());
        await page.evaluate(()=>{
            const v=window.BudgetsView;
            v.statusData={budgets:[
                {id:991,name:"Livret d'épargne <A>",period:'monthly',budget_amount:100,spent:90,planned:25,expected_percent:80,categories:['Tram'],is_locked:true},
                {id:992,name:'Voyage',period:'indefinite',envelope_type:'savings',budget_amount:300,balance:150,funded:180,withdrawn:30},
            ]};
            v.savingsOverflow={total_savings:300,overflow_amount:30};
            v.autopilotSuggestions=[{type:'recalibration',budget_id:991,suggested_amount:120}];
            v.renderStatus();
            window.cardCalls=[];
            for(const method of ['editBudget','deleteBudget','showDetail','showAllocationForm','openReviewModalForBudget'])
                v[method]=(...args)=>window.cardCalls.push([method,...args]);
        });
        const spending=page.locator('article[data-budget-id="991"]'),savings=page.locator('article[data-budget-id="992"]');
        await expect(spending.locator('.bv-env-name strong')).toHaveText("Livret d'épargne <A>");
        await expect(spending.locator('.bv-env-planned')).toHaveCSS('width',/.+/);
        await spending.focus();
        await page.keyboard.press('Enter');
        await spending.locator('.bv-env-actions button').first().click();
        await spending.locator('.bv-env-sugg').last().click();
        await savings.locator('.bv-env-actions button').first().click();
        await savings.locator('.bv-env-actions button').last().click();
        return {calls:await page.evaluate(()=>window.cardCalls),savings:await savings.innerText(),spending:await spending.innerText(),
            planned:await spending.locator('.bv-env-planned').evaluate(el=>[el.style.left,el.style.width])};
    }));
    assert.deepEqual(results[1],results[0]);
    assert.deepEqual(results[1].planned,['90%','10%']);
    assert.deepEqual(results[1].calls.map(c=>c[0]),['showDetail','editBudget','openReviewModalForBudget','showAllocationForm','deleteBudget']);
    await capturePair(pages,pairs,id+'-spending-card','article[data-budget-id="991"]');
    await capturePair(pages,pairs,id+'-savings-card','article[data-budget-id="992"]');
    await Promise.all(pages.map(page=>page.unroute('**/api/budgets/autopilot/suggestions?*')));
    await Promise.all(pages.map(async page=>{await page.reload();await dismissOverlays(page);}));
}

async function compareBudgetPeriods(pages,pairs,id) {
    const statusUrl = url=>url.pathname==='/api/budgets/status';
    const snapshots = await Promise.all(pages.map(async page=>{
        const requests = [];
        await page.route(statusUrl,route=>{
            const params = new URL(route.request().url()).searchParams;
            params.delete('_t');
            requests.push(Object.fromEntries(params));
            const monthly = {budgets:[{id:901,name:'Transport',period:'monthly',budget_amount:120.35,spent:24.65,categories:['Tram']}]};
            const yearly = {budgets:[{id:902,name:'Assurance',period:'yearly',budget_amount:320,spent:45.21,categories:['Assurance']}]};
            const period = {kind:'cycle',start:params.get('date_start') || '2026-12-01',end:params.get('date_end') || '2026-12-31',
                days_elapsed:2,days_total:31,days_left:29};
            const type = params.get('period_filter');
            return route.fulfill({json:type==='all' ? {period,budgets:monthly.budgets,statusByType:{monthly,yearly}}
                : type==='yearly' ? yearly : {...monthly,period}});
        });
        await page.evaluate(async ()=>{
            window.API._invalidateInflight();
            const v=window.BudgetsView;
            v.customPeriod={enabled:false,start:'2028-02-01',end:'2028-02-28'};
            v.cycleOffset=0;
            await v.loadStatusForType('all');
        });
        const steps=page.locator('.bv-period-nav button');
        await expect(steps.last()).toBeDisabled();
        await steps.first().click();
        await expect(steps.last()).toBeEnabled();
        await page.locator('#budgetCustomPeriodToggle').check();
        await expect(steps.first()).toBeDisabled();
        await page.locator('#budgetCustomEnd').fill('2028-02-29');
        await expect.poll(()=>requests.some(r=>r.date_end==='2028-02-29')).toBe(true);
        await expect(page.locator('.bv-period-label strong')).toContainText('29');
        const y=page.locator('.bv-year-nav');
        const current=Number(await y.locator('.bv-year-label').innerText());
        await expect(y.locator('button').last()).toBeDisabled();
        await y.locator('button').first().click();
        await expect(y.locator('.bv-year-label')).toHaveText(String(current-1));
        return {period:await page.locator('.bv-period').innerText(),year:await y.innerText(),
            dates:requests.find(r=>r.date_end==='2028-02-29'),past:requests.some(r=>r.cycle_offset==='-1'),
            annual:requests.some(r=>r.period_filter==='yearly' && r.year===String(current-1))};
    }));
    assert.deepEqual(snapshots[1],snapshots[0]);
    assert.ok(snapshots[1].annual && snapshots[1].past);
    await capturePair(pages,pairs,id+'-period-custom','.bv-period');
    await capturePair(pages,pairs,id+'-period-year','.bv-year-nav');
    await Promise.all(pages.map(async page=>{
        await page.reload();
        await dismissOverlays(page);
        await expect(page.locator('#budgetCustomEnd')).toHaveValue('2028-02-29');
        await expect(page.locator('#budgetCustomPeriodToggle')).toBeChecked();
        await page.locator('.bv-period-extra button').click();
        await expect(page.locator('#budgetCustomPeriodToggle')).not.toBeChecked();
        await expect(page.locator('.bv-period-nav button').last()).toBeDisabled();
        await page.unroute(statusUrl);
        await page.reload();
        await dismissOverlays(page);
    }));
}

async function replaySetupWalkthrough(page) {
    await page.locator('#wizardBody .wizard-nav button').nth(1).click();
    await expect(page.locator('#wizScenes .visible')).toHaveCount(4);
}
async function dismissSetupWizard(page) {
    await page.locator('#wizardSkipBtn').click();
    await expect(page.locator('#setupWizardOverlay')).toHaveCount(0);
}

async function main() {
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
    const pairs = [];
    try {
        await fs.mkdir(output, { recursive: true });
        for (const [width, height] of [[1440, 900], [390, 844]]) {
            const contexts = await Promise.all([baseline, candidate].map(baseURL => browser.newContext({
                baseURL, viewport: { width, height }, locale: 'fr-FR', timezoneId: 'Europe/Paris', reducedMotion: 'reduce',
            })));
            try {
                const bundles = [process.env.COMPARE_BASELINE_BUNDLE, process.env.COMPARE_CANDIDATE_BUNDLE];
                await Promise.all(contexts.map(async (context, index) => {
                    const documentPath = [process.env.COMPARE_BASELINE_HTML,process.env.COMPARE_CANDIDATE_HTML][index];
                    if (documentPath) await context.route(url=>url.pathname==='/',route=>route.fulfill({path:documentPath,contentType:'text/html; charset=utf-8'}));
                    const dictionary = [process.env.COMPARE_BASELINE_I18N,process.env.COMPARE_CANDIDATE_I18N][index];
                    if (dictionary) {
                        await context.route(url => /^\/static\/i18n\/(en|fr)\.json$/.test(url.pathname),route =>
                            route.fulfill({path:path.join(dictionary,path.basename(new URL(route.request().url()).pathname)),contentType:'application/json'}));
                    }
                    if (bundles[index]) {
                        await context.route(url => url.pathname === '/static/js/react/omnibank.js',
                            route => route.fulfill({path: bundles[index], contentType: 'text/javascript'}));
                    }
                }));
                const pages = await Promise.all(contexts.map(context => context.newPage()));
                await Promise.all(pages.map(async page => {
                    await page.route(url => url.pathname === '/api/history', route => route.fulfill({json:[{
                        id:11, action_type:'UPDATE', entity_type:'transaction', entity_id:31, user_name:'Camille',
                        timestamp:'2026-02-11T12:00:00', is_undone:false,
                        previous_state:JSON.stringify({description:'Transport', amount:12.05}),
                        new_state:JSON.stringify({description:'Transport', amount:19.95}),
                    }]}));
                    await page.route('**/api/chat/sessions', route => route.fulfill({ json: [
                        { id: 73, title: 'Budget familial', role: 'simulator', created_at: '2025-08-10' },
                    ] }));
                    await page.route('**/api/chat/sessions/73/messages?*', route => route.fulfill({ json: {
                        messages: [{ id: 1, role: 'user', content: 'Prévision mensuelle' }],
                    } }));
                    await page.route('**/api/chat/sessions/73/generating', route => route.fulfill({ json: { generating: false } }));
                    const stamp = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
                    const operations = [
                        { id: 1001, description: 'Abonnement test', amount: -19.55, type: 'expense_fixed', from_account_id: 1 },
                        { id: 1002, description: 'Remboursement test', amount: 8.04, type: 'income', to_account_id: 1 },
                    ].map(tx => ({ ...tx, date_saisie: stamp, date_operation: stamp, category: 'Transports' }));
                    for (const query of ['limit=10000', 'timeline_window=true&limit=2000']) {
                        await page.route('**/api/transactions/?' + query + '*', route => route.fulfill({ json: operations }));
                    }
                    const year = new Date().getFullYear();
                    await page.route('**/api/recurrences/?include_closed=true*', route => route.fulfill({ json: [
                        { id: 92, description: 'Abonnement', amount: -100.05, type: 'expense', frequency: 'monthly', day_of_month: 1, start_date: year + '-01-01' },
                    ] }));
                    const occurrences = [1, 2].map(month => ({ id: month, description: 'Abonnement', amount: -100.05,
                        recurrence_id: 92, date_operation: year + '-0' + month + '-01', reconciliation_date: month === 1 ? year + '-01-03' : null }));
                    await page.route('**/api/transactions/?has_recurrence=true&limit=5000*', route => route.fulfill({json: occurrences}));
                    await page.route('**/api/transactions/2', route => {
                        if (route.request().method() !== 'PUT') return route.fallback();
                        Object.assign(occurrences[1], route.request().postDataJSON());
                        return route.fulfill({json: occurrences[1]});
                    });
                    await page.route('**/api/stats/categories_by_month?*', route => route.fulfill({ json: {
                        months: ['2026-11', '2026-12'], years: [2026], by_type: { expense_var: {
                            categories: { Transports: { '2026-11': 19.55, '2026-12': 8.04 } },
                            totals_per_cat: { Transports: 27.59 }, totals_per_month: { '2026-11': 19.55, '2026-12': 8.04 },
                            grand_total: 27.59, inactive_by_cat:{'Ancien <local>':{2026:12.75}}, annual_by_cat: { Transports: { 2026: 27.59 } }, annual_totals_per_year: { 2026: 27.59 },
                        } },
                    } }));
                    await page.route('**/api/budgets/status?*', route => {
                        const monthly = { budgets: [{ id: 73, name: 'Mobilité', period: 'monthly', categories: ['Transports'],
                            budget_amount: 125.05, spent: 50, spent_to_date: 27.59, planned: 12.05, status: 'ok' }] };
                        const empty = { budgets: [] };
                        return route.fulfill({ json: route.request().url().includes('period_filter=yearly') ? empty : {
                            period: { kind: 'month', start: '2026-12-01', end: '2026-12-31', days_elapsed: 1, days_total: 31, days_left: 30 },
                            statusByType: { monthly, yearly: empty, custom: empty, indefinite: empty },
                        } });
                    });
                    await page.route('**/api/smart-labels/mappings*', route => route.fulfill({ json:
                        Array.from({ length: 16 }, (_, i) => ({ id: i + 1, raw_pattern: 'CB ' + i,
                            clean_description: 'Marchand ' + i, category: 'Courses', is_manual: i === 0 })),
                    }));
                    await page.route(url => url.pathname === '/api/autopilot/review-queue', route => route.fulfill({json:[{
                        id:87, date_operation:'2026-12-01', description:'Marché', raw_description:'CB MARCHE', account_name:'Courant',
                        category:'Courses', type:'expense_var', amount:-18.25, confidence_score:79.6, bank_amount:-18.25, forecast_amount:-20,
                        candidate_forecasts:[{id:93, description:'Courses prévues', amount:20}],
                    }]}));
                    await page.route(url => url.pathname === '/api/autopilot/decisions', route => {
                        const url = new URL(route.request().url());
                        const items = [
                            {id:1, batch_id:'12345678abcd', label:'Facture', raw_label:'PRELEVEMENT 123', amount:-18.25,
                                user_override:{is_overridden:true, original_description:'Ancien', description_changed:true, amount_changed:true, original_amount:-15.03}, action:'AUTO_COMMIT', decision_type:'new_entry'},
                            {id:2, batch_id:'12345678abcd', label:'Prime', amount:10.15, action:'AUTO_COMMIT', decision_type:'reconciliation', entity_type:'transaction'},
                            {id:3, batch_id:null, label:'Annulée', amount:-3.55, action:'AUTO_RECONCILED', decision_type:'reconcile', is_undone:true},
                        ].filter(d => (!url.searchParams.has('action') || url.searchParams.get('action') === d.action) &&
                            (!url.searchParams.has('decision_type') || url.searchParams.get('decision_type') === d.decision_type));
                        return route.fulfill({json:{items:items.map(d => ({...d, created_at:'2026-12-01T12:00:00Z', confidence_score:82,
                            details:{}, category:'Divers', account_name:'Compte démo'})), total:items.length}});
                    });
                    await page.route(url => url.pathname === '/api/autopilot/restore-points', route => route.fulfill({ json: [
                        { id: 'first', source: 'before_restore', created_at: '2026-12-01T12:00:00Z' },
                        { id: 'second', source: 'batch', created_at: '2026-11-30T12:00:00Z', batch_id: '12345678abcd', line_count: 2 },
                    ] }));
                    // Simuler la restauration pour vérifier le rechargement sans remplacer la base de comparaison.
                    await page.route('**/api/autopilot/restore-points/*/restore', route => route.fulfill({json:{restored_at:'2026-12-01T12:00:00Z'}}));
                    const status = await (await page.request.get('/api/autopilot/status')).json();
                    status.is_enabled = true;
                    status.last_execution_at = '2026-11-30T12:00:00Z';
                    const initialSwitches = {...status.managed_subtoggles};
                    await page.route('**/api/autopilot/threshold-preview?*', route => route.fulfill({json:{becoming_reliable_count:37, becoming_review_count:2}}));
                    await page.route('**/api/autopilot/threshold', route => {
                        status.threshold = route.request().postDataJSON().threshold;
                        return route.fulfill({json:{applied_count:1}});
                    });
                    await page.route('**/api/autopilot/preset', route => {
                        status.preset = route.request().postDataJSON().preset;
                        status.managed_subtoggles = status.preset === 'full' ? Object.fromEntries(Object.keys(initialSwitches).map(key => [key,true])) : {...initialSwitches};
                        return route.fulfill({json:status});
                    });
                    await page.route(url => url.pathname === '/api/autopilot/status', route => route.fulfill({json:status}));
                    await page.route('**/api/autopilot/subtoggle', route => {
                        const {key,enabled} = route.request().postDataJSON();
                        status.managed_subtoggles = {...status.managed_subtoggles, [key]:enabled};
                        return route.fulfill({json:status});
                    });
                    await page.route('**/api/autopilot/kpis*', route => route.fulfill({ json: {
                        accuracy_rate: 97.4, hours_saved_estimate: 1.5, auto_reconciled: 12,
                        auto_committed: 4, promoted_recurrences: 2, budget_mutations: 3,
                    } }));
                    await page.route('**/api/simulator/scenarios*', route => route.fulfill({ json: [
                        { id: 73, name: 'Projet', color: '#605ba0', events: [{ id: 71, label: 'Achat', event_type: 'one_off_expense',
                            account_id: 1, amount: 15.03, start_date: '2026-12-15', duration_months: 6, is_active: true }] },
                    ] }));
                    await page.route('**/api/simulator/run', async route => {
                        const response = await route.fetch();
                        await route.fulfill({ response, json: { ...await response.json(),
                            simulated_final_balance: 987.65, baseline_final_balance: 1000,
                            avg_variable_expense: 100, break_even_monthly_saving: 15.03, break_even_var_reduction_pct: 15.03,
                            is_fixed_expenses_deficit: false,
                            total_difference: -12.35, percentage_difference: -1.24,
                            is_overdraft_risk: true, first_overdraft_date: '2026-12-15',
                            min_simulated_date: '2026-12-16', min_simulated_balance: -45.67,
                            max_overdraft_amount: 45.67, avg_simulated_net: 2.34, avg_baseline_net: -1.23,
                        } });
                    });
                    const versionResponse = await page.request.get('/api/version');
                    assert.ok(versionResponse.ok(), 'expected the fixture app version');
                    await openApp(page, {version: (await versionResponse.json()).version});
                }));
                for (const lang of ['fr', 'en']) {
                    await Promise.all(pages.map(async page => {
                        await page.evaluate(lang => window.app.setLanguage(lang), lang);
                        await expect(page.locator('html')).toHaveAttribute('lang', lang);
                    }));
                    const selected = await Promise.all(pages.map(page => page.locator('#langMenu .active').innerText()));
                    assert.equal(selected[0].replace(/\s/g, ''), selected[1].replace(/\s/g, ''));
                    for (const view of process.env.COMPARE_VIEWS?.split(',') ?? ['changelog', 'forecast_tracking', 'categories', 'history', 'accounts', 'bank_sync', 'chat', 'recurrences', 'dashboard', 'all_operations', 'analytics', 'budgets', 'overview', 'config', 'simulator', 'autopilot', 'sidebar', 'transaction_scrolling', 'attachments', 'operation_editor', 'operation_automations', 'transfer_review', 'operation_schedule', 'shell_dialogs', 'diagnostics', 'model_selection', 'series_dialogs', 'maintenance', 'exports', 'organization_users', 'analytics_controls', 'language_menu', 'notification_menu', 'notification_filters', 'report_draft', 'stream_controls', 'reply_versions', 'message_changes', 'context_summary', 'context_dialog', 'theme_menu', 'display_preferences', 'navigation', 'chat_bank_sync', 'chat_confirmation', 'setup', 'import_preview']) {
                        if (view === 'category_dialogs') {
                            await compareCategoryDialogs(pages, pairs, view+'-'+lang+'-'+width, width);
                            continue;
                        }
                        if (view === 'history_actions') {
                            await compareHistoryActions(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'background_sync') {
                            await compareBackgroundSync(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'bank_dialogs') {
                            await compareBankDialogs(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'bank_dialogs') {
                            await compareBankDialogs(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'floating_schedule') {
                            const id=view+'-'+lang+'-'+width;
                            const original='#recurrencesTableContainer .gantt-scroll-wrapper .gantt-header';
                            const floating='#recurrencesTableContainer .floating-head';
                            const results=await Promise.all(pages.map(async page=>{
                                await page.evaluate(()=>window.app.loadView('recurrences'));
                                await page.locator('#viewModeTimeline').click();
                                const head=page.locator(original);
                                await expect(head).toBeVisible();
                                const metrics=await page.locator('#recurrenceStatsGrid').innerText();
                                await page.addStyleTag({content:'.gantt-scroll-wrapper{min-height:1200px} .app-main{scroll-behavior:auto!important}'});
                                const header=await head.innerText();
                                await head.evaluate(node=>{
                                    const scroll=node.closest('.app-main');
                                    const top=node.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
                                    scroll.scrollTop+=top+50;
                                    scroll.dispatchEvent(new Event('scroll'));
                                });
                                await expect(page.locator(floating)).toBeVisible();
                                await expect(page.locator(floating)).toHaveText(header.replace(/\s+/g,' ').trim(),{useInnerText:true});
                                return {header,metrics};
                            }));
                            assert.deepEqual(results[0],results[1]);
                            await capturePair(pages,pairs,id+'-sticky',floating);
                            await Promise.all(pages.map(async page=>{
                                await page.evaluate(()=>window.app.loadView('history'));
                                await expect(page.locator(floating)).toHaveCount(0);
                            }));
                            console.log('PASS',id);
                            continue;
                        }
                        if (view === 'bank_connection') {
                            await compareBankConnection(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'bank_schedule') {
                            await compareBankSchedule(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'bank_mapping') {
                            await compareBankMapping(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'pending_bank') {
                            await comparePendingBank(pages,pairs,view+'-'+lang+'-'+width,width);
                            continue;
                        }
                        if (view === 'bank_link') {
                            await compareGhostLink(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'bank_adjustment') {
                            await compareBalanceAdjustment(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'review_disclosure') {
                            await compareReviewDisclosure(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'forecast_tracking') {
                            await compareForecastTracking(pages,pairs,view+'-'+lang+'-'+width,width);
                            continue;
                        }
                        if (view === 'changelog') {
                            await compareChangelog(pages,pairs,view+'-'+lang+'-'+width,lang,width);
                            continue;
                        }
                        if (view === 'analytics_controls') {
                            await compareAnalyticsControls(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'reply_versions') {
                            await compareReplyVersions(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'message_changes') {
                            await compareMessageChanges(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'context_summary') {
                            await compareContextSummary(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'context_dialog') {
                            await compareContextDialog(pages,pairs,view+'-'+lang+'-'+width,lang);
                            continue;
                        }
                        if (view === 'stream_controls') {
                            await compareStreamControls(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'report_draft') {
                            await compareReportDraft(pages,pairs,view+'-'+lang+'-'+width,lang);
                            continue;
                        }
                        if (view === 'notification_filters') {
                            await compareNotificationFilters(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'notification_menu') {
                            const id = view+'-'+lang+'-'+width;
                            const open = async page => {
                                await page.locator('#notifBellBtn').click();
                                await expect(page.locator('#notifMenu')).toBeVisible();
                                await page.locator('#notifSearchInput').fill('19,55');
                                await expect(page.locator('#notifMenu')).toBeVisible();
                            };
                            await Promise.all(pages.map(open));
                            await capturePair(pages,pairs,id,'#notifMenu');
                            await Promise.all(pages.map(async page => {
                                if (width < 768) await page.locator('.notif-mobile-close-btn').click();
                                else await page.locator('.logo').click();
                                await expect(page.locator('#notifMenu')).toBeHidden();
                                await open(page);
                                if (width < 768) await page.locator('#notifBackdrop').click({position:{x:5,y:45}});
                                else await page.locator('#notifBellBtn').press('Enter');
                                await expect(page.locator('#notifMenu')).toBeHidden();
                                await page.reload();
                                await dismissOverlays(page);
                                await expect(page.locator('#notifMenu')).toBeHidden();
                                await open(page);
                                await page.evaluate(() => window.app.closeNotificationsMenu());
                                await expect(page.locator('#notifMenu')).toBeHidden();
                            }));
                            console.log('PASS',id);
                            continue;
                        }
                        if (view === 'theme_menu') {
                            await compareThemeMenu(pages,pairs,view+'-'+lang+'-'+width,width);
                            continue;
                        }
                        if (view === 'language_menu') {
                            await compareLanguageMenu(pages, pairs, lang, width);
                            continue;
                        }
                        if (view === 'display_preferences') {
                            await compareDisplayPreferences(pages, pairs, view+'-'+lang+'-'+width, width);
                            continue;
                        }
                        if (view === 'route_appearance') {
                            await compareRouteAppearance(pages,pairs,view+'-'+lang+'-'+width,width,lang);
                            continue;
                        }
                        if (view === 'navigation') {
                            await compareNavigation(pages,pairs,view+'-'+lang+'-'+width,width);
                            continue;
                        }
                        if (view === 'chat_bank_sync') {
                            await compareChatBankSync(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'chat_confirmation') {
                            await compareChatConfirmation(pages, pairs, view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'organization_users') {
                            await compareOrganizationUsers(pages, pairs, view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'setup') {
                            const id = view + '-' + lang + '-' + width;
                            await Promise.all(pages.map(page => page.evaluate(() => window.SetupWizard.show())));
                            for (let step = 0; step < 8; step++) {
                                const values = await Promise.all(pages.map(async page => {
                                    await page.evaluate(step => {
                                        const wizard = window.SetupWizard;
                                        wizard._orgMode = false;
                                        wizard.currentStep = step;
                                        wizard._renderStep();
                                    }, step);
                                    const body = page.locator('#wizardBody');
                                    const heading = await body.locator('h1,h2').first().innerText();
                                    await expect(page.locator('#wizardProgress .done')).toHaveCount(step);
                                    if (step === 0) {
                                        for (const code of [lang === 'fr' ? 'en' : 'fr', lang]) {
                                            const name = code === 'fr' ? 'Français' : 'English';
                                            await body.locator('.wizard-lang-btn').filter({hasText:name}).click();
                                            await expect(body.locator('.wizard-lang-btn.active')).toContainText(name);
                                            await expect(page.locator('html')).toHaveAttribute('lang', code);
                                            await expect(page.locator('#currentLangFlag')).toHaveClass(new RegExp('fi-' + (code === 'fr' ? 'fr' : 'gb')));
                                            if (page === pages[1]) {
                                                await expect(page.locator('#langMenu .active')).toContainText(name);
                                                await expect(page.locator('#mobileLangList .active')).toContainText(name);
                                            }
                                        }
                                    }
                                    if (step === 2) {
                                        const tile = body.locator('.wizard-entry-tile').nth(1);
                                        await tile.click();
                                        await expect(tile).toHaveClass(/active/);
                                        await expect(body.locator('#wizAlternativeEntryNotice')).toBeVisible();
                                    }
                                    return [heading, (await body.locator('button,.wizard-theme-card').allTextContents()).map(label => label.trim().replace(/\s+/g, ' '))];
                                }));
                                if (step === 6) {
                                    // The release printed /14 on first render although it exposes fifteen switches.
                                    const counts = await Promise.all(pages.map(page => page.locator('#wizSubtogglesContainer input').count()));
                                    assert.deepEqual(counts,[15,15]);
                                    const labels = require('../e2e/fixtures/setup_automation_labels.json')[lang];
                                    for (const [index,page] of pages.entries()) {
                                        const actual = await page.locator('#wizSubtogglesContainer .wizard-subtoggle-item').evaluateAll(items => items.map(item => [
                                            item.querySelector('input').id, item.querySelector('.wizard-subtoggle-item-label').textContent,
                                            item.querySelector('.wizard-subtoggle-item-desc').textContent,
                                        ]));
                                        const archived = index === 0 && !process.env.COMPARE_BASELINE_BUNDLE;
                                        assert.deepEqual(actual,archived ? labels.upstream : labels.previous);
                                    }
                                    assert.match(values[1][1][0],/\/15 /);
                                    if (!process.env.COMPARE_BASELINE_BUNDLE) {
                                        const oldLabel = lang === 'fr' ? 'Personnaliser les 12 automatismes' : 'Customize the 12 automations';
                                        const correctedLabel = lang === 'fr' ? 'Personnaliser les 15 automatismes' : 'Customize the 15 automations';
                                        assert.ok(values[0][1][0].startsWith(oldLabel));
                                        assert.ok(values[1][1][0].startsWith(correctedLabel));
                                        values[0][1][0] = values[0][1][0].replace(oldLabel,correctedLabel);
                                        assert.match(values[0][1][0],/\/14 /);
                                        values[0][1][0] = values[0][1][0].replace('/14 ','/15 ');
                                    }
                                }
                                assert.deepEqual(values[1], values[0], id + ' step ' + step);
                                if (step === 2) {
                                    await Promise.all(pages.map(async page => {
                                        const tiles = page.locator('.wizard-entry-tile');
                                        await tiles.nth(2).click();
                                        await page.locator('#wizAccName').fill('Compte <local>');
                                        await page.locator('#wizAccBalance').fill('-12.34');
                                        await tiles.nth(0).click();
                                        await expect(page.locator('#wizAlternativeEntryNotice ol')).toBeVisible();
                                    }));
                                    await capturePair(pages,pairs,id + '-bank-entry','#wizAlternativeEntryNotice');
                                    await Promise.all(pages.map(async page => {
                                        await page.locator('.wizard-entry-tile').nth(2).click();
                                        await expect(page.locator('#wizAccName')).toHaveValue('Compte <local>');
                                        await expect(page.locator('#wizAccBalance')).toHaveValue('-12.34');
                                    }));
                                    await capturePair(pages,pairs,id + '-manual-entry','#wizManualAccountSection');
                                    await Promise.all(pages.map(page => page.locator('.wizard-entry-tile').nth(1).click()));
                                }
                                if (step === 0 || step === 1 || step === 3) await capturePair(pages, pairs, id + '-react-step-' + step, '.wizard-container');
                                if (step === 2 || step === 6) await capturePair(pages, pairs, id + '-step-' + step, '.wizard-container');
                                if (step === 5) {
                                    await Promise.all(pages.map(replaySetupWalkthrough));
                                    await capturePair(pages,pairs,id+'-automation-scenes','#wizScenes');
                                }
                                if (step === 7) await capturePair(pages,pairs,id+'-summary','.wizard-recap');
                                if (step === 6) {
                                    await Promise.all(pages.map(async page => {
                                        const threshold = page.locator('#wizardBody input[type=range]');
                                        const initialThreshold = Number(await threshold.inputValue());
                                        const direction = initialThreshold < 99 ? 1 : -1;
                                        await threshold.press(direction === 1 ? 'ArrowRight' : 'ArrowLeft');
                                        await expect(page.locator('#wizThresholdVal')).toHaveText((initialThreshold + direction) + '%');
                                        await threshold.press(direction === 1 ? 'ArrowLeft' : 'ArrowRight');
                                        await expect(threshold).toHaveValue(String(initialThreshold));
                                        await page.locator('#wizPresetFull').click();
                                        const upstream = page === pages[0] && !process.env.COMPARE_BASELINE_BUNDLE;
                                        const switched = page.locator('#wizSubtogglesContainer input:checked');
                                        await expect(switched).toHaveCount(15);
                                        await expect(page.locator('#wizSubtoggleCountBadge')).toHaveText(upstream ? '12/15' : '15/15');
                                        await page.locator('#wizPresetCustom').click();
                                        await page.locator('#wizSub_auto_reconcile_transactions').uncheck();
                                        await expect(switched).toHaveCount(14);
                                        await expect(page.locator('#wizSubtoggleCountBadge')).toHaveText(upstream ? '11/15' : '14/15');
                                        const models = '**/api/config/ollama/models?*';
                                        const catalog = '**/api/config/ollama/catalog?*';
                                        await page.route(models,route => route.fulfill({json:{reachable:true,models:[{name:'fixture-local',size:1073741824}]}}));
                                        await page.route(catalog,route => route.fulfill({json:{models:[],downloadable:false}}));
                                        await page.locator('label.wizard-ai-toggle-row').click();
                                        await expect(page.locator('#wizAIModel')).toHaveValue('fixture-local');
                                        await expect(page.locator('#wizAIReportsToggle')).toBeChecked();
                                        await page.unroute(models);
                                        await page.unroute(catalog);
                                    }));
                                    await capturePair(pages,pairs,id+'-local-ai','.wizard-ai-setup');
                                }
                            }
                            const writes = await Promise.all(pages.map(page => page.evaluate(async () => {
                                const wizard = window.SetupWizard;
                                const requests = [];
                                const {post, put} = API;
                                try {
                                    API.post = async (url, body) => {requests.push(['POST',url,body]);};
                                    API.put = async (url, body) => {requests.push(['PUT',url,body]);};
                                    for (const method of ['_saveAI', '_skipAI']) {
                                        wizard.currentStep = 6;
                                        wizard._renderStep();
                                        wizard._selectAutopilotPreset('balanced');
                                        wizard._selectAutopilotPreset('custom');
                                        wizard._toggleSubtoggle('auto_reconcile_transactions', false);
                                        document.getElementById('wizAutopilotToggle').checked = true;
                                        await wizard[method]();
                                    }
                                } finally {
                                    Object.assign(API,{post,put});
                                }
                                // Each subtoggle is an independent keyed setting. Preserve the order of
                                // config, master and threshold requests around each batch.
                                for (let start = 0; start < requests.length;) {
                                    if (requests[start][1] !== '/api/autopilot/subtoggle') {start++; continue;}
                                    let end = start + 1;
                                    while (end < requests.length && requests[end][1] === requests[start][1]) end++;
                                    const batch = requests.slice(start,end).sort((a,b) => a[2].key.localeCompare(b[2].key));
                                    requests.splice(start,batch.length,...batch);
                                    start = end;
                                }
                                return requests;
                            })));
                            assert.deepEqual(writes[1], writes[0]);
                            assert.ok(writes[0].some(([,url]) => url === '/api/autopilot/subtoggle'));
                            const ensureDefault = url => url.pathname === '/api/org_users/ensure_default';
                            const listUsers = url => url.pathname === '/api/org_users/';
                            const members = await Promise.all(pages.map(async page => {
                                await page.route(ensureDefault, route => route.fulfill({json:{}}));
                                await page.route(listUsers, route => route.fulfill({json:[{id:1,name:'Camille',is_active:true}]}));
                                await page.evaluate(() => {
                                    const wizard = window.SetupWizard;
                                    wizard._orgMode = true;
                                    wizard.currentStep = 3;
                                    wizard._renderStep();
                                });
                                await expect(page.locator('#wizUsersList')).toContainText('Camille');
                                const heading = await page.locator('#wizardBody h2').innerText();
                                return heading;
                            }));
                            assert.deepEqual(members[0], members[1]);
                            await capturePair(pages, pairs, id + '-org-members', '.wizard-container');
                            await Promise.all(pages.map(async page => {
                                await dismissSetupWizard(page);
                                await page.unroute(ensureDefault);
                                await page.unroute(listUsers);
                            }));
                            console.log('PASS', id);
                            continue;
                        }
                        if (view === 'import_preview') {
                            await Promise.all(pages.map(async page => {
                                await page.route('**/api/smart-labels/resolve-batch', route => route.fulfill({json:{results:{}}}));
                                await page.evaluate(async () => {
                                    document.getElementById('importDataModal').style.display = 'flex';
                                    await window.ImportWizard.renderImportTable([
                                        {date:'2026-11-26',description:'Market',amount:'-12.34',category:'Courses'},
                                        {date:'2026-11-27',description:'Train',amount:'8.75',is_reconciled:true},
                                    ]);
                                });
                                await expect(page.locator('#importDataBody tr')).toHaveCount(2);
                                await expect(page.locator('#importDataBody .import-desc').last()).toHaveAttribute('readonly');
                                await page.locator('#importDataBody .import-amt').first().fill('-12.35');
                            }));
                            const id = view + '-' + lang + '-' + width;
                            await capturePair(pages,pairs,id,'#importDataModal .modal');
                            await Promise.all(pages.map(page => page.locator('#importDataBody [role="combobox"]').click()));
                            await capturePair(pages,pairs,id+'-category-picker','#categoryPickerPopover');
                            const results = await Promise.all(pages.map(async page => {
                                await page.locator('#importDataModal .modal').dispatchEvent('click');
                                await expect(page.locator('#categoryPickerPopover')).toBeHidden();
                                await page.locator('#importDataBody [role="combobox"]').click();
                                await expect(page.locator('#categoryPickerPopover')).toBeVisible();
                                await page.keyboard.press('Escape');
                                await expect(page.locator('#categoryPickerPopover')).toBeHidden();
                                await page.locator('#importDataBody tr').last().getByTitle('Ignorer cette ligne').click();
                                await expect(page.locator('#importDataBody tr')).toHaveCount(1);
                                const amount = await page.locator('#importDataBody .import-amt').inputValue();
                                const summary = await page.locator('#importSummaryText').innerText();
                                await page.evaluate(() => { document.getElementById('importDataModal').style.display = 'none'; });
                                return {amount,summary};
                            }));
                            assert.deepEqual(results[1],results[0]);
                            assert.equal(results[1].amount,'-12.35');
                            const requested = 'copies/proof.txt';
                            const folder = await fs.mkdtemp(path.join(require('node:os').tmpdir(),'omnibank-attachments-'));
                            try {
                                await fs.writeFile(path.join(folder,'proof.txt'),'receipt sample');
                                await Promise.all(pages.map(async page => {
                                    await page.route('**/api/csv/upload_attachments', route => {
                                        const body = route.request().postDataBuffer().toString();
                                        assert.ok(body.includes(requested) && body.includes('proof.txt'), body);
                                        return route.fulfill({json:{saved:{[requested]:'stored/proof.txt'}}});
                                    });
                                    await page.evaluate(async requested => {
                                        document.getElementById('importDataModal').style.display = 'flex';
                                        window.app.config.enable_attachments = 'true';
                                        await window.ImportWizard.renderImportTable([{date:'2026-11-26',description:'Market',amount:'-12.35',attachments:requested}]);
                                    }, requested);
                                }));
                                await capturePair(pages,pairs,id+'-attachment-option','#importDataModal .modal');
                                await Promise.all(pages.map(async page => {
                                    if (page === pages[1] || process.env.COMPARE_BASELINE_BUNDLE) {
                                        await expect(page.locator('#importAttachmentsCheck')).toBeChecked();
                                        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => {
                                            const select = document.querySelector('#importAccountSelect');
                                            select.add(new Option('Demo','41',true,true));
                                            const wizard = window.ImportWizard;
                                            const original = wizard.finalizeSave;
                                            wizard.finalizeSave = (rows,account) => {
                                                window.attachmentResult = [rows[0].attachments,account,rows[0].amount];
                                                wizard.finalizeSave = original;
                                            };
                                            return wizard.saveImport();
                                        })]);
                                        await chooser.setFiles(folder);
                                        await expect.poll(() => page.evaluate(() => window.attachmentResult)).toEqual(['stored/proof.txt','41',-12.35]);
                                        await expect(page.locator('#inlineConfirm')).toBeHidden();
                                    } else {
                                        await expect(page.locator('#importAttachmentsCheck')).toHaveCount(0);
                                    }
                                    await page.evaluate(() => {document.getElementById('importDataModal').style.display = 'none';});
                                    await page.route('**/api/csv/import',route => route.fulfill({json:{imported:1,skipped:0,attachments_needed:[requested]}}));
                                    await page.evaluate(async () => {
                                        const input = document.createElement('input');
                                        input.type = 'file';
                                        const files = new DataTransfer();
                                        files.items.add(new File(['demo'],'ledger.csv'));
                                        input.files = files.files;
                                        await window.ConfigView.importRawCSV({target:input});
                                    });
                                }));
                                const selector = 'div:has(> h3):has(> div > label > input[type=file])';
                                await capturePair(pages,pairs,id+'-missing-folder',selector);
                                await Promise.all(pages.map(async page => {
                                    await page.route('**/api/csv/update_imported_attachments',route => route.fulfill({json:{ok:true}}));
                                    const updated = page.waitForRequest('**/api/csv/update_imported_attachments');
                                    const reloaded = page.waitForEvent('domcontentloaded');
                                    await page.locator(selector+' input').setInputFiles(folder);
                                    assert.deepEqual((await updated).postDataJSON(),{mapping:{[requested]:'stored/proof.txt'}});
                                    await reloaded;
                                    await page.waitForFunction(() => window.app?.setLanguage &&
                                        window.i18n?.translations?.rec_filter_all &&
                                        document.querySelector('.app-container')?.style.opacity === '1');
                                    await expect(page.locator('html')).toHaveAttribute('lang',lang);
                                    await page.unroute('**/api/csv/update_imported_attachments');
                                    await page.unroute('**/api/csv/import');
                                    await page.unroute('**/api/csv/upload_attachments');
                                }));
                            } finally {
                                await fs.unlink(path.join(folder,'proof.txt'));
                                await fs.rmdir(folder);
                            }
                            console.log('PASS',id);
                            continue;
                        }
                        if (view === 'exports') {
                            const snapshots = await Promise.all(pages.map(async page => {
                                await page.evaluate(() => window.ConfigView.exportCSV());
                                const inputs = page.locator('#exportColumnsContainer input');
                                await expect(inputs).toHaveCount(17);
                                await inputs.first().uncheck();
                                const snapshot = await inputs.evaluateAll(nodes => nodes.map(node =>
                                    [node.value, node.parentElement.textContent.trim(), node.checked]));
                                await page.evaluate(() => window.ConfigView.exportCSV());
                                await expect(inputs.first()).toBeChecked();
                                return snapshot;
                            }));
                            assert.deepEqual(snapshots[1], snapshots[0]);
                            const id = view + '-' + lang + '-' + width;
                            await capturePair(pages, pairs, id, '#exportConfigModal .modal');
                            await Promise.all(pages.map(page => page.locator('#exportConfigModal .btn-secondary').click()));
                            for (const page of pages) {
                                await page.route('**/api/backup/**', route => route.fulfill({
                                    body: 'fixture archive', headers: {'content-disposition': 'attachment; filename="test.zip"'},
                                }));
                                try {
                                    for (const [method, expected] of [['downloadBackup', 'test.zip'],
                                        ['downloadAutoBackup', 'copie 1.zip'], ['downloadAllProfilesBackup', 'test.zip']]) {
                                        const [file] = await Promise.all([page.waitForEvent('download'),
                                            page.evaluate(([method, name]) => window.ConfigView[method](name), [method, expected])]);
                                        assert.equal(file.suggestedFilename(), expected);
                                    }
                                } finally {
                                    await page.unroute('**/api/backup/**');
                                }
                            }
                            console.log('PASS', id);
                            continue;
                        }
                        if (view === 'maintenance') {
                            const values = await Promise.all(pages.map(async page => {
                                await page.route('**/api/maintenance/overview*', r => r.fulfill({json:{tools:{}, total_anomalies:0}}));
                                await page.route('**/api/maintenance/*/preview*', r => r.fulfill({json:{count:0, total_tx_mismatches:0}}));
                                await page.evaluate(() => window.DataCleanupModal.open());
                                await expect(page.locator('#cleanupStatusBanner')).toHaveClass(/status-ok/);
                                const descriptions = [];
                                for (const card of await page.locator('.cleanup-tool-card').all()) {
                                    await card.click();
                                    await expect(card).toHaveClass(/active/);
                                    await expect(page.locator('#cleanupDetailPanel h4')).toBeVisible();
                                    descriptions.push(await page.locator('#cleanupDetailPanel').innerText());
                                }
                                return descriptions;
                            }));
                            assert.deepEqual(values[1], values[0]);
                            const id = view + '-' + lang + '-' + width;
                            await capturePair(pages, pairs, id + '-toolbox', '.cleanup-modal-container');
                            const candidate = pages[1];
                            const orphanPreview = '**/api/maintenance/orphan_recurrences/preview*';
                            let releaseOrphan;
                            const gate = new Promise(resolve => { releaseOrphan = resolve; });
                            await candidate.route(orphanPreview, async route => {
                                await gate;
                                await route.fulfill({json:{count:0}});
                            });
                            try {
                                await candidate.evaluate(()=>window.API._invalidateInflight());
                                const request = candidate.waitForRequest(orphanPreview);
                                await candidate.locator('#cleanupCard_orphan_recurrences').click();
                                await request;
                                await candidate.locator('#cleanupCard_fix_type_mismatch').click();
                                const detail = candidate.locator('#cleanupDetailPanel h4');
                                await expect(detail).toBeVisible();
                                const expected = await detail.innerText();
                                const response = candidate.waitForResponse(orphanPreview);
                                releaseOrphan();
                                await (await response).finished();
                                await expect(detail).toHaveText(expected);
                                await expect(candidate.locator('#cleanupCard_fix_type_mismatch')).toHaveAttribute('aria-pressed','true');
                            } finally {
                                releaseOrphan();
                                await candidate.unroute(orphanPreview);
                            }
                            for (const [tool, button, preview, events] of [
                                ['abandoned_recurrences','btnApplyAbandoned',{count:2,templates:[
                                    {id:52,description:'Sans activité',amount:-12,frequency:'Yearly',reason:'Inactif',unpointed_count:0},
                                    {id:51,description:'Eau <local>',amount:-32.45,frequency:'Monthly',reason:'Inactif',unpointed_count:1,
                                        suspicious_ops:[{id:31,amount:-32.45,date_operation:'2026-03-01',description:'Retrait <local>'}],
                                        recent_confirmed_sample:[{id:31,description:'Retrait <local>'},{id:33,amount:-22,date_operation:'2026-02-01',description:'Confirmée'}],
                                        phantom_ops:[{id:32,amount:-32.45,date_operation:'2026-04-01',description:'Prévision'}]}]},
                                    ['recurrences-changed','transactions-changed','stats-changed','app:data-changed']],
                                ['misplaced_categories','btnApplyMisplaced',{count:1,total_tx_mismatches:1,categories:[
                                    {name:'Eau <local>',current_type:'income',suggested_type:'expense_var',total_txs:2,templates_count:0,reason:'Débit'}],
                                    mismatches:[{kind:'direction_conflict',action_label:'Protéger',date:'2026-03-01',amount:-32.45,description:'Mars <local>',
                                        category:'Eau <local>',current_type:'expense_var',category_type:'income',is_safe:false}]},
                                    ['categories-changed','transactions-changed','stats-changed','app:data-changed']],
                                ['orphan_recurrences','btnApplyOrphans',{count:2,groups:[{template_description:'Eau <local>',is_closed:true,
                                    transactions:[{id:31,date_operation:'2026-03-01',description:'Mars',amount:-32.45},{id:34,date_operation:'2026-04-01',description:'Avril',amount:-34.25}]}]},
                                    ['transactions-changed','stats-changed','app:data-changed']],
                                ['fix_type_mismatch','btnApplyTypeMismatch',{count:2,affected_categories:[{name:'Eau <local>',shared:true}]},
                                    ['transactions-changed','categories-changed','stats-changed','app:data-changed']],
                                ['convert_zeroed_to_skipped','btnApplyZeroed',{count:2,groups:[{template_description:'Eau <local>',fallback_amount:32.45,
                                    transactions:[{id:31,date_operation:'2026-03-01',description:'Mars'},{id:34,date_operation:'2026-04-01',description:'Avril'}]}]},
                                    ['recurrences-changed','transactions-changed','app:data-changed']],
                            ]) {
                                const previewUrl = '**/api/maintenance/' + tool + '/preview*';
                                const applyUrl = '**/api/maintenance/' + tool + (tool === 'orphan_recurrences' ? '/cleanup*' : '/apply*');
                                const bodies = [];
                                await Promise.all(pages.map(async (page,index) => {
                                    await page.route(previewUrl,r=>r.fulfill({json:preview}));
                                    await page.route(applyUrl,r=>{
                                        bodies[index] = r.request().postData();
                                        return r.fulfill({json:{converted:1,deleted:1,message:'OK'}});
                                    });
                                    await page.evaluate(()=>window.API._invalidateInflight());
                                    await page.locator('#cleanupCard_' + tool).click();
                                    await expect(page.locator('#' + button)).toBeVisible();
                                    if (tool === 'abandoned_recurrences') {
                                        await expect(page.locator('.cleanup-abandoned-cb').first()).toHaveValue('51');
                                        await expect(page.locator('#cleanupInspectBtn_51')).toHaveText(/Masquer.*3/);
                                        await expect(page.locator('#cleanupInspectBox_51').getByText('Retrait <local>',{exact:true})).toHaveCount(1);
                                        await page.locator('#cleanupInspectBtn_51').click();
                                        await expect(page.locator('#cleanupInspectBox_51')).toBeHidden();
                                        await page.locator('#abandonedSelectAll').uncheck();
                                        await expect(page.locator('#btnApplyAbandoned')).toBeDisabled();
                                        await page.locator('.cleanup-abandoned-cb[value="51"]').check();
                                        await page.locator('#cleanupUnlinkMismatched').uncheck();
                                    }
                                    if (tool === 'misplaced_categories') {
                                        await page.locator('#btnToggleMismatchesDetails').click();
                                        await expect(page.locator('#cleanupMismatchesList td').nth(1)).toHaveText('Mars <local>');
                                        await page.locator('[name="cleanup_misplaced_0"][value="income"]').check();
                                        await page.locator('#cleanupMisplacedSyncTx').uncheck();
                                    }
                                    if (tool === 'orphan_recurrences') {
                                        await page.locator('#orphanSelectAll').uncheck();
                                        await expect(page.locator('#btnApplyOrphans')).toBeDisabled();
                                        await page.locator('.cleanup-orphan-cb').last().check();
                                        await expect(page.locator('#btnApplyOrphansText')).toContainText('(1)');
                                    }
                                    if (tool === 'convert_zeroed_to_skipped') await page.locator('.cleanup-zeroed-cb').first().uncheck();
                                    await expect(page.locator('#cleanupDetailPanel')).toContainText('Eau <local>');
                                    await page.evaluate(names => {
                                        window.compareCleanupEvents = [];
                                        for (const name of names) window.addEventListener(name,()=>window.compareCleanupEvents.push(name),{once:true});
                                    },events);
                                }));
                                if (tool === 'abandoned_recurrences') {
                                    await Promise.all(pages.map(page=>page.locator('#cleanupInspectBtn_51').click()));
                                    await capturePair(pages,pairs,id + '-abandoned-inspection','#cleanupInspectBox_51');
                                    await Promise.all(pages.map(page=>page.locator('#cleanupInspectBtn_51').click()));
                                }
                                await capturePair(pages,pairs,id + '-' + tool,'#cleanupDetailPanel');
                                await Promise.all(pages.map(async page=>{
                                    await page.locator('#' + button).click();
                                    await expect.poll(()=>page.evaluate(()=>window.compareCleanupEvents)).toEqual(events);
                                    await expect(page.locator('#cleanupStatusBanner')).toHaveClass(/status-ok/);
                                    await page.unroute(previewUrl);
                                    await page.unroute(applyUrl);
                                }));
                                assert.equal(bodies[1],bodies[0]);
                                if (tool === 'abandoned_recurrences') assert.deepEqual(JSON.parse(bodies[1]),{
                                    template_ids:[51],purge_unreconciled:true,unlink_mismatched:false,
                                });
                                if (tool === 'misplaced_categories') assert.deepEqual(JSON.parse(bodies[1]),{
                                    fixes:[{category:'Eau <local>',new_type:'income'}],sync_all_tx_types:false,
                                });
                                if (tool === 'convert_zeroed_to_skipped' || tool === 'orphan_recurrences') assert.deepEqual(JSON.parse(bodies[1]),[34]);
                            }
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => window.DataCleanupModal.close());
                                await page.unroute('**/api/maintenance/overview*');
                                await page.unroute('**/api/maintenance/*/preview*');
                            }));
                            await compareRecurrenceReviews(pages,pairs,id);
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => {
                                    window.ConfigView._askRestoreSecrets([{id:'fixture',name:'Association',encrypted:true,needs_new_pin:true}], 'Code incorrect');
                                });
                                await expect(page.locator('[data-secret="fixture"]')).toBeFocused();
                                await expect(page.locator('[data-new-pin="fixture"]')).toBeVisible();
                            }));
                            await capturePair(pages, pairs, id + '-restore-profile', 'div:has(> h3:text-is("Profils protégés"))');
                            await Promise.all(pages.map(page => page.getByRole('button', {name:'Annuler', exact:true}).filter({visible:true}).click()));
                            console.log('PASS', id);
                            continue;
                        }
                        if (view === 'series_dialogs') {
                            const results = await Promise.all(pages.map(async page => {
                                await page.evaluate(() => window.app.loadView('recurrences'));
                                await expect(page.locator('#recurrencesTableContainer')).toContainText('Abonnement');
                                await page.evaluate(() => window.RecurrenceView.openEditModal(92));
                                const schedules = {};
                                for (const frequency of ['Weekly','Bi-Weekly','Monthly','Bi-Monthly','Quarterly','Semi-Annually','Yearly']) {
                                    await page.locator('#edit_freq').selectOption(frequency);
                                    await expect(page.locator('#edit_preview_dates_list > div')).toHaveCount(6);
                                    schedules[frequency] = await page.locator('#edit_preview_dates_list > div').allTextContents();
                                }
                                await page.locator('#edit_freq').selectOption('Yearly');
                                await expect(page.locator('#edit_month')).toBeEnabled();
                                await page.locator('#edit_max_occurrences').fill('2');
                                await page.locator('#edit_amount').fill('-108.75');
                                await expect(page.locator('#edit_preview_dates_list > div')).toHaveCount(2);
                                const preview = await page.locator('#edit_preview_dates_list').innerText();
                                const result = await page.evaluate(async () => {
                                    document.querySelector('#editRecurrenceModal .modal-close-btn').click();
                                    const host = document.createElement('div');
                                    document.body.appendChild(host);
                                    const cats = window.app.categoriesList;
                                    try {
                                        window.app.categoriesList = [{id:1,name:'Fixture',type:'expense_var',is_closed:false}];
                                        if (window.CategoryPicker.mountTrigger) window.CategoryPicker.mountTrigger(host,{id:'parityCategory'});
                                        else host.innerHTML = window.CategoryPicker.renderTriggerHtml({id:'parityCategory'});
                                        host.querySelector('[role=combobox]').click();
                                        document.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowDown', bubbles:true}));
                                        document.querySelector('.cat-picker-search-input').dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', bubbles:true}));
                                        return {selected:document.getElementById('parityCategory').value};
                                    } finally {window.CategoryPicker.close(); host.remove(); window.app.categoriesList = cats;}
                                });
                                return {...result, preview, schedules};
                            }));
                            assert.deepEqual(results[1], results[0]);
                            assert.equal(results[0].selected, 'Fixture');
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(()=>window.RecurrenceView.showWizard());
                                const wizard = page.locator('#recWizardModal');
                                await expect(wizard.locator('#wizardSelectAll')).toBeChecked();
                                await wizard.locator('#wizardSelectAll').uncheck();
                                await expect(wizard.locator('#wiz_renew_92')).not.toBeChecked();
                                await wizard.getByText(await page.evaluate(()=>window.i18n.t('wizard_btn_reset')), {exact:true}).click();
                                await expect(wizard.locator('#wiz_renew_92')).toBeChecked();
                                await wizard.getByText(await page.evaluate(()=>window.i18n.t('wizard_btn_add_recurrence')), {exact:true}).click();
                                const row=wizard.locator('.wizard-new-row');
                                await row.locator('input[type=text]').fill('Transport <local>');
                                await row.locator('input[type=number]').first().fill('-32.45');
                                await row.locator('input[type=number]').last().fill('15');
                                await wizard.locator('#wiz_amount_92').fill('-104.25');
                            }));
                            await capturePair(pages,pairs,'series_dialogs-'+lang+'-'+width+'-annual-renewal','#recWizardModal .modal');
                            const renewals=await Promise.all(pages.map(async page=>{
                                await page.route('**/api/recurrences/wizard_generate',route=>route.fulfill({json:{}}));
                                const sent=page.waitForRequest(req=>req.method()==='POST' && new URL(req.url()).pathname==='/api/recurrences/wizard_generate');
                                await page.locator('#recWizardModal').getByText(await page.evaluate(()=>window.i18n.t('wizard_btn_save_close')),{exact:true}).click();
                                const body=(await sent).postDataJSON();
                                await expect(page.locator('#recWizardModal')).toHaveCount(0);
                                await page.unroute('**/api/recurrences/wizard_generate');
                                return body;
                            }));
                            assert.deepEqual(renewals[1],renewals[0]);
                            assert.equal(renewals[1].generate_instances,false);
                            assert.equal(renewals[1].updates[0].amount,-104.25);
                            assert.equal(renewals[1].new_templates[0].amount,-32.45);
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => window.RecurrenceView.openEditModal(92));
                                await page.locator('#edit_freq').selectOption('Semi-Annually');
                                await page.locator('#edit_month').selectOption('6');
                                await page.locator('#edit_amount').fill('-108.75');
                                await page.locator('#edit_max_occurrences').fill('2');
                            }));
                            await capturePair(pages,pairs,'series_dialogs-'+lang+'-'+width+'-series-edit','#editRecurrenceModal .modal');
                            const updates = await Promise.all(pages.map(async page => {
                                await page.route('**/api/recurrences/92', route => route.fulfill({json:{action_id:51}}));
                                await page.route('**/api/recurrences/generate_to_end_of_year', route => route.fulfill({json:{}}));
                                const put = page.waitForRequest(req=>req.method()==='PUT' && new URL(req.url()).pathname==='/api/recurrences/92');
                                await page.locator('#editRecurrenceForm button[type=submit]').click();
                                const body = (await put).postDataJSON();
                                await expect(page.locator('#editRecurrenceModal')).toHaveCount(0);
                                await page.unroute('**/api/recurrences/92');
                                await page.unroute('**/api/recurrences/generate_to_end_of_year');
                                return body;
                            }));
                            assert.deepEqual(updates[0],updates[1]);
                            assert.equal(updates[1].amount,-108.75);
                            assert.equal(updates[1].month_of_year,6);
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => window.RecurrenceView.showCloseModal(92));
                                await page.locator('input[name=close_date_type][value=custom]').check();
                                await page.locator('#close_custom_date_input').fill('2028-02-29');
                            }));
                            await capturePair(pages, pairs, 'series_dialogs-' + lang + '-' + width + '-close-custom', '#closeSubscriptionModal .modal');
                            await Promise.all(pages.map(async page => {
                                await page.route('**/api/recurrences/92/close', route => route.fulfill({json:{action_id:167,deleted_count:2}}));
                                const written = page.waitForRequest(req => req.method() === 'POST' && new URL(req.url()).pathname === '/api/recurrences/92/close');
                                await page.locator('#closeSubscriptionForm [type=submit]').click();
                                assert.deepEqual((await written).postDataJSON(), {closure_date:'2028-02-29'});
                                await expect(page.locator('#closeSubscriptionModal')).toHaveCount(0);
                                await page.unroute('**/api/recurrences/92/close');
                            }));
                            const configUrl = url => url.pathname === '/api/config/';
                            const settings = {auto_pilot_enabled:'true',auto_promote_recurrences:'true',auto_promote_recurrences_since:'2026-01-15',
                                auto_link_deviant_recurrences:'true',auto_skip_unreconciled_recurrences:'true',auto_close_unreconciled_recurrences:'true'};
                            await Promise.all(pages.map(async page => {
                                await page.route(configUrl,route=>route.fulfill({json:settings}));
                                await page.evaluate(async()=>{API._invalidateInflight(); await window.RecurrenceView.openAutomationsModal();});
                                await expect(page.locator('#cfg_auto_promote_recurrences_since')).toBeDisabled();
                                await page.locator('#cfg_auto_link_deviant_recurrences').uncheck();
                                await expect(page.locator('#cfg_auto_close_unreconciled_recurrences')).toBeDisabled();
                            }));
                            await capturePair(pages,pairs,'series_dialogs-'+lang+'-'+width+'-automation-dependencies','.rec-automations-modal');
                            await Promise.all(pages.map(async page => {
                                await page.locator('#cfg_auto_promote_recurrences').uncheck();
                                await page.locator('#cfg_auto_promote_recurrences_since').fill('2026-02-18');
                                const written = page.waitForRequest(req=>req.method()==='POST' && configUrl(new URL(req.url())));
                                await page.locator('#recurrenceAutomationsForm button[type=submit]').click();
                                assert.deepEqual((await written).postDataJSON(),{auto_promote_recurrences:'false',auto_promote_recurrences_since:'2026-02-18',
                                    auto_link_deviant_recurrences:'false',auto_propagate_recurrence_hikes:'false',auto_skip_unreconciled_recurrences:'false',auto_close_unreconciled_recurrences:'false'});
                                await expect(page.locator('#recurrenceAutomationsModal')).toHaveCount(0);
                                await page.unroute(configUrl);
                            }));
                            console.log('PASS', view + '-' + lang + '-' + width);
                            continue;
                        }
                        if (view === 'model_selection') {
                            const presets=['Current fixture','Download fixture'].map((name,index)=>({
                                name, tier:index ? 'alternative' : 'recommended', installed:!index, temperature:0.2,
                                num_ctx:32768,vram_gb:8,typical_seconds:4,size_gb:6
                            }));
                            const endpoint=url=>url.pathname==='/api/config/ollama/catalog';
                            const pull=url=>url.pathname==='/api/config/ollama/pull';
                            const modelList=url=>url.pathname==='/api/config/ollama/models';
                            const config=url=>/^\/api\/config\/?$/.test(url.pathname);
                            const writes=pages.map(()=>[]);
                            const picker='#configAiModelPicker';
                            await Promise.all(pages.map(async(page,i)=>{
                                await page.route(endpoint,route=>route.fulfill({json:{downloadable:true,models:presets}}));
                                await page.route(modelList,route=>route.fulfill({json:{reachable:true,models:[]}}));
                                await page.route(pull,route=>{
                                    writes[i].push(route.request().postDataJSON().model);
                                    return route.fulfill({json:{ok:true}});
                                });
                                await page.route(config,async route=>{
                                    const original=await route.fetch();
                                    await route.fulfill({response:original,json:{...(await original.json()),enable_ai:'true',ollama_url:'http://127.0.0.1:11434'}});
                                });
                                await page.reload();
                                await dismissOverlays(page);
                                await page.evaluate(()=>{window.API._invalidateInflight?.(); window.app.loadView('dashboard');});
                                await page.evaluate(()=>window.app.loadView('config'));
                                await page.locator('.config-tab-btn[data-tab=ai]').click();
                                await expect(page.locator('#conf_ollama_url')).toHaveValue('http://127.0.0.1:11434');
                                await page.evaluate(async()=>{window.API._invalidateInflight?.();await window.ConfigView.fetchModels(true);});
                                await expect(page.locator(picker+' .amp-card')).toHaveCount(2);
                                await page.locator(picker+' summary').press('Enter');
                                await expect(page.locator(picker+' .amp-study table').first()).toBeVisible();
                            }));
                            await capturePair(pages,pairs,view+'-'+lang+'-'+width+'-study',picker);
                            await Promise.all(pages.map(async(page,i)=>{
                                await page.locator(picker+' .amp-card').filter({hasText:'Download fixture'}).locator('button').click();
                                await expect.poll(()=>writes[i]).toEqual(['Download fixture']);
                                await page.unroute(config);
                                await page.unroute(modelList);
                                await page.unroute(pull);
                                await page.unroute(endpoint);
                            }));
                            console.log('PASS',view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'diagnostics') {
                            await Promise.all(pages.map(async (page, index) => {
                                await page.evaluate(() => window.app.loadView('config'));
                                const tab = index === 0 ? 'advanced' : 'general';
                                await page.locator('#configTabsBar [data-tab="' + tab + '"]').click();
                                await page.evaluate(() => window.app.navigateToDiagnostics());
                                await expect(page.locator('#configDiagSection')).toBeVisible();
                            }));
                            const samples = await Promise.all(pages.map(page => page.evaluate(() => {
                                const report = window.ErrorReporter;
                                const states = [ {id:1}, {id:2, is_skipped:true}, {id:3, needs_review:true},
                                    {id:4, reconciliation_date:'2026-12-01'} ];
                                return { panel:document.getElementById('configDiagSection').innerText.replace(/\s+/g,' ').trim(), masked:report.sanitize('/home/example/Documents/receipt.csv'),
                                    states:states.map(tx => window.ReconciliationStates.state ? window.ReconciliationStates.state(tx) : window.ReconciliationStates.resolve(tx).state) };
                            })));
                            assert.deepEqual(samples[1], samples[0]);
                            console.log('PASS', view + '-' + lang + '-' + width);
                            continue;
                        }
                        if (view === 'diagnostic_focus') {
                            await Promise.all(pages.map(async (page,index)=>{
                                await page.evaluate(()=>window.app.loadView('bank_sync'));
                                await expect(page.locator('#bankConnectionsList')).toBeAttached();
                                await page.evaluate(()=>window.app.navigateToDiagnostics());
                                if (index===0 && !process.env.COMPARE_BASELINE_BUNDLE) {
                                    // This upstream revision scrolls without selecting the Settings tab.
                                    await expect(page.locator('.config-tab-btn[data-tab=advanced]')).toBeAttached();
                                    const tab=page.locator('.config-tab-btn[data-tab=advanced]');
                                    if (!(await tab.evaluate(node=>node.classList.contains('active')))) await tab.click();
                                }
                                await expect(page.locator('.config-tab-btn[data-tab=advanced]')).toHaveClass(/active/);
                                await expect(page.locator('#configDiagSection')).toBeInViewport();
                                await page.reload();
                                await dismissOverlays(page);
                                await expect(page.locator('.config-tab-btn[data-tab=advanced]')).toHaveClass(/active/);
                                await expect(page.locator('#configDiagSection')).toBeVisible();
                            }));
                            const id=view+'-'+lang+'-'+width;
                            await capturePair(pages,pairs,id,'#configDiagSection');
                            console.log('PASS',id);
                            continue;
                        }
                        if (view === 'cockpit_health') {
                            await compareCockpitHealth(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'budget_focus') {
                            const id=view+'-'+lang+'-'+width;
                            await compareBudgetEditorPersistence(pages,pairs,id);
                            console.log('PASS',id);
                            continue;
                        }
                        if (view === 'picker_creation') {
                            await comparePickerCreation(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'common_overlays') {
                            await compareCommonOverlays(pages,pairs,view+'-'+lang+'-'+width);
                            continue;
                        }
                        if (view === 'shell_dialogs') {
                            await Promise.all(pages.map(async page => {
                                const undo = page.locator('#headerUndoBtn');
                                const redo = page.locator('#headerRedoBtn');
                                if (width <= 1024) {
                                    await expect(undo).toBeHidden();
                                    await expect(redo).toBeHidden();
                                    return;
                                }
                                const calls = [];
                                const label = {entity_type:'transaction',action_type:'create',name:'Loyer'};
                                await page.route('**/api/history/status*', route => route.fulfill({json:{
                                    can_undo:calls.length !== 1, can_redo:calls.length === 1, undo:label, redo:label,
                                }}));
                                await page.route('**/api/history/*_last', route => {
                                    calls.push(route.request().method()+' '+new URL(route.request().url()).pathname);
                                    return route.fulfill({json:{ok:true}});
                                });
                                try {
                                    await expect.poll(() => page.evaluate(async () => {
                                        window.API._invalidateInflight();
                                        await window.app.updateHeaderHistoryState();
                                        const undo = document.getElementById('headerUndoBtn');
                                        const redo = document.getElementById('headerRedoBtn');
                                        return undo.title.includes('Loyer') && !undo.disabled && redo.disabled;
                                    })).toBe(true);
                                    await undo.click();
                                    await expect(redo).toBeEnabled();
                                    await expect(undo).toBeDisabled();
                                    await redo.click();
                                    await expect(undo).toBeEnabled();
                                    expect(calls).toEqual(['POST /api/history/undo_last','POST /api/history/redo_last']);
                                } finally {
                                    await page.unroute('**/api/history/*_last');
                                    await page.unroute('**/api/history/status*');
                                }
                            }));
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => {
                                    window.toastTest = {actions:0, undone:0};
                                    window.showToast('Compte <local> & solde', 'info', 60000, {
                                        action:{text:'OK', callback:() => window.toastTest.actions++},
                                    });
                                    window.showUndoToast('Débit 14,95', 74, () => window.toastTest.undone++);
                                });
                                const action = page.locator('.app-toast').filter({hasText:'Compte <local> & solde'});
                                const undo = page.locator('.app-toast').filter({hasText:'Débit 14,95'});
                                await expect(action).toHaveCSS('bottom','85px');
                                await expect(undo).toHaveCSS('bottom','20px');
                            }));
                            await capturePair(pages,pairs,view+'-'+lang+'-'+width+'-toast-undo',
                                '.app-toast:has-text("Débit 14,95")');
                            await Promise.all(pages.map(async page => {
                                const action = page.locator('.app-toast').filter({hasText:'Compte <local> & solde'});
                                const undo = page.locator('.app-toast').filter({hasText:'Débit 14,95'});
                                await action.getByRole('button').click();
                                await expect(action).toHaveCount(0);
                                let requests = 0;
                                const endpoint = '**/api/history/74/undo';
                                await page.route(endpoint, route => {
                                    expect(route.request().method()).toBe('POST');
                                    requests++;
                                    return route.fulfill({json:{ok:true}});
                                });
                                try {
                                    await undo.getByRole('button').click();
                                    await expect(undo).toHaveCount(0);
                                    expect(requests).toBe(1);
                                    expect(await page.evaluate(() => window.toastTest)).toEqual({actions:1,undone:1});
                                } finally {
                                    await page.unroute(endpoint);
                                    await page.evaluate(() => { delete window.toastTest; });
                                }
                                await page.evaluate(() => window.showToast('Durée 750', 'info', 750));
                                const timed = page.locator('.app-toast').filter({hasText:'Durée 750'});
                                await expect(timed).toBeVisible();
                                await expect(timed).toHaveCount(0);
                            }));
                            const sampleCode = 'DEMO-1234-ABCD';
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(code => {
                                    window.recoveryTest = {copied: [], confirmed: false};
                                    Object.defineProperty(navigator, 'clipboard', {configurable:true,
                                        value:{writeText:async value => {window.recoveryTest.copied.push(value);}}});
                                    window.app.showRecoveryCode(code).then(() => {window.recoveryTest.confirmed = true;});
                                }, sampleCode);
                                await expect(page.locator('[data-recovery-code]')).toHaveText(sampleCode);
                                await page.locator('[data-copy]').click();
                                expect(await page.evaluate(() => window.recoveryTest)).toEqual({copied:[sampleCode], confirmed:false});
                            }));
                            await expect(pages[1].locator('[data-confirm]')).toHaveText(lang === 'en' ? 'I have saved this code' : "J'ai noté ce code");
                            await capturePair(pages,pairs,view+'-'+lang+'-'+width+'-recovery-code','[data-recovery-code] >> xpath=..');
                            await Promise.all(pages.map(async page => {
                                await page.locator('[data-confirm]').click();
                                await page.waitForFunction(() => window.recoveryTest.confirmed);
                                await expect(page.locator('[data-recovery-code]')).toHaveCount(0);
                                await page.evaluate(() => {delete navigator.clipboard; delete window.recoveryTest;});
                            }));
                            await capturePair(pages,pairs,view+'-'+lang+'-'+width+'-history-controls',
                                width <= 1024 ? '.app-header' : '#headerUndoBtn >> xpath=..');
                            await capturePair(pages,pairs,view+'-'+lang+'-'+width+'-header-brand','.app-header .logo');
                            await Promise.all(pages.map(async page => {
                                await page.route('**/api/notifications?archived=false*', route => route.fulfill({json:[{
                                    id:37,type:'system',is_read:true,title:'Compte <test>',content:'Solde : 12.75 €',created_at:'2026-01-01T12:00:00Z'
                                }]}));
                                await page.evaluate(async () => {
                                    window.API._invalidateInflight();
                                    window.app.openNotificationsMenu();
                                    await window.app.loadNotifications();
                                    window.app.switchNotifTab('active');
                                });
                                await expect(page.locator('.notif-card-title').first()).toHaveText('Compte <test>');
                            }));
                            await capturePair(pages,pairs,view+'-'+lang+'-'+width+'-notice','#notifListContainer .notif-card');
                            await Promise.all(pages.map(async page => {
                                await page.route('**/api/notifications?archived=true*',route => route.fulfill({json:[{
                                    id:58,type:'system',is_read:true,title:'Archive <locale>',content:'{"summary":"12,75 €"}',
                                    created_at:'2026-01-01T12:00:00Z',archived_at:'2026-01-02T12:00:00Z',
                                }]}));
                                await page.evaluate(async () => {window.API._invalidateInflight(); await window.app.loadNotifications();});
                                await page.locator('#notifTabArchived').click();
                                const group = page.locator('#notifListContainer .notif-group-header').first();
                                await group.click();
                                await expect(page.locator('#delete-notif-btn-58')).toBeHidden();
                                await group.click();
                                await expect(page.locator('#notifListContainer .notif-card-content')).toHaveText('12,75 €');
                                await page.locator('#delete-notif-btn-58').click();
                                await expect(page.locator('#delete-notif-btn-58')).toHaveText(lang === 'en' ? 'Confirm?' : 'Confirmer ?');
                            }));
                            await capturePair(pages,pairs,view+'-'+lang+'-'+width+'-archive-confirm','#notifListContainer .notif-card');
                            await Promise.all(pages.map(async page => {
                                await page.unroute('**/api/notifications?archived=true*');
                                await page.locator('#notifTabActive').click();
                                await page.evaluate(() => window.app.closeNotificationsMenu());
                                await page.unroute('**/api/notifications?archived=false*');
                            }));

                            await Promise.all(pages.map(async page => {
                                await page.route('**/api/transactions/7301*', route => route.fulfill({json:{
                                    id:7301, description:'Abonnement test', category:'Services', date_operation:'2026-02-28',
                                    amount:-12.75, type:'expense', confidence_score:92
                                }}));
                                await page.route('**/api/autopilot/review-queue*', route => route.fulfill({json:[]}));
                                await page.evaluate(() => window.openQuickReviewModal(7301));
                                await expect(page.locator('#quickReviewModal')).toContainText('Abonnement test');
                                await page.locator('#quickReviewModal .modal-content').dispatchEvent('mousedown');
                                await page.locator('#quickReviewModal').dispatchEvent('click');
                                await expect(page.locator('#quickReviewModal')).toBeVisible();
                            }));
                            await capturePair(pages,pairs,view+'-'+lang+'-'+width+'-react-quick-review','#quickReviewModal .modal-content');
                            await Promise.all(pages.map(async page => {
                                const backdrop = page.locator('#quickReviewModal');
                                await backdrop.dispatchEvent('mousedown');
                                await backdrop.dispatchEvent('click');
                                await expect(backdrop).toBeHidden();
                                await page.unroute('**/api/transactions/7301*');
                                await page.unroute('**/api/autopilot/review-queue*');
                            }));

                            await Promise.all(pages.map(page => page.evaluate(() => window.ServerConfig.openModal())));
                            await capturePair(pages,pairs,view+'-'+lang+'-'+width+'-server-dialog','#serverConfigModal > div');
                            await Promise.all(pages.map(page => page.evaluate(async () => {
                                const server = window.ServerConfig;
                                const {getLocalIPSubnets} = server;
                                const original = window._originalFetch;
                                try {
                                    server.getLocalIPSubnets = async () => [];
                                    document.getElementById('serverPortInput').value = '8434';
                                    window._originalFetch = async url => new URL(url).hostname === 'localhost'
                                        ? Response.json({name:'OmniBank <Local>',version:'1.0'}) : new Response('',{status:404});
                                    await server.discoverServers();
                                } finally {
                                    server.getLocalIPSubnets = getLocalIPSubnets;
                                    window._originalFetch = original;
                                }
                            })));
                            await Promise.all(pages.map(page => expect(page.locator('#discoveredServersList')).toContainText('OmniBank <Local> (localhost:8434)')));
                            await capturePair(pages,pairs,view+'-'+lang+'-'+width+'-discovery','#discoveredServersList');
                            await Promise.all(pages.map(page => page.evaluate(() => window.ServerConfig.closeModal())));
                            const states = await Promise.all(pages.map(async page => {
                                await page.route('**/api/changelog?**', route => route.fulfill({json: {version:'1.0', notes:'## Notes'}}));
                                await page.evaluate(() => { delete window.app.showChangelog; return window.app.showChangelog(); });
                                await expect(page.locator('#changelogBody h2')).toHaveText('Notes');
                                await page.evaluate(() => window.app.closeChangelog());
                                await page.evaluate(() => { void window.LicenseManager.open(); });
                                await page.locator('#licenseActivateBtn').click();
                                const error = await page.locator('#licenseError').innerText();
                                await expect(page.locator('#licenseError')).toBeVisible();
                                await page.evaluate(() => window.LicenseManager.showContract());
                                await expect(page.locator('#licenseContractBody h1').first()).toBeVisible();
                                const title = await page.locator('#licenseContractBody h1').first().innerText();
                                await page.evaluate(() => { window.LicenseManager.closeContract(); window.LicenseManager.close(); });
                                await expect(page.locator('#licenseModal')).toBeHidden();
                                await page.unroute('**/api/changelog?**');
                                return {error, title};
                            }));
                            assert.deepEqual(states[1], states[0]);
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => { window.promptAnswer = showInlinePrompt('Libellé', formatCurrency(12.75)); });
                                await expect(page.locator('#promptInput')).toBeFocused();
                            }));
                            await capturePair(pages, pairs, view + '-' + lang + '-' + width + '-react-prompt', '#inlinePrompt .modal');
                            const answers = await Promise.all(pages.map(async page => {
                                await page.locator('#promptInput').press('Enter');
                                return page.evaluate(() => window.promptAnswer);
                            }));
                            assert.equal(answers[0], answers[1]);
                            console.log('PASS', view + '-' + lang + '-' + width);
                            continue;
                        }
                        if (view === 'operation_schedule') {
                            await compareOperationSchedule(pages, pairs, view + '-' + lang + '-' + width);
                            continue;
                        }
                        if (view === 'transfer_review') {
                            await comparePendingTransfers(pages, pairs, view + '-' + lang + '-' + width);
                            continue;
                        }
                        if (view === 'operation_automations') {
                            await compareOperationAutomations(pages, pairs, view + '-' + lang + '-' + width);
                            continue;
                        }
                        if (view === 'operation_editor') {
                            await compareEditorFields(pages, pairs, view + '-' + lang + '-' + width);
                            continue;
                        }
                        if (view === 'attachments') {
                            await compareOperationAttachments(pages, pairs, 'attachments-' + lang + '-' + width);
                            continue;
                        }
                        if (view === 'transaction_scrolling') {
                            await compareTransactionScrolling(pages, pairs, width, lang);
                            continue;
                        }
                        if (view === 'quick_pay') {
                            await compareQuickPay(pages,pairs,view+'-'+lang+'-'+width,width);
                            continue;
                        }
                        if (view === 'sidebar') {
                            await compareSidebar(pages, pairs, 'sidebar-' + lang + '-' + width);
                            continue;
                        }
                        const settingsFixtures = view === 'config' ? await Promise.all(pages.map(async page => {
                            const configUrl = url => url.pathname === '/api/config/';
                            const licenseUrl = url => url.pathname === '/api/license/status';
                            const defaultUserUrl = url => url.pathname === '/api/org_users/ensure_default';
                            const memberUrl = url => url.pathname === '/api/org_users/';
                            const modelUrl = url => url.pathname === '/api/config/ollama/models';
                            const data = {...await (await page.request.get('/api/config/')).json(),
                                enable_ai:'true', enable_org_mode:'false', enable_attachments:'false',
                                ollama_url:'http://127.0.0.1:11434', ollama_temperature:'0.3', ollama_context:'32768',
                                ollama_model:'model-a:local',
                            };
                            const writes = [];
                            await page.route(configUrl, route => {
                                if (route.request().method() === 'POST') {
                                    const payload = route.request().postDataJSON();
                                    writes.push(payload);
                                    Object.assign(data, payload);
                                    return route.fulfill({json:{ok:true}});
                                }
                                return route.fulfill({json:data});
                            });
                            await page.route(licenseUrl, route => route.fulfill({json:{active:true, kind:'legacy', id:'local-test'}}));
                            await page.route(modelUrl, route => route.fulfill({json:{reachable:true,models:[{name:'model-a:local',size:1073741824},{name:'model-b:local',size:2147483648}]}}));
                            await page.route(defaultUserUrl,
                                route => route.fulfill({json:{name:"D'Artagnan & Co"}}));
                            await page.evaluate(() => window.API._invalidateInflight());
                            return {writes, configUrl, licenseUrl, modelUrl, defaultUserUrl, memberUrl};
                        })) : null;
                        await Promise.all(pages.map(page => page.evaluate(view => { window.app.loadView(view); }, view)));
                        const data = await Promise.all(pages.map(page => inspect(page, view)));
                        const id = view + '-' + lang + '-' + width;
                        // Les interactions font défiler la page. Aligner les deux captures sur le haut de la vue.
                        await Promise.all(pages.map(page => page.evaluate(async () => {
                            for (let el = document.getElementById('mainContent'); el; el = el.parentElement) {
                                el.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                            }
                            window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                            await document.fonts.ready;
                            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                        })));
                        if (view === 'autopilot') await Promise.all(pages.map(page => expect(page.locator('.app-toast')).toHaveCount(0, {timeout:15000})));
                        await capturePair(pages, pairs, id);
                        if (view === 'overview') {
                            const widgetStates = await Promise.all(pages.map(async page => {
                                await page.evaluate(async () => {
                                    await window.OverviewView._renderAutopilotWidget();
                                    window.OverviewView.showAutopilotPopover();
                                });
                                const panel = page.locator('#ovAutopilotPopover');
                                await expect(panel).toBeVisible();
                                return panel.innerText();
                            }));
                            assert.deepEqual(widgetStates[1],widgetStates[0]);
                            await capturePair(pages,pairs,id + '-autopilot-panel','#ovAutopilotPopover');
                            await Promise.all(pages.map(page => page.evaluate(() => window.OverviewView.closeAutopilotPopover())));

                            for (const mode of ['personal','organisation']) {
                                const snapshots = await Promise.all(pages.map(async page => {
                                    await page.evaluate(mode => {
                                        const view = window.OverviewView;
                                        window.app.config.enable_org_mode = mode === 'organisation' ? 'true' : 'false';
                                        view._stats={...view._stats,late_echeances:{count:1,total:19.95,items:[]},
                                            skip_pending_echeances:{count:1,total:12.34,items:[]}};
                                        view._forecastSummary = {next_month:{month_label:'Décembre',projected_income:1350.37,
                                            fixed_charges:900.07,variable_expenses:500.03,projected_net:-49.73,
                                            projected_end_balance:102.17,seasonal_pct:-3,period_start:'2026-12-01',period_end:'2026-12-31'}};
                                        view._renderCockpit();
                                    }, mode);
                                    await expect(page.locator('.kpi-remaining .cockpit-forecast-kpi-val')).toContainText('49');
                                    await page.locator('.kpi-remaining').click();
                                    await expect(page.locator('#ovSheetValue')).toContainText('49');
                                    return page.evaluate(() => ['#ovCockpitGauges','#ovCockpitCards','#ovCockpitForecast',
                                        '#ovSheetTitle','#ovSheetValue','#ovSheetRows'].map(s => document.querySelector(s).innerText.replace(/\s+/g,' ').trim()));
                                }));
                                assert.deepEqual(snapshots[1],snapshots[0], id + '-' + mode);
                                const chartValues = await Promise.all(pages.map(page => page.evaluate(() => {
                                    const chart = window.Chart.getChart(document.getElementById('ovSheetChartCanvas'));
                                    return { labels: chart.data.labels, series: chart.data.datasets.map(ds => ds.data) };
                                })));
                                assert.deepEqual(chartValues[1], chartValues[0]);
                                assert.equal(chartValues[1].series[0].at(-1), -49.73);
                                const canvases = await Promise.all(pages.map(page => page.evaluate(() => {
                                    const chart = window.Chart.getChart(document.getElementById('ovSheetChartCanvas'));
                                    chart.stop();
                                    chart.update('none');
                                    return chart.canvas.toDataURL();
                                })));
                                assert.ok(canvases[0] === canvases[1], id + ' chart pixels differ in ' + mode);
                                await capturePair(pages,pairs,id + '-sheet-chart-' + mode,'#ovSheetChartSection');
                                await capturePair(pages,pairs,id+'-info-sheet-'+mode,'#ovCockpitInfoSheetOverlay .cockpit-info-sheet');
                                if (mode==='personal') await Promise.all(pages.map(page=>page.keyboard.press('Escape')));
                                else await Promise.all(pages.map(page=>page.locator('#ovSheetActionBtn').click()));
                                await Promise.all(pages.map(page=>expect(page.locator('#ovCockpitInfoSheetOverlay')).not.toHaveClass(/active/)));
                                await capturePair(pages,pairs,id + '-forecast-' + mode,'#ovCockpitForecast');
                                const cardActions=await Promise.all(pages.map(async page=>{
                                    if(mode==='organisation') {
                                        await page.evaluate(()=>{
                                            const view=window.OverviewView;
                                            view._apStatus={...view._apStatus,is_enabled:true,vault_unlocked:false,bank_auto_sync_enabled:true};
                                            view._refreshCockpitAutopilotTile();
                                        });
                                        await expect(page.locator('#ovCockpitApBadge')).toHaveClass(/badge-warning/);
                                    }
                                    return page.evaluate(mode=>{
                                        const view=window.OverviewView;
                                        const cards=[...document.querySelectorAll('#ovCockpitCards .cockpit-compact-card')];
                                        const calls=[];
                                        const load=window.app.loadView,info=view.showCockpitTileInfo,unlock=window.BankSyncView.unlockVaultManually;
                                        try {
                                            window.app.loadView=key=>calls.push(key);
                                            view.showCockpitTileInfo=key=>calls.push(key);
                                            window.BankSyncView.unlockVaultManually=()=>calls.push('unlock');
                                            for(const card of cards) card.click();
                                            if(mode==='organisation') document.querySelector('#ovCockpitApBadge').click();
                                        } finally {
                                            window.app.loadView=load; view.showCockpitTileInfo=info; window.BankSyncView.unlockVaultManually=unlock;
                                        }
                                        return calls;
                                    },mode);
                                }));
                                const expectedActions=mode==='personal'?['accounts','projection','dashboard']:['projection','audit','dashboard','unlock'];
                                for(const actions of cardActions) assert.deepEqual(actions,expectedActions);
                                await capturePair(pages,pairs,id+'-compact-'+mode,'#ovCockpitCards');
                                const gaugeActions=await Promise.all(pages.map(page=>page.evaluate(mode=>{
                                    const view=window.OverviewView,actions=[];
                                    const info=view.showCockpitTileInfo,overdue=view.openOverdueEcheances;
                                    try {
                                        view.showCockpitTileInfo=key=>actions.push(key);
                                        view.openOverdueEcheances=group=>actions.push(group);
                                        for(const gauge of document.querySelectorAll('#ovCockpitGauges [data-gauge]')) gauge.click();
                                        if(mode==='personal') {
                                            const links=document.querySelectorAll('.cockpit-gauge-link');
                                            links[0].click();
                                            links[1].dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
                                        }
                                        return actions;
                                    } finally {view.showCockpitTileInfo=info;view.openOverdueEcheances=overdue;}
                                },mode)));
                                for(const actual of gaugeActions) assert.deepEqual(actual,mode==='personal'?
                                    ['rav','expenses','cadence','late','skip']:['rav','expenses','cadence']);
                                await capturePair(pages,pairs,id+'-gauges-'+mode,'#ovCockpitGauges');
                                if (mode==='personal') {
                                    const trends=await Promise.all(pages.map(async page=>{
                                        await page.locator('#ovCockpitGauges [data-gauge="rav"]').click();
                                        await page.locator('#ovSheetPeriodGroup [data-period="30d"]').click();
                                        await expect(page.locator('#ovSheetPeriodGroup [data-period="30d"]')).toHaveClass(/active/);
                                        return page.evaluate(()=>{
                                            const c=window.Chart.getChart(document.getElementById('ovSheetChartCanvas'));
                                            return {labels:c.data.labels,series:c.data.datasets.map(dataset=>dataset.data)};
                                        });
                                    }));
                                    assert.deepEqual(trends[1],trends[0],id+' 30-day trend');
                                    assert.ok(trends[1].labels.length>0);
                                    await capturePair(pages,pairs,id+'-info-sheet-period','#ovSheetPeriodGroup');
                                    await Promise.all(pages.map(page=>page.locator('#ovSheetCloseBtn').click()));
                                }
                            }
                            const statusRoute=url => url.pathname==='/api/autopilot/status';
                            const decisionsRoute=url => url.pathname==='/api/autopilot/decisions';
                            const toggleRoute=url => url.pathname==='/api/autopilot/toggle';
                            const toggleRequests=await Promise.all(pages.map(async page => {
                                let enabled=false;
                                const writes=[];
                                const model=()=>({is_enabled:enabled, threshold:89, unseen_review_count:102,bank_auto_sync_enabled:false});
                                await page.route(statusRoute, route => route.fulfill({json:model()}));
                                await page.route(decisionsRoute,route => route.fulfill({json:{items:[
                                    {id:74,decision_type:'budget_recurrence_sync',action:'',label:'Budget <local>',amount:14.95,details:{old_amount:10.01,new_amount:14.95}},
                                ]}}));
                                await page.route(toggleRoute,route => {
                                    writes.push(route.request().postDataJSON());
                                    enabled=writes.at(-1).enabled;
                                    return route.fulfill({json:model()});
                                });
                                await page.evaluate(async()=>{
                                    window.API._invalidateInflight();
                                    await window.OverviewView._renderAutopilotWidget();
                                    window.OverviewView.showAutopilotPopover();
                                });
                                const panel=page.locator('#ovAutopilotPopover');
                                await expect(panel).toContainText('Budget <local>');
                                await expect(panel).toContainText(/10[.,]01/);
                                await expect(panel).toContainText(/14[.,]95/);
                                await expect(page.locator('#ovAutopilotBadge')).toHaveText('99+');
                                await panel.locator('label.ov-ap-switch').click();
                                await expect(panel.locator('.ov-ap-status-pill')).toHaveClass(/is-active/);
                                // Déplacer le pointeur avant la capture et rouvrir après la mise à jour du widget.
                                await page.mouse.move(0,0);
                                await page.evaluate(()=>window.OverviewView.showAutopilotPopover());
                                await expect(panel).toBeVisible();
                                return writes;
                            }));
                            for (const writes of toggleRequests) assert.deepEqual(writes,[{enabled:true}]);
                            await capturePair(pages,pairs,id+'-pilot-decisions','#ovAutopilotPopover');
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(()=>window.OverviewView.showAutopilotPopover());
                                if (page.viewportSize().width<=768) await page.locator('.ov-ap-close-btn').click();
                                else await page.locator('#ovAutopilotWidget').evaluate(widget => {
                                    widget.dispatchEvent(new MouseEvent('mouseout',{bubbles:true,relatedTarget:document.body}));
                                    document.body.click();
                                });
                                await expect(page.locator('#ovAutopilotPopover')).toBeHidden();
                                await page.evaluate(()=>window.OverviewView.showAutopilotPopover());
                                await page.locator('.ov-ap-footer-btn').press('Enter');
                                await expect(page.locator('#apHeroMasterSwitch')).toBeVisible();
                                await page.evaluate(()=>window.app.loadView('overview'));
                                await expect(page.locator('#ovAutopilotBtn')).toBeVisible();
                            }));
                            await Promise.all(pages.map(async page=>{
                                await page.unroute(statusRoute);
                                await page.unroute(decisionsRoute);
                                await page.unroute(toggleRoute);
                            }));
                            await compareOverviewAccounts(pages,pairs,id);
                            await Promise.all(pages.map(page => page.reload()));
                            await Promise.all(pages.map(dismissOverlays));
                        }
                        if (view === 'budgets') {
                            await compareBudgetPeriods(pages,pairs,id);
                            await compareEnvelopeCards(pages,pairs,id);
                            await compareBudgetStatus(pages,pairs,id);
                            const choiceRecords=url=>['/api/categories/','/api/categories/averages','/api/budgets/'].includes(url.pathname);
                            await Promise.all(pages.map(async page => {
                                await page.route(choiceRecords,route=>{
                                    const fixtures={
                                        '/api/categories/':[{id:912,name:'Tram <A>',type:'expense_var'},{id:913,name:'Aide',type:'income'},{id:914,name:'Sport',type:'expense_fixed'}],
                                        '/api/categories/averages':{'Tram <A>':{yearly_average:35.75},Aide:{yearly_average:10.25}},
                                        '/api/budgets/':[{id:911,name:'Club',categories:['Sport'],period:'monthly',account_ids:[]}],
                                    };
                                    return route.fulfill({json:fixtures[new URL(route.request().url()).pathname]});
                                });
                                await page.locator('.bv-btn-new').click();
                                await page.evaluate(async ()=>{
                                    window.API._invalidateInflight();
                                    const view=window.BudgetsView;
                                    await Promise.all([view.loadBudgets(),view.loadCategories()]);
                                    view.renderCatCheckboxes([]);
                                });
                                const choices=page.locator('#budgetCatCheckboxes');
                                await expect(choices.locator('input[value="Sport"]')).toBeDisabled();
                                await choices.locator('input[value="Tram <A>"]').check();
                                await choices.locator('button.bv-link-btn').click();
                                await choices.locator('input[value="Aide"]').check();
                                await page.locator('#budgetCatSelected button.bv-link-btn').click();
                                await expect(page.locator('#newBudgetAmount')).toHaveValue('25.50');
                            }));
                            await capturePair(pages,pairs,id+'-category-choices','#budgetCatSection');
                            await Promise.all(pages.map(async page=>{
                                await page.locator('#newBudgetPeriod').selectOption('yearly');
                                await page.locator('#budgetCatSelected button.bv-link-btn').click();
                                await expect(page.locator('#newBudgetAmount')).toHaveValue('306.00');
                                await page.locator('#budgetCatSelected [data-cat="Aide"]').click();
                                await expect(page.locator('#budgetCatCheckboxes input[value="Aide"]')).not.toBeChecked();
                                await page.unroute(choiceRecords);
                                await page.evaluate(async ()=>{
                                    window.API._invalidateInflight();
                                    const view=window.BudgetsView;
                                    view.selectedCategories=[];
                                    await Promise.all([view.loadBudgets(),view.loadCategories()]);
                                });
                                await page.locator('label:has(#budgetTypeSavings)').click();
                                await expect(page.locator('#newBudgetPeriod')).toHaveValue('indefinite');
                                const title = await page.evaluate(() => window.i18n.t('bv_form_preview_savings_title'));
                                await expect(page.locator('#budgetFormPreview .bv-ops-title')).toHaveText(title);
                            }));
                            await capturePair(pages,pairs,id+'-savings-preview','#budgetFormPreview');
                            await Promise.all(pages.map(page => page.evaluate(() => window.BudgetsView.closeUnifiedModal())));

                            await Promise.all(pages.map(async page=>{
                                await page.evaluate(()=>{
                                    const view=window.BudgetsView;
                                    window.savedBudgetNotices={autoNoticeItems:view.autoNoticeItems,autopilotSuggestions:view.autopilotSuggestions,
                                        autopilotStatus:view.autopilotStatus,autopilotConfig:view.autopilotConfig,budgets:view.budgets};
                                    window.savedBudgetCollapsed=window.ProfileStorage.get('budget_monitoring_strip_collapsed');
                                    view.budgets=[{id:73,name:'Mobilité'}];
                                    view.autoNoticeItems=[{name:'Mobilité <A>',budget_id:73,created:false,old_amount:120,amount:120.25,categories:['Tram','Bus']}];
                                    view.autopilotSuggestions=[];
                                    view.autopilotConfig={enable_budget_creation_suggestions:'true',enable_budget_recalibration_suggestions:'true'};
                                    view.autopilotStatus={held_back:['Train']};
                                    window.ProfileStorage.set('budget_monitoring_strip_collapsed','false');
                                    view.renderStatus();
                                });
                                await expect(page.locator('.bv-auto-name')).toHaveText('Mobilité <A>');
                                await expect(page.locator('.bv-auto-meta')).toContainText(/120[,.]25/);
                                await page.locator('.budget-strip-btn-toggle').click();
                                await expect(page.locator('.budget-strip-monitoring-collapsed')).toBeVisible();
                            }));
                            await capturePair(pages,pairs,id+'-completed-envelopes','.bv-notice:has(.bv-auto-list)');
                            await capturePair(pages,pairs,id+'-monitoring-collapsed','.budget-strip-monitoring-collapsed');
                            await Promise.all(pages.map(async page=>{
                                await page.locator('.budget-strip-btn-toggle').click();
                                await expect(page.locator('.budget-strip-btn-refresh')).toBeVisible();
                                await page.evaluate(()=>{
                                    const view=window.BudgetsView;
                                    Object.assign(view,window.savedBudgetNotices);
                                    if (window.savedBudgetCollapsed == null) window.ProfileStorage.remove('budget_monitoring_strip_collapsed');
                                    else window.ProfileStorage.set('budget_monitoring_strip_collapsed',window.savedBudgetCollapsed);
                                    delete window.savedBudgetNotices;
                                    delete window.savedBudgetCollapsed;
                                    view.renderStatus();
                                });
                            }));
                            const budgetRecords=url => url.pathname === '/api/budgets/';
                            const selector = 'article.bv-env[data-budget-id="73"]';
                            const bars = await Promise.all(pages.map(page => page.locator(selector).evaluate(card =>
                                [...card.querySelectorAll('.bv-env-bar span')].map(el => {
                                    const style = getComputedStyle(el);
                                    return [el.className, el.style.width, el.style.left, style.backgroundColor, style.backgroundImage];
                                }))));
                            assert.deepEqual(bars[1],bars[0]);
                            assert.equal(bars[1].length,2);
                            await capturePair(pages,pairs,id + '-envelope-bar',selector);
                            await Promise.all(pages.map(async page=>{
                                await page.route('**/api/budgets/73/transactions?*',route=>route.fulfill({json:[
                                    {date:'2025-01-10',description:'Tram',amount:27.59,is_income:false,category:'Transport'}]}));
                                await page.locator(selector).focus();
                                await page.keyboard.press('Enter');
                                await expect(page.locator('#budgetDetailGraph input[type=number]')).toHaveValue('125.05');
                                await expect(page.locator('#budgetDetailList .bv-op-label')).toHaveText('Tram');
                                await expect(page.locator('#budgetDetailList .bv-op-amount')).toContainText(/27[,.]59/);
                            }));
                            await capturePair(pages,pairs,id+'-spending-detail','#budgetDetailSection');
                            await Promise.all(pages.map(async page => {
                                await page.route(budgetRecords,route =>
                                    route.fulfill({json:[{id:73,name:'Mobilité',period:'monthly',monthly_amount:125.05,categories:['Transports'],account_ids:[]}]}));
                                await page.evaluate(()=>window.BudgetsView.loadBudgets());
                                await page.locator('#budgetUnifiedEditBtn').click();
                                await expect(page.locator('#newBudgetAmount')).toHaveValue('125.05');
                                await page.locator('#newBudgetAmount').fill('141.29');
                                await page.locator('#newBudgetName').fill('Essai temporaire');
                                await page.keyboard.press('Escape');
                                await expect(page.locator('#budgetDetailSection')).toBeVisible();
                                await expect(page.locator('#budgetFormSection')).toBeHidden();
                                await expect(page.locator('#budgetDetailGraph input[type=number]')).toHaveValue('125.05');
                                await page.locator('#budgetUnifiedEditBtn').click();
                                await expect(page.locator('#newBudgetAmount')).toHaveValue('125.05');
                                await expect(page.locator('#newBudgetName')).not.toHaveValue('Essai temporaire');
                            }));
                            await capturePair(pages,pairs,id+'-reopened-editor','#budgetUnifiedModal .bv-form-main');
                            await Promise.all(pages.map(async page => {
                                await page.locator('#budgetFormSection .bv-form-actions .btn-secondary').click();
                                await expect(page.locator('#budgetDetailSection')).toBeVisible();
                            }));
                            await Promise.all(pages.map(async page=>{
                                await page.keyboard.press('Escape');
                                await expect(page.locator('#budgetUnifiedModal')).toBeHidden();
                                await page.unroute('**/api/budgets/73/transactions?*');
                                await page.unroute(budgetRecords);
                                await page.evaluate(()=>window.BudgetsView.loadBudgets());
                            }));
                            await Promise.all(pages.map(async page=>{
                                await page.evaluate(()=>window.BudgetsView.openBulkDelete());
                                await expect(page.locator('#bvBulkConfirm')).toBeDisabled();
                                await page.locator('#bvBulkAll').check();
                                await expect(page.locator('#bvBulkConfirm')).toBeEnabled();
                            }));
                            await capturePair(pages,pairs,id+'-bulk-selection','#bvBulkModal .bv-modal-panel');
                            await Promise.all(pages.map(async page=>{
                                await page.keyboard.press('Escape');
                                await expect(page.locator('#bvBulkModal')).toHaveCount(0);
                                await page.evaluate(()=>window.BudgetsView.openDisplayPrefs());
                                await expect(page.locator('#bvPrefsModal .bv-pref-env').first()).toBeVisible();
                                await expect(page.locator('#bvPrefsModal [data-close]').first()).toBeFocused();
                            }));
                            await capturePair(pages,pairs,id+'-display-preferences','#bvPrefsModal .bv-modal-panel');
                            await Promise.all(pages.map(page=>page.keyboard.press('Escape')));
                            const panels = await Promise.all(pages.map(async page => {
                                await page.evaluate(() => {
                                    const view = window.BudgetsView;
                                    return view.openSuggestions([view._sgNormalize({name:'Voyage',categories:['Train'],
                                        cat_amounts:{Train:147.75},suggested_period:'yearly',suggested_amount:147.75})]);
                                });
                                const panel = page.locator('#sgPanel');
                                const amount = panel.locator('input[type="number"]');
                                await expect(amount).toHaveValue('147.75');
                                await amount.fill('150');
                                await amount.dispatchEvent('change');
                                await expect(panel.locator('.sg-summary')).toContainText(/12[,.]50/);
                                await panel.locator('.sg-check').uncheck();
                                await expect(panel.locator('#sgApply')).toBeDisabled();
                                await panel.locator('.sg-check').check();
                                return panel.locator('.sg-summary').innerText();
                            }));
                            assert.equal(panels[1],panels[0]);
                            await capturePair(pages,pairs,id + '-edited-proposal','#sgPanel');
                            await Promise.all(pages.map(async page=>{
                                await page.evaluate(()=>{
                                    const view=window.BudgetsView;
                                    const p=view._sgNormalize({name:'Voyage',categories:['Train',"Bus d’été"],cat_amounts:{Train:120,"Bus d’été":30.25},
                                        suggested_period:'yearly',suggested_amount:150.25});
                                    view.sg.proposals=[p];
                                    view._sgRender();
                                });
                                const panel=page.locator('#sgPanel');
                                await panel.locator('.sg-cat').filter({hasText:'Bus d’été'}).getByRole('button').click();
                                await expect(panel.locator('.sg-amount input')).toHaveValue('120');
                                await expect(panel.locator('.sg-loose')).toContainText('Bus d’été');
                                await panel.locator('.sg-name-input').fill('Voyage <A>');
                                await panel.locator('.sg-name-input').blur();
                                await panel.locator('.sg-loose select').selectOption('0');
                                await expect(panel.locator('.sg-loose')).toHaveCount(0);
                                await expect(panel.locator('.sg-amount input')).toHaveValue('150.25');
                                await expect(panel.locator('.sg-name-input')).toHaveValue('Voyage <A>');
                                await expect(panel.locator('.sg-summary')).toContainText(/12[,.]52/);
                            }));
                            await capturePair(pages,pairs,id+'-category-reassignment','#sgPanel');
                            await Promise.all(pages.map(page => page.keyboard.press('Escape')));
                            const impact = await Promise.all(pages.map(async page => {
                                await page.evaluate(() => {
                                    const view = window.BudgetsView;
                                    const suggestions = view.autopilotSuggestions;
                                    const box = document.createElement('div');
                                    box.id = 'budgetImpactComparison';
                                    try {
                                        view.autopilotSuggestions = [{type:'creation',suggested_amount:24.75},
                                            {type:'recalibration',suggested_amount:65.5,current_amount:90}];
                                        if (view.renderRecommendations) view.renderRecommendations(box);
                                        else box.innerHTML = view.renderAutopilotSuggestionsBanner();
                                    } finally {view.autopilotSuggestions = suggestions;}
                                    document.getElementById('mainContent').prepend(box);
                                });
                                const pill = page.locator('#budgetImpactComparison .budget-strip-impact-pill');
                                await expect(pill).toHaveClass(/net-plus/);
                                await expect(pill).toContainText(/0[,.]25/);
                                return (await pill.locator('.privacy-blur').innerText()).split('/')[0];
                            }));
                            assert.equal(impact[1],impact[0]);
                            await capturePair(pages,pairs,id + '-recommendation-impact','#budgetImpactComparison');
                            await Promise.all(pages.map(async page => {
                                await page.locator('#budgetImpactComparison').evaluate(el => el.remove());
                                await page.evaluate(() => window.BudgetsView.openBudgetAutomationsModal());
                                const enable = page.locator('#cfg_enable_budget_creation_suggestions');
                                await enable.uncheck();
                                await expect(page.locator('#cfg_auto_create_budget_envelopes')).toBeDisabled();
                                await enable.check();
                                await expect(page.locator('#cfg_auto_create_budget_envelopes')).toBeEnabled();
                                await page.keyboard.press('Escape');
                                await expect(page.locator('#budgetAutomationsModal')).toHaveCount(0);
                            }));
                            await compareBudgetHistory(pages,pairs,id);
                            await compareBudgetSettings(pages,pairs,id);
                            await compareBudgetEditorPersistence(pages,pairs,id);
                        }
                        if (view === 'analytics') {
                            const totals = await Promise.all(pages.map(async page => {
                                await page.evaluate(() => window.AnalyticsView.showExportModal());
                                if (width < 1024) await page.locator('#togglePanePreview').click();
                                const sheets = page.locator('#exportPaperContainer .export-paper-sheet');
                                await expect(sheets.first()).toBeVisible();
                                await expect(page.locator('#exportPaperContainer')).toContainText('Transports');
                                return sheets.evaluateAll(nodes => nodes.map(sheet =>
                                    [...sheet.querySelectorAll('[data-kpi-label],td')].map(cell => cell.textContent.trim())));
                            }));
                            assert.deepEqual(totals[1],totals[0]);
                            await capturePair(pages,pairs,id + '-report','#exportPaperContainer .export-paper-sheet >> nth=0');
                            const presets = await Promise.all(pages.map(page => page.evaluate(() => {
                                const view = window.AnalyticsView;
                                const years = JSON.stringify(view.selectedYears);
                                view.applyExportPreset('personal');
                                view.applyExportPreset('detailed');
                                const balancesIndex = () => [...document.querySelectorAll('.export-section-card')].findIndex(card => card.dataset.sectionId === 'balances');
                                const previousIndex = balancesIndex();
                                view._moveSectionCard('balances', -1);
                                const cards = [...document.querySelectorAll('.export-section-card')];
                                return {
                                    order: cards.map(card => card.dataset.sectionId),
                                    checked: cards.filter(card => card.querySelector('input:checked')).map(card => card.dataset.sectionId),
                                    movedUp: balancesIndex() === previousIndex - 1,
                                    sameYears: JSON.stringify(view.selectedYears) === years,
                                };
                            })));
                            assert.deepEqual(presets[1], presets[0]);
                            assert.equal(presets[1].sameYears, true);
                            assert.equal(presets[1].movedUp, true);
                            assert.ok(presets[1].checked.includes('transactions_list'));
                            await Promise.all(pages.map(page => expect(page.locator('#exportPaperContainer')).toContainText('Transports')));
                            const presetValues = await Promise.all(pages.map(async page => {
                                await expect(page.locator('#exportPaperContainer svg')).toHaveCount(0);
                                await expect(page.locator('#exportPaperContainer .export-transactions-detail-block').first()).toBeVisible();
                                return page.locator('#exportPaperContainer td').evaluateAll(cells => cells.map(cell => cell.textContent.trim()));
                            }));
                            assert.deepEqual(presetValues[1],presetValues[0]);
                            await capturePair(pages,pairs,id + '-preset','#exportPaperContainer .export-paper-sheet >> nth=0');
                            const selections = await Promise.all(pages.map(async page => {
                                if (width < 1024) await page.locator('#togglePaneConfig').click();
                                await page.locator('#tabCustom').focus();
                                await page.keyboard.press('Enter');
                                await expect(page.locator('#exportDateStart')).toBeVisible();
                                await expect(page.locator('#exportSelectYear')).toBeHidden();
                                await page.locator('#tabYear').click();
                                await expect(page.locator('#exportSelectYear')).toBeVisible();
                                await expect(page.locator('#exportDateStart')).toBeHidden();
                                if (!await page.locator('#sec_body_type_tables').isVisible()) {
                                    await page.evaluate(() => window.AnalyticsView._toggleSectionCard('type_tables'));
                                }
                                const group = page.locator('.export-type-cb').first();
                                const children = group.locator('../../..').locator('.export-cat-cb');
                                assert.ok(await children.count() > 0);
                                await group.uncheck();
                                await expect(children.first()).not.toBeChecked();
                                await group.check();
                                return children.evaluateAll(items => items.map(item => [item.value,item.checked]));
                            }));
                            assert.deepEqual(selections[1],selections[0]);
                            assert.ok(selections[1].every(([,checked]) => checked));
                            await capturePair(pages,pairs,id + '-report-period','#exportTabContentYear >> ..');
                            await capturePair(pages,pairs,id + '-type-filters','#exportTypeFilters');
                            const preferences = await Promise.all(pages.map(async page => {
                                const inactive = page.locator('#exportIncludeInactive');
                                await inactive.uncheck();
                                await page.locator('#exportTableFontSize').selectOption('large');
                                const font = await page.evaluate(() => ProfileStorage.get('print_settings_table_font_size'));
                                assert.equal(font,'large');
                                return {inactive:await inactive.isChecked(),font};
                            }));
                            assert.deepEqual(preferences[1],preferences[0]);
                            await capturePair(pages,pairs,id + '-table-font','#exportTableFontSize');
                            await Promise.all(pages.map(async page => {
                                const count = await page.locator('.page-break-card').count();
                                await page.getByRole('button',{name:/➕ ✂️/}).click();
                                const card = page.locator('.page-break-card').last();
                                await expect(page.locator('.page-break-card')).toHaveCount(count+1);
                                await card.getByRole('button',{name:'▲'}).click();
                                assert.ok(await card.evaluate(el => !!el.nextElementSibling));
                                await card.getByRole('button',{name:'🗑️'}).click();
                                await expect(page.locator('.page-break-card')).toHaveCount(count);
                            }));
                            await capturePair(pages,pairs,id + '-dialog-header','#exportPdfModal .export-modal-split > div:first-child');
                            await Promise.all(pages.map(async page => {
                                await page.locator('#exportPdfModal .modal-actions .btn-secondary').click();
                                await expect(page.locator('#exportPdfModal')).toHaveCount(0);
                                await page.evaluate(() => window.AnalyticsView.showExportModal());
                                await expect(page.locator('#exportTableFontSize')).toHaveValue('large');
                                await page.locator('#exportPdfModal .modal-actions .btn-secondary').click();
                            }));
                            await compareOrganizationReportPresets(pages,pairs,id);
                        }
                        if (view === 'bank_sync') {
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => {
                                    const bank = window.BankSyncView;
                                    window.savedVaultFixture = {connections:bank.connections,vaultStatus:bank.vaultStatus,autoSyncSettings:bank.autoSyncSettings};
                                    bank.connections = [{id:9801,backend:'demo',label:'Compte test'}];
                                    bank.vaultStatus = {is_unlocked:false,server_unlocked:false,remaining_seconds:0,remaining_days:0};
                                    bank.autoSyncSettings = {enabled:true,interval_hours:7};
                                    bank.renderConnectionsList();
                                    bank.renderVaultStatusBar();
                                });
                                await expect(page.locator('#bankSyncAutoSyncCompact select')).toHaveValue('7');
                                await expect(page.locator('#bankSyncAutoSyncCompact input')).toBeChecked();
                            }));
                            await capturePair(pages,pairs,id+'-locked-schedule','#bankSyncAutoSyncCompact');
                            await Promise.all(pages.map(page => page.evaluate(() => {
                                Object.assign(window.BankSyncView,window.savedVaultFixture);
                                delete window.savedVaultFixture;
                                window.BankSyncView.renderConnectionsList();
                                window.BankSyncView.renderVaultStatusBar();
                            })));
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(async () => {
                                    const bank = window.BankSyncView;
                                    const preview = {_ai_analyzed:true, accounts:[{account_id:5, account_name:'Compte test',
                                        transactions:[{csv_id:'preview1',date_operation:'2026-11-01',description:'Tram',raw_description:'Tram',category:'Transport',
                                            type:'expense_var',amount:12.75,raw_amount:-12.75}]}]};
                                    await bank.openReviewModal(5,preview,5,{initialMode:'statement',statementData:preview});
                                });
                                await expect(page.locator('#bankSyncReviewModal')).toBeVisible();
                                await expect(page.locator('#syncRow_preview1')).toBeAttached();
                            }));
                            await capturePair(pages,pairs,id+'-statement-row','#syncRow_preview1');
                            await capturePair(pages,pairs,id+'-statement-tabs','#reviewAccountTabs');
                            await Promise.all(pages.map(async page=>{
                                await page.evaluate(()=>{
                                    const bank=window.BankSyncView;
                                    bank.previewData.accounts.push({account_id:6,account_name:'Livret B',bank_balance:25.01,local_reconciled_balance:25,transactions:[]});
                                    bank.renderAccountTabs();
                                });
                                await page.locator('#reviewAccountTabs').getByRole('button',{name:'Livret B'}).click();
                                await expect(page.locator('#reviewSummaryBox')).toContainText(/0[,.]01/);
                            }));
                            await capturePair(pages,pairs,id+'-multiple-accounts','#reviewAccountTabs');
                            await capturePair(pages,pairs,id+'-statement-balance','#reviewSummaryBox');
                            await Promise.all(pages.map(async page=>{
                                await page.route('**/api/bank-sync/update-pending',route=>route.fulfill({json:{ok:true}}));
                                await page.evaluate(()=>{
                                    const bank=window.BankSyncView;
                                    bank.switchReviewMode('pending');
                                    bank.switchAccountTab(0);
                                    bank.descriptions={'Tram & bus':{category:'Transport'}};
                                });
                                const row=page.locator('#syncRow_preview1');
                                await row.locator('.sync-desc').fill('Tram & bus');
                                await row.locator('.review-amount-input').fill('0.01');
                                await row.locator('.review-amount-input').blur();
                                await row.locator('.sync-date').fill('2026-11-02');
                                const actual=await page.evaluate(()=>{
                                    const tx=window.BankSyncView.previewData.accounts[0].transactions[0];
                                    return [tx.description,tx.amount,tx.raw_amount,tx.date_operation,tx.category];
                                });
                                assert.deepEqual(actual,['Tram & bus',0.01,-0.01,'2026-11-02','Transport']);
                                await page.evaluate(()=>window.BankSyncView.renderReviewTable());
                                await expect(row.locator('.review-amount-input')).toHaveValue('0.01');
                                await expect.poll(()=>row.locator('.category-picker-trigger').evaluate(el=>el.style.boxShadow)).toBe('');
                            }));
                            await capturePair(pages,pairs,id+'-editable-row','#syncRow_preview1');
                            await Promise.all(pages.map(page=>page.unroute('**/api/bank-sync/update-pending')));
                            await Promise.all(pages.map(page => page.evaluate(() => window.BankSyncView.closeReviewModal())));

                            const ledgerTargets=url=>url.pathname==='/api/transactions/' && url.searchParams.get('limit')==='40';
                            await Promise.all(pages.map(async page => {
                                await page.route(ledgerTargets,route=>route.fulfill({json:[
                                    {id:9901,description:'Tram <A>',raw_description:'CB TRAM',category:'Transport',amount:-12.75,date_operation:'2026-11-01'},
                                    {id:9902,description:'Solde',amount:0,reconciliation_date:'2026-11-01'},
                                ]}));
                                await page.evaluate(async()=>{
                                    const bank=window.BankSyncView;
                                    const old=bank.ghostTransactions;
                                    bank.ghostTransactions=[{csv_id:'capture-tram',account_id:4,description:'Tram',amount:12.75,raw_amount:-12.75}];
                                    try {await bank.openLinkGhostModal('capture-tram');}
                                    finally {bank.ghostTransactions=old;}
                                });
                                await expect(page.locator('#linkGhostResultsList')).toContainText('-12.75 €');
                                await expect(page.locator('#linkGhostResultsList')).toContainText('Tram <A>');
                            }));
                            await capturePair(pages,pairs,id+'-link-targets','#linkGhostResultsList');
                            await Promise.all(pages.map(async page=>{await page.evaluate(()=>window.BankSyncView.closeLinkGhostModal());await page.unroute(ledgerTargets);}));
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => {
                                    const bank=window.BankSyncView;
                                    bank.renderPendingSyncBox({total_matches:3,total_confirmed_matches:1,total_coming_matches:2,total_new:1,
                                        accounts:[{account_id:5,account_name:'Courant',transactions:[{csv_id:'pending-A',description:'Bus',amount:-4.25}]}]});
                                });
                                const banner=page.locator('#bankPendingSyncBox');
                                await expect(banner.getByRole('button')).toHaveCount(4);
                                await expect(banner.getByRole('button',{name:/⚡/})).toContainText('(1)');
                            }));
                            await capturePair(pages,pairs,id+'-pending-actions','#bankPendingSyncBox');
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(()=>window.BankSyncView.renderPendingSyncBox({accounts:[]}));
                                await expect(page.locator('#bankPendingSyncBox')).toBeHidden();
                            }));
                            const statuses = await Promise.all(pages.map(page => page.evaluate(() => {
                                const bank = window.BankSyncView;
                                bank.ensureModalsExist();
                                bank.openBalanceAdjustModal(5, 'Compte test', 100.25, 100, 0.25);
                                const posted = {account_id:5,csv_id:'a',raw_amount:3};
                                const coming = {account_id:5,csv_id:'b',raw_amount:-2,is_coming:true};
                                return [0, 2, 3, 6].map(balance => bank.computeAccountBalanceSyncStatus({
                                    account_id:5,bank_balance:balance,local_reconciled_balance:0,transactions:[posted,coming]
                                }, [posted]));
                            })));
                            assert.deepEqual(statuses[0], statuses[1]);
                            assert.equal(statuses[1][0].isSynced,true);
                            assert.equal(statuses[1][1].isExplainedByComing,true);
                            assert.equal(statuses[1][2].netSyncImpact,3);
                            await Promise.all(pages.map(page => expect(page.locator('#balanceAdjustModalHeader')).toContainText('+0.25 €')));
                            await capturePair(pages,pairs,id+'-react-balance-adjust','#balanceAdjustModal > div');
                            await Promise.all(pages.map(page => page.evaluate(() => window.BankSyncView.closeBalanceAdjustModal())));
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => {window.BankSyncView.ensureModalsExist(); window.BankSyncView.show2FAModal('otp', 'Validation du relevé');});
                                await expect(page.locator('#twoFAOtpInput')).toHaveValue('');
                                await page.locator('#twoFAOtpInput').fill('123456');
                                await expect(page.locator('#twoFAAutoDetectBanner')).toBeHidden();
                            }));
                            await capturePair(pages,pairs,id+'-approval-code','#twoFAModal > :first-child');
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => window.BankSyncView.show2FAModal('app_validation', 'Validation du relevé'));
                                await expect(page.locator('#twoFAAutoDetectBanner')).toBeVisible();
                                await expect(page.locator('#twoFAOtpInput')).toBeHidden();
                                await page.evaluate(() => window.BankSyncView.cancel2FA());
                            }));
                            const csvInput = {name:'fixture.csv',mimeType:'text/csv',buffer:Buffer.from('date,description,amount\n2026-11-01,Tram,-12.75')};
                            await Promise.all(pages.map(async page => {
                                await page.route('**/api/csv/import_to_pending', route => route.fulfill({status:422,json:{detail:'CSV · montant'}}));
                                await page.locator('#globalCsvFileInput').setInputFiles(csvInput);
                                await expect(page.locator('.import-error-detail')).toHaveText('CSV · montant');
                            }));
                            await capturePair(pages, pairs, id + '-csv-error', '#importDataDesc');
                            await Promise.all(pages.map(async (page, index) => {
                                await page.unroute('**/api/csv/import_to_pending');
                                await page.route('**/api/csv/import_to_pending', route => route.fulfill({json:{
                                    file_balance:0,transactions:[{description:'Tram',amount:-12.75,date:'2026-11-01'}]
                                }}));
                                await page.evaluate(() => {
                                    const bank = window.BankSyncView;
                                    const open = bank.openReviewModal;
                                    window.csvPreview = new Promise(resolve => {
                                        bank.openReviewModal = (source, preview) => {
                                            bank.openReviewModal = open;
                                            resolve({source, preview});
                                        };
                                    });
                                });
                                await page.locator('#globalCsvFileInput').setInputFiles(csvInput);
                                const {source,preview} = await page.evaluate(() => window.csvPreview);
                                assert.equal(source, 'csv_import');
                                assert.equal(preview.accounts[0].transactions[0].raw_amount, -12.75);
                                assert.equal(preview.accounts[0].transactions[0].amount, 12.75);
                                if (index === 1) assert.equal(preview._fileBalance, 0);
                                await expect(page.locator('#importDataModal')).toBeHidden();
                                await page.unroute('**/api/csv/import_to_pending');
                            }));
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => {
                                    const bank = window.BankSyncView;
                                    window.savedBackends = bank.backends;
                                    bank.backends = [{name:'fixture',description:'Banque de démonstration',fields:[
                                        {id:'region',type:'select',label:'Région',choices:{s:'Sud',n:'Nord'},default:'n'},
                                        {id:'remember',type:'checkbox',label:'Mémoriser',default:'true'},
                                    ]}];
                                    bank.openAddModal();
                                });
                                const online = await page.evaluate(() => window.i18n.t('bank_link_method_online_title'));
                                await page.locator('#stepChooseMethod').getByText(online).first().click();
                                await page.locator('#backendsGrid .backend-card').filter({hasText:'Banque de démonstration'}).click();
                                await expect(page.locator('#cred_region')).toHaveValue('n');
                                await expect(page.locator('#cred_remember')).toBeChecked();
                            }));
                            await capturePair(pages, pairs, id + '-fields', '#addBankModal > :first-child');
                            for (const page of pages) {
                                await page.locator('#addBankModal .modal-close-btn').click();
                                const results = await page.evaluate(async () => {
                                    const bank = window.BankSyncView;
                                    bank.backends = window.savedBackends;
                                    delete window.savedBackends;
                                    const first = bank.promptMasterPassword(null, null, true);
                                    const second = bank.promptMasterPassword(null, null, {forcePrompt:true, forSync:true});
                                    bank._cancelMasterPw();
                                    return Promise.all([first, second]);
                                });
                                assert.deepEqual(results, [null, null]);
                            }
                            const mapping = await Promise.all(pages.map(async page => {
                                await page.evaluate(async () => {
                                    const bank = window.BankSyncView;
                                    const conn = {id:9832,backend:'demo',label:'Compte test',account_mapping:'{"a":5}'};
                                    bank.connections.push(conn);
                                    bank.localAccounts = [{id:5,name:'Courant',type:'Compte courant'},
                                        {id:6,name:'Livret',type:'Livret'}];
                                    bank.saveCachedRemoteAccounts(conn,[
                                        {id:'a',label:'Courant',type:'checking',balance:70.25,currency:'EUR'},
                                        {id:'b',label:'Livret',type:'savings',balance:-7.13,currency:'EUR'},
                                    ]);
                                    await bank.openMappingModal(conn.id);
                                });
                                await expect(page.locator('.mapping-select[data-remote-id="a"]')).toHaveValue('5');
                                await expect(page.locator('.mapping-bulk-cb[data-remote-id="b"]')).toBeChecked();
                                return page.locator('#mappingRowsContainer').innerText();
                            }));
                            assert.deepEqual(mapping[0],mapping[1]);
                            await capturePair(pages,pairs,id + '-mapping','#mappingRowsContainer');
                            await Promise.all(pages.map(async page => {
                                await page.locator('.mapping-create-btn').last().click();
                                const quickForm = page.locator('.mapping-quick-create-box:visible');
                                await expect(quickForm.locator('input[type=text]')).toBeFocused();
                                await quickForm.locator('input[type=text]').fill("Épargne <locale>");
                            }));
                            await capturePair(pages,pairs,id+'-quick-account','.mapping-quick-create-box:visible');
                            await Promise.all(pages.map(page => page.locator('.mapping-quick-create-box:visible button.btn-secondary').click()));
                            const retryPage=pages[1];
                            await retryPage.evaluate(()=>{
                                const bank=window.BankSyncView;
                                window.mappingRetryFixture={put:API.put,post:API.post,loadConnections:bank.loadConnections,loadLocalAccounts:bank.loadLocalAccounts,attempts:0,creates:0};
                                API.put=async()=>{window.mappingRetryFixture.attempts++;throw new Error('fixture');};
                                API.post=async()=>{window.mappingRetryFixture.creates++;};
                                bank.loadConnections=bank.loadLocalAccounts=async()=>{};
                            });
                            let retry;
                            try {
                                await retryPage.locator('#mappingBulkBtn').click();
                                await expect(retryPage.locator('.mapping-select[data-remote-id="b"]')).toHaveValue('6');
                                retry=await retryPage.evaluate(()=>({attempts:window.mappingRetryFixture.attempts,creates:window.mappingRetryFixture.creates,
                                    visible:document.getElementById('mappingModal').style.display,mapping:Object.fromEntries([...document.querySelectorAll('.mapping-select')].filter(s=>s.value).map(s=>[s.dataset.remoteId,Number(s.value)]))}));
                            } finally {await retryPage.evaluate(()=>{
                                const f=window.mappingRetryFixture;
                                API.put=f.put;API.post=f.post;window.BankSyncView.loadConnections=f.loadConnections;window.BankSyncView.loadLocalAccounts=f.loadLocalAccounts;delete window.mappingRetryFixture;
                            });}
                            assert.deepEqual(retry,{attempts:1,creates:0,visible:'flex',mapping:{a:5,b:6}});
                            await Promise.all(pages.map(page => page.evaluate(() => {
                                window.BankSyncView.closeMappingModal();
                                window.BankSyncView.clearCachedRemoteAccounts(9832);
                            })));
                        }
                        if (view === 'dashboard' || view === 'all_operations') {
                            await Promise.all(pages.map(async page => {
                                const close = page.locator('.modal-overlay:visible .modal-close-btn');
                                if (await close.isVisible()) await close.click();
                                const menu = page.locator('.mobile-actions-toggle[aria-expanded="true"]');
                                if (await menu.isVisible()) await menu.click();
                            }));
                            const body = view === 'dashboard' ? '#timelineBody' : '#allOperationsBody';
                            const header = view === 'dashboard' ? '#timelineHeader' : '#historyHeader';
                            await Promise.all(pages.map(async page => {
                                const filters = page.locator(header + ' .mobile-filters-toggle');
                                if (width === 390) {
                                    await page.locator(header + ' .mobile-actions-toggle').click();
                                    await page.locator(header + ' h2').click();
                                    await expect(page.locator(header + ' .mobile-actions-toggle')).toHaveAttribute('aria-expanded','false');
                                    if (await filters.getAttribute('aria-expanded') !== 'true') await filters.click();
                                }
                                await page.locator(header + ' select[id$="TypeFilter"]').selectOption('expense_var');
                                await expect(filters.locator('.mobile-filters-count')).toHaveText('1');
                            }));
                            await capturePair(pages, pairs, id + '-ledger-filters', header + ' .view-filter-bar');
                            await Promise.all(pages.map(async page => {
                                await page.locator(header + ' select[id$="TypeFilter"]').selectOption('');
                                await expect(page.locator(header + ' .mobile-filters-count')).toHaveText('0');
                                if (width === 390) await page.locator(header + ' .mobile-filters-toggle').click();
                            }));
                            await capturePair(pages, pairs, id + '-rows', body);
                            await Promise.all(pages.map(async page => {
                                const row = page.locator(body + ' tr[data-id="1001"]');
                                await row.locator('.desc-text').click();
                                if (width === 390) {
                                    await expect(page.locator('#operationModal')).toBeVisible();
                                    await expect(page.locator('#op_desc')).toHaveValue((await row.locator('.desc-text').textContent()).trim());
                                } else await expect(page.locator('#operationModal')).toBeHidden();
                            }));
                            await capturePair(pages, pairs, id + '-card-tap', width === 390 ? '#op_desc' : body + ' tr[data-id="1001"]');
                            if (width === 390) await Promise.all(pages.map(page => page.evaluate(() => window.FormView.close())));
                            const badges=await Promise.all(pages.map(async page=>{
                                await page.evaluate(view=>{
                                    const controller=view==='dashboard' ? window.TimelineView : window.AllOperationsView;
                                    window.savedReconFixture=controller.transactions;
                                    controller.transactions=controller.transactions.map(tx=>tx.id===1001 ? {...tx,reconciliation_date:tx.date_operation,needs_review:true,confidence_score:82} : tx);
                                    controller.renderTable(false);
                                },view);
                                const cell=page.locator(body+' tr[data-id="1001"] .col-recon');
                                await expect(cell.locator('.recon-btn-review')).toHaveText(/82%/);
                                return cell.locator('.recon-date-link, .recon-btn-review').evaluateAll(nodes=>nodes.map(node=>[node.textContent.trim().replace(/\s+/g,' '),node.title]));
                            }));
                            assert.deepEqual(badges[1],badges[0]);
                            await capturePair(pages,pairs,id+'-reconciliation-review',body+' tr[data-id="1001"]');
                            await Promise.all(pages.map(page=>page.evaluate(view=>{
                                const controller=view==='dashboard' ? window.TimelineView : window.AllOperationsView;
                                controller.transactions=window.savedReconFixture;
                                delete window.savedReconFixture;
                                controller.renderTable(false);
                            },view)));
                            if (view === 'dashboard') {
                                await Promise.all(pages.map(async page => {
                                    await page.evaluate(()=>{
                                        const bank=window.BankSyncView;
                                        window.pendingFixtureOriginal={ghostTransactions:bank.ghostTransactions,pendingAccounts:bank.pendingAccounts,
                                            pendingMatches:bank.pendingMatches,_ghostBoxManualCollapse:bank._ghostBoxManualCollapse};
                                        bank.ghostTransactions=[{csv_id:'ghost-tram',account_id:5,account_name:'Courant',description:'Tram',raw_description:'CB TRAM',
                                            amount:12.75,raw_amount:-12.75,category:'Transport',date_operation:'2026-11-01'}];
                                        bank.pendingMatches={};
                                        bank.pendingAccounts=[{account_id:5,account_name:'Courant',bank_balance:87.25,local_reconciled_balance:100}];
                                        bank._ghostBoxManualCollapse=false;
                                        bank.renderGhostBox(document.getElementById('timelineGhostBox'));
                                    });
                                    await expect(page.locator('#ghostRow_ghost-tram')).toContainText('- 12.75 €');
                                    await expect(page.locator('#ghostCard_ghost-tram')).toContainText('- 12.75 €');
                                }));
                                if (width>1024) {
                                    await capturePair(pages,pairs,id+'-pending-operations','#ghostRowsBox');
                                    await Promise.all(pages.map(async page=>{
                                        await page.evaluate(()=>{
                                            const bank=window.BankSyncView;
                                            bank.pendingAccounts[0].bank_balance=100.01;
                                            bank.renderGhostBox(document.getElementById('timelineGhostBox'));
                                        });
                                        await expect(page.locator('.ghost-balance-bar button')).toContainText('+0.01 €');
                                    }));
                                    await capturePair(pages,pairs,id+'-balance-discrepancy','#ghostRowsBox');
                                    await Promise.all(pages.map(async page=>{
                                        await page.locator('.ghost-balance-bar button').click();
                                        await expect(page.locator('#balanceAdjustModalHeader')).toContainText('+0.01 €');
                                        await page.evaluate(()=>window.BankSyncView.closeBalanceAdjustModal());
                                    }));
                                    await Promise.all(pages.map(async page=>{
                                        await page.locator('#ghostRowsBox').getByText('▼',{exact:true}).click();
                                        await expect(page.locator('#ghostBoxContent')).toBeHidden();
                                    }));
                                } else {
                                    await expect(pages[1].locator('#timelineGhostBox')).toBeHidden();
                                    await expect(pages[1].locator('#btnMobilePendingSyncCount')).toHaveText('1');
                                }
                                await Promise.all(pages.map(page=>page.evaluate(()=>{
                                    const bank=window.BankSyncView;
                                    Object.assign(bank,window.pendingFixtureOriginal);
                                    delete window.pendingFixtureOriginal;
                                    bank.renderGhostBox(document.getElementById('timelineGhostBox'));
                                })));
                                if (width < 768) await Promise.all(pages.map(page => page.locator('#btnMobilePeriodToggle').click()));
                                await capturePair(pages, pairs, id + '-pay-period', '#timelinePaycheckWidget');
                                if (width < 768) await Promise.all(pages.map(page => page.locator('#btnMobilePeriodToggle').click()));
                            }
                        }
                        if (view === 'autopilot') {
                            await compareOverrideCorrection(pages,pairs,id);
                            const locks = await Promise.all(pages.map(async page => {
                                await page.evaluate(() => window.AutopilotView.startNextExecCountdown({
                                    is_enabled:true,bank_auto_sync_enabled:true,vault_unlocked:false
                                }));
                                const locked = page.locator('#apHeroCountdownTime span');
                                await expect(locked).toBeVisible();
                                return locked.innerText();
                            }));
                            assert.equal(locks[1],locks[0]);
                            await capturePair(pages,pairs,id + '-vault-countdown','#apHeroCylonScanner');
                            await Promise.all(pages.map(async page => {
                                const calls=await page.evaluate(() => {
                                    const pilot=window.AutopilotView, bank=window.BankSyncView, saved=bank.unlockVaultManually;
                                    let calls=0;
                                    bank.unlockVaultManually=()=>{calls++;};
                                    try { document.querySelector('#apHeroCountdownTime span').click(); }
                                    finally { bank.unlockVaultManually=saved; }
                                    return calls;
                                });
                                assert.equal(calls,1);
                                await page.evaluate(() => window.AutopilotView.startNextExecCountdown({is_enabled:true,bank_auto_sync_enabled:true,vault_unlocked:true}));
                                await expect(page.locator('#apHeroCountdownTime')).toHaveText(await page.evaluate(() => window.i18n.t('autopilot_sync_on_import')));
                            }));
                            await Promise.all(pages.map(page => page.evaluate(() => {
                                const pilot = window.AutopilotView;
                                pilot.startNextExecCountdown(pilot._status);
                            })));
                            await capturePair(pages,pairs,id + '-react-header','.ap-header-bar');
                            await Promise.all(pages.map(page => page.locator('.ap-header-btn:has([data-i18n="autopilot_settings_short"])').click()));
                            await capturePair(pages, pairs, id + '-drawer', '.ap-drawer-panel');
                            await Promise.all(pages.map(page => page.keyboard.press('Escape')));
                            await capturePair(pages, pairs, id + '-workshop', '#apWorkshopSection');
                            await capturePair(pages, pairs, id + '-journal', '#apDecisionsFeed');
                            await capturePair(pages, pairs, id + '-review', '#apReviewListContainer');
                            await Promise.all(pages.map(async page => {
                                await page.route(url => url.pathname === '/api/transactions/9501', route => route.fulfill({json:null}));
                                await page.evaluate(async () => {
                                    const pilot=window.AutopilotView;
                                    pilot._reviewQueue=[{id:9501,description:'Relevé local',amount:-14.95,type:'expense_var',category:'',candidate_forecasts:[
                                        {id:74,description:'Prévision <A>',amount:-10.01,date:'2026-11-30',category:''},
                                        {id:75,description:'Prévision B',amount:-13.02,date:'2026-12-01',category:''},
                                    ]}];
                                    await pilot.openReviewModal(9501);
                                });
                                const card=page.locator('.candidate-forecast-card[data-forecast-id="74"]');
                                await card.click();
                                await expect(card).toHaveCSS('background-color','rgba(99, 102, 241, 0.08)');
                                await expect(page.locator('#overrideDescription')).toHaveValue('Prévision <A>');
                                await expect(page.locator('#overrideAmount')).toHaveValue('14.95');
                                const other=page.locator('.candidate-forecast-card[data-forecast-id="75"]');
                                await other.locator('button').click();
                                await other.locator('button.btn-secondary').click();
                                await expect(card).toHaveCSS('background-color','rgba(99, 102, 241, 0.08)');
                                await card.locator('button').click();
                            }));
                            await capturePair(pages,pairs,id+'-review-forecast-confirm','#overrideCandidateForecastsContainer');
                            await Promise.all(pages.map(async page => {
                                const writes=[];
                                await page.route(url => url.pathname === '/api/autopilot/review/9501/link', route => {
                                    writes.push([route.request().method(),route.request().postDataJSON()]);
                                    return route.fulfill({json:{message:'OK'}});
                                });
                                await page.locator('.candidate-forecast-card .btn-success').click();
                                await expect(page.locator('#apOverrideModal')).toBeHidden();
                                assert.deepEqual(writes,[['POST',{target_forecast_id:74,learn_rule:true}]]);
                            }));

                        }
                        if (view === 'simulator') {
                            await expect(pages[1].locator('#simTableChevron').locator('..')).toHaveAttribute('tabindex', '0');
                            await capturePair(pages, pairs, id + '-projections', '#simKpiGridContainer');
                            await capturePair(pages, pairs, id + '-events', '.sim-events-card');
                            await capturePair(pages, pairs, id + '-monthly', '#simMonthlyTableContainer');
                            await capturePair(pages, pairs, id + '-trajectory', '.sim-chart-card');
                            const tooltips = await Promise.all(pages.map(async page => {
                                const spot = page.locator('#simChartCanvas');
                                await inspectBalancePoint(page,spot,0,width);
                                await expect.poll(() => spot.evaluate(node => Chart.getChart(node).tooltip.dataPoints?.[0]?.dataIndex)).toBe(0);
                                return spot.evaluate(node => Chart.getChart(node).tooltip.dataPoints.map(item => item.parsed.y));
                            }));
                            assert.deepEqual(tooltips[1],tooltips[0]);
                            await capturePair(pages,pairs,id+'-inspected-balance','#simChartCanvas');
                            const revisited = await Promise.all(pages.map(async page => {
                                const previousCanvas = await page.locator('#simChartCanvas').elementHandle();
                                await page.evaluate(() => window.app.loadView('dashboard'));
                                await expect(page.locator('#simulatorRoot')).toHaveCount(0);
                                if (page === pages[1]) {
                                    await expect.poll(() => previousCanvas.evaluate(canvas => !!Chart.getChart(canvas))).toBe(false);
                                }
                                await previousCanvas.dispose();
                                const rerun = page.waitForResponse(response => response.url().endsWith('/api/simulator/run'));
                                await page.evaluate(() => window.app.loadView('simulator'));
                                await rerun;
                                return inspect(page, view, true);
                            }));
                            revisited.forEach((snapshot, index) => assert.deepEqual(snapshot, data[index], id + ' navigation'));
                        }
                        if (view === 'autopilot' && process.env.COMPARE_AUTOPILOT_UPSTREAM === '1') {
                            comparePilotBaselines(data[1], data[0], lang, id);
                        } else assertLedgerBaseline(data, view, width, lang, id);
                        if (view === 'recurrences') {
                            await compareRecurrenceMenus(pages,pairs,id);
                            await Promise.all(pages.map(async page => {
                                await page.locator('#rec_amount_2').fill('-103.75');
                                await page.locator('#rec_amount_2').press('Tab');
                                await expect(page.locator('#save_btn_92')).toBeVisible();
                                await expect(page.locator('#rec_amount_2')).toHaveValue('-103.75');
                            }));
                            await capturePair(pages, pairs, id + '-annual-draft', '#details_content_92');
                            await Promise.all(pages.map(async page => {
                                const put = page.waitForRequest(req => req.method() === 'PUT' && new URL(req.url()).pathname === '/api/transactions/2');
                                await page.locator('#save_btn_92').click();
                                assert.equal((await put).postDataJSON().amount, -103.75);
                                await page.reload();
                                await dismissOverlays(page);
                                await page.locator('#rec-row-92 .rec-c-desc').click();
                                await expect(page.locator('#rec_amount_2')).toHaveValue('-103.75');
                                await page.locator('#rec_amount_2').fill('-100.05');
                                await page.locator('#rec_amount_2').press('Tab');
                                const restored = page.waitForResponse(res => res.request().method() === 'PUT' && new URL(res.url()).pathname === '/api/transactions/2');
                                await page.locator('#save_btn_92').click();
                                assert.equal((await restored).status(), 200);
                            }));
                        }
                        if (view === 'chat') {
                            await Promise.all(pages.map(async page => {
                                if (width < 768) {
                                    await page.locator('#chatMenuBtn').click();
                                    const backdrop = page.locator('#chatSidebarBackdrop');
                                    const bounds = await backdrop.boundingBox();
                                    await backdrop.click({position:{x:bounds.width-4,y:10}});
                                    await expect(page.locator('#chatSidebar')).not.toHaveClass(/open/);
                                    await page.locator('#chatMenuBtn').click();
                                }
                                await page.locator('.chat-session-item').hover();
                                await page.locator('.chat-session-more-btn').click();
                                await expect(page.locator('.chat-session-dropdown')).toBeVisible();
                                // Earlier builds defer Escape registration. Move into the menu before dismissal.
                                await page.locator('.chat-session-dropdown-item').first().hover();
                                await page.keyboard.press('Escape');
                                await expect(page.locator('.chat-session-dropdown')).toBeHidden();
                                await page.locator('.chat-session-more-btn').click();
                            }));
                            await capturePair(pages,pairs,id+'-session-menu','.chat-session-dropdown');
                            await Promise.all(pages.map(async page => {
                                await page.locator('.chat-session-dropdown-item').nth(1).click();
                                const input = page.locator('.chat-session-rename-input');
                                await expect(input).toBeFocused();
                                await input.press('Escape');
                                await expect(page.locator('.chat-session-title-inner')).toHaveText('Budget familial');
                                if (width < 768) {
                                    await page.locator('.chat-session-title-inner').click();
                                    await expect(page.locator('#chatSidebar')).not.toHaveClass(/open/);
                                }
                            }));
                        }
                        if (view === 'chat') {
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => window.ChatView.toggleAutoScroll(true));
                                const box = page.locator('#chatMessages');
                                const status = page.locator('#chatAutoScrollContainer');
                                const label = page.locator('#chatAutoScrollText');
                                // Both older builds place the mobile tab bar over this control.
                                const resume = () => width === 390 && page === pages[0] ? label.dispatchEvent('click') : label.click();
                                await box.dispatchEvent('wheel',{deltaY:-2});
                                await expect(status).toHaveClass(/debraye/);
                                await resume();
                                await expect(status).not.toHaveClass(/debraye/);
                                await box.evaluate(el => {
                                    const touch = y => new Touch({identifier:1,target:el,clientY:y});
                                    el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[touch(10)]}));
                                    el.dispatchEvent(new TouchEvent('touchmove',{bubbles:true,touches:[touch(30)]}));
                                });
                                await expect(status).toHaveClass(/debraye/);
                                await resume();
                                await box.dispatchEvent('keydown',{key:'Home'});
                                await expect(status).toHaveClass(/debraye/);
                            }));
                            await capturePair(pages,pairs,id+'-paused-history','#chatAutoScrollContainer');
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => window.ChatView.toggleAutoScroll(false));
                                await expect(page.locator('#chatAutoScrollToggle')).not.toBeChecked();
                            }));
                            await capturePair(pages,pairs,id + '-autoscroll-disabled','#chatAutoScrollContainer');
                            await pages[1].reload();
                            await expect(pages[1].locator('#chatMessages')).toContainText('Prévision mensuelle');
                            await expect(pages[1].locator('#chatAutoScrollToggle')).not.toBeChecked();
                            await Promise.all(pages.map(page => page.evaluate(() => window.ChatView.toggleAutoScroll(true))));
                            const streamedReplies = await Promise.all(pages.map(async (page, buildIndex) => {
                                return page.evaluate(async fragmented => {
                                    const chat = window.ChatView;
                                    const index = chat.messages.push({id:904,role:'assistant',content:''}) - 1;
                                    chat.renderHistory();
                                    const wire = new TextEncoder().encode('data: {"status":"Calcul"}\n\ndata: {"content":"Épargne : 12,75 €"}\n\ndata: [DONE]\n\n');
                                    const body = new ReadableStream({start(controller) {
                                        if (fragmented) {
                                            for (let offset=0; offset<wire.length; offset+=3) controller.enqueue(wire.slice(offset,offset+3));
                                        } else controller.enqueue(wire);
                                        controller.close();
                                    }});
                                    await chat.handleStreamingResponse(new Response(body),index);
                                    return document.getElementById('msg-row-904').innerText;
                                }, buildIndex === 1);
                            }));
                            assert.equal(streamedReplies[1],streamedReplies[0]);
                            assert.match(streamedReplies[1].replace(/\s+/g,' '),/Épargne : 12,75 €/);
                            await capturePair(pages,pairs,id + '-streamed-reply','#msg-row-904');
                            await Promise.all(pages.map(page => page.evaluate(() => {
                                window.ChatView.messages.pop();
                                window.ChatView.renderHistory();
                            })));
                            await Promise.all(pages.map(async page=>{
                                await page.evaluate(()=>{
                                    const chat=window.ChatView;
                                    window.timelineBackup={messages:chat.messages,compressedContext:chat.compressedContext,
                                        compressionStack:chat.compressionStack,bubbleAfterMsgId:chat.bubbleAfterMsgId,contextBubbleOpen:chat.contextBubbleOpen};
                                    chat.messages=[{id:9701,role:'user',content:'Tram 12,75 €'},{id:9702,role:'assistant',content:'Budget confirmé'}];
                                    chat.compressionStack=JSON.stringify([{context:'Premier résumé',after_id:9701}]);
                                    chat.compressedContext='Transport : 12,75 €';
                                    chat.bubbleAfterMsgId=9702;
                                    chat.contextBubbleOpen=false;
                                    chat.renderHistory();
                                });
                                await expect(page.locator('#msg-row-9701 + #context-bubble-stack-0')).toBeAttached();
                                await page.locator('#context-bubble .context-bubble-title').click();
                                await expect(page.locator('#context-bubble .context-bubble-text')).toBeVisible();
                                await page.locator('#context-bubble .context-action-btn').first().click();
                                await expect(page.locator('#editContextTextarea')).toHaveValue('Transport : 12,75 €');
                            }));
                            await capturePair(pages,pairs,id+'-context-editor','#context-bubble');
                            await Promise.all(pages.map(async page=>{
                                await page.locator('#context-bubble .context-bubble-body button').last().click();
                                await page.locator('#context-bubble .context-action-btn.danger').click();
                                await expect(page.locator('.context-delete-confirm')).toBeVisible();
                                await page.locator('#context-bubble .context-bubble-actions button').last().click();
                                const row=page.locator('#msg-row-9701');
                                await row.hover();
                                await row.locator('.chat-message-action-btn').first().click({force:true});
                                await expect(page.locator('#editMsgTextarea-9701')).toBeFocused();
                                await page.locator('#editMsgTextarea-9701').fill('Brouillon');
                            }));
                            await capturePair(pages,pairs,id+'-user-editor','#msg-row-9701');
                            await Promise.all(pages.map(async page=>{
                                await page.locator('#msg-row-9701 .chat-bubble-edit-container button').last().click();
                                await expect(page.locator('#msg-row-9701 .chat-bubble')).toHaveText('Tram 12,75 €');
                                await page.evaluate(()=>{
                                    Object.assign(window.ChatView,window.timelineBackup);
                                    delete window.timelineBackup;
                                    window.ChatView.renderHistory();
                                });
                            }));
                            const histories = await Promise.all(pages.map(async page => {
                                await page.evaluate(() => {
                                    const chat = window.ChatView;
                                    chat.messages.push({id:902,role:'assistant',content:'Montant confirmé',active_variant_index:1,
                                        variants:[{origin:'initial'}, {origin:'auto_correction',summary:'Correction',critique:'Montant vérifié'}]});
                                    chat.renderHistory();
                                });
                                const row = page.locator('#msg-row-902');
                                await expect(row.getByRole('tab',{selected:true})).toHaveAttribute('title','Correction');
                                return row.innerText();
                            }));
                            assert.equal(histories[1],histories[0]);
                            await capturePair(pages,pairs,id + '-optimized-history','#msg-row-902');
                            await Promise.all(pages.map(page => page.evaluate(() => {
                                window.ChatView.messages.pop();
                                window.ChatView.renderHistory();
                            })));
                            const replies = await Promise.all(pages.map(async page => {
                                await page.route('**/api/transactions/42', route => route.fulfill({json:{id:42,amount:9.50}}));
                                await page.evaluate(() => {
                                    window.ChatView.messages.push({
                                        role:'assistant', id:903,
                                        content:'**Transport**\n\n{"id":42,"updates":{"amount":12.75}}\n\n```suggestions\n["Voir le budget"]\n```'
                                    });
                                    window.ChatView.renderHistory();
                                });
                                const reply = page.locator('#msg-row-903 .chat-bubble');
                                await expect(reply.locator('[data-action-id="act_msg_903_0"]')).toBeVisible();
                                await expect(reply.locator('.chat-suggestion-chip')).toHaveAttribute('data-prompt','Voir le budget');
                                return reply.innerText();
                            }));
                            assert.equal(replies[1],replies[0]);
                            await Promise.all(pages.map(async page => {
                                const diff = page.locator('#msg-row-903 .chat-bubble .ai-action-diff');
                                await expect(diff).toContainText('9.50 €');
                                await expect(diff).toContainText('12.75 €');
                            }));
                            await capturePair(pages,pairs,id + '-action-diff','#msg-row-903 .chat-bubble .ai-action-diff');
                            await Promise.all(pages.map(async page => {
                                await page.locator('#msg-row-903 [data-action-id]').click();
                                await expect(page.locator('#aiActionDetails')).toContainText('12.75');
                                await expect(page.locator('#aiActionDetails')).toContainText('9.5');
                            }));
                            await capturePair(pages,pairs,id + '-review-action','#aiActionDetails');
                            await Promise.all(pages.map(page => page.evaluate(() => window.ChatView.closeActionModal())));
                            await Promise.all(pages.map(page => page.unroute('**/api/transactions/42')));
                            await capturePair(pages,pairs,id + '-formatted-reply','#msg-row-903 .chat-bubble');
                            await Promise.all(pages.map(page => page.evaluate(()=>{window.ChatView.messages.pop();window.ChatView.renderHistory();})));
                            await Promise.all(pages.map(async page=>{
                                await page.route('**/api/chat/messages/905/recover-actions?*',route=>route.fulfill({json:{
                                    ok:true,actions:[{id:42}],new_content:'Montant récupéré : 12,75 €'}}));
                                await page.evaluate(()=>{
                                    window.ChatView.messages.push({id:905,role:'assistant',content:"J'ai préparé une correction."});
                                    window.ChatView.renderHistory();
                                });
                                await expect(page.locator('#missing-action-905 button')).toBeEnabled();
                            }));
                            await capturePair(pages,pairs,id+'-recover-action','#missing-action-905');
                            await Promise.all(pages.map(async page=>{
                                await page.locator('#missing-action-905 button').click();
                                await expect(page.locator('#msg-row-905 .chat-bubble')).toContainText('12,75 €');
                                await expect(page.locator('#missing-action-905')).toHaveCount(0);
                                await page.evaluate(()=>{window.ChatView.messages.pop();window.ChatView.renderHistory();});
                                await page.unroute('**/api/chat/messages/905/recover-actions?*');
                            }));
                            await compareChatEntities(pages,pairs,id);
                            await Promise.all(pages.map(async page => {
                                let facts=[
                                    {id:17,session_id:73,fact_key:'Budget transport',fact_value:'200 EUR'},
                                    {id:18,session_id:null,fact_key:'Loyer & charges',fact_value:'500 EUR'},
                                ];
                                await page.route('**/api/chat/facts*',async route=>{
                                    if(route.request().method()==='POST'){
                                        const payload=route.request().postDataJSON();
                                        assert.equal(payload.session_id,73);
                                        assert.equal(payload.private_to_session,true);
                                        assert.equal(payload.fact_key,'Budget transport');
                                        facts[0].fact_value=payload.fact_value;
                                        return route.fulfill({json:{ok:true}});
                                    }
                                    return route.fulfill({json:facts});
                                });
                                await page.route('**/api/chat/facts/18',route=>{
                                    assert.equal(route.request().method(),'DELETE');
                                    facts=facts.filter(f=>f.id!==18);
                                    return route.fulfill({json:{ok:true}});
                                });
                                await page.locator('#chatMemoryBtn').click();
                                await expect(page.locator('#fact-input-17')).toHaveValue('200 EUR');
                                await expect(page.locator('#new_fact_private')).toBeChecked();
                                await expect(page.locator('#fact-row-17 .ai-memory-cell-key')).toHaveText('Budget transport');
                                const saved=page.waitForResponse(resp=>resp.url().includes('/api/chat/facts') && resp.request().method()==='POST');
                                await page.locator('#fact-input-17').fill('205.75 EUR');
                                await page.locator('#fact-input-17').press('Tab');
                                await saved;
                                await expect(page.locator('#fact-input-17')).toHaveValue('205.75 EUR');
                            }));
                            await capturePair(pages,pairs,id+'-memory-scopes','#chatMemoryPanel .chat-info-modal');
                            await Promise.all(pages.map(async page=>{
                                page.once('dialog',dialog=>dialog.accept());
                                await page.locator('#fact-row-18 button').click();
                                await expect(page.locator('#fact-row-18')).toHaveCount(0);
                                await expect(page.locator('#fact-input-17')).toHaveValue('205.75 EUR');
                                await page.locator('#chatMemoryPanel .chat-session-btn').first().click();
                                await page.unroute('**/api/chat/facts*');
                                await page.unroute('**/api/chat/facts/18');
                                await page.getByTitle(await page.evaluate(() => window.i18n.t('chat_info_title')), {exact:true}).click();
                                await expect(page.locator('#chatInfoToolsList .chat-info-group-card')).toHaveCount(6);
                            }));
                            await capturePair(pages,pairs,id+'-tool-catalog','#chatInfoToolsList .chat-info-group-card:first-child');
                            await Promise.all(pages.map(async page=>{
                                await page.locator('#chatInfoPanel .chat-session-btn').first().click();
                            }));
                        }
                        if (view === 'analytics') {
                            await Promise.all(pages.map(page=>expect(page.locator('.app-toast')).toHaveCount(0,{timeout:15000})));
                            await capturePair(pages,pairs,id+'-default-table','#analyticsContainer [data-type=expense_var]');
                            const widths = await Promise.all(pages.map(async page => {
                                const handle = page.locator('#analyticsContainer [data-type=expense_var] .analytics-table-scroll-container:not(.floating-head) .col-resize-handle').first();
                                await handle.scrollIntoViewIfNeeded();
                                const box = await handle.boundingBox();
                                assert.ok(box);
                                const x = Math.floor(box.x + box.width / 2);
                                const y = Math.floor(box.y + box.height / 2);
                                await page.mouse.move(x,y);
                                await page.mouse.down();
                                await page.mouse.move(x+48,y+8,{steps:4});
                                await page.mouse.up();
                                const width = await page.evaluate(() => Number(ProfileStorage.get('analytics_cat_col_width')));
                                assert.ok(width >= 60 && width <= 500);
                                const columns = await page.locator('#analyticsContainer .analytics-table-scroll-container:not(.floating-head) th[data-col-type=cat]').evaluateAll(
                                    cells => cells.map(cell => cell.style.width));
                                assert.ok(columns.length && columns.every(value => value === width+'px'));
                                return width;
                            }));
                            assert.equal(widths[1],widths[0]);
                            await capturePair(pages,pairs,id+'-resized-table','#analyticsContainer [data-type=expense_var]');
                            const heatmapState=await Promise.all(pages.map(async page=>{
                                const card=page.locator('#analyticsContainer [data-type=expense_var]');
                                await card.locator('.analytics-inactive-btn').click();
                                await expect(card.locator('tr[data-inactive]')).toBeVisible();
                                await card.locator('.analytics-slider').focus();
                                await page.keyboard.press('End');
                                await expect(card.locator('.reset-gradient-btn')).toBeVisible();
                                await card.locator('input[type=color]').fill('#00aabb');
                                await expect(card.locator('.reset-color-btn')).toBeVisible();
                                return card.locator('tbody td[data-val]').evaluateAll(cells=>cells.map(c=>[c.textContent.trim(),getComputedStyle(c).backgroundColor]));
                            }));
                            assert.deepEqual(heatmapState[1],heatmapState[0]);
                            await capturePair(pages,pairs,id+'-category-heatmap','#analyticsContainer [data-type=expense_var]');
                            await Promise.all(pages.map(async page=>{
                                const card=page.locator('#analyticsContainer [data-type=expense_var]');
                                await card.locator('.reset-gradient-btn').click();
                                await card.locator('.reset-color-btn').click();
                                const drill=await page.evaluate(()=>{
                                    const app=window.app, navigate=app.loadView;
                                    const previous=window.AllOperationsView.pendingFilter;
                                    let route;
                                    try {
                                        app.loadView=name=>{route=name;};
                                        const cell=document.querySelector('#analyticsContainer tr[data-category="Ancien <local>"] td[data-col-type=year]');
                                        cell.click();
                                        return {route,filter:window.AllOperationsView.pendingFilter};
                                    } finally {app.loadView=navigate;window.AllOperationsView.pendingFilter=previous;}
                                });
                                assert.deepEqual(drill,{route:'all_operations',filter:{category:'Ancien <local>',monthKey:'',year:'2026',backToView:'analytics'}});
                            }));
                            await Promise.all(pages.map(async page => {
                                const handle = page.locator('#analyticsContainer [data-type=expense_var] .analytics-table-scroll-container:not(.floating-head) .col-resize-handle');
                                await handle.hover();
                                await page.mouse.down();
                                await expect(handle).toHaveClass(/resizing/);
                                await page.evaluate(() => window.AnalyticsView.setDisplayMode('charts'));
                                await expect(handle).toHaveCount(0);
                                await page.mouse.up();
                                assert.equal(await page.evaluate(() => Number(ProfileStorage.get('analytics_cat_col_width'))),widths[0]);
                                await expect(page.locator('.an-rank')).toContainText('Transports');
                            }));
                            await capturePair(pages,pairs,id+'-category-ranking','.an-card-break');
                            await Promise.all(pages.map(async page => {
                                await page.locator('[data-style="ring"]').click();
                                const row = page.locator('.an-legend-row').filter({hasText:'Transports'}).first();
                                await row.focus();
                                await expect(page.locator('.an-center-label')).toHaveText('Transports');
                                await expect(page.locator('.an-center-value')).toHaveText(await row.locator('.an-legend-amt').innerText());
                            }));
                            await capturePair(pages,pairs,id+'-category-ring','.an-card-break');
                            await Promise.all(pages.map(async page => {
                                await page.locator('[data-gran="day"]').click();
                                await expect(page.locator('[data-gran="day"]')).toHaveAttribute('aria-pressed','true');
                            }));
                            await capturePair(pages,pairs,id+'-daily-rhythm','.an-card-rhythm');
                            await Promise.all(pages.map(page => page.locator('[data-style="bars"]').click()));
                            const charts = await Promise.all(pages.map(async page => {
                                await page.evaluate(() => window.AnalyticsView.setDisplayMode('charts'));
                                await expect(page.locator('.an-rank')).toContainText('Transports');
                                await page.locator('[data-style="ring"]').click();
                                await expect(page.locator('.an-legend')).toContainText('Transports');
                                await page.locator('[data-gran="week"]').click();
                                await expect(page.locator('#anRhythmIncome')).not.toHaveText('—');
                                const values = await page.locator('.an-legend-name, .an-legend-amt, .an-legend-pct, #anRhythmIncome, #anRhythmNet').allTextContents();
                                await page.locator('[data-gran="month"]').click();
                                await page.locator('[data-style="bars"]').click();
                                const paths = await page.locator('#anBarsWrap .an-month path').evaluateAll(nodes =>
                                    nodes.map(node => [node.getAttribute('d'), getComputedStyle(node).fill]));
                                assert.ok(paths.length, 'expected plotted income or expense');
                                return {values, paths};
                            }));
                            assert.deepEqual(charts[1], charts[0], id + ' chart amounts');
                            await capturePair(pages,pairs,id + '-tanstack-scales','#anBarsWrap');
                            await Promise.all(pages.map(page => page.evaluate(() => window.AnalyticsView.setDisplayMode('tables'))));
                        }
                        if (view === 'config') {
                            await Promise.all(pages.map(async (page, index) => {
                                const {writes} = settingsFixtures[index];
                                await page.locator('#configTabsBar [data-tab="general"]').click();
                                const featureStates = await compareFeatureSettings(page, writes);
                                await page.locator('#configTabsBar [data-tab="ai"]').click();
                                await expect(page.locator('#conf_ollama_model option')).toHaveCount(2);
                                await page.locator('#conf_ollama_model').selectOption('model-b:local');
                                await expect.poll(() => writes.at(-1)?.ollama_model).toBe('model-b:local');
                                await page.locator('#ollamaSettings summary[data-i18n="config_ai_advanced"]').click();
                                await page.locator('#conf_ollama_temp').fill('0.7');
                                await expect(page.locator('#conf_ollama_temp_slider')).toHaveValue('0.7');
                                await page.locator('#conf_ollama_temp').press('Tab');
                                await expect.poll(() => writes.at(-1)?.ollama_temperature).toBe('0.7');
                                await page.locator('#ollamaSettings button').filter({hasText:/^64K$/}).click();
                                await expect.poll(() => writes.at(-1)?.ollama_context).toBe('65536');
                                await page.locator('#configTabsBar [data-tab="profiles"]').click();
                                await page.locator('#autoLockMinutesSelect').selectOption('15');
                                await page.evaluate(() => window.app.loadView('dashboard'));
                                await page.evaluate(() => window.app.loadView('config'));
                                await expect(page.locator('#autoLockMinutesSelect')).toHaveValue('15');
                                await expect(page.locator('#conf_ollama_temp')).toHaveValue('0.7');
                                await expect(page.locator('#conf_ollama_ctx')).toHaveValue('65536');
                                await expect(page.locator('#conf_ollama_model')).toHaveValue('model-b:local');
                                await verifyFeatureSettings(page, featureStates);
                                await page.reload();
                                await dismissOverlays(page);
                                await page.evaluate(() => window.app.loadView('config'));
                                await expect(page.locator('#autoLockMinutesSelect')).toHaveValue('15');
                                await expect(page.locator('#conf_ollama_temp')).toHaveValue('0.7');
                                await expect(page.locator('#conf_ollama_ctx')).toHaveValue('65536');
                                await expect(page.locator('#conf_ollama_model')).toHaveValue('model-b:local');
                                await verifyFeatureSettings(page, featureStates);
                                await page.locator('#configTabsBar [data-tab="ai"]').click();
                            }));
                            await capturePair(pages,pairs,id+'-react-settings-tabs','#configTabsBar');
                            const profileCreateUrl = url => url.pathname === '/api/profiles/';
                            await Promise.all(pages.map(async page => {
                                await page.locator('#configTabsBar [data-tab="profiles"]').click();
                                await compareProfileCreationDialog(page);
                            }));
                            await capturePair(pages,pairs,id+'-profile-create','#masterProfileModal:visible > div, #createProfileModal:visible > form');
                            await Promise.all(pages.map(async page => {
                                await page.route(profileCreateUrl, route => route.request().method() === 'POST'
                                    ? route.fulfill({json:{id:'default'}}) : route.fallback());
                                const written = page.waitForRequest(request => request.method() === 'POST' && profileCreateUrl(new URL(request.url())));
                                const form = page.locator('#masterProfileModal:visible, #createProfileModal:visible');
                                const navigated = page.waitForEvent('framenavigated', {predicate:frame => frame === page.mainFrame()});
                                await form.locator('#masterProfileSubmitBtn, #createProfileSubmitBtn').click();
                                const payload = (await written).postDataJSON();
                                assert.deepEqual(payload, {name:'Profil synthétique', color:'#6366f1', icon:'👤',
                                    currency:'CHF', pay_cycle_day:28, date_format:'DD/MM/YYYY', auto_activate:true});
                                await navigated;
                                await page.waitForFunction(() => !!window.app?.loadView);
                                await dismissOverlays(page);
                                await page.evaluate(() => window.app.loadView('config'));
                                await page.unroute(profileCreateUrl);
                            }));

                            await Promise.all(pages.map(async page => {
                                await page.route(profileCreateUrl, route => route.fulfill({json:{active_profile_id:'default',profiles:[
                                    {id:'default',name:'Famille',color:'#6366f1',icon:'👤',has_pin:true,has_recovery_code:false},
                                    {id:'team',name:'Association',color:'#10b981',icon:'🏢',has_pin:false},
                                ]}}));
                                await page.locator('#configTabsBar [data-tab="profiles"]').click();
                                await page.evaluate(() => { window.API._invalidateInflight(); return window.ConfigView._refreshProfilesPanel(); });
                                await expect(page.locator('.config-profile-card')).toHaveCount(2);
                                const recoveryWarning = lang === 'en' ? (page === pages[1] ? 'No recovery code' : /Aucun code de récupération|No recovery code/) : 'Aucun code de récupération';
                                await expect(page.locator('.config-profile-card').first()).toContainText(recoveryWarning);
                                await expect(page.locator('.config-profile-card').last().getByRole('button')).toHaveCount(1);
                            }));
                            await capturePair(pages, pairs, id + '-profile-cards', '#profilesListContainer');
                            await Promise.all(pages.map(async page => {
                                await page.evaluate(() => {
                                    window.app._renderProfileSelector();
                                });
                                await page.locator('#profileBtn').click();
                                await expect(page.locator('#profileDropdown')).toBeVisible();
                            }));
                            await capturePair(pages,pairs,id+'-header-profile-menu','#profileDropdown');
                            await Promise.all(pages.map(async page => {
                                await page.locator('.profile-hdr-edit-btn').click();
                                await expect(page.locator('#profileDropdown')).toBeHidden();
                                await expect(page.locator('#masterProfileInlinePinBtnGroup button')).toHaveCount(2);
                            }));
                            await Promise.all(pages.map(async page => {
                                await page.locator('[data-icon="🏠"]').click();
                                await expect(page.locator('#masterProfileIconInput')).toHaveValue('🏠');
                                await page.locator('#masterProfileEmojiPickerToggleBtn').click();
                            }));
                            await capturePair(pages,pairs,id+'-appearance-palette','#masterProfileModal > :first-child');
                            await Promise.all(pages.map(async (page, index) => {
                                const rocket = page.locator('#masterProfileEmojiPopover button').filter({hasText:'🚀'});
                                // The release clips the left columns of the mobile palette.
                                if (width === 390 && index === 0) await rocket.press('Enter');
                                else await rocket.click();
                                await expect(page.locator('#masterProfileCustomIconInput')).toHaveValue('🚀');
                                await expect(page.locator('#masterProfileEmojiPopover')).toBeHidden();
                                await page.locator('#masterProfileCustomIconInput').fill('🌙');
                                await expect(page.locator('#masterProfileIconInput')).toHaveValue('🌙');
                                await page.locator('[data-color="#10b981"]').click();
                                await expect(page.locator('#masterProfileColorInput')).toHaveValue('#10b981');
                                await page.locator('#masterProfileCustomColorPicker').fill('#305189');
                                await expect(page.locator('#masterProfileColorInput')).toHaveValue('#305189');
                                await expect(page.locator('#masterProfileColorSwatches .active')).toHaveCount(0);
                                await page.locator('#masterProfileEmojiPickerToggleBtn').click();
                                await page.locator('#masterProfileModalTitle').click();
                                await expect(page.locator('#masterProfileEmojiPopover')).toBeHidden();
                            }));
                            await capturePair(pages,pairs,id+'-appearance-icons','#masterProfileIconSwatches');
                            await capturePair(pages,pairs,id+'-appearance-colors','#masterProfileColorSwatches');
                            await capturePair(pages,pairs,id+'-protected-pin-actions','#masterProfileInlinePinBtnGroup');
                            await Promise.all(pages.map(async page => {
                                await page.locator('#masterProfileInlinePinBtnGroup .btn-danger').click();
                                await expect(page.locator('#masterProfileModal')).toBeHidden();
                                await expect(page.locator('#masterProfileCurrentPinInput')).toBeVisible();
                                await expect(page.locator('#masterProfileRemovePinBtn')).toBeVisible();
                                await page.evaluate(() => window.ConfigView.closePinConfigModal());
                            }));
                            await Promise.all(pages.map(async (page, index) => {
                                const members = [
                                    {id:4,name:"D'Artagnan & Co",is_active:true},{id:5,name:'Camille',is_active:false},
                                ];
                                const fixture = settingsFixtures[index];
                                fixture.memberUpdateUrl = url => /^\/api\/org_users\/\d+$/.test(url.pathname);
                                await page.route(fixture.memberUrl, route => {
                                    if (route.request().method() !== 'POST') return route.fulfill({json:members});
                                    const payload = route.request().postDataJSON();
                                    assert.deepEqual(payload, {name:'Membre test'});
                                    const member = {id:6, ...payload, is_active:true};
                                    members.push(member);
                                    return route.fulfill({json:member});
                                });
                                await page.route(fixture.memberUpdateUrl, route => {
                                    const member = members.find(item => item.id === Number(new URL(route.request().url()).pathname.split('/').at(-1)));
                                    Object.assign(member, route.request().postDataJSON());
                                    return route.fulfill({json:member});
                                });
                                await compareOrganisationMode(page);
                            }));
                            await capturePair(pages,pairs,id + '-member-actions','#orgUsersList');
                            await Promise.all(pages.map(async (page, index) => {
                                await page.locator('#configTabsBar [data-tab="ai"]').click();
                                await compareScheduledSettings(page,'report',settingsFixtures[index].writes);
                            }));
                            await capturePair(pages,pairs,id+'-report-schedule','#configAiReportsCard');
                            await Promise.all(pages.map(page => page.locator('#configTabsBar [data-tab="profiles"]').click()));
                            await Promise.all(pages.map(async page => {
                                await compareMemberEdits(page);
                            }));
                            await Promise.all(pages.map(page => page.evaluate(() => {
                                window.app.profiles = [
                                    {id:'default',name:'Famille',color:'#6366f1',has_pin:true},
                                    {id:'team',name:'Association',color:'#10b981',has_pin:false}
                                ];
                                window.app.showProfilePicker();
                            })));
                            await capturePair(pages,pairs,id+'-lock-profiles','#lockScreenProfilesList');
                            await Promise.all(pages.map(async page => {
                                await page.locator('.lock-profile-card[data-profile-id="default"]').click();
                                await expect(page.locator('#lockScreenPinForm')).toBeVisible();
                                await page.evaluate(() => {
                                    window.app.cancelLockPinInput();
                                    document.getElementById('appLockScreen').style.display = 'none';
                                });
                            }));
                            await Promise.all(pages.map(page => page.unroute(profileCreateUrl)));
                            const labels = await Promise.all(pages.map(async page => {
                                await page.route('**/api/smart-labels/simulate', route => route.fulfill({json:{
                                    raw_label:'MARKET TRAM',description:'Pass tram',source:'history',confidence:0.879,category:'Transports'
                                }}));
                                await page.locator('#configTabsBar [data-tab="categorization"]').click();
                                await page.locator('#sandboxRawInput').fill('MARKET TRAM');
                                await page.locator('#btnRunSandboxTest').click();
                                await expect(page.locator('#sandboxResSource')).toContainText('88%');
                                return page.locator('#sandboxResultCard').evaluate(card => {
                                    const source = getComputedStyle(card.querySelector('#sandboxResSource span'));
                                    const text = card.innerText.replace(/Résultat du Diagnostic\s*:|Diagnostic result/, 'Diagnostic');
                                    return [text,source.color,source.backgroundColor];
                                });
                            }));
                            assert.deepEqual(labels[1], labels[0]);
                            await Promise.all(pages.map(async page => {
                                await page.locator('#smartLabelSearchInput').fill('Marchand 15');
                                await expect(page.locator('#smartLabelsTableBody tr')).toHaveCount(1);
                                await expect(page.locator('#smartLabelsTableBody')).toContainText('CB 15');
                            }));
                            await capturePair(pages,pairs,id + '-rule-actions','#smartLabelsTableBody');
                            await Promise.all(pages.map(async page => {
                                await page.locator('#btnSmartLabelsAutomations').click();
                                await expect(page.locator('#smartLabelsAutomationsForm')).toBeVisible();
                                await expect(page.locator('#smartLabelRecentAutomationsList')).not.toContainText('Chargement');
                            }));
                            await capturePair(pages,pairs,id + '-rule-automations','.smart-labels-automations-modal');
                            await Promise.all(pages.map(page => page.keyboard.press('Escape')));
                            await capturePair(pages,pairs,id + '-smart-label-simulation','#sandboxResultCard');
                            await Promise.all(pages.map(page => page.locator('#configTabsBar [data-tab="advanced"]').click()));
                            await Promise.all(pages.map(async page => {
                                await page.route(url => url.pathname === '/api/config/exchange-rates', route => route.fulfill({json:[
                                    {id:4,from_currency:'EUR',to_currency:'CHF',rate:0.95273},
                                    {id:5,from_currency:'EUR',to_currency:'USD',rate:1.0625},
                                ]}));
                                await page.evaluate(async () => {
                                    window.API._invalidateInflight();
                                    await window.ConfigView.loadExchangeRates();
                                    document.getElementById('rateSearchInput').closest('details').open = true;
                                });
                                await page.locator('#rateSearchInput').fill('CHF');
                                await expect(page.locator('#exchangeRatesBody tr')).toHaveCount(1);
                                await expect(page.locator('#exchangeRatesBody')).toContainText('0.95273');
                            }));
                            await capturePair(pages,pairs,id + '-exchange-rates','#exchangeRatesBody');
                            await Promise.all(pages.map(async page => {
                                await page.route('**/api/backup/auto/status*',route => route.fulfill({json:{
                                    backups_dir:'/local/backup',status:{last_date:'2026-01-02T12:00:00Z',last_size_bytes:1048576,success:true},
                                    files:[{filename:"archive '2026'.zip",created:'2026-01-02T12:00:00Z',size_bytes:1048576}],
                                }}));
                                await page.locator('#configTabsBar [data-tab="data"]').click();
                                const enabled = page.locator('#conf_auto_backup_enabled');
                                if (!(await enabled.isChecked())) await enabled.locator('xpath=ancestor::label').click();
                                await expect(page.locator('#autoBackupSettings')).toBeVisible();
                                await page.evaluate(async () => {
                                    window.API._invalidateInflight();
                                    await window.ConfigView._refreshAutoBackupStatus();
                                });
                                await expect(page.locator('#autoBackupPathInput')).toHaveValue('/local/backup');
                                await expect(page.locator('#autoBackupStatusPanel')).toContainText("archive '2026'.zip");
                            }));
                            await Promise.all(pages.map((page,index) => compareScheduledSettings(page,'backup',settingsFixtures[index].writes)));
                            await capturePair(pages,pairs,id+'-backup-schedule','#configAutoBackupCard');
                            await capturePair(pages,pairs,id+'-backup-list','#autoBackupStatusPanel');
                            await Promise.all(pages.map(page => page.locator('#configTabsBar [data-tab="advanced"]').click()));
                            const states = await Promise.all(pages.map(async (page, index) => {
                                await page.evaluate(() => window.ServerConfig.openModal());
                                const host = page.locator('#serverHostInput');
                                const port = page.locator('#serverPortInput');
                                await expect(port).toHaveValue(new URL(page.url()).port);
                                const initial = await host.inputValue();
                                await host.fill('');
                                await page.locator('#serverConfigModal').getByRole('button', {name: /^(Tester|Test)$/}).click();
                                const status = page.locator('#serverConfigStatus');
                                if (index === 1 && lang === 'en') await expect(status).toHaveText('Enter an IP address or domain name.');
                                else await expect(status).toHaveText(/^(Veuillez saisir une adresse IP ou un nom de domaine\.|Enter an IP address or domain name\.)$/);
                                await page.evaluate(() => {
                                    window._originalFetch = async () => new Response(JSON.stringify({name:'OmniBank Test', version:'1.0.0'}), {status:200});
                                });
                                await host.fill('127.0.0.1');
                                await page.locator('#serverConfigModal').getByRole('button', {name: /^(Tester|Test)$/}).click();
                                await expect(status).toContainText('OmniBank Test (v1.0.0)');
                                return initial;
                            }));
                            assert.deepEqual(states[1], states[0], id + ' server configuration');
                            await capturePair(pages,pairs,id+'-server-tested','#serverConfigModal > div');
                            await Promise.all(pages.map(page => page.evaluate(() => window.ServerConfig.closeModal())));
                        }
                        if (view === 'accounts') {
                            await Promise.all(pages.map(async page => {
                                const trigger = page.locator('.acc-more-btn').first();
                                await trigger.click();
                                await expect(page.locator('.acc-menu')).toBeVisible();
                                await page.keyboard.press('Escape');
                                await expect(trigger).toBeFocused();
                                await expect(page.locator('.acc-menu')).toBeHidden();
                                await trigger.click();
                            }));
                            await capturePair(pages,pairs,id+'-account-actions','.acc-menu');
                            await Promise.all(pages.map(async page => {
                                await page.locator('.acc-menu').dispatchEvent('scroll');
                                await expect(page.locator('.acc-menu')).toBeVisible();
                                await page.evaluate(() => document.dispatchEvent(new Event('scroll')));
                                await expect(page.locator('.acc-menu')).toBeHidden();
                            }));
                            const forms = await Promise.all(pages.map(async page => {
                                const add = page.locator(width < 768 ? '.acc-new-icon-btn' : '.acc-new-btn');
                                await add.click();
                                await page.locator('#accEditType').selectOption('Prêt / Emprunt');
                                const visible = await page.locator('#accEditFinancialBox input:visible').evaluateAll(fields => fields.map(field => field.id));
                                await page.locator('#accEditType').selectOption('Livret');
                                const savings = await page.locator('#accEditFinancialBox input:visible').evaluateAll(fields => fields.map(field => field.id));
                                await page.locator('#accEditModal .modal-close-btn').click();
                                return { visible, savings };
                            }));
                            assert.deepEqual(forms[1], forms[0], id + ' account form');
                            const edits = await Promise.all(pages.map(async page => {
                                const account = await page.evaluate(async () => (await API.get('/api/accounts/'))[0]);
                                await page.evaluate(id => window.AccountsView.edit(id),account.id);
                                await page.locator('#accEditTargetBal').fill('123.45');
                                await page.locator('#accEditTargetBal >> ..').getByRole('button').click();
                                const balance = Number((123.45 - ((account.current_balance ?? account.initial_balance) - account.initial_balance)).toFixed(2));
                                await expect(page.locator('#accEditBalance')).toHaveValue(String(balance));
                                await page.locator('#accEditType').selectOption('__other__');
                                await page.locator('#accEditTypeCustom').fill('Club');
                                await page.locator('#accEditColorPicker [title="#36b37e"]').click();
                                return {id:account.id,balance};
                            }));
                            assert.deepEqual(edits[1],edits[0]);
                            await capturePair(pages,pairs,id+'-edit-balance','#accEditModal .modal');
                            const writes = await Promise.all(pages.map(async (page,index) => {
                                const url = '**/api/accounts/'+edits[index].id;
                                await page.route(url,route => route.fulfill({json:{action_id:92}}));
                                try {
                                    const saved = page.waitForRequest(request => request.method() === 'PUT' && request.url().endsWith('/api/accounts/'+edits[index].id));
                                    await page.locator('#accEditModal .btn-primary').click();
                                    const payload = (await saved).postDataJSON();
                                    await expect(page.locator('#accEditModal')).toBeHidden();
                                    assert.equal(payload.initial_balance,edits[index].balance);
                                    assert.equal(payload.type,'Club');
                                    assert.equal(payload.color,'#36b37e');
                                    return payload;
                                } finally { await page.unroute(url); }
                            }));
                            assert.deepEqual(writes[1],writes[0]);
                            await Promise.all(pages.map(async (page,index) => {
                                const id = edits[index].id;
                                const url = '**/api/accounts/'+id+'/apply-interest';
                                await page.route(url,route => route.fulfill({json:{ok:true}}));
                                try {
                                    await page.evaluate(id => window.AccountsView.openInterestModal(id,21.34),id);
                                    await page.locator('#accInterestDate').fill('2026-12-31');
                                    await page.locator('#accInterestDesc').fill(' Intérêts test ');
                                    const saved = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/apply-interest'));
                                    await page.locator('#accInterestModal .btn-primary').click();
                                    assert.deepEqual((await saved).postDataJSON(),{amount:21.34,date_operation:'2026-12-31',description:'Intérêts test',category:'Intérêts'});
                                    await expect(page.locator('#accInterestModal')).toBeHidden();
                                } finally { await page.unroute(url); }
                            }));
                        }
                        await Promise.all(pages.map(async page => { await page.reload(); await dismissOverlays(page); }));
                        const cold = await Promise.all(pages.map(page => inspect(page, view, true)));
                        if (view === 'dashboard' || view === 'all_operations') await Promise.all(pages.map(async page => {
                            const close = page.locator('.modal-overlay:visible .modal-close-btn');
                            if (await close.isVisible()) await close.click();
                        }));
                        assert.deepEqual(cold[0], data[0], id + ' baseline reload');
                        assert.deepEqual(cold[1], data[1], id + ' candidate reload');
                        if (settingsFixtures) {
                            await Promise.all(pages.map(async (page, index) => {
                                const {configUrl, licenseUrl, modelUrl, defaultUserUrl, memberUrl, memberUpdateUrl} = settingsFixtures[index];
                                await page.evaluate(() => window.ProfileSessionStorage.removeItem('omni_current_user'));
                                for (const route of [configUrl, licenseUrl, modelUrl, defaultUserUrl, memberUrl, memberUpdateUrl]) {
                                    await page.unroute(route);
                                }
                            }));
                        }
                        if (view === 'autopilot') {
                            await Promise.all(pages.map(checkReviewWrites));
                            await Promise.all(pages.map(checkRestoreWrite));
                            await Promise.all(pages.map(checkPilotReturnAndReload));
                        }
                        if (view === 'chat') await Promise.all(pages.map(leaveChatDuringGeneration));
                        console.log('PASS', id);
                    }
                }
            } finally {
                await Promise.all(contexts.flatMap(context => context.pages()).map(page => page.unrouteAll({ behavior: 'wait' })));
                await Promise.all(contexts.map(context => context.close()));
            }
        }
    } finally {
        const sections = pairs.map(({ id, files }) => '<section><h2>' + id + '</h2><div>' +
            files.map((file, i) => '<figure><figcaption>' + (i ? 'Après' : 'Avant') + '</figcaption><img src="' + file + '"></figure>').join('') + '</div></section>');
        await fs.writeFile(path.join(output, 'index.html'), '<!doctype html><meta charset="utf-8"><title>Comparaison OmniBank</title><style>body{font:16px system-ui}section div{display:flex;gap:12px}figure{flex:1;margin:0}img{width:100%;height:auto}</style>' + sections.join(''));
        await browser.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
