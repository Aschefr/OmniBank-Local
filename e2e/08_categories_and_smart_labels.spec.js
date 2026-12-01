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
