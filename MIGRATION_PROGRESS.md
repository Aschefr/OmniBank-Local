# Frontend migration progress

<!-- migration-loc:start -->78.30% of production frontend lines are TypeScript (40,685 TS/TSX and 11,276 JavaScript). The target is at least 80% by LOC. At the current total of 51,961 nonblank lines, 884 more lines would need to move to TypeScript.<!-- migration-loc:end -->

Shared UI helpers now use TypeScript. Confirmation and information dialogs share message rendering, standard and undo toasts share dismissal and stacking, and date and amount formatting use the same active profile lookup. The prompt releases its keyboard handler on dismissal. JavaScript decreased by 469 nonblank lines and TypeScript increased by 445. All 16 bilingual shell, history, Cockpit and transaction editor browser comparisons, 132 Storybook cases, the strict build and five HTML safety tests passed. Storybook exercised 1,876 of 18,246 executable production TypeScript lines (10.28%).

React now renders profile cards and exposes actions for the active profile. TypeScript owns settings navigation, search, persistence, profile editing, PIN management and theme preview. Updating or removing a PIN shares one routine for refreshing the profile selector and auto-lock. JavaScript decreased by 1,341 nonblank lines and TypeScript increased by 1,377. All 20 bilingual settings, maintenance, export, diagnostic and model selection comparisons, 131 Storybook cases, the strict build and 28 profile isolation, transfer and PIN tests passed. Storybook exercised 1,855 of 17,994 executable production TypeScript lines (10.30%).

TypeScript now owns CSV import, backup status, restore and four maintenance previews. Two recurrence reviews share transaction rows and checkbox selection. React renders the protected-profile restore dialog, including credential retries and skipping individual profiles. JavaScript decreased by 843 nonblank lines and TypeScript increased by 911. All 12 settings, maintenance and export browser comparisons, 130 Storybook cases, the strict build and 20 backup, restore, CSV and maintenance Python tests passed. Storybook exercised 1,847 of 17,411 executable production TypeScript lines (10.60%).

TypeScript now handles Auto-Pilot decision review, transaction correction and restore. Both correction dialogs share category setup, keyboard dismissal and focus handling. Removing the legacy controller saved 31 net source lines. Four French and English browser comparisons at 390 and 1440 px passed, including the correction amount of 12.75 and the learn-rule checkbox. The strict build, all 128 Storybook cases and 19 targeted Python checks passed. Storybook exercised 1,830 of 17,012 executable production TypeScript lines (10.75%).

TypeScript now manages sync polling, vault state, scheduled runs, engagement, thresholds, presets and automation switches. The control center and Cockpit share positive countdown formatting and retain their distinct labels below one minute. JavaScript decreased by 534 nonblank lines and TypeScript increased by 524. Eight control-center and Cockpit comparisons passed in both languages and widths, including the locked vault, drawer changes and dashboard reload. The strict build, four Python theme and highlight checks and 127 Storybook cases passed. Storybook exercised 1,823 of 16,564 executable production TypeScript lines (11.00%).

React now renders the Auto-Pilot page shell, header controls, review section and override form. The six existing React panels keep their update and unmount behavior, and the shell shares the automation icon component. JavaScript decreased by 305 nonblank lines and TypeScript increased by 316. All four bilingual desktop and mobile header captures were pixel-identical. The comparison harness exercised the drawer, threshold slider, rule workshop, review and restore dialogs and navigation after reload. The strict build and 126 Storybook cases passed. Storybook exercised 1,818 of 16,234 executable production TypeScript lines (11.19%).

TypeScript now handles proposal editing, monthly and annual amounts, local AI refinement, category allocation and applying or dismissing recommendations. Three proposal groups reuse one row renderer. Canceled requests can no longer clear the timer or abort handle of a newer request. JavaScript decreased by 593 nonblank lines and TypeScript increased by 620. Four French and English desktop and mobile comparisons edited an annual proposal from 147.75 to 150, checked the monthly equivalent of 12.50 and verified that deselecting it disables Apply. The strict build, 19 Python suggestion tests and 125 Storybook cases passed. Storybook exercised 1,816 of 16,212 executable production TypeScript lines (11.20%).

TypeScript now owns the budget recommendation banner, automation settings, analysis status, executed and dismissed history and notice panels. The banner calculates creation and adjustment totals in one typed function. Both settings dialogs reuse Escape handling and the engine selector shares its AI availability check with saving. JavaScript decreased by 1,241 nonblank lines and TypeScript increased by 1,258. Four bilingual desktop and mobile comparisons matched a monthly increase of 0.25 euros from a new 24.75-euro envelope and a 24.50-euro reduction. Each verified the dependent settings toggle and Escape dismissal. The strict build, 54 Python budget tests and 124 Storybook cases passed. Storybook exercised 1,810 of 15,869 executable production TypeScript lines (11.40%).

