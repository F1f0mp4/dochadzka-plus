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
   `http://localhost:3000/auth/callback**`, `dochadzka://auth/callback` and `exp://**`.
5. `cp apps/web/.env.example apps/web/.env.local` and `cp apps/mobile/.env.example apps/mobile/.env`,
   then fill in the project URL and publishable key (Dashboard → Settings → API).
   Question generation starts in offline
   mock mode (`AI_PROVIDER=mock`). For real questions set `AI_PROVIDER=gemini` and `GEMINI_API_KEY`
   (free key from Google AI Studio), or `AI_PROVIDER=claude` and `ANTHROPIC_API_KEY` (server only).
6. `pnpm dev:web` → http://localhost:3000 (teacher app at `/app`).
7. `pnpm dev:mobile` → scan the QR code with Expo Go, or press `i` / `a` for a simulator.

**Seeded accounts** (password in [supabase/seed.sql](supabase/seed.sql)): teacher `ucitel@dochadzka.test`,
students `student01…30@student.dochadzka.test`. Because the seed password is public, never seed a
production project.

## Sign-in

Both apps offer **Heslo** (email + password, sign in or create an account) and **Kód e-mailom**
(a 6-digit code typed into the app). Neither depends on an email link opening in the right browser.

Supabase dashboard settings (Authentication):
- **Sign In / Providers → Email:** turn **Confirm email** off to create accounts with a password
  without any email (simplest for development and a pilot). With it on, new accounts must click
  a confirmation link first.
- **Emails → Magic Link:** paste [supabase/templates/magic_link.html](supabase/templates/magic_link.html)
  (subject `Tvoj prihlasovací kód: {{ .Token }}`). The email then shows the 6-digit code for the
  **Kód e-mailom** tab and a link that works on any device. If you keep **Confirm email** on, paste
  [confirmation.html](supabase/templates/confirmation.html) into **Confirm signup** too.
- **URL Configuration:** Site URL `http://localhost:3000` (your Vercel URL in production) and the
  redirect URLs from step 4. A link that still lands on `/?code=…` is forwarded to `/auth/callback`.
- **Redirect URLs:** Supabase matches them exactly, including the query. The web app sends
  `<origin>/auth/callback?next=%2Fapp`, so allow `http://localhost:3000/auth/callback**` (and the
  same with your Vercel domain). Set the Site URL to the production domain; it is the fallback for
  links whose redirect is not allowed, and such links are forwarded to `/auth/callback` anyway.
- **Sending email:** Supabase's built-in sender sends about 2 emails per hour and only to your
  project's team members. For codes to anyone (e.g. `@student.tuke.sk`), use custom SMTP
  (Authentication → Email → SMTP Settings) with Resend: host `smtp.resend.com`, port `465`, username
  `resend`, password = your Resend API key, sender on a domain **verified in Resend**. Without a
  verified domain Resend only delivers to the Resend account's own address (`onboarding@resend.dev`
  is that test sender). Free alternatives without a domain: Gmail SMTP with an app password
  (`smtp.gmail.com`, port `465`, your Gmail address and a 16-character app password; about 500
  emails a day) or a free Brevo account with a verified single sender. Password sign-in needs no
  email.
- **Cloud project:** apply the migrations and seed (`supabase db push` or `pnpm db:seed`), otherwise
  the seeded accounts do not exist.

**Teacher waitlist.** New accounts are students. Anyone who signs in to the web app without the
teacher role sees a waiting screen (with the contact email from `apps/web/src/lib/contact.ts`) and
is added to the `teacher_requests` table. To approve someone, open Supabase → Table Editor →
`teacher_requests` and tick **approved**: the account becomes a teacher (they press *Skontrolovať
znova*). Unticking it makes the account a student again. Students who only use the mobile app
never appear there.

## Lesson preparation (Phase 2)

Teacher flow: **Dnes / Hodiny → Pripraviť hodinu** (upload PDF/PPTX, quiz settings) → **Vytvoriť otázky** →
**Kontrola otázok** (edit, regenerate, delete, add own, approve all). Slides go from the browser straight to
the Storage bucket `slides`; a server action extracts text per slide (`apps/web/src/server/extract`).
Generation runs on the server only (`apps/web/src/server/ai`): Gemini by default (Interactions API with
JSON schema output, model `GEMINI_MODEL`, default `gemini-3.5-flash-lite`; busy 503/429 replies are retried twice)
or Claude (structured outputs), every
question re-validated with the shared zod schema and checked against the slides it cites, token usage
logged to `ai_usage`. Correct answers are stored in `question_keys`, never in `questions`.

## Live quiz (Phase 3)

**Začať hodinu** (or **Schváliť a spustiť kvíz**) opens a lobby at `/app/lessons/<id>/live` (T5). **Otvoriť
projektor** opens `/projector/<sessionId>` (P1 QR + code → P2 countdown → P3 top 3). Students join from the
app's **Kvíz** tab with the 6-digit code or by scanning the QR (`https://<site>/student/join?code=…`, which a phone camera opens in the student web app), then answer on
their phones (S4) and see their result (S5). When the quiz ends, results are scored with `packages/shared`
and written to `quiz_results` and `attendance`. **Výsledky** (T6) shows the table with overrides, CSV export
and **Potvrdiť dochádzku**.

All quiz logic that students could abuse runs in Postgres RPCs (`supabase/migrations/…_live_quiz.sql`):
- The join code rotates every 30 s and is derived from a teacher-only secret.
- One device per student; a second account on the same device is blocked and flagged to the teacher.
- Question and option order is shuffled per student.
- Correctness and timing are computed by the server.
- Answers can be submitted only for the current question.

