## Čo sa mení / What changes

<!-- Short description. Link the screen (T1–T7, P1–P3, S1–S8) or phase from CLAUDE.md if it applies. -->

## Ako to overiť / How to check

<!-- Steps a reviewer can follow, e.g. "pnpm dev → /app → Pripraviť hodinu → …". -->

## Checklist

- [ ] `pnpm check` passes (CI runs it too)
- [ ] `pnpm db:smoke` passes if anything in `supabase/` changed
- [ ] New UI text is in both `sk.ts` and `en.ts` (no hard-coded copy)
- [ ] No secrets, keys or `.env.local` files in the diff
- [ ] Screenshots attached for visible UI changes
