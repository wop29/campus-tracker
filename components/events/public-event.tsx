'use client';
import { T } from '@/components/t';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, CheckCircle2, Download, ExternalLink, Video } from 'lucide-react';
import { useLang } from '@/components/lang';
import { Button, Card, ErrorBox, Loading } from '@/components/ui';
import { Mascot } from '@/components/mascot';
import { askConfirm } from '@/components/confirm';
import { supabaseBrowser } from '@/lib/supabase/client';
import { EVENT_COLS, eventIcs, eventText, googleCalendarUrl, safeUrl, whenOf, youtubeEmbed, type EventRow, type Feedback, type Registration } from '@/lib/events';
import { EventStatusPill, EventWhen, Paragraphs, SeatsNote, Speakers, useNow } from './bits';
import { ParentLink, SignupForm } from './signup-form';
import { FeedbackForm } from './feedback-form';

type Links = { join_url: string | null; join_opens_at: string | null; recording_url: string | null; needs_parent: boolean };
type State = { event: EventRow; seats: number | null; userId: string | null; reg: Registration | null; links: Links | null; feedback: Feedback | null };

/**
 * One event: what it is, when (WIB and the viewer's own time), and the one thing to do now: sign up, wait for a
 * parent's yes, join, watch the recording, or give feedback. Used for the public link (/e/slug) and inside the app.
 */
