## Project

**OmniBank Local**

Local-first personal finance app with optional AI assistant (Ollama). Zero cloud — SQLite DB lives on-device, everything runs offline. Modern mobile-first UI wrapping spreadsheet-level financial control. Supports Organisation Mode for small teams/associations under a paid license key.

Target: Privacy-conscious individuals; French associations/CSE needing lightweight shared finance tools without external hosting costs or privacy tradeoffs.

**Core Value:** Financial data sovereignty — your records never leave your machine — while still getting intelligent decision support from a local LLM (RAG chat, smart categorisation, trend analysis) entirely offline.

### Constraints

- **Privacy**: No external API calls beyond user-configured Ollama endpoint — zero telemetry, zero tracking
- **Language**: French primary language throughout; English translation mandatory for every new i18n key
- **Accounting precision**: Round-trip CSV benchmark must pass exactly against reference image — decimal accuracy is non-negotiable
- **Debug logs**: Write backend and frontend debug output in French.
- **LLM prompts**: System prompts for Ollama must be English for function calling stability; response language injected dynamically by backend
- **UI Reactivity (Zero F5)**: L'application doit être 100% réactive. Aucun rechargement manuel de page (F5) ne doit jamais être nécessaire lors de l'utilisation de l'application (les vues doivent s'actualiser automatiquement via événements DOM `CustomEvent`, hooks d'actions ou `visibilitychange`).
- **Parité de rendu (Navigation vs F5)**: Toute vue ou calcul modifié doit impérativement respecter la parité stricte : après avoir navigué sur différentes pages de l'application, noter les valeurs affichées (KPIs, soldes, reste à vivre, jauges), recharger la page avec F5 (cold start) et vérifier que les valeurs restent 100% identiques (zéro divergence entre cache/mémoire en session et recalcul à froid).

## Technology Stack

| Layer | Technology | Notes |
|-------|-----------|-------|
| Backend | Python FastAPI + Uvicorn | uvloop/httptools under Docker |
| ORM | SQLAlchemy + SQLite | 30s busy timeout, PRAGMAs tuned |
| Data | Pandas | CSV parsing only |
| Frontend | React + TypeScript + Vite | Storybook for component development and interaction tests |
| Desktop | Tauri 2.x (Rust) | PyInstaller --onedir bundle |
| AI | Ollama local API | Auto-detect via /api/tags |
| Container | Docker + Nginx | SSE streaming via X-Accel-Buffering: no |
| I18n | JSON (fr.json, en.json) | UTF-8-sig BOM, Python-side writes only |

## Development and planning

- Preserve existing frontend behavior when changing React views. Use Storybook for component development and interaction checks.
- Keep SQLite as the local-first database.
- See the [Auto-Pilot roadmap](docs/AUTO_PILOT_ROADMAP.md) and [frontend migration progress](MIGRATION_PROGRESS.md) for project planning and implementation history.

## Conventions

**IMPORTANT (user rule):** NEVER automatically commit changes. Always wait for explicit user instruction before committing to git.

- **Changelog (`CHANGELOG.md`)** : Doit toujours être rédigé en anglais, concis et orienté utilisateur (fonctionnalités visibles et bugs corrigés perceptibles). Dès que la section `[Unreleased]` devient trop volumineuse (au-delà de 20-30 lignes), elle doit être obligatoirement condensée et synthétisée par grands piliers d'usage, en éliminant les micro-détails d'implémentation.
- **GitHub Releases** : Les notes détaillées et techniques exhaustives (formules, architecture, micro-correctifs) doivent être intégrées dans les notes de release GitHub lors de la publication, et non surcharger le changelog.
- **Procédure de Release Officielle (`docs/BUILD_GUIDE.md`)** : Une release ne se limite JAMAIS à un simple bump/tag git sur `dev`. Elle doit obligatoirement respecter l'intégralité du processus décrit dans `docs/BUILD_GUIDE.md` (idéalement via `.\scripts\release.ps1 -Version "X.Y.Z" -Notes "..."`) :
  1. Synchroniser `README.md` (badges de version et sections nouveautés FR & EN).
  2. Compiler et valider le sidecar PyInstaller (`scripts/build_sidecar_onedir.ps1` + smoke test health check).
  3. Compiler le paquet MSI avec Tauri (`npx tauri build`) et exécuter le smoke test d'extraction administrative (`scripts/test_msi_smoke.ps1`).
  4. Signer numériquement le MSI (`scripts/gen-keys`) et injecter la signature base64 dans `latest-v2.json` (sans BOM). `latest.json` ne sert qu'aux versions ≤ 1.21.1 : figé après la bascule (`scripts/updater_bridge_freeze.ps1`, voir `docs/BUILD_GUIDE.md`).
  5. Commiter, tagger et pousser sur `main`.
  6. Créer la release GitHub avec le binaire `.msi` téléversé via `gh release create`.
  7. Builder et pousser l'image Docker (`aschefr/sesterix:X.Y.Z` et `:latest`, plus `aschefr/omnibank-local` jusqu'à fin mars 2027).
