# Frontend migration progress

<!-- migration-loc:start -->64.59% of production frontend lines are TypeScript (33,541 TS/TSX and 18,391 JavaScript). The target is at least 80% by LOC. At the current total of 51,932 nonblank lines, 8,005 more lines would need to move to TypeScript.<!-- migration-loc:end -->

The report opens with a shared-scale size comparison against release v1.13.0. Both language segments and the overall size change refresh with the LOC measurement.

TypeScript now resolves budgets, recurrences, transactions and paycheck settings for Chat action previews. Budget and recurrence lookup share accent-insensitive name matching. A blank description can no longer win a transaction match on text alone. JavaScript decreased by 172 nonblank lines and TypeScript increased by 171. Four French and English desktop and mobile comparisons displayed the original transaction amount of 9.50 euros and the proposed amount of 12.75 euros. The strict build, ten Python action tests and all 121 Storybook cases passed. Storybook exercised 1,780 of 14,848 executable production TypeScript lines (11.98%).

The last Chat renderer script was removed. Message edits, versions, recovery, starter questions and navigation from entity popovers now use TypeScript. All four navigation actions share the popover dismissal code. The auto-scroll setting now persists across reloads. JavaScript decreased by 452 nonblank lines and TypeScript increased by 462. The strict build, 120 Storybook cases, eight Python chat tests and four French and English desktop and mobile comparisons passed. Browser checks cover the disabled toggle before and after reload. Storybook exercised 1,765 of 14,760 executable production TypeScript lines (11.95%).

TypeScript now renders conversation history, historical and editable compression summaries, tool badges and reply versions. Mouse, touch, scroll and keyboard handlers share the same threshold for resuming automatic scrolling. JavaScript decreased by 358 nonblank lines and TypeScript increased by 390. Four bilingual desktop and mobile comparisons matched the optimized reply, selected tab, action card and suggested prompt against the baseline. The strict build, five Python HTML safety tests and all 119 Storybook cases passed. Storybook exercised 1,755 of 14,494 executable production TypeScript lines (12.10%).

Chat now uses TypeScript to format Markdown, suggested prompts, reasoning and financial action cards. Fenced and inline actions share parsing and normalization. Applied and pending recommendations reuse the same card markup across old and current message formats. JavaScript decreased by 432 nonblank lines and TypeScript increased by 462. Four French and English desktop and mobile comparisons matched the rendered reply text, transaction review button and suggestion prompt. The strict build and all 118 stories passed. Storybook exercised 1,738 of 14,346 executable production TypeScript lines (12.11%).

Typed chat badges now resolve budgets, accounts, categories, recurrences and transactions. The five entity types share matching logic, currency formatting and historical date markup. Two defects surfaced during migration. A longer entity could hide an earlier shorter match, and a budget popover referenced a variable outside its scope and lost its spending detail. Both are fixed. JavaScript decreased by 802 lines and TypeScript increased by 766. Four bilingual desktop and mobile chat comparisons passed. Account snapshots matched across builds, and the candidate displayed the budget limit of 250 and spending of 85.50. The strict build, six Python entity and action tests and 117 stories passed. Storybook covered 1,690 of 14,081 executable TypeScript lines (12.00%).

The sidebar now loads account balances, salary projections, budget totals and overdraft warnings in TypeScript. Sidebar gauges and budget cards share the calculation for savings provisionally used to cover a shortfall. JavaScript decreased by 361 lines and TypeScript increased by 390. Eight sidebar and budget comparisons passed, including a savings balance of 152 after 48 was provisionally withdrawn, both gauge widths and colors, and account totals after reload. The strict build and 116 stories passed. Storybook covered 1,596 of 13,710 executable TypeScript lines (11.64%).

Payday overrides, skipped periods, candidate selection and quick settings now use TypeScript. React renders candidate rows. Seven save flows share the sidebar and journal refresh routine, and quick settings reuse the same values for the API and the local configuration. JavaScript decreased by 352 lines and TypeScript increased by 337. Four sidebar comparisons passed, including rejected and selected salary candidates with fractional currency amounts, and account balances after reload. The strict build, four Python pay-period tests and all 115 Storybook cases passed. Storybook covered 1,594 of 13,487 executable TypeScript lines (11.81%).

