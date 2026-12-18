# 🔒 Documentation Page: Profile Security (PIN) & Encrypted Backups

Each master profile can be protected by an **optional PIN**. This page explains what the PIN protects, how to recover from a forgotten PIN, and how backups handle protected profiles.

---

## 🎯 1. What the PIN protects

A profile **without a PIN** stays freely accessible, as before.

A profile **with a PIN**:
- **Blocks data access on the server**: until the PIN is entered, the server refuses to read or change the profile's data (transactions, accounts, attachments, exports…). It is not just a screen drawn over the app: another tab, another browser or the mobile app is refused too.
- **Really locks**: the *Lock session* button and the inactivity auto-lock cut access on the server. The PIN is also asked again after a server restart, or after 24 hours without use.
- **Resists repeated guesses**: after **5 wrong PINs**, you must wait **5 minutes**, even with the right PIN; after 5 more mistakes, **30 minutes**; then **24 hours** for each further series of 5. Trying all 10,000 combinations of a 4-digit PIN would take years. A PIN of **6 digits or more** is still recommended. If someone locked your profile by guessing PINs, restarting the server lifts the lock.

> [!IMPORTANT]
> **Know the limit:** the PIN protects access *through the app*. The data files on the server's disk are not encrypted. On a shared computer, the real protection of the files comes from Windows accounts (each user has their own account and data folder).
>
> In **shared mode**, data lives in `C:\ProgramData\Sesterix` (`C:\ProgramData\OmniBank` for an installation made before the rename), a folder often readable by every user of the computer.

---

## 👥 Several people at the same time

Each device keeps its own profile: a household can share one server, each person on their own profile, with transfers followed between profiles.
- A new device asks which profile to use when there are several.
- A protected profile always asks for its PIN, and each profile keeps its own unlocked session.
- Switching profiles no longer locks the other profile's vault: its scheduled statements keep running.
- Restoring a backup of **all profiles** is refused while another device uses another profile, since it closes every profile.

> [!TIP]
> Put a PIN on each shared profile, so nobody opens someone else's.

---

## 🐳 Docker server: what to know

On Docker (Unraid, NAS…), Sesterix has no account and no password by default.

- **Without a PIN, everything is open**: any device that reaches port `8434` can read and change a profile that has no PIN. Put a PIN on each profile as soon as other people or devices share the network.
- **`SESTERIX_PASSWORD`** adds a password the browser asks for before showing the app. On an `http://` address, this password travels in clear over the network: it does not replace the PIN.
- **From outside your home**: never forward port `8434` on your router. Use an encrypted (`https://`) access: a VPN (Tailscale, WireGuard…) or a reverse proxy with a certificate (Nginx Proxy Manager, Caddy, Traefik…), **and** keep a PIN on each profile. Add the domain name you use to `SESTERIX_ALLOWED_HOSTS`, otherwise Sesterix refuses the request.
- **Engine account**: the engine does not run as root but as the `sesterix` account (ids `1000:1000`). At start-up, the data folder is handed over to it automatically, including one from a previous version. `PUID` and `PGID` choose other ids (for example `99` and `100` on Unraid). If the folder cannot be handed over (an NFS or SMB share that refuses ownership changes), the engine starts as root as before and says so in the container logs.

---

## ⚙️ 2. Set, change or remove the PIN

In **Settings → Master profiles**, on the active profile:
- **🔒 PIN**: set, change (the current PIN is required) or remove the PIN.
- **🗝️ Recovery code**: generate a new recovery code (the current PIN is required; the old code stops working).

Only the **currently active** profile can manage its PIN.

---

## 🗝️ 3. The recovery code

Each time a PIN is created or changed, OmniBank shows a 16-character recovery code **only once**, for example `JZNG-KKY3-DAJZ-6EVL`.

**Write it down and keep it somewhere safe** (password manager, paper kept away…). It is used to:
1. **Reset a forgotten PIN** from the lock screen;
2. **Restore this profile on another machine** from a global backup.

Upper/lower case, spaces and dashes don't matter when typing it.

> [!WARNING]
> A profile protected before this version has no recovery code yet. A ⚠️ warning then appears on its card: click **🗝️ Create a recovery code**.

---

## 🆘 4. Forgotten PIN

### With the recovery code
1. On the lock screen, choose the profile then click **Code PIN oublié ?** (forgotten PIN).
2. Enter the recovery code.
3. Enter a new PIN, or leave the field empty to **remove** the protection.
4. A **new** recovery code is shown: write it down, the old one no longer works.

### Without the recovery code (server-side fallback)
On the machine hosting OmniBank, in the application folder:

