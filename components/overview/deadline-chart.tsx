'use client';
import { T } from '@/components/t';
import Link from 'next/link';
import { Landmark } from 'lucide-react';
import { EmptyState } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { DeadlineRowView } from '@/lib/overview-logic';
import { CHART_DAYS, SOON_DAYS, calendarDaysLeft, daysLeftText, dotPosition, monthTicks, urgency, type Urgency } from '@/lib/deadline-chart';

// Blue for later, orange for soon. Colour always comes with words ("4 days left"), never alone.
const DOT: Record<Urgency, string> = { overdue: 'bg-fun-orange-dark', soon: 'bg-fun-orange-dark', later: 'bg-fun-blue-dark' };
const RAIL: Record<Urgency, string> = { overdue: 'bg-fun-orange/30', soon: 'bg-fun-orange/30', later: 'bg-fun-blue/25' };
const INK: Record<Urgency, string> = { overdue: 'text-warning-ink', soon: 'text-warning-ink', later: 'text-accent-ink' };

/** "11 Dec, 11:59 PM EST" in the deadline's own time zone. */
const fmtDue = (iso: string, timeZone: string) => {
  const d = new Date(iso);
  try {
    const day = new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short' }).format(d);
    const time = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(d);
    return `${day}, ${time}`;
  } catch { return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }
};

export type UndatedApp = { id: string; label: string };

