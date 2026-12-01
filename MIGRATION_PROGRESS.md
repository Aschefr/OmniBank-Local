# Frontend migration progress

[Read the migration report, coverage measurements and complete file inventory.](docs/frontend-migration-report.html)

The frontend is moving incrementally to React and strict TypeScript with Vite. All 14 main views have TanStack Router hash routes. TypeScript accounts for 124 of 155 production frontend files (80.0%) and 31.1% of nonblank logic lines (16,099 TypeScript and 35,721 JavaScript). File ownership excludes stories, declarations, vendors, build tools and generated assets. A routed view can still use a legacy controller.

| Area | Current coverage |
| --- | --- |
| Simulator, Categories, Action History | React pages. The Simulator also has a typed controller. |
| Journal and All Operations | Shared React rows, virtual scrolling, totals, searchable category filters, account and month filters, column settings, pay periods and automation settings. The editor uses React for description suggestions, bank-label restoration, account and category options, envelope assignment, attachments, cross-profile destination selection and pending transfer review. |
| Other screens | Accounts, Auto-Pilot, banking, analytics, budgets, overview, recurrences, chat and settings have migrated sections. Legacy rendering and controllers remain across these areas, onboarding, imports and the navigation shell. |

Run `npm run build`, `npm run test:storybook` and `npm run build-storybook` to verify a checkpoint. For browser comparisons, run `node scripts/compare_frontends.cjs BASELINE_URL CANDIDATE_URL OUTPUT_DIR` against separate disposable databases with matching data. The original baseline is commit `b6c14402`. The matrix exercises French and English at desktop and phone widths and checks navigation and cold reload.

The Storybook suite covers 95 cases. The comparison matrix includes populated routes, transaction scrolling, editor workflows, automation settings, and accepting and rejecting pending transfers. Separate disposable databases verified that a €27.35 cross-profile transfer and a €13.29 expense assigned to a project envelope survived reload on both builds.

The operation editor now uses typed recurrence schedules. Its calendar-day calculation preserves the chosen day west of UTC. React now handles the choice between changing one occurrence, changing future occurrences and starting a new series. It also renders the linked-series edit, locate and detach controls. Browser tests against separate databases confirmed that cancelling preserves the original amount, a single edit preserves the template, and splitting creates a second series. The permanent Playwright test in `e2e/17_operation_recurrence.spec.js` checks the saved amounts, occurrence limits and calendar day after reload. The operation save controller is still JavaScript. The Python suite has a known PayPal purchase/Box Internet forecast mismatch that also reproduces on the original baseline.

The translation manager, shared icons, payment gateway hints, category services and history services now use strict TypeScript. Offline language discovery reuses the supported language list. The empty budget entry script was removed. All 85 Storybook cases and 16 focused side-by-side comparisons passed.

Navigation overflow, floating headers, mobile controls, language switching, changelog and licence controls now use strict TypeScript. Desktop and mobile share a React theme picker, and three rendering paths reuse the same React root lookup. All 87 stories, 20 focused comparisons, two theme and language browser tests and 31 licence tests passed.

The Cockpit period summary now renders linked details in React. Diagnostics, organisation settings and reconciliation use typed controllers. Console capture shares one implementation for warnings and errors. All 89 stories, 20 desktop/mobile comparisons and 27 focused Python tests against an initialized disposable database passed.

Typed model ranking and settings, currency management, onboarding bank mapping and budget periods retain their existing browser entry points. Budget date defaults and translation interpolation now share implementations. All 90 stories, six catalogue tests and 16 distinct baseline comparisons across model selection, configuration, the Cockpit and budgets passed.

Typed controllers now own the chat page lifecycle, series list, timeline and detail actions. Chat releases its resize listener when leaving the view. The series table and timeline share the same reconciliation action, and propagation refreshes through the existing data loader. Twelve original-versus-migrated browser cases and the recurring-expense persistence test passed.

Eight bilingual desktop/mobile comparisons passed, including annual rows, frequency edits and keyboard category selection. All 92 Storybook cases passed.

The accounts controller and onboarding share account mapping. Screen and print charts share balance sampling. Twelve focused comparisons passed across accounts, chart controls and server configuration, including offline demo balances. All 93 Storybook cases and the analytics PDF output tests passed.

The All Operations controller uses strict TypeScript. Both transaction lists share column preferences, sticky positioning, edit, duplicate and attachment actions. All 95 Storybook cases passed, including printable bars and grouped rings. The account comparison verified creation, realignment and interest postings after reload on both versions.
