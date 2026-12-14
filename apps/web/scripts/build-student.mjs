// Exports the Expo student app for the web into public/student, so the web app serves it at
// /student (rewrites in next.config.ts). Runs before `next build`, also on Vercel.
//
// The student app reads EXPO_PUBLIC_* values at export time. Where they are not set, the web app's
// public Supabase values are used (same project). DEMO_LOGIN=true shows the demo sign-in button.
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(webDir, 'public', 'student');

const env = { ...process.env };
env.EXPO_PUBLIC_SUPABASE_URL ||= process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||= process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
env.EXPO_PUBLIC_DEMO_LOGIN ||= process.env.DEMO_LOGIN === 'true' ? 'true' : 'false';

if (!env.EXPO_PUBLIC_SUPABASE_URL || !env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
  console.warn('build-student: no Supabase URL/key; the student app will show a setup notice.');
}

rmSync(outDir, { recursive: true, force: true });
const result = spawnSync('pnpm', ['--filter', '@dochadzka/mobile', 'run', 'export:web'], {
  cwd: webDir,
  env,
  stdio: 'inherit',
});
process.exit(result.status ?? 1);
