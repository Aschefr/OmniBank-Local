# Frontend migration progress

<!-- migration-loc:start -->42.53% of production frontend lines are TypeScript (22,020 TS/TSX and 29,754 JavaScript). The target is at least 80% by LOC. At the current total of 51,774 nonblank lines, 19,400 more lines would need to move to TypeScript.<!-- migration-loc:end -->

All eight onboarding steps now use TypeScript. The personal and organisation wizards share a React progress indicator, and saving or skipping AI setup calls the same Auto-Pilot settings writer. JavaScript decreased by 1,566 lines and TypeScript increased by 1,569. Four bilingual desktop and mobile comparisons passed across all eight steps and the organisation members variant. The two builds produced identical Auto-Pilot write sequences against stubbed endpoints. The strict build and 103 stories passed. Storybook covered 1,526 of 9,323 executable TypeScript lines (16.36%). The preceding bank checkpoint passed the full 108-case browser matrix. Eight Python CSV tests also passed.

| Published checkpoint | TypeScript LOC share | Verification |
| --- | ---: | --- |
| Cockpit projections and bank vault | 34.75% | 16 browser cases, 97 stories |
| Journal and Settings maintenance | 37.48% | 16 browser cases, 98 stories |
| CSV exports and shared backup downloads | 37.74% | 4 browser cases, 99 stories |
| Chat sessions and memory | 39.11% | 4 browser cases, 100 stories |
| Bank credential and confirmation dialogs | 39.50% | Full 108-case matrix, 101 stories |

All 14 main views use TanStack Router hash URLs. Simulator, Categories and Action History have React pages. Accounts and All Operations now have typed controllers. The Journal shares typed ledger controls. Analytics screen and PDF charts, recurring series dialogs, the category picker, theme and language controls, diagnostics and local server settings have also moved. The operation save flow, imports, bank synchronization, chat streaming and several large screen controllers still use JavaScript.

The previous file-count milestone passed all 100 side-by-side browser cases and 95 Storybook cases. Storybook covered 21.45% of executable production TypeScript lines. Strict TypeScript, Vite, the static Storybook export and persisted account and recurring-operation checks passed. The Python suite recorded 1,351 passes and one PayPal forecast-matching failure, reproduced on the original build.

Reproduce with `npm run build`, `npm run test:storybook` and `npm run build-storybook`. Run `node scripts/compare_frontends.cjs BASELINE_URL CANDIDATE_URL OUTPUT_DIR` against matching disposable databases. The reference build is `b6c14402`.

[Read the HTML report for checkpoint history, coverage, source sizes and regression results.](docs/frontend-migration-report.html)

For each migration checkpoint, update this log and the HTML report with the affected workflows, production file and line counts, test results, coverage scope and remaining gaps. To refresh the screenshot gallery, use the case IDs produced by the comparison harness. Supply the cases to include in the published gallery, for example:

```sh
python scripts/update_migration_screenshots.py OUTPUT_DIR BASELINE_SHA CANDIDATE_SHA "accounts-fr-390=Accounts on mobile" "analytics-en-1440=Analytics on desktop"
```

Run `python scripts/migration_loc.py --update` after staging new production sources. CI checks the LOC summary in both reports.
