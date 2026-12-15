/**
 * Public demo accounts (sandboxed, see supabase/migrations/20261215000000_demo_sandbox.sql).
 * The password is not a secret: it is printed on the landing page. The accounts see only their own
 * demo class, cannot change their password or email, and are rebuilt every night.
 */
export const DEMO_PASSWORD = 'dochadzka-demo';

export const DEMO_ACCOUNTS = {
  teacher: { email: 'ucitel@demo.dochadzka.test', password: DEMO_PASSWORD },
  student: { email: 'student@demo.dochadzka.test', password: DEMO_PASSWORD },
} as const;

export type DemoRole = keyof typeof DEMO_ACCOUNTS;

export function isDemoRole(value: unknown): value is DemoRole {
  return value === 'teacher' || value === 'student';
}
