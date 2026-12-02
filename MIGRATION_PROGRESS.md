# Frontend migration progress

<!-- migration-loc:start -->100.00% of production frontend lines are TypeScript (52,403 TS/TSX and 0 JavaScript). The target is 100% by LOC. The target has been reached across 52,403 nonblank lines.<!-- migration-loc:end -->

React now renders the spending and savings detail dialogs, linked operations, form previews and allocation controls. Both allocation forms share the same account selector and per-account balance calculation. Cards and detail views share gauge widths. A late response from a previously selected envelope cannot replace the current envelope. Literal operation names and account badges render directly in TSX. Type checking, Vite and static Storybook builds passed. All 194 Storybook tests and 103 budget backend tests passed, with 11.24% instrumented frontend line coverage from Storybook. Four release-versus-candidate budget comparisons passed, including keyboard entry, Escape, a 125.05 ceiling and a 27.59 operation. The spending dialog screenshots differed by 70 pixels on English desktop, zero on English mobile, 128 on French desktop and 55 on French mobile.

React now renders the envelope editor’s account and category choices, conflict indicators, removable chips and suggested ceiling. Account changes discard stale responses. All four English/French desktop/mobile budget comparisons passed, including €25.50 monthly and €306.00 annual ceilings. English desktop matched pixel-for-pixel. The other three screenshots had localized pixel differences. Type checking, Vite and static Storybook builds passed, as did 192 Storybook tests and 103 budget backend tests. Storybook exercised 11.18% of instrumented frontend lines. The preceding recommendation-strip checkpoint passed all 116 browser comparisons with 460 screenshot pairs.

React renders monitoring controls, analysis progress, recommendation impact and automatic envelope notices. History, refresh, dismissal, review and disclosure buttons share one component. The progress label and bar now update together. All 190 Storybook tests passed with 11.13% instrumented line coverage. Type checking, the production build, the static Storybook export and all four bilingual budget comparisons passed. The release and candidate showed the same €0.25 net monthly impact and €120.25 updated ceiling. The eight notice and collapsed-monitor screenshot pairs have identical dimensions. Both French monitoring comparisons and the English desktop notice matched pixel for pixel.

The suggestion drawer now renders in TSX, including AI cancellation and retry, analysis windows, margin selection, envelope names and amounts, category assignments, and apply controls. Budget and banking amount fields share native commit handling so partial edits stay local. Browser comparisons moved a €30.25 category out of an annual envelope and back, preserving the edited name, €150.25 annual ceiling and €12.52 monthly equivalent. All eight desktop/mobile budget and banking comparisons passed. The four drawer screenshot pairs retained the same dimensions. All 187 Storybook tests and 103 budget tests passed, with 10.99% instrumented Storybook line coverage. Type checking and both builds passed. The banking checkpoint also completed the full 116-case release comparison with 448 screenshot pairs.

All banking controllers are clear of quoted event attributes. React renders the editable and read-only rows, category picker, match scores, status badges and transaction actions. One filter now determines which rows appear and which rows the master checkbox affects. The release and candidate both preserved a one-cent debit, its negative bank amount, the edited description, date and category after rerender. All four French row comparisons matched pixel for pixel. English differences were confined to the translated direction badge. All 185 Storybook tests and 121 banking tests passed. Instrumented Storybook line coverage was 10.78%. The production build, static Storybook export and all four French/English banking comparisons passed.

React renders account selection, statement totals, the pending filter and balance adjustment controls. Account filters and global totals now use one TypeScript counting function. All 183 Storybook tests passed, with 10.51% instrumented line coverage. Type checking, the production build, the static Storybook export and four bilingual banking comparisons passed. Switching accounts showed the expected one-cent discrepancy on desktop and mobile. All four account-selection screenshots and both French balance summaries matched pixel for pixel. Translating the previously French-only English statement summary increased its desktop width by three pixels.

React now renders the timeline’s entire pending-operation panel. Its desktop table and mobile cards share amount formatting, account and status badges, descriptions and all four row actions. The controller retains balance and reconciliation calculations. The pending summary controller has zero quoted event handlers. All 181 Storybook tests passed with 10.45% instrumented line coverage. Type checking, the production build, static Storybook export and eight targeted dashboard/banking comparisons passed. Four dashboard comparisons also reran after adding the one-cent discrepancy check. Both running builds displayed +0.01 € and passed that exact amount into the adjustment dialog. Desktop discrepancy panels have identical 1116 × 202 pixel dimensions. The mobile layout retains its pending count.

