import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

// Email-confirmation, magic-link and Google sign-in landing: exchanges the one-time code for a session.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  // Google (or Supabase) sends an error instead of a code when the person cancels or something fails.
  if (!code && url.searchParams.get('error')) return NextResponse.redirect(new URL('/login?error=oauth', url.origin));
  if (code) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL('/login?error=confirmation_failed', url.origin));
  }
  // Only a path on this site, so the link cannot send anyone elsewhere after signing in.
  const next = url.searchParams.get('next');
  const safe = next && /^\/(?!\/)[\w\-/?=&%.]*$/.test(next) ? next : '/';
  return NextResponse.redirect(new URL(safe, url.origin));
}
