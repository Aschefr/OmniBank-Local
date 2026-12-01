# Frontend migration progress

The frontend is moving incrementally to React and strict TypeScript with Vite. All 14 main views have TanStack Router hash routes. A routed view can still use a legacy controller.

| Area | Current coverage |
| --- | --- |
| Simulator, Categories, Action History | React pages. The Simulator also has a typed controller. |
| Journal and All Operations | Shared React rows, virtual scrolling, totals, column settings, pay periods and automation settings. The editor uses React for description suggestions, bank-label restoration, account and category options, and attachments. |
| Other screens | Accounts, Auto-Pilot, banking, analytics, budgets, overview, recurrences, chat and settings have migrated sections. Legacy rendering and controllers remain across these areas, onboarding, imports and the navigation shell. |

Run `npm run build`, `npm run test:storybook` and `npm run build-storybook` to verify a checkpoint. For browser comparisons, run `node scripts/compare_frontends.cjs BASELINE_URL CANDIDATE_URL OUTPUT_DIR` against separate disposable databases with matching data. The original baseline is commit `b6c14402`. The matrix exercises French and English at desktop and phone widths and checks navigation and cold reload.

Next work includes transaction filter controls and the remaining operation editor workflows. The Python suite has a known PayPal purchase/Box Internet forecast mismatch that also reproduces on the original baseline.
