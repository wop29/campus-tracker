'use client';
import Link from 'next/link';
import { ArrowRight, CalendarClock, CheckCircle2, Circle } from 'lucide-react';
import { adviceForNow, nextDeadlineLine, whenLabel, type SchoolNext } from '@/lib/school-next';
import { cn } from '@/lib/utils';

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const tone = (days: number | null) => days === null ? 'bg-bg text-secondary' : days < 0 ? 'bg-danger/15 text-danger' : days <= 7 ? 'bg-fun-orange/25 text-ink' : days <= 30 ? 'bg-fun-yellow/30 text-ink' : 'bg-fun-green/15 text-ink';

/** The one line every student needs first: which school is due next, and when. */
export function NextDeadlineBanner({ rows, className }: { rows: SchoolNext[]; className?: string }) {
  const n = rows.find((r) => r.daysLeft !== null && r.daysLeft >= 0);
  return (
    <div className={cn('flex flex-wrap items-center gap-3 rounded-3xl border-2 border-b-[6px] border-fun-blue-dark bg-fun-blue p-4 text-on-fun sm:p-5', className)} role="status">
      <CalendarClock size={28} aria-hidden className="shrink-0" />
      <div className="min-w-[220px] flex-1">
        {n && <p className="text-xs font-extrabold uppercase tracking-wide opacity-80">Next deadline · {fmtDate(n.dueAt!)}</p>}
        <p className="text-lg font-extrabold sm:text-xl">{nextDeadlineLine(rows)}</p>
      </div>
      {n && (
        <Link href={`/applications?a=${n.appId}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl border-2 border-b-4 border-fun-yellow-dark bg-fun-yellow px-4 text-sm font-extrabold text-on-fun hover:-translate-y-0.5">
          Open {n.school}<ArrowRight size={16} aria-hidden />
        </Link>
      )}
    </div>
  );
}

/** What to do next for each school, nearest deadline first. Each card shows the next few open checklist items. */
export function SchoolNextList({ rows }: { rows: SchoolNext[] }) {
  if (!rows.length) return <p className="text-sm text-secondary">No open applications. Add a school in Find universities and its checklist appears here.</p>;
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {rows.map((r) => {
        const pct = r.total ? Math.round((r.done / r.total) * 100) : 0;
        return (
          <li key={r.appId} className="flex flex-col rounded-2xl border-2 border-b-4 bg-surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <Link href={`/applications?a=${r.appId}`} className="text-base font-extrabold hover:text-accent">{r.school}</Link>
                {r.round && <span className="ml-1.5 text-xs font-bold text-secondary">{r.round}</span>}
              </div>
              <span className={cn('rounded-full px-2.5 py-1 text-xs font-extrabold', tone(r.daysLeft))}>
                {r.daysLeft === null ? 'No deadline set' : r.daysLeft < 0 ? `Due ${whenLabel(r.daysLeft)}` : `Due ${whenLabel(r.daysLeft)}`}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2" aria-label={`${r.done} of ${r.total} required items ready`}>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-fun-green" style={{ width: `${pct}%` }} /></div>
              <span className="text-xs font-bold text-secondary tabular-nums">{r.done} of {r.total} ready</span>
            </div>
            {r.next.length ? (
              <ol className="mt-3 space-y-1.5">
                {r.next.map((i, k) => (
                  <li key={i.id} className="flex items-start gap-2 text-sm">
                    {k === 0 ? <ArrowRight size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden /> : <Circle size={14} className="mt-1 shrink-0 text-secondary" aria-hidden />}
                    <span className={cn('break-words', k === 0 && 'font-extrabold')}>{i.name}{i.optional && <span className="ml-1 text-xs font-bold text-secondary">(optional)</span>}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 flex items-center gap-2 text-sm font-bold text-fun-green-dark"><CheckCircle2 size={16} aria-hidden />All ready. Submit on the school&apos;s site, then mark it submitted.</p>
            )}
            <Link href={`/applications?a=${r.appId}`} className="mt-3 self-start text-sm font-extrabold text-accent underline underline-offset-4">Open checklist</Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Practical advice for the time left before the nearest deadline. */
export function AdviceCard({ rows, className }: { rows: SchoolNext[]; className?: string }) {
  const n = rows.find((r) => r.daysLeft !== null && r.daysLeft >= 0) ?? rows.find((r) => r.daysLeft !== null) ?? null;
  const a = adviceForNow(n?.daysLeft ?? null);
  return (
    <section aria-labelledby="advice-h" className={cn('rounded-2xl border-2 bg-surface p-4', className)}>
      <p className="text-xs font-extrabold uppercase tracking-wide text-secondary">Good to know right now</p>
      <h2 id="advice-h" className="mt-0.5 text-base font-extrabold">{a.title}{n && n.daysLeft !== null && n.daysLeft >= 0 ? ` (${n.school} is due ${whenLabel(n.daysLeft)})` : ''}</h2>
      <ul className="mt-2 space-y-1.5">
        {a.points.map((p) => <li key={p} className="flex items-start gap-2 text-sm"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-fun-green-dark" aria-hidden />{p}</li>)}
      </ul>
    </section>
  );
}
