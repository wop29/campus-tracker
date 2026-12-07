// "Send me a test email": proves the email service works, end to end. Signed-in users only, and it only ever sends
// to the signed-in user's own sign-in address, at most once a minute per server instance.
import 'server-only';
import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { emailProvider, sendEmail } from '@/lib/email/send';

export const dynamic = 'force-dynamic';
const lastSent = new Map<string, number>();

export async function POST() {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  const user = data.user;
  if (!user?.email) return NextResponse.json({ ok: false, error: 'Please sign in again.' }, { status: 401 });
  if (emailProvider() === 'none') return NextResponse.json({ ok: false, error: 'No email service is connected yet.' }, { status: 409 });
  const prev = lastSent.get(user.id) ?? 0;
  if (Date.now() - prev < 60_000) return NextResponse.json({ ok: false, error: 'One test email a minute, please. Check your inbox (and spam).' }, { status: 429 });
  lastSent.set(user.id, Date.now());
  const r = await sendEmail({
    to: user.email,
    subject: 'Campus Tracker test email',
    text: 'Hi! This is a test from Campus Tracker. If you can read this, reminder emails are working. Mochi says hello.',
    html: '<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#1b2533"><p>Hi! This is a test from <b>Campus Tracker</b>.</p><p>If you can read this, reminder emails are working. Mochi says hello.</p></div>',
  });
  if (!r.ok) { lastSent.delete(user.id); return NextResponse.json({ ok: false, error: r.error ?? 'Sending failed.' }, { status: 502 }); }
  return NextResponse.json({ ok: true, to: user.email.replace(/^(.)[^@]*(@.*)$/, '$1***$2') });
}
