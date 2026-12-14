import { createDemoSession } from '@/server/demo';

/** Demo sign-in for the student web app (/student). 404 unless DEMO_LOGIN=true. */
export async function POST() {
  const result = await createDemoSession();
  if (result.ok) {
    return Response.json(result.session, { headers: { 'Cache-Control': 'no-store' } });
  }
  return new Response(null, { status: result.error === 'disabled' ? 404 : 500 });
}
