# Frontend migration progress

<!-- migration-loc:start -->100.00% of production frontend lines are TypeScript (52,159 TS/TSX and 0 JavaScript). The target is 100% by LOC. The target has been reached across 52,159 nonblank lines.<!-- migration-loc:end -->

The final standalone JavaScript source, the application shell, now builds with strict TypeScript. TanStack Router continues to manage navigation. Quick-review actions share their completion and refresh logic. A new Storybook interaction checks that dragging from a dialog preserves it and clicking the backdrop dismisses it. All 145 Storybook tests, the strict production build, the static Storybook export and Analytics frontend checks passed. All four shell comparisons passed with zero differing pixels in the French and English quick-review dialog at desktop and mobile widths. The LOC measure excludes inline HTML handlers, vendor code, tooling and generated bundles. Some TypeScript controllers still render directly into the DOM. Instrumented Storybook line coverage was 7.79% (1,958 of 25,113).

Entry creation, editing, duplication, ghost entries, links, transfers and recurring saves use the typed editor. Undo and deletion share the sidebar and active-view refresh. Date offsets use UTC calendar arithmetic to preserve the selected day across time zones. A leap-day story, all 144 Storybook tests, 16 editor browser comparisons and 18 recurrence and transfer backend tests passed. The editor comparison repeats the fixture after reloading. The strict build passed. Instrumented Storybook line coverage was 7.99% (1,945 of 24,336).

Bank statement review, row classification and commit now use typed preview and transaction records. Review modes share the rule for ignoring completed or dismissed operations while retaining pending authorisations. The strict build, eight browser comparisons, 143 Storybook tests and 31 bank reconciliation tests passed. Instrumented Storybook line coverage was 8.33% (1,941 of 23,277).

The notification centre now uses typed records for polling, grouping, search and actions. Stored and incoming notification links share one parser, and read, archive and restore operations share refresh logic. All 12 shell, chat and bank comparisons, 142 Storybook tests and 22 notification and escaping backend tests passed. A new story exercises grouping by theme. Desktop and mobile screenshots include a notification with literal angle brackets in its title. Instrumented Storybook line coverage was 8.83% (1,939 of 21,936). The strict build passed.

Budget forms, previews, detail panels, bulk actions and savings allocations now use TypeScript. Forms and cards share label formatting and savings overflow calculations. A Storybook example checks category conflicts at a date boundary across accounts. Reopening the form exposed a savings radio that left the period set to monthly. The activation handler now updates the period on repeated visits. All eight Budgets and Cockpit comparisons, 141 Storybook tests and 40 budget backend tests passed. Instrumented Storybook line coverage was 9.01% (1,923 of 21,333). The strict build passed.

Profile selection, session locking, recovery and organisation user switching now run in TypeScript. Both user pickers share active-user loading, session persistence and change notifications. The React lock cards support keyboard selection, retain the French labels and translate access status in English. All 12 browser comparisons passed, including selecting a protected profile and opening the PIN form. All 140 Storybook tests and 24 profile and PIN backend tests passed. Storybook line coverage was 9.21% (1,911 of 20,732). The strict build passed.

The typed browser client now shares mutation handling across four HTTP verbs while retaining session tickets, profile storage, offline demo routing, progress feedback and mutation events. GET expiration checks the request identity before clearing a cached result. All 20 browser comparisons, 139 Storybook tests and 31 backend checks for escaping, sessions and profile isolation passed. The French desktop prompt and English mobile editor captures were pixel-identical. Storybook exercised 1,907 of 20,362 instrumented lines (9.36%). The strict production build passed.

Pending transaction review, ghost linking, reconciliation and balance adjustments now run in TypeScript. Validation and dismissal share row feedback and error recovery. The React balance header has stories for a positive discrepancy and a zero bank balance. All 8 Bank Sync and Cockpit browser comparisons passed, including duplicate statement rows and pending balance impacts. Adjustment captures had identical dimensions and 0.026–0.082% differing pixels across both languages and widths. All 138 Storybook tests and 31 targeted backend tests passed. Instrumented Storybook line coverage was 9.39% (1,885 of 20,062). The strict production build passed.

TypeScript now manages statement streaming, cooldown, polling and vault approval. React renders the one-time code and mobile approval states. The bank controls share button selection and the check for a connection awaiting approval. Eight bilingual desktop and mobile browser comparisons, 136 Storybook tests, the strict build and 16 bank sync Python checks passed. Storybook exercised 1,884 of 19,194 executable production TypeScript lines (9.81%).

The CSV import wizard now uses TypeScript for local and AI analysis, bank review, reconciliation and attachments. React renders the loading and retry states. CSV import and backup restore share attachment matching. A canceled AI request can no longer clear the state of its replacement, and a zero closing balance survives review. This checkpoint removed 973 JavaScript lines and added 1,021 TypeScript lines. The full release comparison passed all 112 cases across 28 workflows, French and English, and desktop and mobile. It captured 280 before-and-after pairs. All 134 Storybook tests, the strict Vite build, the static Storybook export and the Analytics frontend checks passed. Storybook line coverage was 9.99%. The full Python suite had 1,351 passes and one PayPal forecast failure previously reproduced at baseline.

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
| Chat renderer and financial previews | 65.29% | Full 112-case matrix, 122 stories |
| Chat streaming | 66.42% | 4 Chat comparisons, 123 stories |
| Budget Auto-Pilot controls and proposals | 69.98% | 4 proposal comparisons, 125 stories |
| React Auto-Pilot shell and sync controller | 71.59% | 8 Auto-Pilot and Cockpit comparisons, 127 stories |
| Auto-Pilot decision review | 73.15% | 4 comparisons, 128 stories |
| Backup, restore and maintenance | 74.81% | 12 comparisons, 130 stories |
| Settings and profile management | 77.41% | 20 comparisons, 131 stories |
| Shared dialogs and financial formatting | 78.30% | 16 comparisons, 132 stories |
| CSV import wizard | 80.19% | Full 112-case matrix, 134 stories |

All 14 main views have TanStack Router URLs. Analytics uses shared TanStack chart scales on screen and in print. Nine production JavaScript files remain. The largest are bank sync review (1,995 LOC), the transaction editor (1,660) and pending bank sync (1,565). The HTML report retains the detailed checkpoint narratives, visual comparisons and historical test results.

Reproduce with `npm run build`, `npm run test:storybook` and `npm run build-storybook`. Run `node scripts/compare_frontends.cjs BASELINE_URL CANDIDATE_URL OUTPUT_DIR` against matching disposable databases. The reference build is `b6c14402`.

[Read the HTML report for checkpoint history, coverage, source sizes and regression results.](docs/frontend-migration-report.html)

For each migration checkpoint, update this log and the HTML report with the affected workflows, production file and line counts, test results, coverage scope and remaining gaps. To refresh the screenshot gallery, use the case IDs produced by the comparison harness. Supply the cases to include in the published gallery, for example:

```sh
python scripts/update_migration_screenshots.py OUTPUT_DIR BASELINE_SHA CANDIDATE_SHA "accounts-fr-390=Accounts on mobile" "analytics-en-1440=Analytics on desktop"
```

Run `python scripts/migration_loc.py --update` after staging new production sources. CI checks the LOC summary in both reports and the shared-scale bar chart in the HTML report.
