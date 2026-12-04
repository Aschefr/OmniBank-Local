# 🤖 Page Documentation: Auto-Pilot & Control Center

The **Auto-Pilot** is OmniBank Local's automation engine. It categorizes, reconciles, and maintains your recurrences and budgets from bank statements and imported files, transparently and without any cloud service. You move from data entry to oversight: every decision is logged and can be undone.

---

## 📸 Illustrations

![Auto-Pilot Control Center](../../../screenshots/13_autopilote.png)
*The Control Center: performance, transactions to review.*

![Audit log](../../../screenshots/13_autopilote_journal.png)
*The audit log, by batch: reconciliations, entries created, transactions to review.*

---

## 🎯 1. Principles

1. **Full sovereignty (zero cloud)**: label rules, statistical models and the local AI (Ollama) run on your machine.
2. **Decide afterwards**: confident decisions are applied at once, to keep balances and the remaining budget up to date; doubtful cases wait in the transactions to review.
3. **Reversibility**: every action is logged in the audit log and can be undone in one click, alone or by batch.
4. **Gradual control**: you choose the active automations and the confidence threshold.

---

## 🧭 2. Enable, standby, fetch

- The **Auto-Pilot** button, at the top of the Cockpit and the Control Center, shows the status (active or on standby) and the **countdown** to the next automatic statement. Its menu enables it, puts it on standby and opens the Control Center.
- **The Auto-Pilot is the master switch of the automations**: when active, only the checked automations run; **on standby**, none runs, even checked (here, in the Ledger or in Recurrences): incoming operations wait for your review, no recurrence is created, skipped or closed, no envelope is created or adjusted. The boxes are remembered for the next activation. The automatic statement still fetches the operations, and envelope suggestions are still offered.
- Automatic statements need the **vault unlocked** (see "Direct Bank Sync"). A statement started by hand (**Fetch online**, or from the AI assistant) needs **this device** to be unlocked.

---

## 🏛️ 3. The Control Center

Open it from the **Auto-Pilot** tab.

### 📊 A. Performance
- **Accuracy** (decisions without rejection) and **Time saved** (manual entry avoided).
- Counters: **Reconciliations**, **Transactions** recorded automatically, **Recurrences** detected, **Budgets** synchronized.
- **Vault** status and date of the **last statement**.

### 📥 B. Transactions to review (manual review)
Operations the Auto-Pilot is unsure about (confidence below the threshold, catch-all category, a merchant that sells everything, possible duplicate):
- **Confirm** the proposal, or **change** category, description or amount;
- **Link** the operation to a planned payment, or keep it as a separate operation;
- **Create a rule**: the label is remembered for future statements.

Correcting one operation also adjusts the other pending operations with the same label (category and name); they stay to review.

### 📜 C. Audit Log & Decision Feed
Decisions are grouped by **batch** (a statement, an import, a background cycle), with a filter by type: categorizations, reconciliations, recurrences, budgets.
- **On desktop**, the log reads like a ledger: one line per decision (status, operation, category, amount, confidence), **Show details** for before/after and the reason.
- **On phones**, each batch fits on one line and each decision on two; actions are behind the **⋯** button.
- **Decision types**: categorization, confirmed reconciliation, upcoming debit linked to a planned payment, linked internal transfer (both sides of a transfer between your accounts), recurrence created (from the first month for a fixed cost), operation **filed under an existing recurrence**, propagated price hike, skipped payment, closed recurrence, envelope adjusted or suggested.
- **Actions**: **Undo** a decision; **Unlink** an upcoming debit from a planned payment; **Unreconcile** a reconciliation; **Edit and learn**; **Rollback batch** as a whole.

What undoing does:
- **an entry** accepted by the Auto-Pilot goes back to the transactions to review, to be corrected (deleting it was pointless: the next statement recreated it);
- **a link** to a planned payment: the planned payment waits for its debit again, the refused one is no longer suggested, and the bank line goes to the transactions to review. Nothing is created if another operation or another decision already holds that line;
- **a filing under a recurrence**: the operation leaves it with its previous type, and is not filed there again.

Under an undone decision, a line tells **what followed**: "Undone on …", then what became of the bank line (in transactions to review, saved under a name, deleted, or free until the next statement), with **Show transaction**. The details give the timeline.

### ⏪ D. Restore points
Before each batch it processes (statement or import), the Auto-Pilot keeps a copy of the profile's data for **14 days**.
- **Restore before this batch** (from a batch in the log) puts the data back as it was just before, keeping today's settings and bank access.
- The restore can then **replay** the batch's lines with the current version, without contacting the bank: a batch badly handled by an earlier version is redone cleanly.
- A point is taken before each restore: **Restore points** lets you go back.

### ⚙️ E. Settings & automations
The **Settings & Automations** button (with the number of active automations, out of 12) opens:
- the **autonomy presets**: **Balanced Mode** (5 automations: operations and categories, no structural change), **Full Autonomy** (all 12, including creating recurrences and envelopes), or **Custom**;
- the **12 automations** under the switch, one by one and under the same name as in the pages' **Auto-Pilot** windows: operations and statements, categories, recurrences (see the Recurrences page), envelopes;
- **Always on, even on standby**: fetching statements in the background and envelope suggestions, which decide nothing on their own;
- the **tolerance & confidence threshold** (Strict, Balanced, Permissive), with the estimated impact and **Apply to existing transactions**.

---

## 💡 Tips & Best Practices

> [!TIP]
> Go through the transactions to review once a week: each confirmation or correction refines the label rules, and the Auto-Pilot makes fewer and fewer mistakes.

> [!NOTE]
> A statement handled badly? "Restore before this batch" with replay redoes the whole batch cleanly. For a single decision, "Undo" in the log is enough; Undo in the header reverts your last whole action.
