# ⚙️ Page Documentation: Configuration & License

The **Configuration** page gathers global application settings, Ollama AI integration, interface preferences, Organization Mode user management, data export/import tools, and automated backup options.

---

## 📸 Illustration

![Configuration Page](../../../screenshots/11_configuration.png)
*Global configuration panel in OmniBank Local.*

---

## 🛠️ Components, Buttons & Activable Features

### 🤖 1. Ollama AI Configuration

- **"Enable AI" Toggle**: Globally enables or disables local AI features (Chat & Budget suggestions).
- **"Ollama URL" Field**: Endpoint address for your local Ollama instance (default `http://127.0.0.1:11434`).
- **"🔄 Test & Fetch Models" Button**: Queries local Ollama API, tests connection, and refreshes detected LLM model lists.
- **"Selected Model" Dropdown**: Selects active LLM model. **`gemma4:e4b`** is strongly recommended and tested during development.
- **"Temperature (Creativity)" Slider** (0.0 to 1.0): Adjusts model randomness (0.1 to 0.3 recommended for financial accuracy).
- **Context Size Input & Quick Buttons (2K, 4K, 8K, 16K, 32K)**: Sets memory context window size (e.g., default 4096 tokens).
- **Recommended models**: three models (Minimum, Recommended, Top quality) with graphics memory, response time and download size. **Use** picks the model and sets its temperature and context; **Download** fetches it with a progress bar (see the "AI Chat" page).
- **Advanced settings**: including "Let the model think before answering in the advisor" (on by default).
- **"The Cockpit point" card** (personal mode): the point is always shown, computed without AI; the **Write with AI** switch adds a short paragraph written by the model. With AI off, the card explains that the point is computed and does not offer the switch.
- **"Periodic reports" card** (Organisation mode): a report sent as a notification at the chosen frequency (daily, weekly or monthly), built from the same facts as the point; written by the AI if a model is set, computed otherwise. **⚡ Generate report now** sends it at once.
- When Ollama is off or unreachable, the card says so ("Cannot reach the Ollama server at this address"); the rest of the application works without AI.

---

### ⚙️ 2. Optional Features & Interface Settings

- **"Enable Bi-Monthly Recurrences" Toggle**: Enables support for twice-monthly salary and recurring schedules.
- **"Enable File Attachments" Toggle**: Enables uploading receipt/invoice files (PDF, images) attached to transactions.
- **"Enable Check Slip Numbers" Toggle**: Adds a check slip number input field for check transactions.

---

### ⚙️ 3. General Settings

- **"Recurrence Months to Generate in Advance" Input** (1 to 36 months): Sets the **rolling auto-projection window** for recurring transactions (default 12 months).

---

### 👥 4. Organization Mode & License Key

The **Organisation mode and license** card in the General tab groups the toggle, the license status and the actions.

- **"Enable Organization Mode (CSE/Associations)" Toggle**: Unlocks the financial year, audit logs and multi-user tracking. Without a license, it opens the key entry window.
- **Obtaining a License**: Organisation Mode is temporarily off sale, for an indefinite period. If you already have a license, enter your key.
- **"Enter my key" Button**: Asks for the email, the key, and acceptance of the agreement.
- **"Deactivate license" Button**: Turns Organization Mode off on this profile after confirmation. An old-format key cannot be activated again once deactivated.
- **Without a valid license**: The app returns to personal mode, a message says so, and data stays untouched and accessible.
- **"Organization Users" Panel (`org_users`)**:
  - **"User Name" Input + "+ Add User" Button**: Creates organization user profiles (e.g., *President*, *Treasurer*) to trace action audit logs on shared workstations.

---

### 🖥️ 5. Shared Mode (Multi-Session Windows)

- Configures SQLite database file (`sesterix.db`) storage on a local shared directory to enable access across multiple Windows user accounts on the same PC.

---

### 📁 6. Data Management & Maintenance Tools

- **"📥 Export Data (CSV)" Button**: Exports all recorded transactions to a standard CSV file.
- **"📤 Import CSV to DB" Button**: Directly imports raw CSV files into the SQLite database.
- **"💾 Download Full Backup (ZIP)" Button**: Generates a secure ZIP archive containing `sesterix.db` and configuration settings.
- **"📂 Restore Backup (ZIP)" Button**: Restores accounts and data from a uploaded backup ZIP file.
- **"🧙 Re-launch Setup Wizard" Button**: Opens the welcome wizard without clearing existing data.
- **"🔧 Fix Inconsistent Types" Button**: Maintenance tool fixing mismatched category and transaction types.
- **"🧹 Clean Up Orphan Recurrences" Button**: Removes leftover expected transactions whose parent template was deleted.
- **"🔄 Convert 0€ Transactions to Skipped" Button**: Converts zero-amount expected transactions to skipped status automatically.
- **"⚠️ Clear Database" Button (Red)**: Critical action resetting the entire SQLite database after confirmation.

