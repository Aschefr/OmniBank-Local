# Frontend migration progress

**80.0% of production frontend files use TypeScript** at `b70c767` (124 TS/TSX, 31 JS). TypeScript accounts for 16,099 of 51,820 nonblank logic lines (31.1%). Counts exclude stories, declarations, vendors, build tools and generated assets.

All 14 main views use TanStack Router hash URLs. Simulator, Categories and Action History have React pages. Accounts and All Operations now have typed controllers. The Journal shares typed ledger controls. Analytics screen and PDF charts, recurring series dialogs, the category picker, theme and language controls, diagnostics and local server settings have also moved. The operation save flow, imports, bank synchronization, chat streaming and several large screen controllers still use JavaScript.

Verification at this checkpoint passed all 100 side-by-side browser cases and 95 Storybook cases. Storybook covered 21.45% of executable production TypeScript lines. Strict TypeScript, Vite, the static Storybook export and persisted account and recurring-operation checks passed. The Python suite recorded 1,351 passes and one PayPal forecast-matching failure, reproduced on the original build.

Reproduce with `npm run build`, `npm run test:storybook` and `npm run build-storybook`. Run `node scripts/compare_frontends.cjs BASELINE_URL CANDIDATE_URL OUTPUT_DIR` against matching disposable databases. The reference build is `b6c14402`.

[Read the HTML report for checkpoint history, coverage, source sizes and regression results.](docs/frontend-migration-report.html)

For each migration checkpoint, update this log and the HTML report with the affected workflows, production file and line counts, test results, coverage scope and remaining gaps. To refresh the screenshot gallery, use the case IDs produced by the comparison harness. Supply the cases to include in the published gallery, for example:

```sh
python scripts/update_migration_screenshots.py OUTPUT_DIR BASELINE_SHA CANDIDATE_SHA "accounts-fr-390=Accounts on mobile" "analytics-en-1440=Analytics on desktop"
```
