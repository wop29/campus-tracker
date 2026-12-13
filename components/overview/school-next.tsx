'use client';
import { T } from '@/components/t';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpDown, CalendarClock, CalendarDays, CheckCircle2, ChevronRight, Landmark, Lightbulb, ListChecks, RefreshCw } from 'lucide-react';
import { Mascot } from '@/components/mascot';
import { EmptyState } from '@/components/ui';
import { SPOT_ART } from '@/lib/art';
import { FilterSelect } from '@/components/filter-select';
import { adviceForNow, daysLeft, mochiTip, nextDeadlineLine, overallCounts, whenLabel, type SchoolNext } from '@/lib/school-next';
import { cn } from '@/lib/utils';
import { useLang } from '@/components/lang';

const fmtDate = (iso: string, lang: 'en' | 'id' = 'en') => new Date(iso).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dueTone = (days: number | null) => days === null ? 'bg-bg text-secondary' : days < 0 ? 'bg-danger/15 text-danger-ink' : days <= 14 ? 'bg-fun-pink/20 text-danger-ink' : days <= 30 ? 'bg-fun-yellow/35 text-ink' : 'bg-fun-green/20 text-ink';
const dueText = (days: number | null, lang: 'en' | 'id' = 'en') => days === null ? (lang === 'id' ? 'Belum ada tanggal' : 'No date yet') : lang === 'id' ? `Deadline ${whenLabel(days, lang)}` : `Due ${whenLabel(days)}`;

/** The lavender banner at the top of To-do: the next deadline in words, three real counts, and a way in. */
export function NextDeadlineBanner({ rows, className }: { rows: SchoolNext[]; className?: string }) {
  const n = rows.find((r) => r.daysLeft !== null && r.daysLeft >= 0);
  const c = overallCounts(rows);
  const { lang } = useLang();
  const line = nextDeadlineLine(rows, lang);
  const [head, ...rest] = line.split('. ');
  const stats = [
    { icon: <Landmark size={20} aria-hidden />, value: String(c.schools), label: c.schools === 1 ? 'school' : 'schools' },
    { icon: <ListChecks size={20} aria-hidden />, value: `${c.done} / ${c.total}`, label: 'items done' },
    { icon: <CalendarDays size={20} aria-hidden />, value: c.nextDays === null ? (lang === 'id' ? 'Belum ada' : 'None') : lang === 'id' ? `${c.nextDays} hari` : `${c.nextDays} ${c.nextDays === 1 ? 'day' : 'days'}`, label: 'until next deadline' },
  ];
  return (
    <section aria-label="Next deadline" className={cn('grid gap-4 rounded-3xl border-2 border-fun-purple/30 bg-lavender p-4 sm:p-5 @4xl:grid-cols-[minmax(0,1.3fr)_auto_auto] @4xl:items-center', className)}>
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-fun-purple-dark shadow-sm" aria-hidden><CalendarClock size={26} /></span>
        <div className="min-w-0">
          {n && <p className="text-xs font-extrabold uppercase tracking-wide text-fun-purple-dark"><T>{"Next deadline ·"}</T>{" "}{fmtDate(n.dueAt!, lang)}</p>}
          <p className="text-lg font-extrabold text-heading sm:text-xl">{head}{rest.length ? '.' : ''}</p>
          {rest.length > 0 && <p className="text-sm text-secondary">{rest.join('. ')}</p>}
        </div>
      </div>
      <dl className="grid grid-cols-3 divide-x-2 divide-fun-purple/15 rounded-2xl bg-surface/80 py-2">
        {stats.map((s) => (
          <div key={s.label} className="flex items-center gap-2 px-3">
            <span className="hidden text-fun-purple-dark sm:block">{s.icon}</span>
            <div><dd className="text-lg font-extrabold tabular-nums text-heading">{s.value}</dd><dt className="text-xs text-secondary"><T>{s.label}</T></dt></div>
          </div>
        ))}
      </dl>
      {n && (
        <Link href={`/applications?a=${n.appId}`} className="btn-3d inline-flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border-2 border-b-4 border-fun-yellow-dark bg-fun-yellow px-5 text-base font-extrabold text-on-fun transition hover:-translate-y-0.5 active:translate-y-[2px] active:border-b-2">
          <T>{"Open"}</T>{" "}{n.school}<ArrowRight size={18} aria-hidden />
        </Link>
      )}
    </section>
  );
}

