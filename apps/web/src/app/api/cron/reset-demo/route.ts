import { demoEnabled, resetDemoSandbox } from '@/server/demo';

/**
 * Nightly rebuild of the demo sandbox (accounts, demo class, uploaded files).
 * Requires `Authorization: Bearer $CRON_SECRET`; Vercel Cron sends it automatically (vercel.json).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }
  if (!demoEnabled()) return Response.json({ skipped: 'DEMO_LOGIN is not true' });
  return Response.json(await resetDemoSandbox(true));
}
