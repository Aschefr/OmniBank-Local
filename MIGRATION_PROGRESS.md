# Frontend migration progress

<!-- migration-loc:start -->39.50% of production frontend lines are TypeScript (20,451 TS/TSX and 31,320 JavaScript). The target is at least 80% by LOC. At the current total of 51,771 nonblank lines, 20,966 more lines would need to move to TypeScript.<!-- migration-loc:end -->

The bank connection form now renders its default and provider-specific fields through one React component. Cancel and confirm share a typed completion path. The unlock dialog retains its shared promise behavior when two actions request a password together. JavaScript decreased by 199 lines and TypeScript increased by 207. Four bank comparisons passed. They verify provider defaults and cancellation of two simultaneous password requests on both builds. The strict build, static Storybook export and all 101 stories passed. Storybook covered 1,523 of 8,762 executable TypeScript lines (17.38%).

Chat session management moved 705 lines out of JavaScript and added 709 TypeScript lines. The controller shares session types with the React sidebar. Memory creation and editing now share the same profile lookup, and opening the memory panel and switching conversations use the same privacy defaults. The strict build and all 100 Storybook cases passed, including the group-deletion confirmation story. Storybook exercised 1,517 of 8,645 executable TypeScript lines (17.54%). Four browser comparisons passed for conversation selection, rename cancellation, memory display, session privacy and leaving during generation, using fixture responses.

CSV export now uses a React column picker. Single-profile, automatic and global backups share archive download and error handling. The browser tests compare all 17 localized columns, selection reset and filenames for all three backup types using disposable archive fixtures. Four side-by-side export cases and all 99 Storybook cases passed. The strict production build passed. Storybook covered 1,515 of 8,302 executable TypeScript lines (18.24%). Native download dispatch was type-checked only.

The Journal and Settings maintenance tools now use strict TypeScript. Five tool cards share a keyboard-accessible React component, and the Journal uses the same fallback pay-period date as the React pay-period control. All 16 comparisons against the original build passed for the Journal, transaction scrolling, Settings and maintenance previews in French and English at 390 and 1,440 pixels. The maintenance comparisons open all five previews on matching fixtures. TypeScript grew by 1,403 nonblank lines and JavaScript fell by 1,445, reducing the combined source by 42 lines. The strict production build and all 98 Storybook cases passed. Storybook exercised 1,510 of 8,244 executable TypeScript lines (18.31%).

The Cockpit finance calculations, gauges, bank synchronization controller and vault now use strict TypeScript. This checkpoint passed 16 focused browser comparisons and all 97 Storybook cases. Storybook exercised 19.66% of executable TypeScript lines.

All 14 main views use TanStack Router hash URLs. Simulator, Categories and Action History have React pages. Accounts and All Operations now have typed controllers. The Journal shares typed ledger controls. Analytics screen and PDF charts, recurring series dialogs, the category picker, theme and language controls, diagnostics and local server settings have also moved. The operation save flow, imports, bank synchronization, chat streaming and several large screen controllers still use JavaScript.

The previous file-count milestone passed all 100 side-by-side browser cases and 95 Storybook cases. Storybook covered 21.45% of executable production TypeScript lines. Strict TypeScript, Vite, the static Storybook export and persisted account and recurring-operation checks passed. The Python suite recorded 1,351 passes and one PayPal forecast-matching failure, reproduced on the original build.

Reproduce with `npm run build`, `npm run test:storybook` and `npm run build-storybook`. Run `node scripts/compare_frontends.cjs BASELINE_URL CANDIDATE_URL OUTPUT_DIR` against matching disposable databases. The reference build is `b6c14402`.

[Read the HTML report for checkpoint history, coverage, source sizes and regression results.](docs/frontend-migration-report.html)

For each migration checkpoint, update this log and the HTML report with the affected workflows, production file and line counts, test results, coverage scope and remaining gaps. To refresh the screenshot gallery, use the case IDs produced by the comparison harness. Supply the cases to include in the published gallery, for example:

```sh
python scripts/update_migration_screenshots.py OUTPUT_DIR BASELINE_SHA CANDIDATE_SHA "accounts-fr-390=Accounts on mobile" "analytics-en-1440=Analytics on desktop"
```

Run `python scripts/migration_loc.py --update` after staging new production sources. CI checks the LOC summary in both reports.
