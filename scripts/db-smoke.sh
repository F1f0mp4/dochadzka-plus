#!/usr/bin/env bash
# Applies supabase/migrations + seed to a throwaway local Postgres and runs the RLS checks.
# Needs a local Postgres (initdb/pg_ctl/psql on PATH), no Docker. Usage: pnpm db:smoke
set -euo pipefail
export LC_ALL="${LC_ALL:-en_US.UTF-8}" LANG="${LANG:-en_US.UTF-8}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
PORT="${PGSMOKE_PORT:-54329}"
export PGHOST="$TMP" PGPORT="$PORT" PGUSER=postgres PGDATABASE=postgres

cleanup() { pg_ctl -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT

initdb -D "$TMP/data" -U postgres --auth=trust -E UTF8 --locale=C >/dev/null
pg_ctl -D "$TMP/data" -o "-p $PORT -k $TMP -c listen_addresses=''" -l "$TMP/log" -w start >/dev/null

run() { psql -X -q -v ON_ERROR_STOP=1 -f "$1"; }

run "$ROOT/supabase/tests/supabase_stubs.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "→ migration $(basename "$f")"
  run "$f"
done
echo "→ seed"
run "$ROOT/supabase/seed.sql"
echo "→ RLS checks"
psql -X -q -t -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/rls.sql" 2>&1 \
  | sed -E 's/^psql:.*NOTICE:  /  /' | grep -vE '^\s*$'
echo "→ quiz flow"
psql -X -q -t -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/quiz_flow.sql" 2>&1 \
  | sed -E 's/^psql:.*NOTICE:  /  /' | grep -vE '^\s*$|^ *(act_as|answer_sql|check|submit_answer|control_quiz_session|open_quiz_session)? *$|^-+$|^ *\(.*rows?\)$'
echo "Quiz flow passed."
echo "→ student app"
psql -X -q -t -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/student_app.sql" 2>&1 \
  | sed -E 's/^psql:.*NOTICE:  /  /' | grep -vE '^\s*$|^ *(act_as|check|uid)? *$|^-+$|^ *\(.*rows?\)$|^ *[0-9]+ *$'
echo "Student app checks passed."
echo "→ voice"
psql -X -q -t -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/voice.sql" 2>&1 \
  | sed -E 's/^psql:.*NOTICE:  /  /' | grep -vE '^\s*$|^ *(act_as|check|set_config)? *$|^-+$|^ *\(.*rows?\)$|^ *\{.*\} *$'
echo "Voice checks passed."
echo "→ teacher waitlist"
psql -X -q -t -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/waitlist.sql" 2>&1 \
  | sed -E 's/^psql:.*NOTICE:  /  /' | grep -vE '^\s*$|^ *(act_as|check|request_teacher_access)? *$|^-+$|^ *\(.*rows?\)$'
echo "Waitlist checks passed."
echo "→ demo sandbox"
psql -X -q -t -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/demo.sql" 2>&1 \
  | sed -E 's/^psql:.*NOTICE:  /  /' | grep -vE '^\s*$|^ *(act_as|check|set_config|reset_demo_sandbox)? *$|^-+$|^ *\(.*rows?\)$|^ *\{.*\} *$'
echo "Demo sandbox checks passed."
