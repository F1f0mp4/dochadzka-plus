import { dispatchPush } from '@/server/push';

/**
 * Backstop for push delivery: sends anything left in push_outbox. Pushes normally go out right after
 * the teacher starts or confirms a quiz; schedule this (e.g. every few minutes) to retry the rest.
 * Requires `Authorization: Bearer $CRON_SECRET` (Vercel schedules send it automatically).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }
  return Response.json(await dispatchPush());
}
