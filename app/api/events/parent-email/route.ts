import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { sendEmail } from '@/lib/email/send';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Sends the parent the consent email for the student's own registration. Signed in only, and RLS limits the read to
 * the caller's own row, so nobody can send this for someone else. With no email service connected it reports
 * skipped, and the student forwards the link from the page instead.
 */
export async function POST(req: Request) {
  let body: { registrationId?: string; lang?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'bad request' }, { status: 400 }); }
  if (!body.registrationId || !/^[0-9a-f-]{36}$/i.test(body.registrationId)) return NextResponse.json({ error: 'bad request' }, { status: 400 });
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { data: r } = await sb.from('event_registrations').select('id,full_name,parent_email,parent_token,parent_consent_at,events(title_en,title_id,slug)').eq('id', body.registrationId).eq('user_id', u.user.id).maybeSingle();
  if (!r || !r.parent_email || r.parent_consent_at) return NextResponse.json({ sent: false, reason: 'nothing to send' });
  const ev = (Array.isArray(r.events) ? r.events[0] : r.events) as { title_en: string; title_id: string | null } | null;
  const id = body.lang === 'id';
  const title = (id && ev?.title_id) || ev?.title_en || 'Campus Quest event';
  const origin = new URL(req.url).origin;
  const link = `${origin}/e/consent?token=${r.parent_token}`;
  const first = String(r.full_name).split(' ')[0];
  const subject = id ? `${first} mendaftar acara Campus Quest: mohon persetujuan Anda` : `${first} signed up for a Campus Quest event: your yes, please`;
  const lines = id
    ? [`Halo,`, `${first} mendaftar acara online gratis "${title}" di Campus Quest. Karena ${first} belum berusia 18 tahun, kami butuh persetujuan Anda sebelum ${first} bisa bergabung.`, `Ketuk tombol di bawah untuk membaca detailnya dan menyetujui.`]
    : [`Hello,`, `${first} signed up for the free online event "${title}" on Campus Quest. Because ${first} is under 18, we need your yes before they can join.`, `Tap the button below to read the details and agree.`];
  const button = id ? 'Baca dan setujui' : 'Read and agree';
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#3c3c3c">${lines.map((l) => `<p style="font-size:16px;line-height:1.5">${esc(l)}</p>`).join('')}<p><a href="${esc(link)}" style="display:inline-block;background:#58cc02;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px">${esc(button)}</a></p><p style="font-size:12px;color:#999">${esc(id ? 'Kalau Anda tidak mengenal pendaftaran ini, abaikan email ini.' : 'If you do not recognise this sign-up, you can ignore this email.')}</p></div>`;
  const res = await sendEmail({ to: r.parent_email, subject, html, text: `${lines.join('\n\n')}\n\n${link}` });
  return NextResponse.json({ sent: res.ok, skipped: !!res.skipped });
}
