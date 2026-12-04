# Upstream crop review

Sizes below are width × height in pixels from the first frozen comparison. The JSON records the same states captured again against 390f60e1 and b077853d.

| State | Upstream | Candidate | Explanation |
|---|---:|---:|---|
| recurrences-en-1440-annual-draft | 1050 × 190 | 1050 × 184 | The upstream propagation button shows longer French wording in the English draft and wraps. The prior and candidate English buttons fit on one line. The rerun measured 40 versus 26 CSS pixels for this button. |
| recurrences-en-1440-menu-reconciled | 261 × 196 | 260 × 196 | Both implementations set the popover width to 260 CSS pixels. The positioned, animated popover captures rounded to 260 or 261 device pixels. Menu text and actions matched. |
| recurrences-en-390-annual-details | 314 × 355 | 314 × 354 | The responsive drawer bounds fall at a fractional vertical offset, producing one extra raster row upstream in the original run. The saved date, amounts and action controls matched. The mobile footer overlays different parts of the scrolled drawer. |
| recurrences-en-390-annual-draft | 314 × 355 | 314 × 354 | The responsive drawer bounds fall at a fractional vertical offset, producing one extra raster row upstream in the original run. The saved date, amounts and action controls matched. The mobile footer overlays different parts of the scrolled drawer. |
| recurrences-en-390-menu-reconciled | 261 × 196 | 260 × 196 | Both implementations set the popover width to 260 CSS pixels. The positioned, animated popover captures rounded to 260 or 261 device pixels. Menu text and actions matched. |
| recurrences-fr-1440-menu-reconciled | 260 × 196 | 261 × 196 | Both implementations set the popover width to 260 CSS pixels. The positioned, animated popover captures rounded to 260 or 261 device pixels. Menu text and actions matched. |
| recurrences-fr-390-menu-reconciled | 260 × 196 | 261 × 196 | Both implementations set the popover width to 260 CSS pixels. The positioned, animated popover captures rounded to 260 or 261 device pixels. Menu text and actions matched. |
| series_dialogs-en-1440-automation-dependencies | 640 × 776 | 640 × 696 | Upstream includes a separate Auto-Pilot active status card and Control Center link above the rules. Both the previous build and candidate use the shorter shared automation dialog, with different heading copy and wrapping. The switch dependencies and saved values matched. |
| series_dialogs-fr-1440-automation-dependencies | 640 × 776 | 640 × 726 | Upstream includes a separate Auto-Pilot active status card and Control Center link above the rules. Both the previous build and candidate use the shorter shared automation dialog, with different heading copy and wrapping. The switch dependencies and saved values matched. |
