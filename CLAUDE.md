# Dochádzka+ — Project brief for Claude Code

> This file is the single source of truth for the project.
> Hi-fi mockups (design reference) live in `design/mockups/*.dc.html` (copied from the design canvas).

---

## 1. What we are building

**Dochádzka+** is a gamified university attendance system (school team project, Technical University of Košice, Slovakia).

Core idea: **attendance is earned, not scanned.** A student is marked present only if they score **at least 30 %** on a short AI-generated quiz about that lesson, taken in the classroom before the class ends. The **top 3** scorers are shown on the classroom projector.

Three deliverables:

| # | Deliverable | Who uses it | Platform |
|---|---|---|---|
| 1 | **Teacher web app** (+ projector view) | Teachers | Web, desktop-first (classroom laptop) |
| 2 | **Student mobile app** | Students | iOS + Android |
| 3 | **Landing page** | Universities / faculties (buyers), teachers, students | Web, marketing |

**UI language: Slovak (default)**, English as second locale. All user-facing copy lives in i18n files, never hard-coded.

---

## 2. Core loop

1. Before class, the teacher uploads the lesson presentation (PDF or PPTX).
2. Optionally, during class, the teacher records their voice; the audio is transcribed.
3. AI generates quiz questions from slide text + transcript. The teacher reviews them (edit / regenerate / delete / add own / **approve all**).
4. About 10 minutes before the end of class, the teacher starts the quiz. The projector shows a join code + QR.
5. Students join on their phones and answer (default 8 questions, 30 s each).
6. Score ≥ 30 % → **Prítomnosť** (present). Score < 30 % → **Absencia** (absent). The teacher can override any result (present / absent / excused).
7. The projector shows the top 3 podium. Each student sees their own result, rank and updated attendance.
8. The teacher confirms attendance → it is written to the records and can be exported to CSV.

---

## 3. Tech stack (recommended — propose changes in the plan if you have a strong reason)

- **Monorepo:** pnpm workspaces + Turborepo, TypeScript everywhere (strict).
  - `apps/web` — Next.js (App Router): teacher app + projector view + landing page (landing under `/`, app under `/app`, projector under `/projector/[sessionId]`).
  - `apps/mobile` — Expo (React Native) student app, Expo Router.
  - `packages/shared` — types, zod schemas, scoring logic, i18n strings (sk, en).
  - `packages/ui` — shared design tokens (colors, type, spacing, radii).
- **Backend:** Supabase — Postgres, Auth, Storage (slides, audio), **Realtime** (live quiz state, join counter, answers), Row Level Security on every table, Edge Functions or Next.js route handlers for AI jobs.
- **AI:**
  - Question generation: Google Gemini by default (free quota; see decision 6), Anthropic Claude as an option (`AI_PROVIDER=gemini|claude|mock`), via a server-side function. Model name from env var. Output must be strict JSON validated with zod; retry on invalid JSON.
  - Speech-to-text: a pluggable STT provider behind an interface (e.g. Whisper-compatible API). Slovak language support is required.
  - Slide text extraction: PDF → text per page; PPTX → text per slide (server-side).
- **Hosting:** Vercel for `apps/web`, Supabase cloud (or self-hosted) for the backend, EAS for mobile builds.
- **Testing:** Vitest for shared logic (scoring, threshold, ranking), Playwright for the teacher web flow, basic component tests on mobile.

Never put API keys in client code. All AI calls go through the server.

---

## 4. Data model (starting point)

```
users            id, email, full_name, role (student|teacher|admin), isic_number?, nickname?, locale
faculties        id, name
subjects         id, faculty_id, name, code, min_attendance_pct (default 80)
groups           id, subject_id, name                       -- e.g. "1AI"
group_members    group_id, user_id
lessons          id, subject_id, group_id, teacher_id, title, type (lecture|seminar|lab),
                 starts_at, ends_at, room
lesson_materials id, lesson_id, kind (slides|audio), storage_path, extracted_text, status
questions        id, lesson_id, type (single|true_false), text, options jsonb, correct_index,
                 source (slide|recording|manual), source_ref ("slide 12" | "34:10"),
                 difficulty (easy|medium|hard), approved bool, position
quiz_sessions    id, lesson_id, join_code, status (lobby|running|finished|confirmed),
                 settings jsonb {question_count, seconds_per_question, pass_threshold},
                 started_at, ended_at
quiz_participants session_id, user_id, device_id, joined_at
answers          session_id, user_id, question_id, chosen_index, is_correct, answered_ms
attendance       lesson_id, user_id, status (present|absent|excused), score_pct, rank,
                 source (quiz|override), overridden_by?, updated_at
gamification     user_id, points_total, streak_current, streak_best
badges           user_id, badge_key, earned_at
```