export function PublicEvent({ slug, inApp = false }: { slug: string; inApp?: boolean }) {
  const { lang, t } = useLang();
  const now = useNow(30_000);
  const [st, setSt] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const sb = supabaseBrowser();
    const { data: ev, error: e1 } = await sb.from('events').select(EVENT_COLS).eq('slug', slug).maybeSingle();
    if (e1) { setError(e1.message); return; }
    if (!ev) { setMissing(true); return; }
    const event = ev as unknown as EventRow;
    const [{ data: u }, seats] = await Promise.all([sb.auth.getUser(), sb.rpc('event_seats_taken', { p_event: event.id })]);
    let reg: Registration | null = null, links: Links | null = null, feedback: Feedback | null = null;
    if (u.user) {
      const [r, l, f] = await Promise.all([
        sb.from('event_registrations').select('*').eq('event_id', event.id).eq('user_id', u.user.id).maybeSingle(),
        sb.rpc('event_links_for_me', { p_event: event.id }),
        sb.from('event_feedback').select('*').eq('event_id', event.id).eq('user_id', u.user.id).maybeSingle(),
      ]);
      reg = (r.data as Registration | null) ?? null;
      links = ((l.data as Links[] | null) ?? [])[0] ?? null;
      feedback = (f.data as Feedback | null) ?? null;
    }
    setSt({ event, seats: typeof seats.data === 'number' ? seats.data : null, userId: u.user?.id ?? null, reg, links, feedback });
  }, [slug]);
  useEffect(() => { void load(); }, [load]);
  // The join link opens 30 minutes before the start: check again around then without a reload.
  useEffect(() => {
    if (!st?.reg || st.links?.join_url) return;
    const opens = Date.parse(st.links?.join_opens_at ?? st.event.starts_at) - Date.now();
    if (opens > 0 && opens < 6 * 3_600_000) { const id = setTimeout(() => void load(), opens + 2000); return () => clearTimeout(id); }
  }, [st, load]);

  if (missing) return (
    <Card className="mx-auto mt-8 max-w-md text-center"><Mascot pose="thinking" size={110} className="mx-auto" />
      <h1 className="mt-2 font-display text-2xl font-bold text-heading">{t('We could not find this event')}</h1>
      <p className="mt-1 text-sm text-secondary">{t('The link may be mistyped, or the event is no longer listed.')}</p>
      <Link href={inApp ? '/events' : '/login'} className="mt-4 inline-block text-sm font-bold text-accent underline">{t('See other events')}</Link>
    </Card>
  );
  if (error) return <ErrorBox message={error} onRetry={() => void load()} />;
  if (!st) return <Loading label={t('Loading the event...')} />;

  const { event, reg } = st;
  const active = reg && !reg.cancelled_at ? reg : null;
  const text = eventText(event, lang);
  const w = whenOf(event, now);
  const pageUrl = typeof window !== 'undefined' ? `${window.location.origin}/e/${event.slug}` : `/e/${event.slug}`;
  const full = event.capacity != null && st.seats != null && st.seats >= event.capacity;
  const open = event.status === 'published' && (w === 'upcoming' || w === 'live') && !full;
  const embed = youtubeEmbed(st.links?.recording_url);
  const recording = safeUrl(st.links?.recording_url);

  const downloadIcs = () => {
    const blob = new Blob([eventIcs(event, text.title, pageUrl)], { type: 'text/calendar' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${event.slug}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const cancel = async () => {
    if (!active) return;
    const yes = await askConfirm({ title: t('Cancel your sign-up?'), message: t('Your seat goes to someone else. You can sign up again while the event is open.'), confirmLabel: t('Cancel sign-up'), cancelLabel: t('Keep my seat') });
    if (!yes) return;
    const { error: e } = await supabaseBrowser().from('event_registrations').update({ cancelled_at: new Date().toISOString() }).eq('id', active.id);
    if (e) setError(e.message); else void load();
  };

  return (
    <article className={inApp ? '' : 'pt-2'}>
      <div className="grid gap-6 @4xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <div className="overflow-hidden rounded-3xl border-2 bg-surface">
            {safeUrl(event.cover_url)
              ? <img src={safeUrl(event.cover_url)!} alt="" className="aspect-[16/7] w-full object-cover" />
              : <div className="flex aspect-[16/7] items-end justify-between bg-[url('/art/mochi/scene/hero-campus-lawn.webp')] bg-cover bg-center p-4"><span /><Mascot pose="laptop" size={120} /></div>}
            <div className="space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-2"><EventStatusPill event={event} now={now} /><span className="text-xs font-bold text-secondary">{t('Free · Online')}</span></div>
              <h1 className="font-display text-[clamp(1.75rem,1.2rem+2vw,2.5rem)] font-bold leading-tight text-heading">{text.title}</h1>
              {text.summary && <p className="text-base text-secondary">{text.summary}</p>}
              <EventWhen event={event} now={now} />
              <SeatsNote capacity={event.capacity} taken={st.seats} />
            </div>
          </div>
          {text.description && <Card><h2 className="mb-3 font-display text-xl font-bold text-heading">{t('What you will learn')}</h2><Paragraphs text={text.description} /></Card>}
          {event.speakers?.length > 0 && <Card><Speakers speakers={event.speakers} /></Card>}
        </div>

        <aside className="space-y-4 @4xl:sticky @4xl:top-4 lg:sticky lg:top-4 self-start">
          {w === 'cancelled' && <Card><p className="font-bold">{t('This event is cancelled.')}</p><p className="mt-1 text-sm text-secondary">{t('We will let you know if there is a new date.')}</p></Card>}

          {w !== 'cancelled' && !active && (w === 'upcoming' || w === 'live') && (
            <Card className="space-y-3">
              <h2 className="font-display text-xl font-bold text-heading">{full ? t('This event is full') : t('Save your seat')}</h2>
              {!st.userId && open && (
                <>
                  <p className="text-sm text-secondary">{t('Make a free Campus Quest account to sign up. It takes a minute, and you get reminders and the recording.')}</p>
                  <Link href={`/login?mode=up&next=${encodeURIComponent(`/e/${event.slug}`)}`} className="btn-3d flex min-h-12 w-full items-center justify-center rounded-2xl border-2 border-b-4 border-fun-green-dark bg-fun-green px-4 text-base font-extrabold text-on-fun">{t('Sign up')}</Link>
                  <Link href={`/login?next=${encodeURIComponent(`/e/${event.slug}`)}`} className="block text-center text-sm font-bold text-accent underline">{t('I already have an account')}</Link>
                </>
              )}
              {st.userId && open && <SignupForm event={event} onDone={() => void load()} />}
              {!open && !full && <p className="text-sm text-secondary">{t('Sign-up for this event has closed.')}</p>}
            </Card>
          )}

          {active && w !== 'cancelled' && (
            <Card className="space-y-3">
              <p className="flex items-center gap-2 font-display text-xl font-bold text-heading"><CheckCircle2 className="text-success" aria-hidden />{t("You're in!")}</p>
              {st.links?.needs_parent && reg?.parent_token && <ParentLink token={reg.parent_token} eventTitle={text.title} />}
              {(w === 'upcoming' || w === 'live') && !st.links?.needs_parent && (
                st.links?.join_url
                  ? <a href={safeUrl(st.links.join_url) ?? '#'} target="_blank" rel="noopener noreferrer" className="btn-3d flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-b-4 border-fun-green-dark bg-fun-green px-4 text-base font-extrabold text-on-fun"><Video size={18} aria-hidden />{t('Join now')}</a>
                  : <p className="rounded-xl bg-bg p-3 text-sm">{t('Your join link appears here 30 minutes before the start. We will remind you a day before and an hour before.')}</p>
              )}
              {w === 'upcoming' && (
                <div className="flex flex-wrap gap-2">
                  <a href={googleCalendarUrl(event, text.title, pageUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border-2 px-3 text-sm font-bold hover:bg-bg"><CalendarPlus size={16} aria-hidden />{t('Google Calendar')}</a>
                  <button type="button" onClick={downloadIcs} className="inline-flex min-h-11 items-center gap-2 rounded-xl border-2 px-3 text-sm font-bold hover:bg-bg"><Download size={16} aria-hidden />{t('Apple or Outlook (.ics)')}</button>
                </div>
              )}
              {w === 'upcoming' && <button type="button" onClick={() => void cancel()} className="text-xs font-bold text-secondary underline">{t("I can't come anymore")}</button>}
              {!inApp && <Link href="/journey" className="block text-sm font-bold text-accent underline">{t('Explore Campus Quest while you wait')}</Link>}
            </Card>
          )}

          {w === 'past' && (
            <Card className="space-y-3">
              <h2 className="font-display text-xl font-bold text-heading">{t('Recording')}</h2>
              {!st.userId && <p className="text-sm text-secondary">{t('Sign in to watch the recording.')} <Link className="font-bold text-accent underline" href={`/login?next=${encodeURIComponent(`/e/${event.slug}`)}`}>{t('Sign in')}</Link></p>}
              {st.userId && embed && <div className="aspect-video overflow-hidden rounded-2xl border-2"><iframe src={embed} title={text.title} className="h-full w-full" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" /></div>}
              {st.userId && recording && !embed && <a href={recording} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-bold text-accent underline">{t('Watch the recording')}<ExternalLink size={14} aria-hidden /></a>}
              {st.userId && !recording && <p className="text-sm text-secondary">{t('The recording is not up yet. We will tell you in the bell when it is.')}</p>}
            </Card>
          )}

          {active && (w === 'past' || w === 'live') && event.feedback_open && (
            <Card id="feedback" className="scroll-mt-20 space-y-3">
              <h2 className="font-display text-xl font-bold text-heading">{st.feedback ? t('Your feedback') : t('How was it?')}</h2>
              <FeedbackForm eventId={event.id} existing={st.feedback} onSaved={(f) => setSt((s) => (s ? { ...s, feedback: f } : s))} />
            </Card>
          )}
          {!inApp && st.userId && <Button variant="secondary" className="w-full" onClick={() => { window.location.href = '/events'; }}>{t('See all events')}</Button>}
        </aside>
      </div>
    </article>
  );
}
