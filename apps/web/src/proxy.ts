import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/proxy';

const PROTECTED = ['/app', '/projector', '/waitlist'];

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // When the redirect URL is not on the Supabase allow list, email links land on the Site URL
  // (usually "/") instead of /auth/callback. Send them on so the sign-in still completes.
  if (
    pathname !== '/auth/callback' &&
    !pathname.startsWith('/api/') &&
    (searchParams.has('code') || (searchParams.has('token_hash') && searchParams.has('type')))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = '/auth/callback';
    if (!url.searchParams.has('next')) url.searchParams.set('next', '/app');
    return NextResponse.redirect(url);
  }

  const { response, userId } = await updateSession(request);

  if (!userId && PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|student/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
