# 📦 OmniBank — Guide de Build MSI (Windows Desktop)

> Ce document décrit le processus complet de packaging d'OmniBank en application Windows Desktop
> via **Tauri 2.0** + **PyInstaller**. À utiliser comme référence pour les futures versions.

---

## Table des matières

1. [Architecture](#architecture)
2. [Prérequis](#prérequis)
3. [Structure des fichiers](#structure-des-fichiers)
4. [Étape 1 — Build du Sidecar (PyInstaller)](#étape-1--build-du-sidecar-pyinstaller)
5. [Étape 2 — Build du MSI (Tauri)](#étape-2--build-du-msi-tauri)
6. [Signature et Clés (Updater)](#signature-et-clés-updater)
7. [Mise à jour (nouvelle version)](#mise-à-jour-nouvelle-version)
8. [Fonctionnement interne](#fonctionnement-interne)
9. [Problèmes connus et solutions](#problèmes-connus-et-solutions)
10. [Commandes rapides](#commandes-rapides)

---

## Architecture

```
┌──────────────────────────────────────────────────────┐
│  Sesterix.exe (Tauri / Rust)                         │
│  ├── Spawne sesterix-moteur.exe au démarrage            │
│  ├── Affiche WebView → http://127.0.0.1:8434         │
│  ├── Vérifie les mises à jour (3s après démarrage)   │
│  └── Tue sesterix-moteur.exe à la fermeture             │
├──────────────────────────────────────────────────────┤
│  sesterix-moteur.exe (PyInstaller / Python)             │
│  ├── Serveur FastAPI sur le port 8434                │
│  ├── Sert les fichiers statiques (bundled)           │
│  └── Lit/écrit dans %APPDATA%/OmniBank/              │
├──────────────────────────────────────────────────────┤
│  %APPDATA%/OmniBank/                                 │
│  ├── omnibank.db          (SQLite)                   │
│  └── uploads/             (fichiers utilisateur)     │
└──────────────────────────────────────────────────────┘
```

**Point clé** : les données utilisateur sont dans `%APPDATA%/OmniBank/`,
**jamais** dans le répertoire d'installation (`C:\Program Files\Sesterix\`).
Cela garantit la persistance lors des mises à jour/réinstallations.

---

## Prérequis

| Outil | Version testée | Installation |
|-------|---------------|-------------|
| **Python** | 3.14 | `python.org` |
| **Rust** | 1.95+ | `rustup.rs` |
| **Node.js** | 20+ | `nodejs.org` |
| **PyInstaller** | 6.20+ | `pip install pyinstaller` |
| **Tauri CLI** | 2.x | Via `package.json` (`npx tauri`) |
| **rsign2** | 0.6+ | `cargo install rsign2` (optionnel, remplace par `scripts/gen-keys`) |

### ⚠️ IMPORTANT — Dépendances Python

PyInstaller utilise le **Python global** (pas le venv). Toutes les dépendances
doivent être installées **dans le Python global** :

```powershell
pip install -r requirements.txt
pip install pyinstaller
```

Si PyInstaller produit un exe de **~9 MB** au lieu de **~50 MB**, c'est que les
dépendances ne sont pas dans le Python global → **le sidecar crashera**.

**Vérification rapide** :
```powershell
python -c "import uvicorn; print('OK')"
# Si ModuleNotFoundError → pip install -r requirements.txt
```

---

## Structure des fichiers

```
OmniBank-Local/
├── app/                          # Backend FastAPI
│   ├── main.py                   # App FastAPI (PyInstaller-aware)
│   ├── database.py               # Paths dynamiques (%APPDATA% ou ./data/)
│   └── routers/                  # Routes API
├── static/                       # Frontend (HTML/CSS/JS)
├── run_server.py                 # Point d'entrée PyInstaller
├── package.json                  # Deps npm (Tauri CLI + plugins)
├── latest-v2.json                # Manifeste updater lu à partir de la 1.21.2 (GitHub)
├── latest.json                   # Manifeste updater des versions ≤ 1.21.1 (figé après la bascule)
├── scripts/
│   ├── build_sidecar_onedir.ps1  # Script de build PyInstaller (--onedir spec)
│   ├── test_msi_smoke.ps1        # Validation automatisee MSI par extraction administrative
│   ├── release.ps1               # Script de release automatise (build+smoke tests+sign+push)
│   ├── packaging/
│   │   └── sesterix-moteur.spec     # Specification PyInstaller versionnee (assets & hidden imports)
│   └── gen-keys/                 # Outil Rust de signature (remplace rsign2)
│       ├── src/main.rs
│       └── Cargo.toml
└── src-tauri/
    ├── tauri.conf.json           # Configuration Tauri (version, updater, etc.)
    ├── Cargo.toml                # Dependances Rust (version fixe a 1.0.0)
    ├── build.rs                  # Build hook
    ├── src/
    │   └── main.rs               # Launcher Rust (spawn + kill + update + dialog)
    ├── capabilities/
    │   └── default.json          # Permissions (shell, updater, app, dialog)
    ├── icons/                    # Icones (32px, 128px, 256px, ICO)
    ├── resources/                # Sidecar et assets embarques (PyInstaller --onedir)
    │   └── sesterix-moteur/
    ├── .tauri-private-key        # Cle privee updater (gitignored, NE PAS PERDRE)
    └── .tauri-public-key         # Cle publique updater
```

---

## Étape 1 — Build du Sidecar (PyInstaller spec & --onedir)

Le script `scripts/build_sidecar_onedir.ps1` utilise la spécification versionnée `scripts/packaging/sesterix-moteur.spec` :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build_sidecar_onedir.ps1
```

### Ce que fait le script :

1. Appelle PyInstaller avec le fichier spec versionné `scripts/packaging/sesterix-moteur.spec` en mode `--onedir`
2. Inclut les fichiers statiques (`static/`) ainsi que les presets et templates critiques
3. Déclare tous les imports dynamiques nécessaires (uvicorn, fastapi, starlette, sqlalchemy, etc.)
4. Copie le dossier complet dans `src-tauri/resources/sesterix-moteur/`
5. **Smoke Test Sidecar automatique (Étape 4/4)** : Démarre le sidecar compilé en arrière-plan, vérifie la réponse HTTP 200 sur `http://127.0.0.1:8434/api/health`, et stoppe le build en cas de crash ou d'erreur.

### Vérification manuelle du sidecar

```powershell
# Lancer le sidecar manuellement
.\src-tauri\resources\sesterix-moteur\sesterix-moteur.exe

# Dans un autre terminal, tester
Invoke-WebRequest http://127.0.0.1:8434/api/health
# Attendu : {"status":"ok"}
```

---

## Étape 2 — Build du MSI (Tauri)

```powershell
npx tauri build
```

### Ce que fait la commande :

1. Compile le code Rust (`src-tauri/src/main.rs`) en mode release
2. Empaquette le dossier sidecar `src-tauri/resources/sesterix-moteur` + les icônes
3. Génère le MSI via **WiX Toolset** (téléchargé automatiquement)
4. Produit : `src-tauri/target/release/bundle/msi/OmniBank_X.Y.Z_x64_fr-FR.msi`

---

## Étape 2b — Smoke Test Automatisé du MSI (Extraction sans installation)

Afin d'éviter tout binaire défectueux ou asset manquant dans l'archive WiX finale (incident 1.1.6), le script `scripts/test_msi_smoke.ps1` vérifie l'intégrité réelle du MSI :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\test_msi_smoke.ps1 "src-tauri\target\release\bundle\msi\OmniBank_X.Y.Z_x64_fr-FR.msi"
```

### Ce que fait ce Smoke Test MSI :

1. **Extraction administrative** : Décompresse le MSI dans un dossier temporaire via `msiexec /a ... /qn TARGETDIR=...` (sans nécessiter de droits administrateur ni installer l'app).
2. **Exécution du binaire embarqué** : Démarre `sesterix-moteur.exe` directement depuis les fichiers extraits du MSI.
3. **Health Check HTTP** : Interroge `http://127.0.0.1:8434/api/health`.
4. **Verdict & Nettoyage** : Si le binaire extrait crashe ou timeout, le script affiche la stacktrace stderr et interrompt toute tentative de publication. Si le test réussit, il nettoie les fichiers temporaires et certifie le MSI à 100%.

### Résultat attendu

| Fichier | Taille typique |
|---------|---------------|
| `sesterix-moteur.exe` (sidecar) | ~50 MB |
| `Sesterix.exe` (Tauri wrapper) | ~15 MB |
| `OmniBank_*.msi` (installateur) | ~55 MB |

---

## Signature et Clés (Updater)

Le système de mise à jour Tauri utilise **minisign** pour signer les MSI.
L'app vérifie la signature avant d'installer une mise à jour.

> ⚠️ **DÉCOUVERTE CRITIQUE** : Tauri stocke et vérifie les clés/signatures
> en **base64(contenu_minisign_complet)**. Le format brut minisign
> (tel que produit par rsign2 ou py-minisign) est **INCOMPATIBLE**.
> Ne JAMAIS utiliser rsign2 directement pour la signature.

### Format attendu par Tauri

```
Tauri interne:
  pubkey     = base64( "untrusted comment: ...\n<raw_pubkey_b64>\n" )
  signature  = base64( "untrusted comment: ...\n<raw_sig_b64>\ntrusted comment: ...\n<comment_sig_b64>\n" )

rsign2 brut (INCOMPATIBLE):
  pubkey     = "<raw_pubkey_b64>"
  signature  = "untrusted comment: ...\n<raw_sig_b64>\ntrusted comment: ...\n..."
```

### Outil de signature : `scripts/gen-keys`

Un outil Rust custom utilise la **même version exacte** de la crate `minisign`
que `tauri-cli` (v0.7.3), garantissant la compatibilité.

> 🔐 **Rotation 2026-12** : l'ancienne clé (`src-tauri/.tauri-private-key`, mot de passe vide) est
> exposée dans l'historique git public (voir `docs/security-review-2026-12.md`, H1). La nouvelle clé
> est chiffrée par un mot de passe et rangée **hors du dépôt**, dans le dossier `.secrets\sesterix-updater\` voisin du dossier du projet
> (`updater.key`, `updater.pub`, `updater.pub.b64`, `password.txt`). `release.ps1` choisit la clé tout seul :
> celle dont la clé publique était dans la release précédente (seule acceptée par les copies installées),
> puis vérifie la signature avant de publier. La première release après la rotation est donc signée
> avec l'ancienne clé et embarque la nouvelle clé publique ; les suivantes utilisent la nouvelle.
> Une copie qui saute cette release de transition devra réinstaller le MSI à la main.

Le mot de passe passe par la variable d'environnement `SESTERIX_UPDATER_KEY_PASSWORD`
(jamais en argument). Sans elle, l'outil utilise un mot de passe vide : ancienne clé seulement.

**Générer des clés** (hors de tout dépôt git ; refuse d'écraser une clé existante) :
```powershell
cd scripts\gen-keys
$env:SESTERIX_UPDATER_KEY_PASSWORD = "<mot de passe de 20 caractères ou plus>"
cargo run --release -- generate "..\..\..\.secrets\sesterix-updater"
# Produit : updater.key (chiffrée), updater.pub, updater.pub.b64 (à mettre dans tauri.conf.json)
```

**Signer puis vérifier un MSI** :
```powershell
cd scripts\gen-keys
.\target\release\gen-tauri-keys.exe sign <msi> <clé privée>        # mot de passe : variable ci-dessus
.\target\release\gen-tauri-keys.exe verify <msi> <msi>.sig <clé publique (fichier minisign)>
# sign produit le .sig et affiche la signature base64 pour latest.json
```

### Après génération de clés

1. Ne rien copier dans le dépôt : les clés restent dans `.secrets\sesterix-updater\`.
2. Mettre le contenu de `updater.pub.b64` dans `tauri.conf.json` :

```json
{
  "plugins": {
    "updater": {
      "pubkey": "dW50cnVzd...(base64 de la pubkey box complète)..."
    }
  }
}
```

### Pourquoi pas rsign2 ni `tauri signer` ?

| Outil | Problème |
|-------|----------|
| `rsign2` | Produit du minisign brut. Tauri attend base64(minisign). Incompatible. |
| `tauri signer generate` | Utilise `rpassword` qui bloque (lit console Windows, pas stdin). Impossible à automatiser. |
| `tauri signer sign` | Même problème rpassword. Bloque indéfiniment même avec `TAURI_SIGNING_PRIVATE_KEY_PASSWORD=""`. |
| `py-minisign` | Format de fichier incompatible avec minisign Rust. |
| **`scripts/gen-keys`** ✅ | Utilise `minisign 0.7.3` (même que tauri-cli). Pas de rpassword. Fonctionne. |

### Fichier latest.json

Le champ `"signature"` doit contenir la **signature base64** (PAS le contenu
brut du .sig, mais son encodage base64 complet) :

```json
{
  "version": "X.Y.Z",
  "platforms": {
    "windows-x86_64": {
      "signature": "dW50cnVzd...(base64 du contenu .sig complet)...",
      "url": "https://github.com/Aschefr/Sesterix/releases/download/vX.Y.Z/Sesterix_X.Y.Z_x64_fr-FR.msi"
    }
  }
}
```

### Sécurité des clés

| Fichier | Localisation | Git | Notes |
|---------|-------------|-----|-------|
| **Clé privée** | `..\.secrets\sesterix-updater\updater.key` + `password.txt` (à côté du dossier du projet) | ❌ hors dépôt (à sauvegarder) | **NE PAS PERDRE** — si perdue, impossible de signer les futures mises à jour |
| **Clé publique** | `.secrets\sesterix-updater\updater.pub.b64` | ✅ copiée dans `tauri.conf.json` | |
| Ancienne clé (avant 2026-12) | `src-tauri/.tauri-private-key` | ❌ gitignored, mais **publique dans l'historique** | Sert à la release de transition (1.21.0) et à la bascule de `latest.json` (« Pont vers la nouvelle clé ») |

### Pont vers la nouvelle clé de mise à jour (décembre 2026)

Toutes les versions jusqu'à la 1.21.1 lisent `latest.json`. Celles jusqu'à la 1.20.1 (depuis la 1.0.3) ne font confiance qu'à l'**ancienne** clé, la 1.21.0 et la 1.21.1 qu'à la **nouvelle**, et `latest.json` ne porte qu'une signature. Le pont :

1. **1.21.2** lit `latest-v2.json` seulement (`plugins.updater.endpoints`), jamais `latest.json`. `release.ps1` écrit `latest-v2.json` à chaque sortie.
2. **Transition (environ 2 semaines)** : `release.ps1` écrit aussi `latest.json`, avec la nouvelle clé : la 1.21.0 et la 1.21.1 passent à la 1.21.2. Les versions ≤ 1.20.1 affichent encore « Erreur de mise a jour » si l'on accepte la mise à jour (et leur moteur reste arrêté jusqu'au redémarrage de l'appli).
3. **Bascule**, une seule fois, depuis `main` : `.\scripts\updater_bridge_freeze.ps1` (essai à blanc : `-DryRun`). Le script télécharge le MSI de la version proposée par `latest-v2.json`, vérifie qu'il est identique à celui de GitHub, le signe avec l'ancienne clé (`src-tauri/.tauri-private-key`), contrôle la signature avec la clé publique des versions 1.0.3 à 1.20.1, puis écrit `latest.json` et `latest.json.frozen`. Il ne commite ni ne pousse : relire, puis `git add latest.json latest.json.frozen`, commit, `git push origin main --force`.
4. **Après la bascule** : les versions ≤ 1.20.1 installent seules cette version, puis suivent `latest-v2.json`. `release.ps1` ne touche plus à `latest.json` (il refuse de publier si `latest.json` a été modifié), et `tests/test_updater_bridge.py` échoue si `latest.json` change. Une copie restée en 1.21.0 ou 1.21.1 doit installer le MSI à la main.

L'ancienne clé est publique dans l'historique git : s'en servir pour la bascule n'ajoute aucun risque, car seules les versions qui lui font déjà confiance lisent `latest.json`.

> ⚠️ **Bootstrap** : Si vous changez les clés de signature, les utilisateurs avec
> l'ancienne clé publique ne pourront pas vérifier les nouvelles mises à jour.
> Ils devront réinstaller manuellement le MSI.

---

## Mise a jour (nouvelle version)

### 📋 Checklist des fichiers à synchroniser avant publication

Avant de lancer un build ou d'exécuter le script de release, vous devez impérativement vérifier et synchroniser la version ainsi que la documentation dans l'ensemble des fichiers suivants :

| Fichier | Modification requise | Rôle & Remarques |
|---------|----------------------|------------------|
| **`package.json`** | `"version": "X.Y.Z"` | Version du package web/npm |
| **`src-tauri/tauri.conf.json`** | `"version": "X.Y.Z"` | Version de l'application desktop Tauri |
| **`CHANGELOG.md`** | `## [X.Y.Z] - YYYY-MM-DD` | Ajouter la section détaillée des changements |
| **`README.md` (🇫🇷 Section)** | Badge + `## 🆕 Dernières Mises à Jour (vX.Y.Z)` | Mettre à jour le badge de version (`img.shields.io`) et insérer le résumé FR |
| **`README.md` (🇺🇸 Section)** | Badge + `## 🆕 Recent Updates (vX.Y.Z)` | Mettre à jour le badge US (`img.shields.io`) et insérer le résumé EN obligatoire |
| **`latest-v2.json`** | `"version": "X.Y.Z"` + signature base64 | Manifeste de l'updater à partir de la 1.21.2 (géré automatiquement par `scripts/release.ps1`) |
| **`latest.json`** | ne plus y toucher après la bascule | Manifeste des versions ≤ 1.21.1 : écrit par `release.ps1` pendant la transition, puis figé par `scripts/updater_bridge_freeze.ps1` (voir « Pont vers la nouvelle clé ») |

> [!IMPORTANT]
> Ne publiez jamais une version sans avoir préalablement synchronisé la version dans `package.json`, `tauri.conf.json`, et le **README.md (badges et nouveautés en FR et EN)**.

---

### Methode automatisee (RECOMMANDEE)

Le script `scripts/release.ps1` automatise les 8 etapes du process :

```powershell
# Release complete (sidecar + MSI + signature + push + GitHub release)
.\scripts\release.ps1 -Version "X.Y.Z" -Notes "Description des changements"

# Release sans rebuild sidecar (UNIQUEMENT si seul le code Rust change. Si le frontend JS/CSS change, NE PAS utiliser cette option car PyInstaller embarque le dossier static/)
.\scripts\release.ps1 -Version "X.Y.Z" -Notes "Description" -SkipSidecar

# Dry run (build + signer sans pousser)
.\scripts\release.ps1 -Version "X.Y.Z" -DryRun
```

Le script effectue dans l'ordre :
1. Pre-flight checks (outils, cle privee, etc.)
2. Bump version dans `package.json` + `tauri.conf.json` (via Python, regle G-07)
3. Build sidecar PyInstaller (`scripts/build_sidecar_onedir.ps1`, sauf `-SkipSidecar`)
3b. **Smoke Test automatisé du sidecar** (`/api/health`)
4. Build MSI via `npx tauri build`
4b. **Smoke Test automatisé du MSI** (`scripts/test_msi_smoke.ps1` via extraction administrative)
5. Signature MSI via `scripts/gen-keys`
6. Mise a jour de `latest-v2.json` avec la signature base64 (et de `latest.json` tant que la bascule n'est pas faite)
7. Git commit + tag + push
8. Creation de la GitHub Release avec upload du MSI
9. Build de l'image Docker (`Dockerfile.standalone`) pour **amd64 et arm64** (`docker buildx --platform linux/amd64,linux/arm64 --push`) et push vers Docker Hub (`aschefr/sesterix`, et aussi `aschefr/omnibank-local` jusqu'à fin mars 2027). Nécessite le magasin d'images containerd de Docker Desktop (`docker info` → `driver-type: io.containerd.snapshotter.v1`).

> [!IMPORTANT]
> Le script commite sur la branche courante mais pousse `main` : lancez-le **depuis `main`**, après avoir ramené `main` au niveau de `dev` (`git checkout main && git merge --ff-only dev`). Lancé depuis `dev`, le tag et `latest-v2.json` ne seraient pas publiés sur `main` et l'auto-update ne verrait pas la version.

> [!NOTE]
> Les images Docker et le sidecar Windows épinglent le trousseau du dépôt de modules woob (`docker/woob-keyring/`). Sur Docker, `docker/check_woob_keyring.py` fait échouer le build s'il manque `gpgv` ou le trousseau. Sur Windows, pas de `gpgv` : `app/services/bank_sync/openpgp_verify.py` vérifie les signatures en Python (RSA et SHA-2 uniquement, tout le reste est refusé), et `tests/test_woob_trust.py` couvre les remplacements posés sur woob : à relancer à chaque changement de version de woob. Après un changement de version majeure de woob, l'URL du dépôt change : récupérer le nouveau `trusted.gpg` sur `updates.woob.tech`, comparer ses empreintes avec `modules/.keys/` du dépôt GitLab de woob, puis renommer les deux fichiers d'après cette URL. Le contenu du fichier `.version` est le `key_update` de `modules.list`. Si woob change de type de clé (autre que RSA), les modules sont refusés et un avertissement apparaît dans les logs : `openpgp_verify.py` doit alors être étendu.

### Methode manuelle (si le script echoue)

```powershell
# 1. Bumper la version (via Python, regle G-07)
python -c "import json; [exec(open(p).read()) or None for p in []]" # voir release.ps1

# 2. Rebuild sidecar (si le backend Python a change)
powershell -ExecutionPolicy Bypass -File .\scripts\build_sidecar.ps1

# 3. Build le MSI
npx tauri build

# 4. Signer le MSI
# (cle et mot de passe : voir « Signature et Clés » ; release.ps1 fait le bon choix tout seul)
.\scripts\gen-keys\target\release\gen-tauri-keys.exe sign `
    src-tauri\target\release\bundle\msi\Sesterix_X.Y.Z_x64_fr-FR.msi `
    <cle privee>
# -> copier la signature base64 affichee dans latest.json

# 5. Mettre a jour latest.json (version, signature base64, url)

# 6. Commit + push
git add -A && git commit -m "release: vX.Y.Z"
git tag -a vX.Y.Z -m "OmniBank vX.Y.Z" && git push origin main --tags

# 7. Creer la GitHub Release avec le MSI
gh release create vX.Y.Z <msi_path> --title "OmniBank vX.Y.Z" --notes "Changelog"
```

> **L'ordre est important** : Le `latest.json` doit etre pushe sur `main`
> **apres** que le MSI soit uploade dans la GitHub Release.

---

## Fonctionnement interne

### Cycle de vie de l'application

```
1. Utilisateur lance Sesterix.exe
2. main.rs → lance resources\sesterix-moteur → lance sesterix-moteur.exe
3. main.rs → boucle health check sur http://127.0.0.1:8434/api/health
   └── 30 tentatives × 500ms = 15s max
4. Dès que le sidecar répond → window.show()
5. 3 secondes apres -> check_for_updates()
   +-- Verifie latest.json sur GitHub
   +-- Si mise a jour disponible -> dialogue natif Windows (OK/Annuler)
   +-- Les erreurs sont affichees via dialogue natif (tauri-plugin-dialog)
6. L'utilisateur interagit avec l'app via la WebView
7. Fermeture → RunEvent::Exit → kill_sidecar()
   ├── child.kill() (API Tauri)
   ├── taskkill /T /F /PID (arbre de processus)
   └── taskkill /F /IM sesterix-moteur.exe (filet de sécurité)
```

### Résolution des chemins (PyInstaller)

`run_server.py` et `app/main.py` utilisent cette logique :

```python
# Fichiers statiques (bundled dans l'exe) :
if getattr(sys, 'frozen', False):
    base_path = sys._MEIPASS        # Dossier temporaire d'extraction PyInstaller
else:
    base_path = os.path.abspath('.') # Dossier de travail (dev)

# Données utilisateur (persistées) :
if getattr(sys, 'frozen', False):
    data_dir = os.path.join(os.environ['APPDATA'], 'OmniBank')
else:
    data_dir = './data/'
```

### Configuration Tauri clé

| Paramètre | Valeur | Rôle |
|-----------|--------|------|
| `app.withGlobalTauri` | `true` | Expose `window.__TAURI__` dans le webview |
| `app.windows[0].visible` | `false` | Fenetre cachee au demarrage (affichee apres health check) |
| `app.windows[0].url` | `http://127.0.0.1:8434` | Pointe vers le sidecar FastAPI |
| `app.windows[0].width` | `1600` | Largeur par defaut |
| `app.windows[0].height` | `900` | Hauteur par defaut |
| `bundle.externalBin` | `["bin/omnibank-api"]` | Declare le sidecar a inclure |
| `bundle.targets` | `["msi", "nsis"]` | Formats d'installateur Windows (voir section ci-dessous) |
| `bundle.windows.wix.language` | `"fr-FR"` | Installateur MSI en francais |
| `bundle.windows.nsis.installMode` | `"perMachine"` | NSIS installe dans `C:\Program Files\` (tous les utilisateurs) |
| `plugins.updater.endpoints` | `[.../Aschefr/Sesterix/main/latest-v2.json, .../Aschefr/OmniBank-Local/main/latest-v2.json]` | Manifeste de mise a jour : le nouveau depot d'abord, l'ancien nom en secours (essayes dans l'ordre). Jamais `latest.json`, même en secours (voir « Pont vers la nouvelle clé ») : `release.ps1` et `tests/test_updater_bridge.py` le refusent. `release.ps1` refuse aussi de publier si `origin` ne vise pas `Aschefr/Sesterix`. |
| `plugins.updater.pubkey` | `dW50cnVzd...` | Cle publique pour verifier les signatures |

#### Deux installateurs Windows

Le build genere **deux** installateurs :

| Fichier | Format | Mode | Emplacement d'installation |
|---------|--------|------|---------------------------|
| `Sesterix_x.y.z_x64_fr-FR.msi` | MSI (WiX) | Per-user | `%LOCALAPPDATA%\OmniBank\` |
| `Sesterix_x.y.z_x64-setup.exe` | NSIS | **Per-machine** | `C:\Program Files\Sesterix\` |

- **MSI** : installation classique par session, sans droits admin.
- **NSIS** : installation pour tous les utilisateurs Windows, **necessite UAC admin**.
  Utiliser le `.exe` pour les organisations multi-sessions.

> **Rollback vers MSI seul** : Si le NSIS pose probleme, modifier `tauri.conf.json` :
> ```json
> "targets": ["msi"]
> ```
> et supprimer le bloc `"nsis": { ... }` dans `bundle.windows`. Puis relancer `npx tauri build`.

### Dependances Rust (`Cargo.toml`)

| Crate | Usage |
|-------|-------|
| `tauri` | Framework desktop |
| `tauri-plugin-shell` | Spawn/kill du sidecar |
| `tauri-plugin-updater` | Auto-update |
| `tauri-plugin-dialog` | Dialogues natifs Windows (confirmation update) |
| `tauri-plugin-window-state` | Sauvegarde/restauration taille et position de la fenêtre |
| `reqwest` | HTTP blocking (health check) |

> **Note** : La version dans `Cargo.toml` est fixe a `1.0.0`. La version reelle
> est dans `tauri.conf.json` et lue via `app.config().version` au runtime.

### Permissions (`capabilities/default.json`)

| Permission | Usage |
|------------|-------|
| `core:default` | Permissions de base Tauri |
| `shell:allow-execute/spawn/kill` | Gestion du sidecar |
| `shell:allow-open` | Ouverture liens externes |
| `updater:default` | Auto-update |
| `core:app:default` | Lecture version app depuis JS |
| `dialog:allow-open` | Explorateur Windows natif (selection dossier mode partage) |

---

## Problèmes connus et solutions

### 1. "No module named 'uvicorn'" au lancement du sidecar

**Cause** : PyInstaller a utilisé un Python qui n'a pas les dépendances installées.
Le venv n'est pas le Python global — PyInstaller utilise `C:\Python314\python.exe`.

**Solution** :
```powershell
pip install -r requirements.txt   # Installer dans le Python GLOBAL
# Puis rebuild le sidecar
```

**Diagnostic** : Si le sidecar fait ~9 MB, les dépendances manquent.
Un build correct produit ~50 MB.

### 2. Processus sesterix-moteur.exe reste après fermeture

**Cause** : PyInstaller crée un arbre de processus (bootstrap.exe → python.exe).
Un simple `kill()` ne tue que le parent, laissant l'enfant orphelin.

**Solution** : Le `main.rs` actuel utilise un triple mécanisme de cleanup :
- `child.kill()` via l'API Tauri
- `taskkill /T /F /PID` pour tuer l'arbre complet (`/T` = tree kill)
- `taskkill /F /IM sesterix-moteur.exe` en filet de sécurité par nom

### 3. La fenêtre ne s'affiche pas (app invisible)

**Cause** : Le sidecar ne démarre pas → le health check timeout → la fenêtre
reste cachée (`visible: false`). Après 15s, elle s'affiche avec une page d'erreur.

**Diagnostic** :
```powershell
# Lancer l'app depuis un terminal pour voir les erreurs
& "C:\Program Files\Sesterix\Sesterix.exe"

# Ou tester le sidecar directement
& "C:\Program Files\Sesterix\sesterix-moteur.exe"
```

### 4. Conflit de port 8434

**Cause** : Un processus sesterix-moteur orphelin (ou omnibank-api, son ancien nom) occupe déjà le port.

**Solution** :
```powershell
Get-Process | Where-Object { $_.ProcessName -like "*omnibank*" } | Stop-Process -Force
```

### 5. `tauri signer generate` bloque sur "Please enter a password"

**Cause** : La commande utilise `rpassword` qui lit depuis la console Windows
(pas stdin). Il est impossible de pipper ou scripter la réponse.

**Solution** : Utiliser `scripts/gen-keys` a la place (voir section [Signature et Cles](#signature-et-cles-updater)).

### 6. "failed to decode base64 secret key" lors de la signature

**Cause** : La clé privée a été générée avec un outil incompatible (py-minisign,
minisign Python, etc.). Le format de la ligne de commentaire ou l'encodage
de la clé diffère du format attendu par rsign2/Tauri.

**Solution** : Régénérer les clés avec `rsign generate -f -W -s ... -p ...`.

### 7. Le `.sig` n'est pas généré par `tauri build`

**Cause** : `TAURI_SIGNING_PRIVATE_KEY` n'est pas propagé correctement par
`npx`. Le bundler WiX ne voit pas la variable d'environnement.

**Solution** : Signer manuellement avec `scripts/gen-keys` apres le build
(voir section [Signature et Cles](#signature-et-cles-updater)).

### 8. Modification des fichiers i18n (fr.json)

**Rappel** : `fr.json` est encodé en UTF-8 avec BOM. Toujours utiliser Python
avec `encoding='utf-8-sig'` pour le modifier. Ne jamais utiliser PowerShell
pour lire/écrire ce fichier.

### 9. Changement de clé publique = rupture de l'updater

**Cause** : La clé publique est compilée dans le binaire de chaque version.
Si les clés sont régénérées, les versions précédemment installées ne pourront
pas vérifier les nouvelles signatures.

**Solution** : Les utilisateurs devront réinstaller manuellement le nouveau MSI.
**Prévention** : Ne JAMAIS perdre la clé privée `.secrets\sesterix-updater\updater.key` ni son mot de passe. Pour changer de clé, suivre la méthode de transition décrite dans « Signature et Clés » (`release.ps1` la gère).

### 10. Badge de version invisible dans le header

**Cause** : Le badge utilisait des couleurs hardcodées (`rgba(255,255,255,...)`).
En thème **light**, le header est blanc → le texte blanc est invisible.

**Solution** : Utiliser les variables CSS du thème :
```html
<!-- ✅ Correct -->
color: var(--text-muted); background: var(--bg-base); border: 1px solid var(--border-color);

<!-- ❌ Incorrect -->
color: rgba(255,255,255,0.7); background: rgba(255,255,255,0.1);
```

**Règle** : Ne JAMAIS utiliser de couleurs hardcodées dans le HTML inline.
Toujours utiliser les `var(--...)` du design system pour supporter light/dark.

### 11. L'updater télécharge mais rien ne se passe (aucune erreur visible)

**Cause** : Les erreurs de `download_and_install()` étaient envoyées dans
`eprintln!()` — invisible dans une app GUI avec `#[windows_subsystem = "windows"]`.

**Solution** : Afficher les erreurs dans le navigateur via `window.eval("alert(...)")` :
```rust
Err(e) => {
    let _ = window.eval(&format!("alert('{}');", e));
}
```

### 12. `tokio::time::sleep` ne compile pas dans Tauri

**Cause** : La crate `tokio` n'est pas directement importable dans un projet
Tauri (elle est ré-exportée via `tauri::async_runtime`). `tokio::time::sleep`
et `tokio::time::Duration` ne sont pas disponibles.

**Solution** : Utiliser `std::thread::sleep(Duration::from_secs(N))` à la place.
Dans le contexte de l'updater (spawned async task), bloquer le thread est acceptable
car c'est une tache en arriere-plan. Pour les dialogues (`tauri-plugin-dialog`),
utiliser `std::thread::spawn` pour eviter de deadlock le runtime async (voir #18).

### 13. L'installeur MSI stalle à "Collecte des informations nécessaires"

**Cause** : `sesterix-moteur.exe` (sidecar) tourne encore quand le MSI essaie de
remplacer les fichiers. Le MSI attend que le fichier soit libéré → stall.

**Solution** : Le callback `on_before_install` de `download_and_install()` doit
appeler `kill_sidecar()` + `taskkill /F /IM sesterix-moteur.exe` avant l'install :
```rust
move || {
    kill_sidecar(&state);
    let _ = Command::new("taskkill").args(["/F", "/IM", "sesterix-moteur.exe"]).output();
    std::thread::sleep(Duration::from_millis(500));
}
```

### 14. Format de signature Tauri = base64(minisign), pas minisign brut

**Cause** : `tauri-plugin-updater` appelle `base64_to_string()` sur **pubkey** ET
**signature** avant de les passer à `minisign-verify`. rsign2 produit du minisign
brut → le décodage base64 échoue ou produit des données corrompues.

**Solution** : Utiliser `scripts/gen-keys` qui produit les clés au format natif
minisign, puis base64-encoder le résultat pour `tauri.conf.json` et `latest.json`.

### 15. Doublons sesterix-moteur.exe après mise à jour

**Cause** : Après un update, `app.restart()` relance l'app mais l'ancien
`sesterix-moteur.exe` n'a pas été tué (ou a survécu au `kill_sidecar()`).
Le nouveau process spawn un 2ème sidecar → doublons.

**Solution** : Au démarrage dans `setup()`, **avant** de spawner le sidecar,
exécuter `taskkill /F /IM sesterix-moteur.exe` pour nettoyer les orphelins :
```rust
// Dans setup(), avant le spawn
let _ = std::process::Command::new("taskkill")
    .args(["/F", "/IM", "sesterix-moteur.exe"])
    .creation_flags(0x08000000)
    .output();
std::thread::sleep(Duration::from_millis(300));
```

---

## Commandes rapides

```powershell
# === RELEASE AUTOMATISE (RECOMMANDE) ===
.\scripts\release.ps1 -Version "X.Y.Z" -Notes "Description"
# Ajouter -SkipSidecar UNIQUEMENT si seul le code Rust change (Pas le frontend, car il est dans le sidecar)
# Ajouter -DryRun pour tester sans git push

# === BUILD COMPLET MANUEL ===
powershell -ExecutionPolicy Bypass -File .\scripts\build_sidecar.ps1
npx tauri build
.\scripts\gen-keys\target\release\gen-tauri-keys.exe sign <msi> <cle privee>   # voir « Signature et Clés »

# === DEV MODE ===
uvicorn app.main:app --host 127.0.0.1 --port 8434 --reload
npx tauri dev

# === NETTOYAGE ===
Get-Process | Where-Object { $_.ProcessName -like "*omnibank*" } | Stop-Process -Force
```

---

### 16. Permission `app:default` not found (Tauri v2)

**Cause** : En Tauri v2, les permissions core sont prefixees `core:`.

**Solution** : Utiliser `"core:app:default"` dans capabilities.

### 17. Le badge version affiche une ancienne version

**Cause** : La version était lue depuis `/api/version` (sidecar Python).
Le sidecar PyInstaller embarque un `package.json` figé au moment du build.
De plus, l'IPC Tauri n'est pas injecté par défaut sur une URL externe
(`http://127.0.0.1:8434`), même avec `withGlobalTauri: true`.

**Solution** : 
1. Ajouter le domaine dans `src-tauri/capabilities/default.json` sous la clé `"remote": { "urls": ["http://127.0.0.1:8434", "http://127.0.0.1:8434/**"] }`. Cela autorise Tauri à injecter le bridge IPC sur cette URL.
2. Utiliser `window.__TAURI_INTERNALS__.invoke('get_app_version')` (ou `window.__TAURI__.core.invoke`) dans le frontend JS pour appeler la commande Rust.

### 18. blocking_show() deadlock dans async task

**Cause** : `blocking_show()` de `tauri-plugin-dialog` bloque le thread courant.
Appele dans un `tauri::async_runtime::spawn`, il bloque un worker tokio et peut
deadlock le runtime async.

**Solution** : Executer le dialogue dans un `std::thread::spawn` separe et
utiliser un `mpsc::channel` pour recuperer le resultat.

### 19. L'auto-update est cassé (Erreur "error decoding response body")

**Cause** : Le plugin updater Tauri utilise `serde_json` qui est strictement conforme à la norme JSON et refuse de parser un fichier JSON contenant un BOM (Byte Order Mark) UTF-8.
Le script `release.ps1` utilisait `Set-Content -Encoding UTF8`, ce qui dans PowerShell 5.1 (Windows) ajoute automatiquement un BOM. Cela corrompait silencieusement le fichier `latest.json` hébergé sur GitHub.

**Solution** : 
Forcer l'écriture sans BOM en utilisant les classes natives .NET dans PowerShell :
```powershell
$utf8NoBom = New-Object System.Text.UTF8Encoding $False
[System.IO.File]::WriteAllText("latest.json", $latestJson, $utf8NoBom)
```

### 20. ⚠️ IMPORTANT — Pas de migration de schéma DB automatique

**Risque** : SQLAlchemy utilise `Base.metadata.create_all()` qui **crée** les tables
manquantes mais **ne modifie jamais** les tables existantes. Si une mise à jour ajoute
une nouvelle colonne à une table existante (ex: `Transaction`, `Account`, `Budget`),
les utilisateurs existants **ne recevront pas** cette colonne → crash ou données manquantes.

**Pourquoi c'est critique** : L'updater Tauri permet de sauter plusieurs versions d'un coup
(ex: v1.0.15 → v1.0.25). Il n'y a pas de migrations incrémentales.

**Aujourd'hui** : Aucune migration n'est nécessaire (pas de changement de schéma récent).

**Si un jour vous devez ajouter/modifier une colonne** :
1. Ajouter un script de migration au démarrage du sidecar (`run_server.py`)
2. Utiliser `ALTER TABLE ... ADD COLUMN` avec `IF NOT EXISTS` (SQLite 3.35+)
3. Ou intégrer **Alembic** pour des migrations versionnées
4. **Tester** en ouvrant une ancienne DB avec le nouveau code

```python
# Exemple de migration manuelle au démarrage (run_server.py) :
from sqlalchemy import text, inspect
def migrate_db(engine):
    insp = inspect(engine)
    cols = [c['name'] for c in insp.get_columns('transactions')]
    with engine.begin() as conn:
        if 'new_column' not in cols:
            conn.execute(text("ALTER TABLE transactions ADD COLUMN new_column TEXT"))
```

### 21. Mise à jour refusée = moteur arrêté (jusqu'à la 1.21.1)

**Symptôme** : après « Echec de la mise a jour » (signature refusée, téléchargement coupé), l'appli affiche « Erreur de chargement » jusqu'à ce qu'on la ferme et la rouvre.

**Cause** : jusqu'à la 1.21.1, `download_and_install` arrêtait le moteur dans le rappel `on_download_finish`, qui passe **avant** la vérification de la signature, et rien ne le relançait en cas d'échec.

**Solution (1.21.2)** : `src-tauri/src/update_flow.rs`. `download()` rend le paquet déjà vérifié, le moteur n'est arrêté qu'ensuite, juste avant `install()`, et il est relancé (puis la fenêtre rechargée) si l'installation échoue. Les tests `cargo test` de ce fichier vérifient l'ordre. Les versions déjà installées gardent le défaut : fermer puis rouvrir l'appli.
