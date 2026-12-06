#!/usr/bin/env node
/**
 * record_mobile_demo.cjs — Enregistre le mode démo hors ligne des applis mobiles.
 *
 * Lance un serveur jetable (dossier de données temporaire), y charge le jeu de démo inventé
 * (POST /api/setup/seed-demo), parcourt chaque vue au format téléphone et enregistre les réponses
 * JSON de l'API dans resources/mobile-demo/snapshot.json. L'appli mobile les rejoue sans serveur
 * (frontend/settings/offlineDemo.ts), ce qui permet aux testeurs des stores de l'essayer.
 *
 * À relancer avant une sortie mobile : node scripts/record_mobile_demo.cjs
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'resources', 'mobile-demo', 'snapshot.json');
const PORT = 8471;
const BASE = `http://127.0.0.1:${PORT}`;
const VIEWS = ['overview', 'all_operations', 'history', 'analytics', 'budgets', 'simulator', 'chat',
    'recurrences', 'categories', 'accounts', 'autopilot', 'bank_sync', 'dashboard', 'config'];
// Paramètres anti-cache ignorés dans les clés
const NOISE_PARAMS = new Set(['_t', '_', 't', 'ts', 'v', 'nocache']);
// Routes jamais rejouées : flux en direct, banque, licence, sauvegardes, diagnostics
const SKIP = [/^\/api\/license/, /stream/, /^\/api\/bank-sync\/(trigger|sync|test)/, /^\/api\/backup\/(?!auto\/status)/, /^\/api\/diagnostic/];

function requestKey(method, url) {
    const u = new URL(url);
    const params = [...u.searchParams.entries()].filter(([k]) => !NOISE_PARAMS.has(k)).sort(([a], [b]) => a.localeCompare(b));
    const query = params.length ? '?' + new URLSearchParams(params).toString() : '';
    return `${method} ${u.pathname}${query}`;
}

async function waitForServer() {
    for (let i = 0; i < 120; i++) {
        try { if ((await fetch(`${BASE}/api/version`)).ok) return; } catch {}
        await new Promise(r => setTimeout(r, 500));
    }
    throw new Error('Le serveur jetable ne répond pas');
}

/** Retire ce qui pourrait identifier la machine qui a enregistré (nom d'hôte, chemins, compte). */
function scrub(text) {
    const secrets = [os.hostname(), os.userInfo().username, os.homedir(), ROOT, os.tmpdir()]
        .filter(s => s && s.length >= 4);
    for (const s of secrets) {
        for (const form of new Set([s, s.replace(/\\/g, '/'), s.replace(/\\/g, '\\\\'), JSON.stringify(s).slice(1, -1)])) {
            text = text.split(form).join(form === os.hostname() ? 'demo' : '');
        }
    }
    return text;
}

async function main() {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omnibank-demo-'));
    const server = spawn('python', ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(PORT)], {
        cwd: ROOT, env: { ...process.env, OMNIBANK_DATA_DIR: dataDir, PYTHONIOENCODING: 'utf-8' }, stdio: 'ignore',
    });
    const responses = {};
    try {
        await waitForServer();
        const seed = await (await fetch(`${BASE}/api/setup/seed-demo`, { method: 'POST' })).json();
        if (!seed.ok) throw new Error('Jeu de démo non chargé : ' + JSON.stringify(seed));
        // Une conversation vide, pour que le chat de la démo puisse recevoir un message
        await fetch(`${BASE}/api/chat/sessions`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'advisor' }),
        });

        const browser = await chromium.launch();
        const context = await browser.newContext({
            viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, locale: 'fr-FR',
            // Comme l'appli Android : le serveur laisse de côté les textes de licence
            extraHTTPHeaders: { 'X-OmniBank-Platform': 'android' },
        });
        const page = await context.newPage();
        // Aucune écriture pendant l'enregistrement : la démo doit refléter le jeu tel que chargé
        await page.route('**/api/**', route => {
            const req = route.request();
            const pathname = new URL(req.url()).pathname;
            if (req.method() !== 'GET' || SKIP.some(re => re.test(pathname))) return route.fulfill({ status: 204, body: '' });
            return route.continue();
        });
        page.on('response', async res => {
            const req = res.request();
            const pathname = new URL(req.url()).pathname;
            if (req.method() !== 'GET' || !pathname.startsWith('/api/') || SKIP.some(re => re.test(pathname))) return;
            if (!res.ok() || !(res.headers()['content-type'] || '').includes('application/json')) return;
            try { responses[requestKey('GET', req.url())] = await res.json(); } catch {}
        });

        await page.goto(`${BASE}/#/overview`);
        await page.waitForLoadState('networkidle');
        await page.locator('.wizard-overlay.wizard-visible .wizard-skip-btn').click({ timeout: 3000 }).catch(() => {});
        for (const view of VIEWS) {
            await page.goto(`${BASE}/#/${view}`);
            await page.waitForLoadState('networkidle').catch(() => {});
            await page.waitForTimeout(1500);
            if (view === 'config') {
                for (const tab of await page.locator('main [role=tab], .app-main [role=tab]').all()) {
                    await tab.click().catch(() => {});
                    await page.waitForTimeout(800);
                }
            }
            console.log(`[démo] ${view} : ${Object.keys(responses).length} réponses`);
        }
        await browser.close();
    } finally {
        server.kill();
        await new Promise(r => setTimeout(r, 1000));
        fs.rmSync(dataDir, { recursive: true, force: true });
    }

    // Le profil s'affiche comme un espace de démo ; le bandeau « Repartir à neuf » du jeu de démo
    // serveur n'a pas de sens hors ligne (le bandeau du mode démo hors ligne le remplace)
    for (const [key, body] of Object.entries(responses)) {
        if (key.startsWith('GET /api/profiles') && Array.isArray(body?.profiles)) {
            body.profiles.forEach(p => Object.assign(p, { name: 'Démo', icon: '✨' }));
        }
        if (key.startsWith('GET /api/config') && body && 'demo_mode_active' in body) body.demo_mode_active = 'false';
        if (key.startsWith('GET /api/setup/status') && body && 'demo_active' in body) body.demo_active = false;
    }
    const snapshot = { recorded_at: new Date().toISOString().slice(0, 10), responses };
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, scrub(JSON.stringify(snapshot)) + '\n');
    console.log(`[démo] ${Object.keys(responses).length} réponses -> ${path.relative(ROOT, OUT)} (${Math.round(fs.statSync(OUT).size / 1024)} Ko)`);
}

main().catch(err => { console.error(err); process.exit(1); });