The last standalone Chat script moved to TypeScript. The stream reader now carries incomplete events across network chunks, including split UTF-8 characters. New, regenerated and edited messages share the same routine for saving a stopped reply. JavaScript decreased by 582 nonblank lines and TypeScript increased by 591. All 123 Storybook cases passed, including a response delivered one byte at a time. Four desktop and mobile comparisons rendered the same accented text and currency as the baseline with three-byte candidate chunks. The strict build and 32 Python session and compression tests passed against an initialized disposable database. Storybook exercised 1,798 of 15,379 executable production TypeScript lines (11.69%).

Chat now uses TypeScript for reviewing and applying financial actions. Transaction corrections and generic actions share submission, duplicate-action handling and feedback. Bank sync uses the same request builder and retains its vault check. JavaScript decreased by 390 nonblank lines and TypeScript increased by 316, a net reduction of 74 lines. All 112 browser comparisons passed across French and English at desktop and mobile widths. The four transaction review screenshots were byte-identical. The strict Vite build, static Storybook export, 122 stories and 36 targeted Python tests passed. Storybook exercised 1,788 of 15,000 executable production TypeScript lines (11.92%). The report chart also passed desktop and mobile scale checks against the measured 55,478-line release baseline.

The report opens with a shared-scale size comparison against release v1.13.0. Both language segments and the overall size change refresh with the LOC measurement.

TypeScript now resolves budgets, recurrences, transactions and paycheck settings for Chat action previews. Budget and recurrence lookup share accent-insensitive name matching. A blank description can no longer win a transaction match on text alone. JavaScript decreased by 172 nonblank lines and TypeScript increased by 171. Four French and English desktop and mobile comparisons displayed the original transaction amount of 9.50 euros and the proposed amount of 12.75 euros. The strict build, ten Python action tests and all 121 Storybook cases passed. Storybook exercised 1,780 of 14,848 executable production TypeScript lines (11.98%).

The last Chat renderer script was removed. Message edits, versions, recovery, starter questions and navigation from entity popovers now use TypeScript. All four navigation actions share the popover dismissal code. The auto-scroll setting now persists across reloads. JavaScript decreased by 452 nonblank lines and TypeScript increased by 462. The strict build, 120 Storybook cases, eight Python chat tests and four French and English desktop and mobile comparisons passed. Browser checks cover the disabled toggle before and after reload. Storybook exercised 1,765 of 14,760 executable production TypeScript lines (11.95%).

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
| Smart Labels and simulation | 58.90% | 8 browser cases, 113 stories |
| TanStack scales for Analytics | 58.91% | 4 browser cases, 114 stories |
| Salary candidate selection | 59.57% | 4 browser cases, 115 stories |
| Sidebar balances and savings overflow | 60.29% | 8 browser cases, 116 stories |
| Chat entity badges and popovers | 61.81% | 4 browser cases, 117 stories |
| Assistant reply formatting | 62.67% | 4 browser cases, 118 stories |
| Conversation history and scroll thresholds | 63.38% | 4 browser cases, 119 stories |

All 14 main views use TanStack Router hash URLs. Simulator, Categories and Action History have React pages. Accounts and All Operations now have typed controllers. The Journal shares typed ledger controls. Analytics screen and PDF charts, recurring series dialogs, the category picker, theme and language controls, diagnostics and local server settings have also moved. The operation save flow, imports, bank synchronization, chat streaming and several large screen controllers still use JavaScript.

The previous file-count milestone passed all 100 side-by-side browser cases and 95 Storybook cases. Storybook covered 21.45% of executable production TypeScript lines. Strict TypeScript, Vite, the static Storybook export and persisted account and recurring-operation checks passed. The Python suite recorded 1,351 passes and one PayPal forecast-matching failure, reproduced on the original build.

Reproduce with `npm run build`, `npm run test:storybook` and `npm run build-storybook`. Run `node scripts/compare_frontends.cjs BASELINE_URL CANDIDATE_URL OUTPUT_DIR` against matching disposable databases. The reference build is `b6c14402`.

[Read the HTML report for checkpoint history, coverage, source sizes and regression results.](docs/frontend-migration-report.html)

For each migration checkpoint, update this log and the HTML report with the affected workflows, production file and line counts, test results, coverage scope and remaining gaps. To refresh the screenshot gallery, use the case IDs produced by the comparison harness. Supply the cases to include in the published gallery, for example:

```sh
python scripts/update_migration_screenshots.py OUTPUT_DIR BASELINE_SHA CANDIDATE_SHA "accounts-fr-390=Accounts on mobile" "analytics-en-1440=Analytics on desktop"
```

Run `python scripts/migration_loc.py --update` after staging new production sources. CI checks the LOC summary in both reports and the shared-scale bar chart in the HTML report.
