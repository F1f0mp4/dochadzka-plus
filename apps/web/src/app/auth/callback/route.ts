import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const OTP_TYPES: EmailOtpType[] = [
  'email',
  'magiclink',
  'signup',
  'recovery',
  'invite',
  'email_change',
];

/**
 * Email link landing. Two link styles are accepted:
 * - `?code=…` (PKCE, Supabase's default link): works only in the browser that asked for the email;
 * - `?token_hash=…&type=email` (recommended email template): works in any browser or device.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const nextParam = searchParams.get('next') ?? '/app';
  // Only same-origin relative paths — never an open redirect.
  const next = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/app';
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;

  const supabase = await createClient();
  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return NextResponse.redirect(new URL(next, origin));
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }
  return NextResponse.redirect(new URL('/login?error=callbackError', origin));
}
