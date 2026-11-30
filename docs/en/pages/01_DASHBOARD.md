# 📊 Page Documentation: Cockpit and Ledger

OmniBank Local offers two complementary views of the current cycle (from one payday to the next):

| View | Purpose | Access |
|---|---|---|
| **🎛️ Cockpit** | The essentials at a glance: remaining budget, reconciled spending, spending pace, the point of the period, balances and outlook. The app's **home screen**. | Main menu, logo click, mobile tab |
| **📒 Ledger** | The cycle's list of operations, to enter, reconcile and filter. | Main menu, mobile tab |

The Cockpit is always available: it cannot be disabled in Configuration.

> [!NOTE]
> The former **Dashboard** has been retired. Its information now lives elsewhere: net worth on the Cockpit, operations to reconcile in the Ledger, averages and pace in the **Summary** ("Charts" display), budgets and savings in **Budgets**.

---

## 📸 Illustrations

![The Cockpit](../../../screenshots/01_cockpit.png)
*The Cockpit: the three gauges and the point of the period.*

![The point, details open](../../../screenshots/01_cockpit_point.png)
*The point's details: one line per fact.*

![Period trend and Next Period Outlook](../../../screenshots/01_cockpit_previsions.png)
*The cards, the period trend and the next period outlook.*

![Operations Ledger](../../../screenshots/02_dashboard.png)
*The Ledger: the cycle's operations, balances and reconciliation.*

![Quick Operation Entry](../../../screenshots/02_dashboard_saisie_operation.png)
*Modal for quickly creating a new transaction.*

---

## 🎛️ 1. The Cockpit

A view for a quick daily check. From top to bottom:

### The three gauges
- **Remaining budget**: share left and amount left out of the cycle's initial remaining budget. The lines under the gauge (late payments deducted, for example) can be clicked.
- **Reconciled spending**: share of expected expenses already reconciled, and what is still to come.
- **Spending pace (€/day)**: needle gauge comparing your daily spending to your average, with a verdict (e.g. "On track"). At the start of a cycle, or with no spending yet, it shows "Not enough data yet".

### 🧭 The point (personal mode)
Under the gauges, two or three sentences sum up the current pay period, always in the same order:
1. **The capacity of the period**: the money left to live on until payday and what it gives per day, or the danger if there is one (overdraft expected, negative remaining budget). When this month usually costs more in everyday spending (December, for example), a high remaining budget early in the period is tempered.
2. **What changes from last period**, fixed costs only: a quarterly, half-yearly or yearly payment falling due (the water bill, a yearly subscription), the price of a fixed cost changing (after a first stable price), a new fixed cost.
3. **One point of attention**: a payment not through yet (late or cancelled: OmniBank cannot tell), a cash dip covered by expected income, everyday spending above usual at the same stage of the period, a large payment within 45 days.

In the last seven days of the period, the point announces the next one: income, planned spending and margin, then "some saving effort needed" or "all is fine".

- **Show details** lists one line per fact. A recurring payment line opens **Recurrences** on that recurrence, unfolded, with a **Back** button to the Cockpit; the "n transactions to review" line opens History.
- **With the AI assistant** ("Write with AI" setting of "The Cockpit point" card, in Configuration › AI assistant): a short paragraph connects the facts. The AI only receives the computed facts, never a raw transaction; the paragraph is rewritten in the background when the situation changes, or once a day. **Dig deeper with AI** opens a conversation that starts with the point.
- **Without AI**: the computed sentences are shown; the details are the same.
- A line under the sentences gives the age of the data (last bank statement or last reconciliation).

The point replaces the periodic reports in personal mode. In Organisation mode it is not shown on the Cockpit: the periodic report stays a notification, built from the same facts.

### The three cards
- **Balance** of the selected account, or **Net worth** on "All accounts"; one click opens Accounts.
- **End of cycle, planned operations only**: forecast balance at the next payday, starting from your cash (current accounts and savings, without the outstanding capital of loans).
- **To reconcile**: number of operations awaiting reconciliation; one click opens the Ledger.

### Period trend
This card compares your balance with the forecast recorded at the start of the period (the pay cycle in personal mode, the fiscal year in Organisation mode). A sentence tells where you stand, with a tolerance so it does not alert for nothing, and a marker compares your usual pace with the one that ends the period at €0. The curve can be hidden; it is folded by default on phones.

