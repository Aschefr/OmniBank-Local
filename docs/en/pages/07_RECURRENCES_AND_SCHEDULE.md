# 🔁 Page Documentation: Recurrences & Schedule

The **Recurrences** page automates the handling and tracking of your periodic operations (subscriptions, rent, salaries, energy bills, insurance, loan instalments, recurring transfers) through recurrence templates and two complementary displays: **Table** and **Timeline**. The page opens in the display chosen last.

---

## 📸 Illustrations

![Recurrences Management](../../../screenshots/08_recurrences.png)
*Overview of recurrences with KPI cards, filters and display switch.*

![Recurrences timeline](../../../screenshots/08_recurrences_chronogramme.png)
*Timeline display: one line per recurrence, one cell per payment.*

![Editing a Recurrence](../../../screenshots/08_recurrences_modification.png)
*Edit window for a recurrence template.*

![Propagating Recurrences](../../../screenshots/08_recurrences_modification_propagé.png)
*Update confirmation and automatic regeneration of the scheduled payments.*

---

## 🛠️ Components & Features

### 1. Global indicators
At the top, cards sum up your recurring commitments for the selected year:
- **Total fixed expenses** (monthly / yearly).
- **Total recurring income**.
- **Net recurring balance**: recurring income − fixed expenses.

### 2. The two displays

#### 📋 Table
- The list of recurrence templates: description, account(s), category, frequency, amount, next due date and status (active or closed).
- Clicking a line unfolds its payments for the year; a payment edited in place offers **Propagate down ⬇️** to give the following payments the same amount.
- Edit, delete, close or reopen a recurrence.
- On phones, each recurrence fits on two lines: name and amount, then frequency, day, reconciled payments (for example 3/5), category (tap to change it) and "Closed" when it is closed.

#### 📅 Timeline
- One line per recurrence over the 12 months of the selected year, colour-coded:
  - **Planned**: scheduled payment, not reconciled yet;
  - **Reconciled**: payment seen and reconciled with the bank;
  - **Skipped**: payment skipped.
- Clicking a segment opens a menu to reconcile, skip or edit the payment, and to restore the planned amount of a payment adjusted automatically.
- Headers stay visible while scrolling; on phones, the description column stays put while scrolling sideways.

### 3. Filters & search
- **Duration**: all, open-ended, or limited (with an end date).
- **Frequency**: monthly, twice a month, quarterly, half-yearly, yearly.
- **Search**: live filtering on descriptions.
- **Year (`< YYYY >`)**: move from year to year, for history or forecasts.

### 4. Automatic projection & amounts
- **Rolling projection**: planned payments are generated in the background over an adjustable number of months ahead (12 by default). No manual renewal is needed.
- **Editing a template** (amount, day, frequency…) regenerates its **unreconciled** payments without touching reconciled ones.
- **Planned payments follow the new amount**: when a recurrence's amount changes through a reconciled payment entered by hand in the series, the new year wizard or the AI assistant, the upcoming planned payments still at the old amount take the new one. A planned payment set by hand to another amount, skipped, or already linked to a payment announced by the bank keeps its own. A single Undo reverts it all.

### 5. An operation and its series
From an operation's edit form (Ledger, History):
- **Make it recurring**: the "Recurring operation" switch starts a series from an operation that belongs to none, monthly by default.
- **Editing an operation of a series**: OmniBank asks whether to change **Only this one**, **All future (and the template)**, or **Start a new series** (the operation leaves its series and starts a new one, with the same frequency and duration).
- **Remove from series**: a **reconciled** operation filed under a recurrence by mistake (a purchase of the same amount as a subscription, for example) leaves it. It stays recorded, as a variable expense if it was a fixed cost; the other payments do not change, and Undo puts it back. Automatic detection does not file it there again. A planned payment cannot be removed: skip it or delete it.

### 6. Automations (⚙️ Auto-Pilot button)
These automations only run while the **Auto-Pilot is active**; on standby, the window says so and leads to the Control Center.

With the Auto-Pilot, recurrences maintain themselves:
- **Automatic recurrence creation**: a regular charge seen several times becomes a recurrence; a loan instalment, an insurance, an internet box or an energy contract becomes one from its first appearance. Subscriptions, taxes and savings payments wait until they are seen several times.
- **Filing an operation under an existing recurrence**: only when it comes from the same merchant (a word shared with the bank labels already reconciled on the recurrence), never on the amount alone. Each filing appears in the Auto-Pilot journal ("Filed under a recurrence") and can be undone from there.
- **Automatic price hike propagation**: after three consecutive debits at a new price, the template and its planned payments follow.
- **Automatic due date skip**: a payment never debited is skipped one full period and three days after its date. Past that delay, it is no longer deducted from the remaining budget.
- **Close after missed due dates**: a recurrence with three consecutive payments not debited is closed.

Every automatic decision appears in the Auto-Pilot journal and can be undone.

> [!TIP]
> An old fee that no longer goes through and a new one that does every month, as when changing bank plans: close the old recurrence and create the new one, otherwise the forecasts keep the old one for months. The Cockpit point flags the payment that no longer goes through, and the AI assistant (Optimizer role) spots the replacement.
