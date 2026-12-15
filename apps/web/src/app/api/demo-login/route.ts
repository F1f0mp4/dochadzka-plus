import { isDemoRole } from '@dochadzka/shared/demo';
import { createDemoSession } from '@/server/demo';

/**
 * Demo sign-in (landing page, student web app). Body `{ role: 'teacher' | 'student' }`, student when
 * omitted. Returns session tokens for the browser to adopt. 404 unless DEMO_LOGIN=true.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { role?: unknown };
  const role = body.role === undefined ? 'student' : body.role;
  if (!isDemoRole(role)) return new Response(null, { status: 400 });
  const result = await createDemoSession(role);
  if (result.ok) {
    return Response.json(result.session, { headers: { 'Cache-Control': 'no-store' } });
  }
  return new Response(null, { status: result.error === 'disabled' ? 404 : 500 });
}
