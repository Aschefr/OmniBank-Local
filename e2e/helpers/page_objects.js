// e2e/helpers/page_objects.js
const { expect } = require('@playwright/test');
const { execSync } = require('child_process');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');

/**
 * Exécute le script python pour réinitialiser la base de données isolée E2E
 */
function resetE2EDatabase(mode = 'fresh') {
  const pythonExe = path.join(ROOT_DIR, 'venv', 'Scripts', 'python.exe');
  const scriptPath = path.join(ROOT_DIR, 'e2e', 'helpers', 'setup_e2e_db.py');
  execSync(`"${pythonExe}" "${scriptPath}" ${mode}`, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
  });
}

/**
 * Ferme les overlays automatiques (Wizard d'accueil, Changelog et Boîtes de confirmation/alerte)
 */
async function dismissOverlays(page) {
  try {
    await page.waitForSelector('#appInitLoader', { state: 'hidden', timeout: 5000 }).catch(() => {});
  } catch (e) {}

  try {
    const skipBtn = page.locator('#wizardSkipBtn');
    if (await skipBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
      await skipBtn.click();
      await page.waitForSelector('#setupWizardOverlay', { state: 'hidden', timeout: 3000 }).catch(() => {});
    }
  } catch (e) {}

  try {
    const confirmBtn = page.locator('#confirmCancel, #inlineConfirm button');
    if (await confirmBtn.isVisible({ timeout: 500 }).catch(() => false)) {
      await confirmBtn.click();
    }
  } catch (e) {}

  try {
    await page.evaluate(() => {
      if (window.app) {
        window.app.showChangelog = () => {};
      }
      const cl = document.getElementById('changelogModal');
      if (cl) cl.style.display = 'none';
      const inline = document.getElementById('inlineConfirm');
      if (inline) inline.style.display = 'none';
      if (window.SetupWizard && typeof window.SetupWizard.close === 'function') {
        window.SetupWizard.close();
      }
      const wiz = document.getElementById('setupWizardOverlay');
      if (wiz) {
        wiz.style.display = 'none';
        wiz.classList.remove('wizard-visible');
      }
    });
  } catch (e) {}
}

/**
 * Ouvre l'application et attend que le conteneur principal soit prêt
 */
async function openApp(page, { autoDismiss = true, path = '/' } = {}) {
  // Pré-enregistrer la version vue pour éviter le popup du changelog
  let appVersion = '1.0.90';
  try {
    const pkg = require('../../package.json');
    if (pkg && pkg.version) appVersion = pkg.version;
  } catch (e) {}

  await page.addInitScript((v) => {
    try {
      localStorage.setItem('omni_last_seen_version', v);
      localStorage.setItem('default_omni_last_seen_version', v);
      localStorage.setItem('demo_omni_last_seen_version', v);
      localStorage.setItem('admin_omni_last_seen_version', v);
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.endsWith('omni_last_seen_version')) {
          localStorage.setItem(key, v);
        }
      }
    } catch (e) {}
  }, appVersion);

  await page.goto(path);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector('.app-container', { state: 'attached', timeout: 15000 });
  if (autoDismiss) {
    await dismissOverlays(page);
  }
}

/**
 * Navigue vers une vue comme un utilisateur : par son onglet, ou par le menu « Plus »
 * quand l'onglet ne tient pas dans la largeur (static/js/app/nav_overflow.js).
 * Le rangement des onglets se recalcule à l'image suivante, d'où la nouvelle tentative.
 */
async function goToView(page, viewName) {
  await dismissOverlays(page);
  const tab = `.nav-btn[data-view="${viewName}"]`;
  const visibleTab = page.locator(`${tab}:visible`).first();
  await expect(async () => {
    if (await visibleTab.isVisible()) {
      await visibleTab.click({ timeout: 2000 });
      return;
    }
    const label = await page.locator(`.main-nav ${tab} [data-i18n]`).first().getAttribute('data-i18n', { timeout: 2000 });
    await page.locator('.nav-more-btn').click({ timeout: 2000 });
    await page.locator(`.nav-more-item:has([data-i18n="${label}"])`).click({ timeout: 2000 });
  }).toPass({ timeout: 10000 });
  await page.waitForTimeout(300);
}

/**
 * Attend l'apparition d'un toast notification
 */
async function expectToast(page, messageSubstring) {
  const toast = page.locator('.toast, #toastNotification, .toast-success, .toast-info').filter({ hasText: messageSubstring });
  await expect(toast.first()).toBeVisible({ timeout: 6000 });
}

module.exports = {
  ROOT_DIR,
  resetE2EDatabase,
  openApp,
  dismissOverlays,
  dismissWizardIfVisible: dismissOverlays,
  goToView,
  expectToast,
};
