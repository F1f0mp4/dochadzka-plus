# Dochádzka+

Gamified university attendance: students earn attendance by scoring ≥ 30 % on a short AI-generated quiz
about the lesson. Project brief and rules: [CLAUDE.md](CLAUDE.md). Design mockups: [design/mockups](design/mockups).

| Path               | What                                                                    |
| ------------------ | ----------------------------------------------------------------------- |
| `apps/web`         | Next.js — teacher app (`/app`), projector (`/projector/…`), landing (`/`) |
| `apps/mobile`      | Expo (React Native) student app                                          |
| `packages/shared`  | zod schemas, scoring/attendance/ranking rules, i18n (sk, en)             |
| `packages/ui`      | design tokens (TS for mobile, Tailwind `theme.css` for web)              |
| `supabase`         | migrations (schema + RLS), dev seed, RLS tests                           |

## Local setup

Needs Node ≥ 22, the [Supabase CLI](https://supabase.com/docs/guides/cli), and a free Supabase cloud project.

1. `corepack enable pnpm && pnpm install`
2. `supabase login && supabase link --project-ref <your-project-ref>`
3. `pnpm db:seed` — applies `supabase/migrations` and loads `supabase/seed.sql` (**dev projects only**).
4. In the Supabase dashboard → Authentication → URL Configuration, add the redirect URLs
   `http://localhost:3000/auth/callback`, `dochadzka://auth/callback` and `exp://**`.
5. `cp apps/web/.env.example apps/web/.env.local` and `cp apps/mobile/.env.example apps/mobile/.env`,
   then fill in the project URL and publishable key (Dashboard → Settings → API).
   For the seeded accounts also set `…_ENABLE_DEV_LOGIN=true`.
6. `pnpm dev:web` → http://localhost:3000 (teacher app at `/app`).
7. `pnpm dev:mobile` → scan the QR code with Expo Go, or press `i` / `a` for a simulator.

**Seeded accounts** (password in [supabase/seed.sql](supabase/seed.sql)): teacher `ucitel@dochadzka.test`,
students `student01…30@student.dochadzka.test`. Because the seed password is public, never seed a
production project, and switch dev login off there.

## Commands

| Command         | Does                                                                     |
| --------------- | ------------------------------------------------------------------------ |
| `pnpm check`    | typecheck + lint + unit tests for every package                          |
| `pnpm db:smoke` | migrations + seed + RLS checks on a throwaway local Postgres (no Docker)  |
| `pnpm db:types` | regenerate Supabase client types from the linked project                 |
| `pnpm format`   | Prettier                                                                 |

`pnpm db:smoke` needs `initdb`, `pg_ctl` and `psql` on `PATH` (e.g. `brew install postgresql`).