RLS rules: students see only their own answers, attendance and gamification; teachers see data for their own lessons; nobody can read `questions.correct_index` while a session is running except the server.

**As implemented** (`supabase/migrations/20261212000000_init.sql`) — deviations made for RLS/anti-cheat:
- `users` → `profiles` (1:1 with `auth.users`; created by trigger, role always `student`; only nickname/ISIC/locale/name/show_real_name are user-editable).
- `questions.correct_index` → `question_keys` table; unreadable and frozen while a session of the lesson is `lobby`/`running`.
- `quiz_sessions.join_code` → `quiz_session_secrets.code_secret` (teacher only); rotating codes are derived from it in Phase 3.
- Students never insert `answers` or `quiz_participants` directly — Phase 3 adds server RPCs that compute `is_correct`.
- A session cannot go to `running` while any question is unapproved (DB trigger).
- `attendance` overrides stamp `overridden_by/at`; every status change is appended to `attendance_log`.
- `lessons.quiz_settings` jsonb holds T3 settings (count, seconds, threshold, reminder, question types) until a session copies them; teachers can update only `title` and `quiz_settings` (column grants). Questions are locked by trigger while a session is live. One slides material per lesson (partial unique index).
- Extra tables: `ai_usage` (token cost per lesson), `pilot_requests` (landing form, anon insert only).
- Live quiz (`20261212020000_live_quiz.sql`): `quiz_sessions` also stores the frozen `question_ids`, `current_index`, `question_deadline`, pause state, `show_podium`, `results_ready`. Students act only through RPCs: `join_quiz`, `student_quiz_state`, `submit_answer`. Teachers act through `open_quiz_session`, `control_quiz_session`, `teacher_session_state`. Timing is tick-on-read (no worker): any state read advances past deadlines.
- Extra Phase 3 tables: `quiz_results` (per-student score/points/rank, written by the teacher's server action with `packages/shared/results`), `device_flags` (same device, two accounts), `join_attempts` (code-guessing rate limit).
- Teacher screens poll `teacher_session_state` every 1 s; the student app uses Realtime on `quiz_sessions` plus 2 s polling.
- Phase 4 (`20261212030000_student_app.sql`):
  - Gamification is maintained by triggers. Streak and badges are recomputed from the attendance history on every change, so overrides count. Points are a running sum of `quiz_results.points`. Badges are never revoked.
  - `profiles.notifications_enabled` is user-editable.
  - Students can read the profile of the teachers of their own lessons.
  - New tables: `push_tokens` (own rows only) and `push_outbox` (server only, filled by triggers on session start/confirm, sent by `apps/web/src/server/push.ts` with the secret key).
  - The "10 min before class" reminder is a local notification on the phone, not a server push.
- Phase 5 (`20261212040000_voice.sql`):
  - A recording is stored as parts, one `lesson_materials` row of kind `audio` per ~3-minute part. `extracted_text` = `{offsetSec, durationSec, chunks}`.
  - `delete_after` is forced to upload + 7 days by a trigger; only the server can change it.
  - The daily job `/api/cron/delete-audio` (secret key) removes the file, sets `storage_path = null` and `audio_deleted_at`, and keeps the transcript.
- Teacher waitlist (`20261212230357_teacher_waitlist.sql`): a web sign-in without the teacher role lands on `/waitlist` and joins `teacher_requests` (RPC `request_teacher_access`). Ticking `approved` (dashboard only) makes the account a teacher; unticking makes it a student again.
- RLS is covered by `supabase/tests/rls.sql`, the 3-student live flow by `supabase/tests/quiz_flow.sql`, Phase 4 by `supabase/tests/student_app.sql`, Phase 5 by `supabase/tests/voice.sql` and the waitlist by `supabase/tests/waitlist.sql` (`pnpm db:smoke`).

---

## 5. Rules and scoring

| Rule | Behaviour |
|---|---|
| Attendance threshold | correct / total ≥ `pass_threshold` (default 0.30) → present |
| Ranking score | correct answers + speed bonus (faster correct = more points). **Speed never affects attendance.** |
| Leaderboard | Top 3 on projector; each student sees own rank on phone |
| Streak | +1 per consecutive attended lesson; reset on absence (excused does not reset) |
| Badges | Perfect week, Top 3, 100 % score, 10-lesson streak |
| Teacher override | Any student → present / absent / excused, logged with who and when |
| Late join | Student can join any time while the session is running; unanswered questions count as wrong |
| Answers reveal | Correct answers shown only after the quiz ends |

Put scoring, threshold and ranking in `packages/shared` as pure functions with unit tests.

### Anti-cheat (MVP = first three)
1. Join code rotates every 30 s and is shown only on the projector.
2. One device per student per session; flag the same device used for two accounts.
3. Question and answer order randomized per student.
4. Later: ISIC card / QR scan at the door, classroom Wi-Fi or Bluetooth beacon check.

### Privacy (GDPR)
- Audio is used only for question generation and auto-deleted after 7 days (scheduled job).
- Projector shows **nicknames by default**; real names only if the teacher enables it.
- Show a short privacy note wherever recording or names appear.

---

## 6. Screens

Design reference: the hi-fi mockups in `design/mockups/` (tokens in section 7). Copy is in Slovak.

### 6.1 Teacher web app (`apps/web/app/(teacher)`)
Left sidebar: **Dnes · Hodiny · Dochádzka · Nastavenia**. Desktop-first, must not break on tablet.

- **T1 Prihlásenie** — university email/SSO (Supabase Auth; SSO can be a stub for MVP).
- **T2 Dnes (dashboard)** — today's lessons: time, subject, room, group, status chip (Nepripravené / Pripravené / Kvíz hotový). Buttons *Pripraviť hodinu*, *Začať hodinu*. Side panel with average attendance per subject.
- **T3 Príprava hodiny** — title "Prednáška 7 – Informované prehľadávanie", date/time/room/group.
  Three cards: **1 · Prezentácia** (drag-and-drop PDF/PPTX, slide thumbnails, *Nahradiť*), **2 · Nahrávka hlasu** (record/pause/stop, waveform, live transcript preview, privacy note), **3 · Nastavenia kvízu** (počet otázok 8, čas na otázku 30 s, hranica úspešnosti 30 %, pripomienka 10 min pred koncom, question types). Primary button *Vytvoriť otázky*.
- **T4 Kontrola otázok** — list of question cards: question, 4 options with correct marked, source chip (Snímka 12 / Nahrávka 34:10), difficulty chip. Per card: *Upraviť*, *Vytvoriť znova*, delete. Top: *+ Pridať vlastnú otázku*, **Schváliť všetko**, *Schváliť a spustiť kvíz*.
- **T5 Živý kvíz** — join code + QR, "24 / 31 pripojených" with names, *Štart / Pauza / Ukončiť*, *Otvoriť projektor*, live answer counts per question.
- **T6 Výsledky** — stat cards (Dnes prítomní 27/31, Priemerné skóre, Najťažšia otázka), table: #, Študent, Skóre, Čas, Stav chip, *Zmeniť* (override). Buttons *Zobraziť top 3 na projektore*, *Exportovať CSV*, **Potvrdiť dochádzku**.
- **T7 Dochádzka (subject overview)** — students × lessons matrix, attendance % per student, filter by group/date, flag students under `min_attendance_pct`.

### 6.2 Projector view (`/projector/[sessionId]`, full-screen, 16:9)
- **P1 Pripojenie** — huge QR + rotating 6-digit code, subject, live join counter.
- **P2 Kvíz beží** — question number + countdown only (questions stay on phones), "18 / 24 odpovedalo".
- **P3 Top 3** — podium (1 center/highest, 2 left, 3 right): nickname, score %, points; line "27 z 31 študentov získalo dochádzku". Short animation, respects `prefers-reduced-motion`.

### 6.3 Student mobile app (`apps/mobile`)
Bottom tabs: **Domov · Kvíz · Dochádzka · Profil**. Phone-first (390×844 reference).

- **S1 Prihlásenie** — university email; first login asks for ISIC number (optional) and nickname; notification permission ("Dáme ti vedieť, keď začne kvíz").
- **S2 Domov** — greeting + streak badge; full-width banner **"Kvíz práve beží – pripoj sa"** when a session is live for the student's current lesson; **Ďalšia hodina** card (subject, type, teacher, time, room, countdown "o 25 min"); **Dnes ešte** list with per-subject attendance %; semester attendance ring with points.
- **S3 Pripojenie** — scan QR or type code; auto-suggest the live session from the timetable; waiting room.
- **S4 Otázka** — dark ink screen: "Otázka 3 / 8", countdown bar, question card, 4 large colored answer buttons (A orange, B blue, C teal, D purple), *Potvrdiť odpoveď*, note "Správne odpovede uvidíš po skončení kvízu".
- **S5 Výsledok** — score ring (75 %, 6/8 správne), green **Dochádzka zapísaná** or red **Dochádzka nezapísaná** with "Ak je to chyba, kontaktuj vyučujúceho", rank / points / streak tiles, podium banner if top 3, answer review list, *Späť domov*.
- **S6 Dochádzka** — per-subject progress bars with a marker at the minimum (80 %), orange warning when below ("Pod minimom 80 % – príď na ďalšie 2 cvičenia"), recent lessons list with quiz score and status chip; calendar toggle.
- **S7 Rozvrh** — week view of all lessons.
- **S8 Profil** — name, program, ISIC, points, badges, streak history, settings (notifications, language SK/EN, show real name on projector toggle, logout).

Push notifications: quiz started, 10 min before class, attendance below minimum.

### 6.4 Landing page (`apps/web/app/(marketing)`)
Audience: faculty leadership (buyer) first, teachers second. Slovak, with EN toggle. Sections:

1. **Hero** — headline: "Dochádzka, ktorú si študenti zaslúžia." Sub: "Študent dostane dochádzku za pochopenie hodiny, nie za podpis na papieri." CTA *Vyskúšať pilot zadarmo* + secondary *Ako to funguje*. Visual: phone with the quiz screen + projector podium.
2. **Problém** — paper lists, signing for friends, no feedback on what students understood.
3. **Ako to funguje** — 4 steps: nahraj prezentáciu → AI vytvorí otázky → študenti odpovedajú → dochádzka sa zapíše sama.
4. **Pre učiteľov / Pre študentov / Pre fakultu** — three benefit columns.
5. **Gamifikácia** — streaks, top 3, badges.
6. **Súkromie a bezpečnosť** — GDPR, audio deleted after 7 days, nicknames on projector.
7. **Cenník** — placeholder: *Pilot zadarmo na 1 semester*, *Licencia pre fakultu – [CENA]* (do not invent prices).
8. **FAQ** — no phone? late arrival? wrong AI question? who sees my score?
9. **Kontakt / CTA** — pilot request form (name, faculty, email, message) saved to Supabase.

No fake testimonials, logos or statistics. Use placeholders like `[CITÁT Z PILOTU]` until real ones exist.

---

## 7. Design system (editorial look of the landing page, used on every surface)

Decided 2026-12-15: the landing page's look replaces the original indigo mockups everywhere (teacher app, projector, student app). Tokens live in `packages/ui` (`index.ts` + `theme.css`, kept in sync by a test).
- **Fonts:** Bricolage Grotesque (headings, big numbers), Geist (body/UI), Geist Mono (labels, codes, times, small numbers). Google Fonts on web, `@expo-google-fonts/*` on mobile.
- **Colors:**
  - Paper background `#F7F6F2`, surface `#FDFCF9`, deep paper `#EFEDE6`; hairlines are ink at 10 % / 18 % (solid `#E4E3DD` / `#CFCEC9`)
  - Ink text `#111216`, secondary `#56575E`
  - Primary = ink (`#111216`, hover `#000`), text on ink = paper
  - Dark surfaces (projector, quiz screen, sidebar, tab bar): ink `#111216`, light-on-dark `#C9C8C1`
  - One accent: acid lime `#D4FF3A` (deep `#B8E61A`), always with ink text; signal orange `#FF5A1F` for urgency (timer ≤ 5 s, under minimum)
  - Amber `#FBBF24` / soft `#FFF4DB` with `#8A4B00` only for warnings and *Ospravedlnené*
  - Success `#15803D` on `#DCFCE7`; warning `#B45309` / `#F59E0B`; danger `#B42318` on `#FEE4E2`
  - Answer buttons: A `#F97316`, B `#2563EB`, C `#0D9488`, D `#9333EA`
- **Shapes:** pill buttons and chips, cards 22 px with a hairline border, inputs 14 px.
- **Patterns:** mono uppercase eyebrows with a short hairline above headings, big display numbers, ink "hero" panels, lime for at most one accent per screen, subtle paper grain and grid textures. Shared web primitives in `apps/web/src/components/ui.ts` and `brand.tsx`; mobile in `apps/mobile/src/components/ui.tsx` and `theme.ts`.
- **Spacing:** 4 px base; screen padding 20 px (mobile), 32–40 px (web).
- **Touch targets** ≥ 44 px; primary mobile buttons 56 px tall.
- **Accessibility:** WCAG AA contrast, real buttons/links/labels, icons via an icon library (e.g. lucide), no emoji in UI.
- Status labels are gender-neutral nouns: *Prítomnosť*, *Absencia*, *Ospravedlnené*.

---

## 8. AI question generation — contract

Server function `generateQuestions(lessonId)`:
- Input: slide texts (with slide numbers) + optional transcript (with timestamps), settings, language `sk`.
- Prompt rules: questions only about content actually in the material; one clearly correct answer; plausible distractors; mix of difficulties; Slovak; no trick questions; each question cites its source (slide number or timestamp).
- Output JSON:
```json
{ "questions": [ { "type": "single", "text": "...", "options": ["...","...","...","..."],
  "correct_index": 1, "source": "slide", "source_ref": "12", "difficulty": "easy" } ] }
```
- Validate with zod, store as `approved = false`. Regenerate a single question on demand.
- Log token usage per lesson (for cost tracking).

---

## 9. Build phases

**Phase 1 — Foundation:** monorepo, Supabase schema + RLS + seed data (1 faculty, 3 subjects, 1 teacher, 30 students, a week of lessons), auth, i18n (sk/en), design tokens.
**Phase 2 — Teacher core:** T2, T3 (upload + text extraction), T4 (AI generation + review), settings.
**Phase 3 — Live quiz:** quiz sessions over Realtime, T5, projector P1–P3, mobile S3–S5, scoring in `packages/shared`, rotating code, attendance write + T6 + CSV export.
**Phase 4 — Student app rest:** S2, S6, S7, S8, push notifications, streaks/points/badges.
**Phase 5 — Voice:** recording in T3, STT, transcript into generation, 7-day audio deletion job.
**Phase 6 — Landing page** + pilot request form.
**Phase 7 — Polish:** T7 overview, accessibility pass, E2E tests, deploy (Vercel + EAS preview builds).

**MVP to demo = Phases 1–3 + Phase 6.** Voice recording and badges can come later.

---

## 10. Definition of done (per phase)
- Typecheck, lint and tests pass; no secrets in the repo (`.env.example` provided).
- Every screen works in Slovak with no missing translation keys.
- The full loop works end to end with seed data: upload → generate → approve → run quiz with ≥ 3 simulated students → top 3 on projector → attendance confirmed → visible in the student app.
- README explains local setup in under 10 steps.

## 11. Non-goals (for now)
- Real university SSO / AIS integration (stub interfaces only).
- Payments and billing.
- ISIC hardware readers, beacons.
- Native tablet layouts beyond "does not break".

## 12. Decisions and open questions
Decided (2026-12-12):
1. **Approval required** — a quiz session cannot start until all its questions are approved ("Schváliť všetko" = one click).
2. **No phone → teacher override only** (present/excused in T6). No shared-device flow; the one-device rule stays strict.
3. **Supabase cloud** (free tier). Migrations pushed via Supabase CLI; keys in `.env.local`, never committed.
4. **Brand: Dochádzka+** — kept in a single i18n key so it can be renamed.

5. **Speech-to-text: Whisper `whisper-large-v3` on Groq by default**, behind a pluggable interface (`apps/web/src/server/stt`, `STT_PROVIDER=groq|gemini|mock`).
   - Why Groq: reliable timestamps per segment (used as `source_ref` "mm:ss") and a word-for-word transcript.
   - Gemini audio transcription is kept as an option so its Slovak quality can be compared on a real lecture.
   - Gemini's free quota may use submitted content to improve Google's products, so use it only with a paid key for real lectures.
   - Long recordings are recorded in parts that stay under the 25 MB Groq limit.
   - Check each free tier's current limits and data-use terms before relying on it.

6. **Question generation: Gemini by default** (decided 2026-12-12), because its API has a free quota. Claude stays available with `AI_PROVIDER=claude`.
   - Same prompt, zod validation, source check and retry rules for both providers.
   - On Gemini's unpaid quota Google may use the submitted slide text and transcript to improve its products. Switch to a paid key or Claude if a faculty objects.

No open questions right now — ask before deciding anything not covered above.

## 13. How to work
- Start in plan mode; propose folder structure, schema migration and Phase 1 tasks; wait for OK.
- One phase at a time; small commits with clear messages; stop and summarize at the end of each phase.
- Prefer boring, well-supported libraries. Ask before adding a paid service.
- Keep business logic out of UI components.
