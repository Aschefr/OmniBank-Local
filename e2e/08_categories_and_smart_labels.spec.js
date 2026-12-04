// e2e/08_categories_and_smart_labels.spec.js
const { test, expect } = require('@playwright/test');
const { openApp, dismissOverlays, goToView } = require('./helpers/page_objects');

test.describe('Module C : Gestionnaire des Catégories & Personnalisation', () => {
  test('Lien direct, historique et rechargement des catégories', async ({ page }) => {
    await openApp(page, { path: '/#/categories' });
    const groups = page.locator('#categoriesContainer .category-group-card');
    await expect(groups).toHaveCount(5);
    await expect(page.locator('#categoriesContainer')).toHaveAttribute('aria-busy', 'false');
    const content = await groups.allTextContents();

    await goToView(page, 'accounts');
    await expect(page).toHaveURL(/#\/accounts$/);
    await page.goBack();
    await expect(page).toHaveURL(/#\/categories$/);
    await expect(page.locator('#categoriesContainer')).toHaveAttribute('aria-busy', 'false');
    await expect.poll(() => groups.allTextContents()).toEqual(content);
    await page.goForward();
    await expect(page).toHaveURL(/#\/accounts$/);
    await page.goBack();
    await page.reload();
    await dismissOverlays(page);
    await expect(page.locator('#categoriesContainer')).toHaveAttribute('aria-busy', 'false');
    await expect.poll(() => groups.allTextContents()).toEqual(content);
  });

  test('08.01 - Création d\'une nouvelle catégorie personnalisée', async ({ page }) => {
    await openApp(page);
    await dismissOverlays(page);

    // Naviguer vers la vue Catégories
    await goToView(page, 'categories');

    // Remplir le formulaire d'ajout de catégorie
    await page.fill('#cat_name', 'Cadeaux & Fêtes E2E');
    await page.selectOption('#cat_type', 'expense_var');
    await page.click('button[data-i18n="btn_add"]');

    // Vérifier l'apparition de la catégorie dans le conteneur
    const catContainer = page.locator('#categoriesContainer');
    await expect(catContainer).toContainText('Cadeaux & Fêtes E2E');
  });
});

for (const {language, resolution} of [{language:'en', resolution:'suffix'}, {language:'fr', resolution:'move'}]) {
  test(`AI category suggestions resolve a cross-type name through ${resolution} (${language})`, async ({page}) => {
    const categories = [
      {id:1, name:'Transit', type:'expense_var', is_closed:false},
      {id:2, name:'Membership', type:'expense_fixed', is_closed:false},
    ];
    const writes = [];
    let suggestion = 'transit';
    await page.route(url => url.pathname === '/api/accounts/', route => route.fulfill({json:[
      {id:4, name:'Checking', type:'Courant', currency:'EUR', initial_balance:100, current_balance:100, is_closed:false},
    ]}));
    await page.route(url => url.pathname === '/api/categories/', async route => {
      if (route.request().method() === 'GET') return route.fulfill({json:categories});
      const payload = route.request().postDataJSON();
      const move = new URL(route.request().url()).searchParams.get('force_move') === 'true';
      writes.push({payload, move});
      if (payload.name === 'Membership' && !move) return route.fulfill({status:409, json:{detail:'Category already exists'}});
      const category = {id:3, is_closed:false, ...payload};
      if (move) categories.splice(1, 1);
      categories.push(category);
      return route.fulfill({json:category});
    });
    await page.route(url => url.pathname === '/api/chat/autocategorize', async route => {
      expect(route.request().postDataJSON()).toEqual({description:'Train fare', amount:12.45, tx_type:'expense_var'});
      return route.fulfill({json:{category:suggestion}});
    });
    await openApp(page);
    await page.evaluate(language => window.app.setLanguage(language), language);
    await page.evaluate(async () => {
      window.app.config.enable_ai = true;
      await window.FormView.init();
      await window.FormView.open();
    });
    await page.locator('#op_from_account').selectOption('4');
    await page.locator('#op_desc').fill('Train fare');
    await page.locator('#op_amount').fill('12.45');
    await page.locator('#op_autocat_btn').click();
    await expect(page.locator('#op_category')).toHaveValue('Transit');
    suggestion = 'Membership';
    await page.locator('#op_autocat_btn').click();
    await expect(page.locator('#op_category_search')).toHaveValue('Membership');
    await expect(page.locator('#new_cat_name')).toHaveValue('Membership');
    await page.locator('#newCatForm [data-i18n="btn_create"]').click();
    const suffix = await page.evaluate(() => window.i18n.t('cat_suffix_variable'));
    await expect(page.locator('#inlineConfirm')).toContainText('Membership' + suffix);
    if (resolution === 'move') await page.locator('#confirmCancel').click();
    await page.locator('#confirmOk').click();
    const name = resolution === 'suffix' ? 'Membership' + suffix : 'Membership';
    await expect(page.locator('#op_category')).toHaveValue(name);
    expect(writes).toEqual([
      {payload:{name:'Membership', type:'expense_var'}, move:false},
      {payload:{name, type:'expense_var'}, move:resolution === 'move'},
    ]);
  });
}