The banking banner and timeline now share React bulk-action buttons, transaction tooltips and count formatting. The timeline disclosure accepts keyboard activation and retains its account filter. All 179 Storybook tests passed with 10.29% instrumented line coverage, alongside 82 banking tests, type checking, the production build and static Storybook export. Eight release comparisons passed across the French and English dashboard and banking screens at 390 and 1440 pixels. The desktop timeline fixture retained the same 1116 × 211 pixel dimensions, signed amount and balance status.

React renders search results, reconciliation badges, raw bank descriptions, empty results and search feedback. Each result is a keyboard-accessible button. Two new stories check keyboard selection, amounts, badges and the empty state. All 177 Storybook tests passed with 10.22% instrumented line coverage. Type checking, the production build, static Storybook export and four French/English desktop/mobile banking comparisons passed. Screenshot dimensions matched in all four result lists. The small pixel differences were confined to the transaction metadata text.

React now renders vault schedules, bank selection, credentials, mapping feedback and account creation. The controllers retain bank matching, timers and persistence. This removes 28 quoted handlers. All 175 Storybook tests passed with 10.18% instrumented line coverage, along with 56 banking tests, type checking, the production build and static Storybook export. Eight release comparisons passed across French and English at 390 and 1440 pixels, capturing 68 before/after pairs. The preceding notification checkpoint also passed its full 116 comparisons with 412 screenshot pairs.

Notifications use typed callbacks for transfers, contextual actions, grouping, archiving and confirmed deletion. The label and destination of a contextual action now come from one decision function. React also renders automatic backup history, copy and download controls, local server results and the offline demo banner. Eight desktop and mobile release comparisons passed with 68 screenshot pairs. All eight active and archived notification card pairs were byte-identical. All 172 Storybook tests, the static Storybook build, strict build, Analytics checks and 18 notification and cross-profile tests passed. Instrumented Storybook coverage reached 2,540 of 25,371 lines (10.01%). The preceding wizard checkpoint passed all 116 browser cases with 400 screenshot pairs.

All eight first-run steps render in TSX. The final conversion covers Auto-Pilot presets, thresholds, per-rule switches and local Ollama connection, retry and model selection. The setup wizard and guided bank controller contain zero quoted event handlers. The initial Auto-Pilot badge now shows the actual 15 switches. French and English desktop and mobile comparisons exercised all eight steps, 15 independent configuration writes, and selection of a fixture model without contacting an external service. All four setup comparisons, 167 Storybook tests, the static Storybook build and strict TypeScript build passed. Storybook covered 2,506 of 25,446 instrumented lines (9.84%).

First-run account entry and bank mapping use typed callbacks. Switching between manual and bank setup preserves the account draft. The automation walkthrough cancels its timers on navigation. The launch summary now uses the saved AI preference and each account currency. The demo banner also uses React. Eight release comparisons, 166 Storybook tests, the static Storybook export, strict build and 78 bank and profile tests passed. Instrumented Storybook coverage was 2,476 of 25,482 lines (9.71%). The Analytics dialog checkpoint passed all 116 browser cases with 380 screenshot pairs.

React now renders the PDF dialog, personal and organization presets, period controls, sortable sections, page breaks and organization letterhead. Both saved and newly added page breaks use the same component. The Analytics export controller has zero quoted handlers. Eight focused release comparisons passed, including moving and removing a page break and reopening the saved configuration. All 164 Storybook tests, the static Storybook build, strict production build and Analytics calculation tests passed. Instrumented Storybook coverage was 2,441 of 25,475 lines (9.58%). The preceding checkpoint also passed the full 116-case matrix with 376 screenshot pairs. The Python suite passed 1,352 tests and reproduced the known PayPal forecast-matching failure.

The PDF editor now renders transaction columns, annual total columns, inactive category inclusion and font sizes through React. A shared font selector persists both title and table preferences. Eight release comparisons passed with 28 screenshot pairs, including four byte-identical font selector pairs. All 162 Storybook tests, the static Storybook export, strict build and Analytics calculation tests passed. Instrumented Storybook line coverage reached 2,398 of 25,444 lines (9.42%).

Analytics uses shared account badges and selection rules in the toolbar and PDF export. React handles type, category, page break and balance selections. All eight Analytics and Exports comparisons passed in French and English on desktop and mobile, alongside 161 Storybook tests, the Analytics frontend regression suite, five organization print tests and the strict build. Storybook covered 2,394 of 25,429 instrumented lines (9.41%).

Settings renders organization member actions, license status, desktop shared storage and exchange-rate rows in TSX. Settings and onboarding share one typed member service. The release comparison checks active and inactive members, names containing punctuation, and a filtered exchange rate at five decimal places. All eight Settings and setup comparisons, 160 Storybook tests, 35 license and vendor tests and the strict build passed. Instrumented Storybook line coverage was 9.33% (2,373 of 25,423).

