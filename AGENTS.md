<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Project Location

Clone to a path without spaces or non-ASCII characters (on Windows, SWC has a path-casing bug that breaks builds under such folders).

Never commit working notes, exports or customer data to the repo root: keep them outside the repo (root `*.txt`, `*.docx`, `*.xlsx`, `*.csv` are gitignored; CI runs `gitleaks`).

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
- End-to-end flows against a throwaway local Supabase (never live): `docs/deneme-ortami.md`.
- Mobile must never contain secrets or call service-role code; server-only work goes through `/api/mobile/*` (`apps/web/tests/mobile-no-secrets.test.ts`, CI "Mobil" job scans the built bundle).