---

### 💾 7. Automatic Backups (Auto-Backup)

- **"Enable Automated Backups" Toggle**: Activates background periodic backup creation.
- **"Backup Frequency" Dropdown**: Daily, Weekly, or Monthly.
- **"Maximum Kept Backups" Dropdown** (3, 5, 10, or 20): Defines rolling backup retention policies.
- **"▶️ Trigger Auto-Backup Now" Button**: Immediately creates a backup snapshot in `data/backups/`.

---

### 🤖 8. Auto-Pilot Settings

- **Operational Mode**: Toggle between **Monitoring Mode** (suggestions and proposed labels) and **Active Mode** (autonomous reconciliation and recording of high-certainty transactions).
- **Maximum Amount Limit per Autonomous Action**: Sets a financial ceiling above which any transaction is routed to the Review Queue.
- **Reconciliation Confidence Threshold**: Configures the certainty percentage required (e.g., 85%) before auto-reconciling statement matches.
- **Budget Smoothing Period (EMA)**: Adjusts the exponential moving average window (3 to 6 months) for budget recalibration advice.

---

### 🔐 9. Bank Sync & Encrypted Vault

- **Master Vault Password Management**: Create or update the master password protecting local encrypted credentials (AES-256).
- **RAM Lock Timeout**: Idle time before purging the decryption key from volatile memory.
- **Background Sync Frequency**: Polling interval for connected accounts (12h, 24h, 48h, or on app launch).

---

### 💼 10. Master Profiles & Multi-Workspace Isolation

- **Create New Profile**: Fully isolates different financial records on the same physical computer (e.g., *Personal*, *Freelance Business*, *Association*).
- **Active Profile Switcher**: Switch between profiles in 1 click without restarting the application.
- **Optional PIN**: Really protects access to the profile's data (enforced by the server), with a recovery code and encrypted backups. See [PIN Security & Backups](16_PROFILE_SECURITY_PIN_AND_BACKUPS.md).

---

### 🔔 11. System Notifications (Phone & Browser)

Enabled in **Settings > General**, per type: statement completed, approval requested in the banking app, failed statement, budget alert, summary. The displayed text is always fixed and generic (for example "New bank statement available."): never a balance, an amount or an account name. Tapping it opens the in-app notification bell, after PIN unlock if a PIN is set.

- **Mobile apps (Android, iOS)**: the app itself checks the server in the background and shows a local notification. No third-party service is involved. The phone must be able to reach the server (local network, VPN or tunnel). On Android the check runs about every 15 minutes; on iOS the system decides when, irregularly.
- **Device token**: the phone receives a token that can only count new notifications and does not extend the PIN session. It is revoked when the PIN is changed or removed, when notifications are turned off or "Forget this server" is used, and it expires after 30 days without use.
- **HTTPS browser (Web Push)**: the server encrypts the notification and sends it through the browser's push service (Google for Chrome and Edge, Mozilla for Firefox, Apple for Safari). That service cannot read the content, but it does relay the message. On iPhone, the site must first be added to the home screen.
- **Windows app**: no system notifications for now.

### 🛡️ 12. Server behind Cloudflare Access

To reach the server from outside without opening it to the whole Internet, it can sit behind a Cloudflare tunnel protected by Cloudflare Access. The mobile apps connect with a **service token**.

- **In the app**: server connection dialog, "Protected access (Cloudflare Access)" section, paste the token's client ID and secret. They are only sent to the server they were entered for, and only over HTTPS. Background notifications use them too.
- **On Cloudflare**: a "Self-hosted" Access application on the server's address, with a "Service Auth" rule that allows this token. In the application's advanced settings (CORS), turn on **"Bypass OPTIONS requests to origin"**: without it the mobile app cannot connect, because before each call the phone sends a check request that cannot carry the token. These check requests give access to no data.
- **On the server**: add the public address to the `SESTERIX_ALLOWED_HOSTS` environment variable (for example `SESTERIX_ALLOWED_HOSTS=sesterix.example.com`). Otherwise the server refuses requests arriving under that name (DNS rebinding protection). Installations made before the rename can keep the old `OMNIBANK_ALLOWED_HOSTS` variable.
- **Browser**: the same application can also have an "Allow" rule with your address (sign-in with Google or with a code sent by email). Nothing has to be entered in the web app: Cloudflare asks for sign-in when the page opens. When the Access session expires, the page reloads by itself and goes through sign-in again.
- **Limit**: on mobile, downloading a backup and the CSV export open in the phone's browser, which does not have the token: they do not work behind Cloudflare Access.