/** Drawn timeline of upcoming deadlines: one row per deadline, today on the left, about two months across. */
export function DeadlineChart({ rows, now, undated, totalDeadlines }: { rows: DeadlineRowView[]; now: Date; undated: UndatedApp[]; totalDeadlines: number }) {
  const ticks = monthTicks(now, CHART_DAYS);
  const items = rows.map((r) => {
    const days = calendarDaysLeft(r.deadline.due_at, now, r.deadline.timezone);
    return { r, days, u: urgency(days), pct: dotPosition(days) };
  });
  const next = items[0];
  const name = (r: DeadlineRowView) => r.school?.short_name || r.school?.name || 'This school';
  const headline = !next ? null
    : next.days < 0 ? `${name(next.r)} is past its deadline`
    : next.days === 0 ? `${name(next.r)} is due today`
    : `Your next deadline is ${name(next.r)}, in ${next.days} ${next.days === 1 ? 'day' : 'days'}`;

  if (!items.length) {
    return (
      <div className="space-y-3">
        <EmptyState pose="reading" title={totalDeadlines ? 'Nothing due in the next two months. Breathe.' : 'Your deadlines will show up here'}
          hint={totalDeadlines ? 'Deadlines appear on this timeline when they are less than two months away.' : 'Create an application and choose a round. Its deadline will appear on this timeline.'}
          action={<Link href="/applications" className="text-sm font-bold text-accent underline"><T>{"Open Applications"}</T></Link>} />
        <Undated list={undated} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="sr-only"><T>{headline}</T></p>
        <p className="text-sm text-secondary">{items.length} {items.length === 1 ? 'deadline' : 'deadlines'} <T>{"in the next two months. Times are shown in each school's own time zone."}</T></p>
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs font-bold text-secondary" aria-label="How to read the timeline">
        <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-fun-orange-dark" aria-hidden /><T>{"Due in"}</T>{" "}{SOON_DAYS} <T>{"days or fewer"}</T></li>
        <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-fun-blue-dark" aria-hidden /><T>{"More than"}</T>{" "}{SOON_DAYS} <T>{"days away"}</T></li>
        <li className="flex items-center gap-1.5"><span className="h-3.5 w-0.5 bg-ink" aria-hidden /><T>{"Today"}</T></li>
      </ul>
      <div className="@container rounded-2xl border-2 border-b-4 bg-surface px-4 pb-2 pt-3">
        {/* Month labels line up with the track column below. */}
        <div className="hidden grid-cols-[10rem_6rem_minmax(0,1fr)] gap-4 @2xl:grid @4xl:grid-cols-[12rem_7rem_minmax(0,1fr)]" aria-hidden>
          <span className="text-xs font-extrabold text-secondary"><T>{"Application"}</T></span>
          <span className="text-xs font-extrabold text-secondary"><T>{"Progress"}</T></span>
          <div className="relative h-5 text-xs font-extrabold text-secondary">
            <span className="absolute left-0 text-ink"><T>{"Today"}</T></span>
            {ticks.map((t) => <span key={t.label} className="absolute -translate-x-1/2" style={{ left: `${t.pct}%` }}><T>{t.label}</T></span>)}
          </div>
        </div>
        <ol>
          {items.map(({ r, days, u, pct }, idx) => {
            // Labels sit on the roomier side of the dot, so they never run past the card.
            const flip = pct > 45;
            const done = r.total ? Math.round((r.done / r.total) * 100) : 0;
            return (
              <li key={r.deadline.id} className="grid gap-x-4 border-t border-line/20 py-2 first:border-t-0 @2xl:grid-cols-[10rem_6rem_minmax(0,1fr)] @2xl:items-center @4xl:grid-cols-[12rem_7rem_minmax(0,1fr)]">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={cn('hidden h-10 w-10 shrink-0 items-center justify-center rounded-2xl @2xl:flex', TILE[idx % TILE.length])} aria-hidden><Landmark size={20} /></span>
                  <div className="min-w-0">
                  <Link href={`/applications?a=${r.app.id}`} className="block truncate font-extrabold text-ink hover:underline">{name(r)}</Link>
                  <p className="truncate text-xs text-secondary">{r.total ? `${r.done} of ${r.total} items done` : 'No checklist yet'}</p>
                  {/* On phones the floating label would run off the edge, so the date sits under the name instead. */}
                  <p className="text-xs @2xl:hidden"><span className="font-bold text-ink">{fmtDue(r.deadline.due_at, r.deadline.timezone)} · {r.deadline.name}</span> <span className={cn('font-bold', INK[u])}>{daysLeftText(days)}</span></p>
                  </div>
                </div>
                <div className="hidden @2xl:block" aria-label={`${done}% of items done`}>
                  <p className="text-sm font-extrabold tabular-nums text-ink">{done}%</p>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-border"><div className="bar-grow h-full rounded-full bg-fun-green" style={{ width: `${done}%` }} /></div>
                </div>
                <div className="relative h-8 @2xl:h-14" role="img" aria-label={`${name(r)}, ${r.deadline.name}, ${fmtDue(r.deadline.due_at, r.deadline.timezone)}, ${daysLeftText(days)}`}>
                  {ticks.map((t) => <span key={t.label} className="absolute inset-y-0 w-px bg-line/20" style={{ left: `${t.pct}%` }} aria-hidden />)}
                  <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-line/25" aria-hidden />
                  <span className={cn('absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full', RAIL[u])} style={{ width: `${pct}%` }} aria-hidden />
                  <span className="absolute inset-y-0 left-0 w-0.5 bg-ink" aria-hidden />
                  <span className={cn('absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-surface shadow-[0_0_0_2px_currentColor]', DOT[u], INK[u])} style={{ left: `max(10px, ${pct}%)` }} aria-hidden />
                  <span className={cn('absolute top-1/2 hidden -translate-y-1/2 whitespace-nowrap text-xs leading-tight @2xl:block', flip ? 'text-right' : 'text-left')}
                    style={flip ? { right: `calc(${100 - pct}% + 16px)` } : { left: `calc(max(10px, ${pct}%) + 16px)` }} aria-hidden>
                    <span className="block font-extrabold text-ink">{fmtDue(r.deadline.due_at, r.deadline.timezone)} · {r.deadline.name}</span>
                    <span className={cn('block font-bold', INK[u])}>{daysLeftText(days)}</span>
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <Undated list={undated} />
    </div>
  );
}

const TILE = ['bg-fun-purple/20 text-fun-purple-dark', 'bg-fun-orange/20 text-fun-orange-dark', 'bg-fun-blue/20 text-fun-blue-dark', 'bg-fun-green/20 text-fun-green-dark', 'bg-fun-pink/20 text-fun-pink-dark'];

function Undated({ list }: { list: UndatedApp[] }) {
  if (!list.length) return null;
  return (
    <p className="rounded-2xl border-2 border-dashed border-line/50 bg-surface/60 px-4 py-3 text-sm text-secondary">
      <span className="font-extrabold text-ink"><T>{"No date yet:"}</T>{" "}</span>
      {list.map((a, i) => <span key={a.id}>{i > 0 && ', '}<Link href={`/applications?a=${a.id}`} className="font-bold text-accent underline"><T>{a.label}</T></Link></span>)}.
      {' '}{list.length === 1 ? 'It shows' : 'They show'} <T>{"on the timeline once you pick a round."}</T>
    </p>
  );
}
