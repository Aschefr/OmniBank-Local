# 📈 Page Documentation: Summary & PDF Export

The **Summary** page gives a consolidated view of your finances over a chosen period: this month, 3, 6, 12 or 24 rolling months, a calendar year, all history or a custom range. It reads in two ways, chosen at the top of the page with the **Tables | Charts** switch (the choice is kept per profile):
- **Tables**: the detailed breakdown of your income and spending by type and category, month by month;
- **Charts**: spending breakdown, income and spending by month, balance over time, averages and pace.

It also exports PDF reports.

> [!NOTE]
> The former **Trends** page has been removed: its balance curve and averages are in the Summary's **Charts** display.

---

## 📸 Illustrations

![Analytics Synthesis](../../../screenshots/04_synthèse.png)
*Tables display of the Summary, by category and month.*

![Summary charts](../../../screenshots/04_synthèse_graphiques.png)
*"Charts" display: spending breakdown as bars, income and spending by month, averages and pace.*

![Balance over time](../../../screenshots/04_synthèse_graphiques_solde.png)
*Balance over time, comparable with previous years.*

![PDF Export Preview](../../../screenshots/04_synthèse_export_pdf.png)
*Generating the Summary's PDF report.*

![PDF Export Print](../../../screenshots/04_synthèse_export_pdf_print.png)
*System print / save-as-PDF dialog for the report.*

---

## 🛠️ Components & Features

### 1. Filters & Period
The filters apply to tables and charts alike:
- **Accounts**: one or several accounts, or all accounts together.
- **Reconciliation status**: all amounts, reconciled operations only, or unreconciled only.
- **Period**: "This month", 3, 6, 12 or 24 rolling months, a calendar year, "All history".
- **Custom period**: an exact range, from date to date.

### 2. "Tables" Display: Category × Month Matrix
- **🛍️ Variable expenses**: groceries, leisure, clothing, etc.
- **📋 Fixed expenses**: rent, subscriptions, insurance, taxes.
- **💰 Income**: salaries, allowances, sales.
- **🔁 Transfers & internal moves**: money moved between your accounts. With accounts selected, the transfer table shows their direction (+ received, − sent) and a signed total; a transfer between two selected accounts counts in neither. On "All accounts", the overall net result (`Income - Expenses`) stays neutral.

Each parent category shows its subcategories. For each line: the amount per month, the **Total** and the **Monthly average**. Column headers stay visible while scrolling.

### 3. "Charts" Display
- **Spending breakdown**: by category, as **bars** ranked by amount (default) or a **ring**, as you choose ("Breakdown display", kept per profile). Every category is included ("Show all n categories"); bars and ring share 12 colours checked for colour blindness, and the smallest categories are grey, like "Other". Hover or tap a bar, a slice or a month to read its amounts.
- **Income and spending by month**: as bars. With accounts selected, it becomes **Money in and out by month**: transfers in and out are stacked in a paler shade.
- **Balance over time**: follows the period, accounts and reconciled filter. **Compare with previous years** (periods up to a year) adds the year before and the one before that, dashed, with a table of start, end, change and average. On "All accounts", loans are left aside (a note says so); a ticked loan counts. The curve starts at the first known day.
- **Averages and pace**: per month, week, day and hour, over the chosen period and accounts.

Privacy mode also blurs the amounts in the charts.

### 4. PDF Report Generation & Export
For personal bookkeeping, analysis, or presenting an association / works council report (Organisation mode):
1. Click **Export as PDF**.
2. A window configures the report: sections, columns, operation types, orientation, or a ready-made model (**Household Annual Summary**, **Detailed Statement**, **General Ledger & Audit**, **General Assembly (AGM) Model**).
3. The preview follows the same rules as the PDF: estimated page count, page break lines, page breaks can be added.
4. Use the system print dialog to save the document as PDF.

In the PDF:
- the breakdown follows your Bars or Ring choice, with 12 colours and an "Other (n)" that names the grouped categories;
- the monthly chart stacks transfers when accounts are filtered;
- two sections, **Balance over time** and **Averages and pace**, are on in the Household Annual Summary model and off in the others;
- Organisation-mode reports get the same breakdown (bars by default).
