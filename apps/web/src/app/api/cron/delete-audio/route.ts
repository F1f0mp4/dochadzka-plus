import { purgeExpiredAudio } from '@/server/recording';

/**
 * Daily GDPR job: deletes lecture audio 7 days after upload (transcripts are kept).
 * Requires `Authorization: Bearer $CRON_SECRET`; Vercel Cron sends it automatically (vercel.json).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }
  return Response.json(await purgeExpiredAudio());
}