/** The short "What to do next" card beside the timeline: the next step for the two nearest schools, then the rest. */
export function WhatNextCard({ rows }: { rows: SchoolNext[] }) {
  const top = rows.filter((r) => r.next.length).slice(0, 2);
  const others = rows.length - top.length;
  return (
    <section aria-labelledby="whatnext-h" className="overflow-hidden rounded-3xl border-2 border-fun-green/40 bg-fun-green/10">
      <div className="flex items-start gap-3 p-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- painted flag on a hill */}
        <img src={SPOT_ART['flag-hill'].src} alt="" aria-hidden className="h-16 w-16 shrink-0 object-contain" />
        <div>
          <h2 id="whatnext-h" className="font-display text-2xl font-bold text-heading"><T>{"What to do next"}</T></h2>
          <p className="text-sm text-secondary"><T>{"Nearest deadline first. Tap a school to see its full checklist."}</T></p>
        </div>
      </div>
      <ul className="space-y-2 px-3 pb-3">
        {top.map((r) => (
          <li key={r.appId}>
            <Link href={`/applications?a=${r.appId}`} className="lift flex items-center gap-3 rounded-2xl border-2 border-fun-purple/20 bg-lavender px-3 py-2.5">
              <Landmark size={22} className="shrink-0 text-fun-purple-dark" aria-hidden />
              <span className="min-w-0 flex-1"><span className="block font-extrabold text-heading">{r.school}</span><span className="block break-words text-sm text-secondary">{r.next[0].name}</span></span>
              <ChevronRight size={18} aria-hidden className="shrink-0 text-heading" />
            </Link>
          </li>
        ))}
        {others > 0 && (
          <li>
            <a href="#next-actions" className="lift flex items-center gap-3 rounded-2xl border-2 border-fun-yellow/40 bg-fun-yellow/15 px-3 py-2.5">
              <ListChecks size={22} className="shrink-0 text-fun-orange-dark" aria-hidden />
              <span className="min-w-0 flex-1"><span className="block font-extrabold text-heading"><T>{"Other schools ("}</T>{others})</span><span className="block text-sm text-secondary"><T>{"Keep filling in required items"}</T></span></span>
              <ChevronRight size={18} aria-hidden className="shrink-0 text-heading" />
            </a>
          </li>
        )}
        {!rows.length && <li className="px-1 pb-2 text-sm text-secondary"><T>{"No open applications yet."}</T>{" "}<Link href="/schools?view=find" className="font-bold text-accent underline"><T>{"Find universities"}</T></Link></li>}
      </ul>
    </section>
  );
}

/** Mochi's tip, worked out from the student's own list. */
export function MochiTipCard({ rows }: { rows: SchoolNext[] }) {
  const { lang } = useLang();
  return (
    <section aria-label="Mochi's tip" className="flex items-center gap-3 rounded-3xl border-2 border-fun-yellow/50 bg-fun-yellow/20 p-4">
      <Mascot pose="pointing" size={84} decorative className="mochi-idle shrink-0" />
      <div>
        <h2 className="font-display text-xl font-bold text-heading"><T>{"Mochi's tip"}</T></h2>
        <p className="mt-0.5 text-sm text-ink">{mochiTip(rows, lang)}</p>
      </div>
    </section>
  );
}