Timing is "tick on read": every state read advances the quiz when the deadline passes or everyone has
answered, so the quiz needs no background worker. Keep the T5 page or the projector open during the quiz.

To try it with three students: sign in as the teacher in the browser and start a quiz. Then sign in as
`student01…03` in three simulators, or in Expo web in three browser profiles, and join with the code.
`pnpm db:smoke` runs the same flow in SQL (`supabase/tests/quiz_flow.sql`).

## Student app and notifications (Phase 4)

The student app has these tabs:
- **Domov** (S2): streak, live quiz banner, next lesson with countdown, rest of today, semester ring.
- **Dochádzka** (S6): progress per subject against the minimum, how many lessons are still needed, recent lessons and a calendar.
- **Profil** (S8): points, badges, streak history, notifications, real-name and language settings.

**Rozvrh** (S7) opens from Domov.

Streaks, points and badges are kept by database triggers on `attendance` and `quiz_results`, so teacher overrides are reflected automatically.

Notifications:
- **10 min before class:** local reminders scheduled on the phone from the timetable. They need no server and work in Expo Go.
- **Quiz started / attendance below the minimum:** database triggers queue these in `push_outbox`. The web server sends them through the Expo push service right after the teacher starts or confirms a quiz. This needs `SUPABASE_SECRET_KEY` in `apps/web/.env.local`, a development or EAS build, and an EAS project id in `apps/mobile/app.json` (`extra.eas.projectId`, created by `eas init`). Expo Go on Android cannot receive remote pushes. Without these, the app works and messages stay queued.
- **Retries:** `GET /api/push/dispatch` with `Authorization: Bearer $CRON_SECRET` sends anything left in the queue. It can run on a schedule.

## Attendance overview (T7)

**Dochádzka** in the teacher app shows, per subject, a students × lessons table with each student's attendance %. Filter by group, date range (Bratislava calendar days) or "Len pod minimom". Only lessons with recorded attendance count; excused lessons are left out of the %, as in the student app. Students under the subject's `min_attendance_pct` are flagged with how many lessons in a row they still need. The logic is in `packages/shared/src/overview`.

## Voice recording (Phase 5)

In T3 the teacher can record their talk in the browser.
- **Parts:** the recording is split into self-contained 3-minute parts. Each part is uploaded to the private `audio` bucket and transcribed on the server while recording continues.
- **Provider:** Whisper on Groq by default (`STT_PROVIDER=groq`, `GROQ_API_KEY`). Gemini is an option (`STT_PROVIDER=gemini`, `GEMINI_API_KEY`), and `mock` works offline.
- **Questions:** the transcript is added to the slide text for question generation. Questions from the recording cite the time, e.g. "Nahrávka 34:10". A lesson can also be prepared from a recording alone.
- **7-day deletion:** the database sets the audio deadline to 7 days after upload. `GET /api/cron/delete-audio` (daily, `apps/web/vercel.json`, needs `CRON_SECRET` and `SUPABASE_SECRET_KEY`) deletes expired files and keeps the transcript.

## Landing page (Phase 6)

The landing page is at `/`, in Slovak with an English toggle.
- **Copy:** all text is in `packages/shared/src/i18n` under `landing`. The licence price stays `[CENA]` until there is a real one. Add no testimonials, logos or statistics until real ones exist.
- **Pilot requests:** the form saves to the `pilot_requests` table. Anyone can submit, but only the secret key can read the table, so open it in the Supabase dashboard (Table Editor → `pilot_requests`). A hidden honeypot field drops most bot submissions without storing them.

## Student web app (/student)

The Expo student app is also served as a web app at `/student`, so anyone can try it on a phone without a store. The landing page links to it.
- **Build:** `apps/web` runs `scripts/build-student.mjs` before `next build` (also on Vercel). It exports the app into `apps/web/public/student` (git-ignored), using the web app's public Supabase values. Run `pnpm --filter @dochadzka/web build:student` once to try it with `pnpm dev:web`.
- **Install:** it has a web manifest, so **Share → Add to Home Screen** opens it full screen like an app.
- **Join:** the projector QR now links to `/student/join?code=…`. A phone camera opens it in the web app. The native app's scanner reads the same link.
- **Demo:** with `DEMO_LOGIN=true` (and `SUPABASE_SECRET_KEY`), the sign-in screen shows **Vyskúšať ako študent (demo)**. It signs in to one shared demo student (`DEMO_STUDENT_EMAIL`, default `demo@student.dochadzka.test`), created on first use and added to the groups named `DEMO_GROUP_NAME` (default `1AI`). No password exists; the server makes a one-time sign-in link and exchanges it. Because the account is shared, only one device can join a given quiz with it.
- **Limits on the web:** no push notifications and no 10-minute reminder.

## Commands

| Command         | Does                                                                     |
| --------------- | ------------------------------------------------------------------------ |
| `pnpm check`    | typecheck + lint + unit tests for every package                          |
| `pnpm db:smoke` | migrations + seed + RLS, quiz-flow, student-app and voice checks on a throwaway local Postgres |
| `pnpm db:types` | regenerate Supabase client types from the linked project                 |
| `pnpm format`   | Prettier                                                                 |

`pnpm db:smoke` needs `initdb`, `pg_ctl` and `psql` on `PATH` (e.g. `brew install postgresql`).