CSV import, bank reconciliation and Auto-Pilot now share a React category trigger with typed selection callbacks. Search, type tabs, results and keyboard selection render in one popover. Removing a CSV row preserves edits to other amounts. All 16 release comparisons, 158 Storybook tests, 12 CSV and vendor checks and the strict build passed. All four import dialogs matched pixel for pixel. The category popovers retained their dimensions, with up to 0.29% differing pixels. Instrumented Storybook line coverage was 9.31% (2,367 of 25,417).

React renders the welcome screen, language, theme, currency and organization choices, and the wizard navigation shell. Theme buttons support the keyboard. Currency and organization edits survive a language change. All 112 release comparisons passed with 352 screenshot pairs, along with all 156 Storybook tests, the static Storybook export, 39 license, theme and vendor checks, and the strict build. Instrumented Storybook line coverage was 8.62% (2,194 of 25,440). The report now lists remaining quoted handlers by file and refreshes this inventory with the LOC chart.

<!-- migration-handlers:start -->The original nine-event scan finds 217 quoted handlers across 26 production modules. Scanning all event names finds 219 occurrences in 26 modules.<!-- migration-handlers:end -->

The model catalog shared by Settings and first-run setup now renders its cards, download controls and ranking tables in TSX. Local services still handle model selection, downloads and polling. The release comparison caught and verified a correction to inline code formatting in translated study notes. All eight catalog and setup browser cases, 155 Storybook tests, 13 catalog and ranking tests and the strict build passed. Instrumented Storybook line coverage was 8.53% (2,170 of 25,421).

The rule table, search and automation dialog now render in TSX. Rule names are rendered as text and typed callbacks carry numeric rule IDs. All eight Settings and Categories release comparisons, 154 Storybook tests and 57 Smart Label, gateway naming and vendor checks passed. Instrumented Storybook line coverage was 8.19% (2,084 of 25,415). The tracked controller scan fell from 463 to 445 quoted handlers across 45 files.

React now renders the organization setup form and member list, with typed services for loading, adding and deactivating members. A Storybook interaction checks duplicate prevention, adding a name containing angle brackets, and removal. All 153 Storybook tests passed with 8.15% instrumented line coverage (2,072 of 25,414). All four bilingual setup comparisons and the isolated profile creation and activation browser test passed. The four member-form screenshot pairs retained their dimensions with 0.014–0.034% differing pixels.

Ten bank dialog overlays now share a React frame. TSX renders their controls and TypeScript services continue to handle requests. All 12 setup, banking and Auto-Pilot browser comparisons, 152 Storybook tests, 15 banking backend tests and the strict build passed. Instrumented Storybook line coverage was 8.01% (2,035 of 25,395). A source scan still finds 467 quoted event handlers across 46 TypeScript modules.

Three first-run steps now render with TSX. React controls PIN field visibility and preserves the second payday while the user toggles the pay cycle. The wizard unmounts its active React step before navigating and a delayed dismissal cannot remove a newly opened wizard. Eight bilingual desktop and mobile setup and Settings cases, all 151 Storybook tests, the profile PIN security test and the strict build passed. Instrumented Storybook line coverage was 8.02% (2,033 of 25,330).

React owns the loading, failure, forecast match and standalone validation states of transaction quick review. The dialog renders descriptions as text, shares success refresh logic for its two writes and ignores stale responses when the user opens a different transaction. A Storybook interaction verifies the forecast identifier and literal angle brackets in a description. The strict build, all 150 stories, twelve browser comparisons and nine vendor and escaping checks passed. The four dialog capture pairs retained their dimensions, with 0.02–0.11% of pixels differing. Instrumented Storybook line coverage was 8.01% (2,028 of 25,318).

All six Settings panes now render from TSX, including the categorization form and diagnostics panel. Number, range and text controls share native commit handling with the sidebar so edits update previews while saves wait for the committed value. Settings temperature and context controls call typed functions directly. The release comparison now exercises the temperature slider and opens diagnostics through navigation. All 20 Settings, maintenance, diagnostics, model selection and export comparisons, 149 Storybook tests, nine vendor and escaping tests and the strict production build passed. The tracked source scan fell from 621 to 545 quoted event-handler occurrences in 48 TypeScript modules. Instrumented Storybook line coverage was 7.85% (1,989 of 25,322).

The entry page has zero inline event attributes, down from 129 at the TypeScript milestone. React now renders navigation, the sidebar, notifications shell, pay dialogs, import and export, profiles, lock screen, license and server settings. One early script still selects loading text before React starts. A regression test parses the HTML and rejects new inline event attributes. All 112 release comparison cases passed with 320 screenshot pairs, alongside 148 Storybook interactions, nine vendor and escaping checks, strict TypeScript, Vite, static Storybook and Analytics checks. The project has 95 production TSX files. Controller-generated UI remains: a source scan counted 621 quoted event-handler attributes across 50 production .ts files. These occurrences measure remaining work and do not represent a percentage of the UI. Instrumented Storybook line coverage was 7.83% (1,978 of 25,239).

