<!-- GSD:project-start source:PROJECT.md -->

## Project

**OmniBank Local**

Local-first personal finance app with optional AI assistant (Ollama). Zero cloud — SQLite DB lives on-device, everything runs offline. Modern mobile-first UI wrapping spreadsheet-level financial control. Supports Organisation Mode for small teams/associations under a paid license key.

Target: Privacy-conscious individuals; French associations/CSE needing lightweight shared finance tools without external hosting costs or privacy tradeoffs.

**Core Value:** Financial data sovereignty — your records never leave your machine — while still getting intelligent decision support from a local LLM (RAG chat, smart categorisation, trend analysis) entirely offline.

### Constraints

- **Privacy**: No external API calls beyond user-configured Ollama endpoint — zero telemetry, zero tracking
- **Language**: French primary language throughout; English translation mandatory for every new i18n key
- **Tech stack**: Python FastAPI backend, vanilla JS frontend, SQLite (SQLAlchemy), Tauri (Rust) desktop wrapper, Chart.js visualisation
- **Accounting precision**: Round-trip CSV benchmark must pass exactly against reference image — decimal accuracy is non-negotiable
- **Debug logs**: Backend/frontend debug output written in French per rule G-04 Construction Plan.yaml
- **LLM prompts**: System prompts for Ollama must be English for function calling stability; response language injected dynamically by backend
- **UI Reactivity (Zero F5)**: L'application doit être 100% réactive. Aucun rechargement manuel de page (F5) ne doit jamais être nécessaire lors de l'utilisation de l'application (les vues doivent s'actualiser automatiquement via événements DOM `CustomEvent`, hooks d'actions ou `visibilitychange`).
- **Parité de rendu (Navigation vs F5)**: Toute vue ou calcul modifié doit impérativement respecter la parité stricte : après avoir navigué sur différentes pages de l'application, noter les valeurs affichées (KPIs, soldes, reste à vivre, jauges), recharger la page avec F5 (cold start) et vérifier que les valeurs restent 100% identiques (zéro divergence entre cache/mémoire en session et recalcul à froid).

<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->

## Technology Stack

## Current Stack (Production)

| Layer | Technology | Notes |
|-------|-----------|-------|
| Backend | Python FastAPI + Uvicorn | uvloop/httptools under Docker |
| ORM | SQLAlchemy + SQLite | 30s busy timeout, PRAGMAs tuned |
| Data | Pandas | CSV parsing only |
| Frontend | Vanilla HTML5/CSS3/JS | Chart.js, VirtualTable for large data |
| Desktop | Tauri 2.x (Rust) | PyInstaller --onedir bundle |
| AI | Ollama local API | Auto-detect via /api/tags |
| Container | Docker + Nginx | SSE streaming via X-Accel-Buffering: no |
| I18n | JSON (fr.json, en.json) | UTF-8-sig BOM, Python-side writes only |

## What NOT to introduce next phase

- Migrate the frontend incrementally with React, TypeScript and Vite. Use Storybook for component development and keep existing vanilla JS views working during the transition.
- No Postgres migration — SQLite sufficient for local-first

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

**IMPORTANT (user rule):** NEVER automatically commit changes. Always wait for explicit user instruction before committing to git.

- **Changelog (`CHANGELOG.md`)** : Doit toujours être rédigé en anglais, concis et orienté utilisateur (fonctionnalités visibles et bugs corrigés perceptibles). Dès que la section `[Unreleased]` devient trop volumineuse (au-delà de 20-30 lignes), elle doit être obligatoirement condensée et synthétisée par grands piliers d'usage, en éliminant les micro-détails d'implémentation.
- **GitHub Releases** : Les notes détaillées et techniques exhaustives (formules, architecture, micro-correctifs) doivent être intégrées dans les notes de release GitHub lors de la publication, et non surcharger le changelog.
- **Procédure de Release Officielle (`docs/BUILD_GUIDE.md`)** : Une release ne se limite JAMAIS à un simple bump/tag git sur `dev`. Elle doit obligatoirement respecter l'intégralité du processus décrit dans `docs/BUILD_GUIDE.md` (idéalement via `.\scripts\release.ps1 -Version "X.Y.Z" -Notes "..."`) :
  1. Synchroniser `README.md` (badges de version et sections nouveautés FR & EN).
  2. Compiler et valider le sidecar PyInstaller (`scripts/build_sidecar_onedir.ps1` + smoke test health check).
  3. Compiler le paquet MSI avec Tauri (`npx tauri build`) et exécuter le smoke test d'extraction administrative (`scripts/test_msi_smoke.ps1`).
  4. Signer numériquement le MSI (`scripts/gen-keys`) et injecter la signature base64 dans `latest.json` (sans BOM).
  5. Commiter, tagger et pousser sur `main`.
  6. Créer la release GitHub avec le binaire `.msi` téléversé via `gh release create`.
  7. Builder et pousser l'image Docker (`aschefr/omnibank-local:X.Y.Z` et `:latest`).
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:

- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
