# 🏦 Documentation Page: Direct Bank Synchronization (Woob & Vault)

**Direct Bank Synchronization** (`static/js/views/bank_sync.js` and associated sub-modules) allows OmniBank Local to fetch statements, transactions, and balances directly without relying on third-party cloud aggregators (such as Plaid, Budget Insight, or Salt Edge).

---

## 🎯 1. Sovereignty & Zero-Cloud Architecture

Unlike conventional web-based financial software that stores your banking credentials on remote cloud databases:
- **100% Local Engine (Woob)**: Communication with your financial institution is handled locally between your personal machine and your bank's portal via the battle-tested open-source **Woob** (*Web Outside of Browsers*) library.
- **Zero Intermediaries**: No financial data packets ever pass through Amify Studio servers or external third parties.
- **Hybrid Freedom**: You retain complete flexibility to mix and match direct sync, manual CSV/Excel statement imports, or manual entry across different accounts.

---

## 🔐 2. The Encrypted Master Vault

Security for banking credentials relies on a local encrypted vault (`bank_sync_vault.js`):

1. **AES-256 (Fernet) & PBKDF2 Encryption**:
   - Banking credentials are encrypted on local disk using a key derived from your **Master Password** using PBKDF2 (480,000 hashing iterations with a cryptographic salt).
2. **RAM-Only Decryption**:
   - When launching a session, you are prompted to unlock your vault with your master password.
   - The decryption key exists solely in volatile memory (RAM) and is purged immediately upon quitting the application or following an idle timeout.
   - No plaintext banking passwords are ever stored on your hard drive.
   - The vault stays open for the duration chosen when unlocking it: **30 days at most**.
   - After **5 wrong master passwords**, you must wait **5 minutes**, then **30 minutes** after 5 more mistakes, then **24 hours**: as with the PIN, guessing the password online becomes impractical.

---

## 🏛️ 3. Managing Bank Connections

Accessible via **Accounts > Bank Sync** or from the application configuration:

### A. Adding a Connection
1. Click on **"+ Add Bank Connection"**.
2. Select your financial institution from dozens of supported French and European banks (BoursoBank, BNP Paribas, Crédit Agricole, Société Générale, La Banque Postale, CIC, Fortuneo, Revolut, etc.).
3. Enter your online banking username and login password.
4. The system executes a connection test and processes any necessary security challenges.

### B. Strong Customer Authentication (2FA / SCA)
When an institution mandates two-factor verification:
- An interactive challenge modal automatically opens within OmniBank Local.
- The workflow supports both **SMS OTP codes** and in-app approvals on your bank's **mobile smartphone app**.

### C. Account Mapping
Once the bank is connected, OmniBank lists the accounts the bank presents (current account, savings, loans…):
- Those not yet in OmniBank are **ticked by default**, with their detected type and current balance: untick the ones you do not want, and a single button **creates and links** the others. An OmniBank account with the same name is linked instead of being created again.
- Otherwise, link each remote account to the matching OmniBank account.
- On the first statement of an account created from the bank, its opening balance is set so that the reconciled balance equals the bank's.

### D. From the setup wizard
Choosing "Connect Online Bank" in the setup wizard guides you all the way: unlock the vault, connect the bank, link the accounts, then start the first statement when the wizard closes.

### E. Verified bank modules
Bank modules (woob) are checked against their signing keys before installation, on Docker and Windows alike: a module whose signature does not match, or that is signed by a revoked or expired key, is refused and the installed version is kept. Modules update themselves.

---

## ⚡ 4. Automatic & manual statements

- **Scheduled statement**: every 3, 5, 8, 12, 24, 36 or 48 hours, while the vault is unlocked. The **Auto-Pilot** button shows the countdown.
- **Fetch online**: fetches right away (Cockpit, Ledger, History, an account card, or the AI assistant). The statement goes back to the last processed operation of each account, up to 75 days: a long absence leaves no gap. A manual statement needs **this device** to be unlocked, even when the vault is open elsewhere.
- **Without waiting for the AI**: operations arrive first with your rules and history; the AI then completes those with an unknown label, without overwriting what you changed in the meantime. The button tells where the statement is (bank and account, then AI analysis) and recovers its progress after a reload.
- **Notifications**: a statement only notifies when there is something to do (new operations, operations to reconcile or review, a failing bank, two-factor authentication).
- **Several profiles**: each profile keeps its own bank session, even when two profiles have an account at the same bank.

---

## 🛡️ 5. Pending Sync & Integrity Guard

To ensure strict financial integrity, OmniBank Local verifies all incoming statement batches prior to database insertion:

- **Deterministic Deduplication**: Every remote operation generates a deterministic fingerprint (SHA-256 hash), guaranteeing that duplicate records are never created even during frequent sync runs.
- **Staging Area ("Pending Sync")**: Incoming transactions are staged in a quarantine view for inspection.
- **Balance Variance Circuit Breaker**: If an abnormal deviation is detected (e.g., an unexplained multi-thousand euro balance jump disconnected from transaction history), direct sync is paused and user confirmation is requested.
- **Review Queue**: Review staged entries and adjust categories prior to final database commitment.

---

## 💡 Tips & Best Practices

> [!IMPORTANT]
> Never lose your Master Vault password: adhering to true *Zero-Knowledge* encryption principles, no one (not even the OmniBank developers) can recover your credentials. If lost, you will need to reset the vault and re-link your bank connections.

> [!TIP]
> When **Auto-Pilot** and **Direct Sync** are used together, newly cleared transactions are fetched, categorized, and reconciled in the background completely autonomously upon opening the app.
