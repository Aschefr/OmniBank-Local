/**
 * Test unitaire frontend Node.js pour AnalyticsView & Générateur d'impression PDF
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

// 1. Charger analytics.js et simuler un environnement global minimal
const analyticsCode = fs.readFileSync(path.join(__dirname, '../static/js/views/analytics.js'), 'utf8');

// Mock localStorage
const localStorageMap = {};
global.localStorage = {
    getItem: (key) => localStorageMap[key] || null,
    setItem: (key, val) => { localStorageMap[key] = str(val); },
    removeItem: (key) => { delete localStorageMap[key]; }
};
function str(v) { return typeof v === 'string' ? v : JSON.stringify(v); }

// Mock window & helpers
global.formatCurrency = (n) => `${(n || 0).toFixed(2).replace('.', ',')} €`;
global.window = {
    formatCurrency: global.formatCurrency,
    escapeHtml: (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    i18n: {
        t: (k) => k,
        tp: (k, params) => k
    },
    app: {
        getTypeLabel: (t) => t,
        config: { enable_org_mode: 'true' }
    }
};

// Exécuter analytics.js et les graphiques de l'export PDF dans le contexte global
window.OmniBankReact = {analyticsReport:require('../frontend/analytics/report.ts').analyticsReport};
eval(analyticsCode);
window.AnalyticsTrends = require('../frontend/analytics/trends.ts').analyticsTrends;
window.AnalyticsPrintCharts = require('../frontend/analytics/printCharts.ts').analyticsPrintCharts;
const PC = global.window.AnalyticsPrintCharts;

const AnalyticsView = global.window.AnalyticsView;
assert.ok(AnalyticsView, "AnalyticsView doit être défini sur window");

console.log("✔ AnalyticsView chargé avec succès");

// 2. Répartition des dépenses : 12 couleurs, le reste dans « Autres » et nommé sous le graphique
const manyCats = [];
for (let i = 0; i < 15; i++) manyCats.push({ name: `Catégorie ${i + 1}`, amount: 1000 - i * 50 });
manyCats[0].name = "Alimentation";
const ring = PC.breakdownHTML(manyCats, 'ring');
assert.ok(ring.includes('<svg'), "L'anneau doit contenir une balise <svg>");
assert.strictEqual((ring.match(/<path /g) || []).length, 13, "12 parts + « Autres »");
assert.ok(ring.includes('(3)'), "« Autres » regroupe les 3 dernières catégories");
assert.ok(ring.includes('Catégorie 15'), "Les catégories regroupées sont nommées en clair");
assert.ok(ring.includes('1000,00 €'), "Les montants sont formatés");
const bars = PC.breakdownHTML(manyCats, 'bars');
assert.ok(!bars.includes('<svg') && bars.includes('Alimentation') && bars.includes('#a3a9b3'), "Barres : liste classée, « Autres » en gris");
const few = PC.breakdownHTML([{ name: 'A', amount: 10 }, { name: 'B', amount: 5 }], 'bars');
assert.ok(!few.includes('Autres'), "Pas de « Autres » pour deux catégories");
console.log("✔ Test répartition des dépenses (PDF) validé");

// 3. Recettes et dépenses par mois, avec les transferts d'un compte filtré
const sampleMonths = ["2026-01", "2026-02"];
const sampleIncome = { "2026-01": 2000.0, "2026-02": 2100.0 };
const sampleExpense = { "2026-01": 1500.0, "2026-02": 1800.0 };
const plain = PC.monthlyHTML(sampleMonths, sampleIncome, sampleExpense, null);
assert.ok(plain.includes('<svg') && plain.includes('#10b981') && plain.includes('#ef4444'), "Recettes en vert, dépenses en rouge");
assert.ok(!plain.includes(PC.TRANSFER_IN), "Pas de transferts sans compte filtré");
const flow = PC.monthlyHTML(sampleMonths, {}, {}, { in: { "2026-01": 500 }, out: { "2026-02": 150 } });
assert.ok(flow.includes(PC.TRANSFER_IN) && flow.includes(PC.TRANSFER_OUT), "Transferts reçus et envoyés empilés");
assert.ok(flow.includes('analytics_chart_flow') || flow.includes('Entrées et sorties'), "Titre « Entrées et sorties »");
console.log("✔ Test recettes et dépenses par mois (PDF) validé");

// 4. Évolution du solde et moyennes
const hist = [];
for (let d = new Date(2025, 0, 1); d <= new Date(2026, 1, 28); d.setDate(d.getDate() + 1)) {
    hist.push({ date: window.AnalyticsTrends._iso(d), balance: 1000 + hist.length });
}
const bal = PC.balanceHTML(hist, { start: '2026-01-01', end: '2026-12-31', kind: 'year', year: 2026 }, true);
assert.ok(bal.includes('<svg') && (bal.match(/<path /g) || []).length === 2, "2026 et 2025 en comparaison (2024 absent de l'historique)");
assert.ok(bal.includes('stroke-dasharray'), "L'année précédente en pointillés");
assert.ok(bal.includes('1365,00 €'), "Début de 2026 dans le tableau");
assert.strictEqual(PC.balanceHTML([], { start: '2026-01-01', end: '2026-12-31', kind: 'year', year: 2026 }, false), '', "Sans historique, pas de section");
const rh = PC.rhythmHTML({ income: 2000, fixed: 900, variable: 400, nbDays: 90 });
assert.ok(rh.includes('+700,00 €') && rh.includes('2000,00 €'), "Moyennes et solde net");
console.log("✔ Test évolution du solde et moyennes (PDF) validé");

// Solde « Tous » : sans les prêts ; un prêt coché reste compté ; sans prêt, « total »
const T = window.AnalyticsTrends;
const accs = [{ id: 1, is_loan: false }, { id: 4, is_loan: true }, { id: 2, is_loan: false }];
assert.deepStrictEqual(T.balanceKey(null, accs), { key: '1,2', noLoans: true }, "Tous = comptes et livrets");
assert.deepStrictEqual(T.balanceKey([4, 1], accs), { key: '1,4', noLoans: false }, "Prêt coché : compté");
assert.deepStrictEqual(T.balanceKey(null, [{ id: 1, is_loan: false }]), { key: 'total', noLoans: false }, "Sans prêt : total");
assert.ok(PC.balanceHTML(hist, { start: '2026-01-01', end: '2026-12-31', kind: 'year', year: 2026 }, false, true).includes('sans les prêts'), "PDF : mention sans les prêts");
console.log("✔ Test solde sans les prêts validé");

// 5. Test du générateur de Bloc de Signature
const sigHtml = AnalyticsView._generateSignatureBlockHTML();
assert.ok(typeof sigHtml === 'string', "Le bloc de signature doit être une chaîne HTML");
assert.ok(sigHtml.includes('SIGNATURE') || sigHtml.includes('Trésorier') || sigHtml.includes('Président'), "Le bloc de signature doit contenir les postes officiels");

console.log("✔ Test _generateSignatureBlockHTML validé");

console.log("✅ TOUS LES TESTS FRONTEND ANALYTICS SONT VALIDÉS AVEC SUCCÈS !");