type SortKey = 'deadline' | 'left' | 'name';
/** Every open school with its next actions, filterable and sortable. Each action shows when it is due. */
export function NextActions({ rows, now }: { rows: SchoolNext[]; now: Date }) {
  const { lang, t } = useLang();
  const [school, setSchool] = useState('');
  const [soon, setSoon] = useState(false);
  const [going, setGoing] = useState(false);
  const [sort, setSort] = useState<SortKey>('deadline');
  const shown = useMemo(() => {
    const f = rows.filter((r) => (!school || r.appId === school) && (!soon || (r.daysLeft !== null && r.daysLeft <= 14)) && (!going || (r.done > 0 && r.left > 0)));
    if (sort === 'left') return [...f].sort((a, b) => b.left - a.left || a.school.localeCompare(b.school));
    if (sort === 'name') return [...f].sort((a, b) => a.fullName.localeCompare(b.fullName));
    return f;
  }, [rows, school, soon, going, sort]);
  const chip = (on: boolean) => cn('inline-flex min-h-11 items-center gap-2 rounded-2xl border-2 px-4 text-sm font-extrabold transition', on ? 'border-fun-purple-dark/40 bg-lavender text-heading' : 'border-line/30 bg-surface text-ink hover:bg-bg');
  return (
    <section id="next-actions" aria-labelledby="actions-h" className="scroll-mt-4">
      <h2 id="actions-h" className="mb-3 font-display text-2xl font-bold text-heading"><T>{"Next actions, school by school"}</T></h2>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2">
          <FilterSelect label="School" anyLabel="All schools" className="min-w-[180px]" value={school} onChange={setSchool} options={rows.map((r) => ({ value: r.appId, label: r.school }))} />
          <button type="button" aria-pressed={soon} onClick={() => setSoon((v) => !v)} className={chip(soon)}><CalendarDays size={16} aria-hidden /><T>{"Due soon"}</T></button>
          <button type="button" aria-pressed={going} onClick={() => setGoing((v) => !v)} className={chip(going)}><RefreshCw size={16} aria-hidden /><T>{"In progress"}</T></button>
        </div>
        <label className="inline-flex min-h-11 items-center gap-2 rounded-2xl border-2 border-line/30 bg-surface px-3 text-sm font-extrabold text-ink">
          <ArrowUpDown size={16} aria-hidden /><span className="sr-only"><T>{"Sort"}</T></span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="bg-transparent font-extrabold outline-none">
            <option value="deadline">{t('Nearest deadline')}</option><option value="left">{t('Most left to do')}</option><option value="name">{t('School A to Z')}</option>
          </select>
        </label>
      </div>
      {shown.length === 0 ? (
        rows.length ? <p className="rounded-2xl border-2 border-dashed bg-surface p-6 text-center text-sm text-secondary"><T>{"Nothing matches these filters."}</T></p>
          : <EmptyState art="nothing-due" title="Nothing to do right now" hint="No open applications. Save a few schools in Find universities and start one when you are ready." />
      ) : (
        <ul className="space-y-3">
          {shown.map((r) => {
            const pct = r.total ? Math.round((r.done / r.total) * 100) : 0;
            return (
              <li key={r.appId} className="grid gap-4 rounded-3xl border-2 bg-surface p-4 shadow-[0_3px_0_var(--color-border)] sm:p-5 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
                <div className="md:border-r-2 md:border-border md:pr-4">
                  <Link href={`/applications?a=${r.appId}`} className="font-display text-xl font-bold leading-tight text-heading hover:underline">{r.fullName}</Link>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {r.round && <span className="rounded-xl bg-lavender px-2.5 py-1 text-sm font-extrabold text-heading">{r.round}</span>}
                    <span className={cn('inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-sm font-extrabold', dueTone(r.daysLeft))}><CalendarDays size={14} aria-hidden />{dueText(r.daysLeft, lang)}</span>
                  </div>
                  <div className="mt-3 flex items-center gap-2" aria-label={`${r.done} of ${r.total} required items ready`}>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-border"><div className="bar-grow h-full rounded-full bg-fun-green" style={{ width: `${pct}%` }} /></div>
                    <span className="text-xs font-bold tabular-nums text-secondary">{t('{done} of {total}', { done: r.done, total: r.total })}</span>
                  </div>
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold italic text-heading"><T>{"Next actions"}</T></h3>
                  {r.next.length ? (
                    <ul className="mt-1 divide-y-2 divide-border/60">
                      {r.next.map((i) => {
                        const d = i.dueAt ? daysLeft(i.dueAt, now) : null;
                        return (
                          <li key={i.id} className="flex items-start justify-between gap-3 py-2">
                            <Link href={`/applications?a=${r.appId}`} className="min-w-0 break-words text-sm text-ink hover:text-accent">
                              {i.name}{i.optional && <span className="ml-1 text-xs font-bold text-secondary">{t('(optional)')}</span>}{i.inProgress && <span className="ml-1 text-xs font-bold text-accent-ink"><T>{"· in progress"}</T></span>}
                            </Link>
                            <span className={cn('shrink-0 rounded-xl px-2.5 py-1 text-xs font-extrabold', dueTone(d))}>{dueText(d, lang)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-2 flex items-center gap-2 text-sm font-bold text-success-ink"><CheckCircle2 size={16} aria-hidden /><T>{"All ready. Submit on the school's site, then mark it submitted."}</T></p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Practical advice for the time left before the nearest deadline. */
export function AdviceCard({ rows, className }: { rows: SchoolNext[]; className?: string }) {
  const n = rows.find((r) => r.daysLeft !== null && r.daysLeft >= 0) ?? rows.find((r) => r.daysLeft !== null) ?? null;
  const a = adviceForNow(n?.daysLeft ?? null);
  const { lang, t } = useLang();
  const due = n && n.daysLeft !== null && n.daysLeft >= 0 ? ` (${lang === 'id' ? `deadline ${n.school} ${whenLabel(n.daysLeft, lang)}` : `${n.school} is due ${whenLabel(n.daysLeft)}`})` : '';
  return (
    <section aria-labelledby="advice-h" className={cn('rounded-3xl border-2 border-fun-purple/25 bg-lavender p-4 sm:p-5', className)}>
      <h2 id="advice-h" className="flex items-center gap-2 font-display text-xl font-bold text-heading"><Lightbulb size={22} className="text-fun-orange-dark" aria-hidden /><T>{"Good to know right now"}</T></h2>
      <p className="mt-1 text-sm font-extrabold text-ink">{t(a.title)}{due}</p>
      <ul className="mt-2 space-y-1.5">
        {a.points.map((p) => <li key={p} className="flex items-start gap-2 text-sm"><CheckCircle2 size={18} className="mt-0.5 shrink-0 text-fun-green-dark" aria-hidden />{t(p)}</li>)}
      </ul>
    </section>
  );
}

/** Older name, kept so any caller still works: the per-school list is now NextActions. */
export const SchoolNextList = ({ rows }: { rows: SchoolNext[] }) => <NextActions rows={rows} now={new Date()} />;
