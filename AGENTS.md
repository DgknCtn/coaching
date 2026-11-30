<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Project Location

Working directory: **D:\coaching-tracker** (NOT D:\2026 Student\coaching-tracker — that path has a Windows SWC casing bug that breaks builds).

Note: this Next version ships no `node_modules/next/dist/docs/`; use https://nextjs.org/docs (match the installed major, `apps/web/package.json`).

# Monorepo (npm workspaces, F0 — docs/mobile-plan.md §3.1)

| Path | Package | What |
|---|---|---|
| `apps/web` | `@iz/web` | Next.js web app (Vercel Root Directory = `apps/web`) |
| `apps/mobile` | `@iz/mobile` | Expo SDK 58 iOS/Android app — read `apps/mobile/AGENTS.md` first |
| `packages/shared` | `@iz/shared` | Code shared by web and mobile. Ships to phones: no secrets, no `server-only`, no `process.env` |
| `supabase/migrations` | — | SQL migrations, applied manually in the Supabase SQL Editor |

- Install only from the repo root (`npm install` / `npm ci`); one lockfile, one React (19.3.0) for every app.
- Root scripts delegate: `npm run dev|build|lint|test|e2e` → web, `npm run typecheck` → all, `npm run mobile` → Expo.
- Web tests run from `apps/web`; reach repo-root files (migrations, `.github`) through `tests/helpers/repo.ts` (`REPO_ROOT`, `readRepo`).
- Mobile must never contain secrets or call service-role code; server-only work goes through `/api/mobile/*` (`apps/web/tests/mobile-no-secrets.test.ts`, CI "Mobil" job scans the built bundle).
