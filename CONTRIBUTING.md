# Contributing

The project brief, decisions and conventions are in [CLAUDE.md](CLAUDE.md). Local setup is in the
[README](README.md).

## Workflow

`main` is not technically protected (GitHub's free plan cannot protect private repositories), so
this is a team rule: **never push to `main` directly.**

1. Update `main` and create a branch: `git switch main && git pull && git switch -c feat/short-name`.
   Prefixes: `feat/`, `fix/`, `chore/`, `docs/`.
2. Make small commits with clear messages (`web: …`, `mobile: …`, `db: …`, `shared: …`, `docs: …`).
3. Run `pnpm check` (and `pnpm db:smoke` if you changed `supabase/`).
4. Push the branch and open a pull request. Fill in the template.
5. Wait for CI to pass and for one approving review. Do not approve or merge your own pull request.
6. The reviewer merges with **Squash and merge**, then deletes the branch.

## Rules that reviewers check

- Business logic lives in `packages/shared` (pure functions with tests), not in UI components.
- Every user-facing string goes through i18n (`packages/shared/src/i18n/sk.ts` and `en.ts`).
- Database changes are new migration files in `supabase/migrations/` (never edit an applied one),
  with RLS on every table and a check in `supabase/tests/`.
- API keys stay on the server. Nothing secret goes in `NEXT_PUBLIC_*` / `EXPO_PUBLIC_*` variables
  or in the repository. Add new variables to `apps/web/.env.example` with an empty value.
- Ask before adding a paid service.