### 🔮 Next Period Outlook
Expected income, fixed charges, estimated variable spending and **estimated net margin** of the next pay period. Its badge gives the period's dates; the projected month (the one covering most of its days) is named in a tooltip. In Organisation mode, or without a known pay cycle, the card is called **Next Month Outlook** and projects the next calendar month. Each line opens a detail sheet with its chart. On phones, the four lines read like a statement, the net margin at the bottom.

### ⏳ Provisional figures
While OmniBank knows less than four full months of your operations, some regular charges are not detected yet: the remaining budget gauge says "Provisional estimate: short history", the end of cycle carries a "Provisional" badge and the pace gauge shows "Pace to be confirmed". It all disappears once the history is long enough.

### ⚡ A Cockpit ready in advance
The background cycle (every minute) prepares what the Cockpit displays whenever it is no longer ready: when you open it, the tiles arrive together. Right after a change, before the next pass, the point may still be computed on opening; its place is already reserved, nothing jumps.

The Cockpit header offers an account selector, the **Auto-Pilot** button and **New transaction**.

## 📒 2. The Ledger

The current cycle's list of operations, the everyday working tool. The cycle is the same pay period as on the Cockpit and Budgets: from payday to the day before the next one; a late salary extends it, and after **Close current month** it starts the day after the close.
- **Columns**: date, description, category, amount, reconciliation and actions; more columns (accounts, envelope, recurrence, attachments…) can be enabled with the **Columns** button.
- **Filters**: search, period, type, category and "Unreconciled before pay".
- **Actions**: **Import statement**, **Fetch online** (when a bank is connected), **Auto-Pilot** (what it does on its own when a statement arrives: reconcile, record, close the waiting area; only while it is active) and **New transaction**. On mobile, the first three are in the **⋯** menu, the filters sit behind the **Filters** button (showing how many are active) and **New transaction** is the round **＋** button at the bottom right. History works the same way.
- **Reconciliation**: a **Reconcile** button on each operation; reconciled operations are dimmed and show their reconciliation date. On mobile each operation fits on two lines: a round **✓** button reconciles, tapping the card opens the edit form (with **Duplicate**, **Skip** and **Delete**), the account appears as its colour dot and the 🔁 📎 🗂️ icons flag recurrence, attachment and envelope.
- **Period bar**: navigate between cycles (◀ 📅 ▶) and **Close current month**. On desktop it sits at the bottom of the list; on mobile it opens in the header from the **📅 Period** button.

To browse every operation across all periods, use **History**.

## ➕ 3. Quick Entry (New transaction)

The **New transaction** button opens the creation modal:
- **Account(s)**: "From" and/or "To" depending on direction (expense, income or transfer).
- **Amount** and **date**.
- **Description** and **category**.
- **Reconciliation status**: checked or not.

On mobile the form opens in a phone-sized window: amount, description, "From" and "To" accounts side by side ("—" for no account), date and category, then **More options** for recurrence, envelope, reconciliation date, slip and attachments (opened automatically when the operation uses them). The header **⋯** menu holds Auto-Pilot mode, Duplicate, Skip and Delete.

For an operation that belongs to a recurrence, the form offers **Edit recurrence**, **Recurrences** and, when the operation is reconciled, **Remove from series** (see the Recurrences page).

## 🤖 4. Auto-Pilot Button

The Cockpit's Auto-Pilot card has been removed: the Auto-Pilot status (active or on standby), the countdown to the next bank statement and the menu to the Control Center are in the **Auto-Pilot** button at the top of the Cockpit.

## 🧭 5. Navigation and Header Controls

- **On desktop**: horizontal menu at the top of the screen.
- **On mobile**: tab bar at the bottom of the screen (Cockpit, Ledger, Auto-Pilot, AI Chat when enabled, and **More** for every other view).
- **Undo / Redo**: ↩️ / ↪️ (or `Ctrl+Z` / `Ctrl+Y`) to undo or redo a whole action, in one press.
- **Notification center (🔔)**: budget alerts, due-date reminders and, in Organisation mode, periodic reports.
- **Profile switcher**: switch between your profiles (e.g. *Personal finances*, *Association*).
- **Privacy mode (👁️)**: hides amounts (`••• €`) in public places.
- **Themes**: Classic dark and light, Titanium dark and Alabaster light.

---

## 💡 Tips & Best Practices

> [!TIP]
> Start the day on the Cockpit: the gauges and the point tell you at a glance where you stand. Then move to the Ledger to reconcile new operations.