```bash
python -m app.reset_pin              # list protected profiles
python -m app.reset_pin <profile_id> # remove this profile's PIN
```

With Docker:

```bash
docker exec -u sesterix -it <container> python -m app.reset_pin <profile_id>
```

The profile's data is not changed and OmniBank does not need to be restarted.

> [!WARNING]
> This command restores access to the profile, but **not** to encrypted global backups made with the old PIN (see § 5). They stay readable with the old recovery code if it turns up.

---

## 📦 5. Global backups and protected profiles

The global backup (**📦 Backup all profiles**) and the **automatic backup** contain every profile:
- profiles **without a PIN** are stored normally;
- profiles **with a PIN** are **encrypted**: without their PIN or recovery code, their content is unreadable.

The backup **asks for no PIN**: it works even while profiles are locked (for example on a shared computer where everyone has their own profile).

### Restoring a global backup
With **📂 Restore all profiles**, OmniBank asks for the code of each protected profile:

| Situation | Code to enter |
| :--- | :--- |
| Restoring on **the same server** | The profile's **PIN** (or its recovery code) |
| Restoring on **another machine** | The **recovery code**, then a **new PIN** for this profile |
| Field left **empty** | The profile is **skipped**: its current data on this server is kept |

Other profiles are restored normally. Profiles present on the server but missing from the archive are kept.

> [!NOTE]
> **Why isn't the PIN enough on another machine?** A 4-digit PIN has only 10,000 combinations. On the server, the attempt limit protects it, but a copy of the backup file could be attacked offline in minutes. The archive therefore only contains the key protected by the **recovery code** (practically impossible to guess); the PIN-protected key never leaves the server.

### Good to know
- **Changing the PIN** does not make older backups unreadable: they open with the new PIN.
- **Profile protected before this version**: it has no encryption key yet. It is **left out** of global backups (a message says so) until it is **unlocked once** with its PIN.
- **Older automatic backups** (before this version) contain everything unencrypted. They can only be downloaded if no other profile has a PIN, and disappear through automatic rotation.
- **Single-profile backup** (💾 *Download Full Backup*): it covers the active, already unlocked profile and is not encrypted. Keep it somewhere safe.

---

## 🛠️ 6. Technical details

- **Sessions**: unlocking a profile creates a server-side session (`app/services/pin_session.py`), sent via the `X-OmniBank-Session` header or an `omni_session` cookie (HttpOnly, SameSite=Strict). EventSource streams and downloads use a single-use ticket valid for 60 s (`?omni_ticket=`), so the token never appears in access logs. A middleware (`pin_session_guard` in `app/main.py`) rejects `/api/*` and `/uploads/*` requests for a protected active profile with `401` `{"code": "pin_required"}`; only a few endpoints stay open (health, version, profile list, unlock, recovery).
- **Secret storage** (`data/profiles.json`): PIN and recovery code are hashed (PBKDF2-SHA256, 100,000 iterations, random salt).
- **Backup encryption** (`app/services/backup_crypto.py`): for each protected profile, an X25519 key pair paired with an ML-KEM-768 key pair (post-quantum, FIPS 203 standard). The private key (X25519 + ML-KEM seed) is wrapped with AES-256-GCM by the PIN (slot kept on the server only) and by the recovery code (slot included in archives), using PBKDF2-SHA256 with 200,000 iterations. Each profile is encrypted with AES-256-GCM using a key derived (HKDF-SHA256) from both shared secrets: an ephemeral X25519 exchange and an ML-KEM-768 encapsulation. Reading an archive would require breaking both.
- **Older keys**: a key created before the hybrid version (X25519 only, profiles encrypted in format 1) becomes hybrid when the recovery code is regenerated or the PIN is changed. Its X25519 part does not change, so archives already written stay readable.
- **Archive format** (`app/services/backup_archive.py`): `sesterix_backup.json` (manifest, format 2), `profiles.json` (no PIN hash or PIN slot for protected profiles), files of unprotected profiles, and `encrypted/<profile_id>.omnienc`.
- **API**:
  - `POST /api/profiles/{id}/activate`: switch or unlock; returns `session_token`.
  - `POST /api/profiles/lock`: lock the current session.
  - `POST /api/profiles/{id}/pin/recover`: recovery by code (`recovery_code`, optional `new_pin`).
  - `POST /api/profiles/{id}/pin/recovery-code`: new recovery code (`current_pin`).
  - `POST /api/backup/upload-all`: without a `secrets` field, answers `409` `{"code": "secrets_required", "profiles": [...]}`; with `secrets` (JSON `{profile_id: {"secret", "new_pin"}}`), restores.