The transaction editor layout, amount and date controls, link actions and footer now render in React. Its TypeScript controller continues to handle account data, draft preparation and saves. This removed 39 inline event attributes from the entry page, leaving 85. A new Storybook interaction clears the reconciliation date. The strict build, all 147 Storybook tests, 20 browser comparisons across editor, scheduling, automations, attachments and transfers, and five escaping tests passed. All four full-modal screenshot pairs retained their dimensions. Instrumented Storybook line coverage was 7.84% (1,972 of 25,132).

React now renders the shared confirmation, information and text-entry dialogs. Their promise-based services stay in TypeScript and the recovery-code flow requests a password input explicitly. The Storybook prompt test runs the production component, including focus, Enter and cancellation. All 146 stories, twelve shell, Auto-Pilot and Settings browser comparisons, five escaping tests and the strict build passed. Instrumented Storybook line coverage was 7.84% (1,967 of 25,086).

All 14 routes mount React components, including Settings where React controls sit inside a controller-rendered page. The app now has 83 production TSX files and 74 Storybook files. The header brand and version controls use native buttons with React callbacks. The entry HTML now has 124 inline event attributes, down from 129, plus three inline scripts. A source scan found direct innerHTML assignments in 64 production frontend modules, including both interactive templates and simple clearing operations. These are separate measures from the TypeScript LOC chart. The strict build, eight shell and Overview comparisons and 146 Storybook tests passed. The four header-brand screenshot pairs were pixel-identical. Instrumented Storybook line coverage was 7.8% (1,960 of 25,118).

**Final release comparison.** All 112 browser cases passed across 28 workflows in French and English on desktop and mobile. Of 312 screenshot pairs, 197 matched pixel for pixel, 111 differed at the same dimensions, and four Chat popovers grew to show spending and limits. The full Python suite passed 1,351 tests and reproduced the release baseline’s PayPal forecast-matching failure. CI now detects handwritten JavaScript in either production source directory.

The final standalone JavaScript source, the application shell, now builds with strict TypeScript. TanStack Router continues to manage navigation. Quick-review actions share their completion and refresh logic. A new Storybook interaction checks that dragging from a dialog preserves it and clicking the backdrop dismisses it. All 145 Storybook tests, the strict production build, the static Storybook export and Analytics frontend checks passed. All four shell comparisons passed with zero differing pixels in the French and English quick-review dialog at desktop and mobile widths. The LOC measure excludes inline HTML handlers, vendor code, tooling and generated bundles. Some TypeScript controllers still render directly into the DOM. Instrumented Storybook line coverage was 7.79% (1,958 of 25,113).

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
| Bank sync and approval | 81.31% | 8 browser cases, 136 stories |
| Pending bank transactions | 84.34% | 8 browser cases, 138 stories |
| API client and storage | 85.49% | 20 browser cases, 139 stories |
| Profile switching and locking | 86.62% | 12 browser cases, 140 stories |
| Budget forms and savings | 88.53% | 8 browser cases, 141 stories |
| Notification centre | 90.52% | 12 browser cases, 142 stories |
| Bank statement review | 94.36% | 8 browser cases, 143 stories |
| Transaction editor | 97.55% | 16 browser cases, 144 stories |
| Application shell | 100.00% | 112 browser cases, 312 screenshot pairs, 145 stories |

All 14 main views have TanStack Router URLs. Analytics uses shared TanStack chart scales on screen and in print. The HTML report retains the detailed checkpoint narratives, visual comparisons and historical test results.

Reproduce with `npm run build`, `npm run test:storybook` and `npm run build-storybook`. Run `node scripts/compare_frontends.cjs BASELINE_URL CANDIDATE_URL OUTPUT_DIR` against matching disposable databases. The reference build is `b6c14402`.

[Read the HTML report for checkpoint history, coverage, source sizes and regression results.](docs/frontend-migration-report.html)

For each migration checkpoint, update this log and the HTML report with the affected workflows, production file and line counts, test results, coverage scope and remaining gaps. To refresh the screenshot gallery, use the case IDs produced by the comparison harness. Supply the cases to include in the published gallery, for example:

```sh
python scripts/update_migration_screenshots.py OUTPUT_DIR BASELINE_SHA CANDIDATE_SHA "accounts-fr-390=Accounts on mobile" "analytics-en-1440=Analytics on desktop"
```

Run `python scripts/migration_loc.py --update` after staging new production sources. CI checks the LOC summary in both reports and the shared-scale bar chart in the HTML report.
