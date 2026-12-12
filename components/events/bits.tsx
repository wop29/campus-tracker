'use client';
import { CalendarDays, Clock, Mic, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLang } from '@/components/lang';
import { Pill } from '@/components/ui';
import { countdown, formatEventTime, localTimeNote, whenOf, type EventRow } from '@/lib/events';

/** The viewer's own time zone, read after mount so the server and browser render the same first. */
export function useViewerTz() {
  const [tz, setTz] = useState('');
  useEffect(() => { try { setTz(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { /* keep blank */ } }, []);
  return tz;
}
/** "Now", refreshed every minute, so countdowns and the join button change on their own. */
export function useNow(stepMs = 60_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), stepMs); return () => clearInterval(id); }, [stepMs]);
  return now;
}

export function EventWhen({ event, now, className }: { event: Pick<EventRow, 'starts_at' | 'ends_at' | 'timezone'>; now?: Date; className?: string }) {
  const { lang, t } = useLang();
  const tz = useViewerTz();
  const local = tz ? localTimeNote(event.starts_at, event.timezone, tz, lang) : null;
  return (
    <div className={className}>
      <p className="flex items-start gap-2 text-sm font-bold text-ink"><CalendarDays size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden />{formatEventTime(event.starts_at, event.ends_at, event.timezone, lang)}</p>
      {local && <p className="ml-6 text-xs text-secondary">{t('Your time: {time}', { time: local })}</p>}
      {now && Date.parse(event.starts_at) > now.getTime() && <p className="ml-6 mt-0.5 flex items-center gap-1 text-xs font-bold text-fun-green-dark"><Clock size={12} aria-hidden />{countdown(event.starts_at, now, lang)}</p>}
    </div>
  );
}

export function EventStatusPill({ event, now }: { event: Pick<EventRow, 'starts_at' | 'ends_at' | 'status'>; now: Date }) {
  const { t } = useLang();
  const w = whenOf(event, now);
  if (event.status === 'draft') return <Pill tone="neutral">{t('Draft')}</Pill>;
  if (w === 'cancelled') return <Pill tone="pink">{t('Cancelled')}</Pill>;
  if (w === 'live') return <Pill tone="green"><span className="mr-1 inline-block h-2 w-2 animate-pulse rounded-full bg-danger motion-reduce:animate-none" aria-hidden />{t('Live now')}</Pill>;
  if (w === 'upcoming') return <Pill tone="blue">{t('Upcoming')}</Pill>;
  return <Pill tone="neutral">{t('Finished')}</Pill>;
}

export function Speakers({ speakers }: { speakers: EventRow['speakers'] }) {
  const { t } = useLang();
  if (!speakers?.length) return null;
  return (
    <div>
      <p className="mb-1 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-secondary"><Mic size={14} aria-hidden />{t('Speakers')}</p>
      <ul className="space-y-1">
        {speakers.map((s, i) => <li key={i} className="text-sm"><span className="font-bold">{s.name}</span>{s.role && <span className="text-secondary">, {s.role}</span>}</li>)}
      </ul>
    </div>
  );
}

export function SeatsNote({ capacity, taken }: { capacity: number | null; taken: number | null }) {
  const { t } = useLang();
  if (!capacity || taken == null) return null;
  const left = Math.max(0, capacity - taken);
  return <p className="flex items-center gap-2 text-xs font-bold text-secondary"><Users size={14} aria-hidden />{left === 0 ? t('Full') : t('{n} seats left', { n: left })}</p>;
}

/** Description text with blank-line paragraphs; plain text only, so nothing an organiser pastes can run as code. */
export function Paragraphs({ text }: { text: string }) {
  return <div className="space-y-3 text-sm leading-relaxed text-ink">{text.split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}</div>;
}