The interactive and printed Analytics charts now use the linear scale from TanStack Charts for monthly bars and balance history. Both balance views also share SVG line construction, including breaks for missing balances. The offline frontend bundle increased by 0.93 kB compressed. Four French and English desktop and mobile comparisons matched the original bar paths, fill colors and chart values. The strict build, Analytics Node suite, five Python print tests and 114 Storybook cases passed. Storybook covered 1,588 of 13,289 executable TypeScript lines (11.94%). The frozen budget checkpoint af98db7 also passed all 112 browser workflows.

Smart Label mapping, filtering, editing, undo, simulation and automation settings now use TypeScript. React renders the diagnostic source badge from a shared color palette and the controller reuses the existing API error formatter. JavaScript decreased by 1,166 lines and TypeScript increased by 1,167. Eight Settings and Categories comparisons passed, including simulated history-based categorisation, displayed confidence and badge colors. The strict build, all 39 Python Smart Label tests and 113 Storybook cases passed. Storybook covered 1,578 of 13,289 executable TypeScript lines (11.87%).

| Published checkpoint | TypeScript LOC share | Verification |
| --- | ---: | --- |
| Cockpit projections and bank vault | 34.75% | 16 browser cases, 97 stories |
| Journal and Settings maintenance | 37.48% | 16 browser cases, 98 stories |
| CSV exports and shared backup downloads | 37.74% | 4 browser cases, 99 stories |
| Chat sessions and memory | 39.11% | 4 browser cases, 100 stories |
| Bank credential and confirmation dialogs | 39.50% | Full 108-case matrix, 101 stories |
| Eight-step setup wizard | 42.53% | 4 browser cases, 103 stories |
| Cockpit tiles and gauges | 44.95% | 4 browser cases, 104 stories |
| Bank connection mapping | 46.50% | 8 browser cases, 105 stories |
| Analytics printable reports | 48.01% | 4 browser cases, 106 stories |
| Analytics tables and controls | 51.72% | 4 browser cases, 107 stories |
| Cockpit Auto-Pilot panel | 52.59% | 4 browser cases, 108 stories |
| Cockpit detail charts | 53.92% | 4 browser cases, 109 stories |
| Cockpit controller | 55.38% | 4 browser cases, 110 stories |
| Budget envelopes and sidebar bars | 56.66% | Full 112-case matrix, 111 stories |

All 14 main views use TanStack Router hash URLs. Simulator, Categories and Action History have React pages. Accounts and All Operations now have typed controllers. The Journal shares typed ledger controls. Analytics screen and PDF charts, recurring series dialogs, the category picker, theme and language controls, diagnostics and local server settings have also moved. The operation save flow, imports, bank synchronization, chat streaming and several large screen controllers still use JavaScript.

The previous file-count milestone passed all 100 side-by-side browser cases and 95 Storybook cases. Storybook covered 21.45% of executable production TypeScript lines. Strict TypeScript, Vite, the static Storybook export and persisted account and recurring-operation checks passed. The Python suite recorded 1,351 passes and one PayPal forecast-matching failure, reproduced on the original build.

Reproduce with `npm run build`, `npm run test:storybook` and `npm run build-storybook`. Run `node scripts/compare_frontends.cjs BASELINE_URL CANDIDATE_URL OUTPUT_DIR` against matching disposable databases. The reference build is `b6c14402`.

[Read the HTML report for checkpoint history, coverage, source sizes and regression results.](docs/frontend-migration-report.html)

For each migration checkpoint, update this log and the HTML report with the affected workflows, production file and line counts, test results, coverage scope and remaining gaps. To refresh the screenshot gallery, use the case IDs produced by the comparison harness. Supply the cases to include in the published gallery, for example:

```sh
python scripts/update_migration_screenshots.py OUTPUT_DIR BASELINE_SHA CANDIDATE_SHA "accounts-fr-390=Accounts on mobile" "analytics-en-1440=Analytics on desktop"
```

Run `python scripts/migration_loc.py --update` after staging new production sources. CI checks the LOC summary in both reports.
