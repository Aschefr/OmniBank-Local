# Frontend migration progress

<!-- migration-loc:start -->58.91% of production frontend lines are TypeScript (30,563 TS/TSX and 21,320 JavaScript). The target is at least 80% by LOC. At the current total of 51,883 nonblank lines, 10,944 more lines would need to move to TypeScript.<!-- migration-loc:end -->

The interactive and printed Analytics charts now use the linear scale from TanStack Charts for monthly bars and balance history. Both balance views also share SVG line construction, including breaks for missing balances. The offline frontend bundle increased by 0.93 kB compressed. Four French and English desktop and mobile comparisons matched the original bar paths, fill colors and chart values. The strict build, Analytics Node suite, five Python print tests and 114 Storybook cases passed. Storybook covered 1,588 of 13,289 executable TypeScript lines (11.94%). The frozen budget checkpoint af98db7 also passed all 112 browser workflows.

Smart Label mapping, filtering, editing, undo, simulation and automation settings now use TypeScript. React renders the diagnostic source badge from a shared color palette and the controller reuses the existing API error formatter. JavaScript decreased by 1,166 lines and TypeScript increased by 1,167. Eight Settings and Categories comparisons passed, including simulated history-based categorisation, displayed confidence and badge colors. The strict build, all 39 Python Smart Label tests and 113 Storybook cases passed. Storybook covered 1,578 of 13,289 executable TypeScript lines (11.87%).

Budget cards, period groups, display preferences and savings balances now use TypeScript. Cards, total rows and the sidebar share one spent-and-planned bar renderer with the original CSS colors and hatch pattern. Organisation and period groupings share the account-key calculation. Production JavaScript decreased by 659 lines and TypeScript increased by 668. Eight budget and sidebar comparisons passed, including computed bar colors, widths, offsets and hatching. The strict build, 34 Python budget tests and 111 Storybook cases passed. Storybook exercised 1,569 of 12,831 executable TypeScript lines (12.22%).

The home screen now loads account filters, dashboard statistics, bank status and forecast tracking through TypeScript. Daily and monthly detail charts share Chart.js tooltip, axis, color and privacy settings. The forecast toggle reads its saved state in one place. This checkpoint removed the last 755 lines of production Cockpit JavaScript and added 755 net TypeScript lines. The four bilingual desktop and mobile Cockpit comparisons passed. In personal and organisation mode, the forecast canvas pixels matched the baseline exactly after animation, including the negative margin colors. The strict build, static Storybook export, 110 Storybook tests and three Python organisation tests passed. Storybook covered 1,566 of 12,505 executable TypeScript lines (12.52%).

The historical and projected detail charts now use checked Chart.js options and typed account, transaction and forecast data. Daily and monthly axes share month labels. React handles period selection for personal and organisation charts. JavaScript decreased by 677 lines and TypeScript increased by 707. Four browser comparisons passed. For both account modes they compared the six chart labels and every plotted value, including a projected deficit of 49.73. The strict build, three organisation Cockpit tests and all 109 Storybook cases passed. Storybook covered 1,562 of 12,099 executable TypeScript lines (12.91%).

The Cockpit Auto-Pilot status, decision list, countdown and quick toggle now use TypeScript. The widget reuses decision and automation contracts from the control centre, and both countdown labels share the same time calculation. Production JavaScript decreased by 437 lines and TypeScript increased by 460. Four before-and-after Cockpit comparisons passed, including the open Auto-Pilot panel, forecast sheets and reload checks. The strict build, three organisation Cockpit tests and all 108 Storybook cases passed. Storybook exercised 1,558 of 11,762 executable TypeScript lines (13.24%).

The Analytics table, heatmap, saved filters and export controller now run in TypeScript. Presets share a checkbox writer, heatmaps share a magnitude calculation, and exports reuse the transaction budget lookup. Production JavaScript decreased by 1,914 lines and TypeScript increased by 1,930. Four baseline comparisons passed across French and English on desktop and mobile, including report values, section selection and ordering. The strict build, five Python export tests, the Analytics Node suite and 107 Storybook cases passed. Storybook exercised 1,533 of 11,502 executable TypeScript lines (13.32%).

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

All 14 main views use TanStack Router hash URLs. Simulator, Categories and Action History have React pages. Accounts and All Operations now have typed controllers. The Journal shares typed ledger controls. Analytics screen and PDF charts, recurring series dialogs, the category picker, theme and language controls, diagnostics and local server settings have also moved. The operation save flow, imports, bank synchronization, chat streaming and several large screen controllers still use JavaScript.

The previous file-count milestone passed all 100 side-by-side browser cases and 95 Storybook cases. Storybook covered 21.45% of executable production TypeScript lines. Strict TypeScript, Vite, the static Storybook export and persisted account and recurring-operation checks passed. The Python suite recorded 1,351 passes and one PayPal forecast-matching failure, reproduced on the original build.

Reproduce with `npm run build`, `npm run test:storybook` and `npm run build-storybook`. Run `node scripts/compare_frontends.cjs BASELINE_URL CANDIDATE_URL OUTPUT_DIR` against matching disposable databases. The reference build is `b6c14402`.

[Read the HTML report for checkpoint history, coverage, source sizes and regression results.](docs/frontend-migration-report.html)

For each migration checkpoint, update this log and the HTML report with the affected workflows, production file and line counts, test results, coverage scope and remaining gaps. To refresh the screenshot gallery, use the case IDs produced by the comparison harness. Supply the cases to include in the published gallery, for example:

```sh
python scripts/update_migration_screenshots.py OUTPUT_DIR BASELINE_SHA CANDIDATE_SHA "accounts-fr-390=Accounts on mobile" "analytics-en-1440=Analytics on desktop"
```

Run `python scripts/migration_loc.py --update` after staging new production sources. CI checks the LOC summary in both reports.
