'use client';
import { T } from '@/components/t';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Settings2, Star, Video } from 'lucide-react';
import { useLang } from '@/components/lang';
import { PageHero } from '@/components/page-hero';
import { Card, EmptyState, ErrorBox, Loading, Pill } from '@/components/ui';
import { EventStatusPill, EventWhen, useNow } from '@/components/events/bits';
import { supabaseBrowser } from '@/lib/supabase/client';
import { EVENT_COLS, eventText, groupEvents, type EventRow } from '@/lib/events';

type Mine = { event_id: string; cancelled_at: string | null; age_band: string; parent_consent_at: string | null };

export default function EventsPage() {
  const { lang, t } = useLang();
  const now = useNow();
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [mine, setMine] = useState<Map<string, Mine>>(new Map());
  const [fb, setFb] = useState<Set<string>>(new Set());
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const sb = supabaseBrowser();
    const [e, r, f, a] = await Promise.all([
      sb.from('events').select(EVENT_COLS).neq('status', 'draft').order('starts_at', { ascending: false }).limit(200),
      sb.from('event_registrations').select('event_id,cancelled_at,age_band,parent_consent_at'),
      sb.from('event_feedback').select('event_id'),
      sb.rpc('is_admin'),
    ]);
    if (e.error) { setError(e.error.message); return; }
    setEvents((e.data ?? []) as unknown as EventRow[]);
    setMine(new Map(((r.data ?? []) as Mine[]).filter((x) => !x.cancelled_at).map((x) => [x.event_id, x])));
    setFb(new Set(((f.data ?? []) as { event_id: string }[]).map((x) => x.event_id)));
    setAdmin(a.data === true);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const g = events ? groupEvents(events, now) : null;
  const card = (e: EventRow, kind: 'live' | 'upcoming' | 'past') => {
    const text = eventText(e, lang);
    const reg = mine.get(e.id);
    return (
      <li key={e.id}>
        <Link href={`/events/${e.slug}`} className="lift block h-full rounded-3xl border-2 border-b-4 bg-surface p-4 transition hover:border-accent">
          <div className="flex flex-wrap items-center gap-2"><EventStatusPill event={e} now={now} />
            {reg && <Pill tone="green" icon={<CheckCircle2 size={12} aria-hidden />}>{t("You're in")}</Pill>}
            {reg && reg.age_band === 'under18' && !reg.parent_consent_at && kind !== 'past' && <Pill tone="orange">{t('Waiting for a parent')}</Pill>}
          </div>
          <h3 className="mt-2 font-display text-lg font-bold leading-snug text-heading">{text.title}</h3>
          {text.summary && <p className="mt-1 line-clamp-2 text-sm text-secondary">{text.summary}</p>}
          <EventWhen event={e} now={kind === 'past' ? undefined : now} className="mt-3" />
          <p className="mt-3 flex items-center gap-1.5 text-sm font-extrabold text-accent">
            {kind === 'live' ? (reg ? <><Video size={15} aria-hidden />{t('Join now')}</> : t('Sign up and join'))
              : kind === 'upcoming' ? (reg ? t('See details') : t('Sign up'))
              : reg && !fb.has(e.id) && e.feedback_open ? <><Star size={15} aria-hidden />{t('Give feedback')}</> : <><Video size={15} aria-hidden />{t('Watch the recording')}</>}
          </p>
        </Link>
      </li>
    );
  };

  return (
    <div className="space-y-8">
      <PageHero title="Events" subtitle="Free online sessions about universities, scholarships and applications. Sign up, join live, or watch the recording." pose="laptop" scene="library-steps"
        actions={admin ? <Link href="/events/admin" className="inline-flex min-h-11 items-center gap-2 rounded-2xl border-2 border-b-4 bg-surface px-4 text-sm font-extrabold hover:bg-bg"><Settings2 size={16} aria-hidden />{t('Organiser tools')}</Link> : undefined} />
      {error && <ErrorBox message={error} onRetry={() => void load()} />}
      {!g && !error && <Loading label={t('Loading events...')} />}
      {g && !g.live.length && !g.upcoming.length && !g.past.length && <Card><EmptyState title={t('No events yet')} hint={t('New events show up here. We will tell you in the bell when one is announced.')} art="nothing-due" /></Card>}
      {g && g.live.length > 0 && <section><h2 className="mb-3 font-display text-2xl font-bold text-heading">{t('Live now')}</h2><ul className="grid gap-4 @3xl:grid-cols-2">{g.live.map((e) => card(e, 'live'))}</ul></section>}
      {g && g.upcoming.length > 0 && <section><h2 className="mb-3 font-display text-2xl font-bold text-heading">{t('Upcoming')}</h2><ul className="grid gap-4 @3xl:grid-cols-2 @6xl:grid-cols-3">{g.upcoming.map((e) => card(e, 'upcoming'))}</ul></section>}
      {g && g.past.length > 0 && <section><h2 className="mb-3 font-display text-2xl font-bold text-heading">{t('Past events')}</h2><ul className="grid gap-4 @3xl:grid-cols-2 @6xl:grid-cols-3">{g.past.map((e) => card(e, 'past'))}</ul></section>}
    </div>
  );
}
