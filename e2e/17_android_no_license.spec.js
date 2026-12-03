// @ts-check
// Application Android (Google Play) : ni saisie de clé de licence, ni contrat, ni mention de vente.
// Capacitor est simulé : le même code tourne dans la WebView Android. Windows (Tauri), Docker et iOS ne changent pas.
const { test, expect } = require('@playwright/test');
const { openApp, dismissOverlays, goToView } = require('./helpers/page_objects');

async function simulateCapacitor(page, platform) {
  await page.addInitScript((p) => {
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => p };
  }, platform);
}

async function openConfigGeneral(page) {
  await goToView(page, 'config');
  await page.waitForSelector('#configOrgLicenseCard', { state: 'attached' });
  await page.evaluate(() => window.ConfigView.switchTab('general'));
  // Le statut de licence se remplit après le chargement de la configuration
  await page.waitForTimeout(500);
}

async function wizardOrgToggleVisible(page) {
  await page.evaluate(() => window.SetupWizard.show());
  const toggle = page.locator('.wizard-org-toggle');
  await toggle.waitFor({ state: 'attached' });
  const visible = await toggle.isVisible();
  await page.evaluate(() => window.SetupWizard.dismiss());
  await dismissOverlays(page);
  return visible;
}

test.describe('Application Android sans licence', () => {
  test('17.01 - Android : aucune activation de licence ni mention de vente', async ({ page }) => {
    await simulateCapacitor(page, 'android');
    const platformHeaders = [];
    page.on('request', req => {
      if (req.url().includes('/api/')) platformHeaders.push(req.headers()['x-omnibank-platform'] || '');
    });
    await openApp(page);

    expect(await page.evaluate(() => API.isAndroidApp())).toBe(true);

    // Configuration : la carte « Mode Organisation et licence » n'apparaît pas, même en cherchant « licence »
    await openConfigGeneral(page);
    await expect(page.locator('#configOrgLicenseCard')).toBeHidden();
    await expect(page.locator('#configLicenseStatus')).toBeEmpty();
    await page.evaluate(() => window.ConfigView.filterSettings('licence'));
    await expect(page.locator('#configOrgLicenseCard')).toBeHidden();
    await expect(page.locator('#configPane_general')).toBeHidden();
    await page.evaluate(() => window.ConfigView.filterSettings(''));

    // La fenêtre de saisie de clé et le contrat ne s'ouvrent pas, quel que soit le chemin
    expect(await page.evaluate(() => window.LicenseManager.open())).toBe(false);
    await expect(page.locator('#licenseModal')).toBeHidden();
    await page.evaluate(() => window.LicenseManager.showContract());
    await expect(page.locator('#licenseContractModal')).toBeHidden();

    // Pas d'invitation à saisir une clé au démarrage
    await page.evaluate(() => {
      window.LicenseManager.getStatus = async () => ({ active: false, org_mode_blocked: true });
      return window.LicenseManager.notifyIfBlocked();
    });
    await expect(page.locator('.toast').filter({ hasText: /licen/i })).toHaveCount(0);

    // Assistant de démarrage : pas d'option Mode Organisation (elle ouvrirait la saisie de clé)
    expect(await wizardOrgToggleVisible(page)).toBe(false);

    // Le serveur sait que le client est l'application Android (fiches de l'assistant IA)
    expect(platformHeaders.length).toBeGreaterThan(0);
    expect(platformHeaders.every(h => h === 'android')).toBe(true);
  });

  test('17.02 - Navigateur (Docker) : carte de licence inchangée', async ({ page }) => {
    const platformHeaders = [];
    page.on('request', req => {
      if (req.url().includes('/api/')) platformHeaders.push(req.headers()['x-omnibank-platform'] || '');
    });
    await openApp(page);

    expect(await page.evaluate(() => API.isAndroidApp())).toBe(false);
    await openConfigGeneral(page);
    await expect(page.locator('#configOrgLicenseCard')).toBeVisible();
    await expect(page.locator('#configLicenseStatus .license-actions button')).toBeVisible();
    expect(await wizardOrgToggleVisible(page)).toBe(true);
    expect(platformHeaders.some(h => h)).toBe(false);
  });

  test('17.03 - iOS : carte de licence inchangée', async ({ page }) => {
    await simulateCapacitor(page, 'ios');
    await openApp(page);

    expect(await page.evaluate(() => API.isAndroidApp())).toBe(false);
    await openConfigGeneral(page);
    await expect(page.locator('#configOrgLicenseCard')).toBeVisible();
  });
});
