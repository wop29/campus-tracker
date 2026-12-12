'use client';
import { T } from '@/components/t';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { RESULT_LABEL, dueLabel, readyText, resultLabel } from '@/lib/results';
import { cityStampFor } from '@/lib/art';
import { tiltFor } from '@/lib/passport';
import { InkStamp } from '@/components/ink-stamp';
import { STAGES } from '@/lib/constants';
import type { AppView } from './view-model';

const SORTS = [
  { id: 'deadline', label: 'Nearest deadline' },
  { id: 'school', label: 'School (A to Z)' },
  { id: 'stage', label: 'Stage' },
  { id: 'priority', label: 'Priority' },
  { id: 'added', label: 'Recently added' },
] as const;
type SortId = (typeof SORTS)[number]['id'];
const stageRank = (st: string) => { const i = (STAGES as readonly string[]).indexOf(st); return i < 0 ? 999 : i; };
function sortViews(views: AppView[], by: SortId): AppView[] {
  if (by === 'deadline') return views; // already nearest deadline first
  const cmp: Record<Exclude<SortId, 'deadline'>, (a: AppView, b: AppView) => number> = {
    school: (a, b) => a.school.localeCompare(b.school) || a.row.program.localeCompare(b.row.program),
    stage: (a, b) => stageRank(a.row.stage) - stageRank(b.row.stage) || a.school.localeCompare(b.school),
    priority: (a, b) => a.row.priority - b.row.priority || a.school.localeCompare(b.school),
    added: (a, b) => String(b.row.created_at ?? '').localeCompare(String(a.row.created_at ?? '')),
  };
  return [...views].sort(cmp[by]);
}

/** Left pane: one card per application. Nearest deadline first unless the student picks another order. */
export function ApplicationList({ views, selectedId, className }: { views: AppView[]; selectedId: string | null; className?: string }) {
  const [by, setBy] = useState<SortId>('deadline');
  const shown = useMemo(() => sortViews(views, by), [views, by]);
  return (
    <nav aria-label="My applications" className={cn('w-full shrink-0 flex-col gap-3 lg:w-[300px]', className)}>
      <h2 className="mb-1 flex items-center gap-2 font-display text-2xl font-bold text-heading">{/* eslint-disable-next-line @next/next/no-img-element -- Mochi on a laptop */}<img src="/art/mochi/header-laptop.webp" alt="" aria-hidden className="mochi-idle h-12 w-12 object-contain" /><T>{"My applications"}</T></h2>
      {views.length > 1 && (
        <label className="flex items-center gap-2 text-[13px] font-bold text-secondary"><T>{"Sort by"}</T>
          <select value={by} onChange={(e) => setBy(e.target.value as SortId)} aria-label="Sort applications" className="min-h-9 flex-1 rounded-lg border-2 border-line bg-surface px-2 text-[13px] font-bold text-ink">
            {SORTS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
      )}
      {shown.map((v) => {
        const active = v.row.id === selectedId;
        const left = v.phase === 'prepare' ? readyText(v.progress) : v.phase === 'submitted' ? 'Submitted' : RESULT_LABEL[v.row.stage] ?? 'Result';
        const right = v.phase === 'prepare' ? dueLabel(v.due?.due_at) : v.phase === 'submitted' ? resultLabel(v.result.date) : '';
        // Once it is sent, the card gets an inked passport stamp from the school's city (decorative: the text already says Submitted).
        const stamp = v.phase === 'prepare' ? null : cityStampFor(v.row.school?.location, v.row.school?.country);
        return (
          <Link key={v.row.id} href={`/applications?a=${v.row.id}`} scroll={false} aria-current={active ? 'page' : undefined}
            className={cn('relative flex flex-col gap-2 rounded-2xl border-2 bg-surface p-4 transition hover:bg-bg',
              active ? 'border-fun-green-dark shadow-[0_3px_0_var(--color-fun-green-dark)]' : 'shadow-[0_3px_0_var(--color-border)]')}>
            {stamp && <InkStamp stamp={stamp} size={56} color="#2E6B3A" rotate={tiltFor(v.row.id)} className="pointer-events-none absolute right-2 top-2 opacity-90" />}
            <span className={cn('font-display text-lg font-bold leading-tight text-heading', stamp && 'pr-12')}>{v.school}</span>
            <span className={cn('text-sm text-secondary', stamp && 'pr-12')}>{v.row.program}</span>
            <span className="block h-2 overflow-hidden rounded-full bg-border/70" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v.phase === 'prepare' ? v.progress.percent : 100} aria-label="Checklist progress">
              <span className="bar-grow block h-2 rounded-full bg-fun-green-dark" style={{ width: `${v.phase === 'prepare' ? v.progress.percent : 100}%` }} />
            </span>
            <span className="flex justify-between gap-2 text-[13px] font-bold text-secondary"><span>{left}</span><span>{right}</span></span>
          </Link>
        );
      })}
      <Link href="/schools" className="flex min-h-12 items-center justify-center rounded-2xl border-2 border-dashed border-line px-3 text-[15px] font-extrabold text-primary hover:bg-surface"><T>{"+ Find a university"}</T></Link>
      <p className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-[13px] font-bold">
        <Link href="/applications?view=tasks" className="text-secondary underline hover:text-ink"><T>{"My tasks"}</T></Link>
        <Link href="/profile" className="text-secondary underline hover:text-ink"><T>{"Your story (answers to reuse)"}</T></Link>
        {views.some((v) => v.row.stage === 'admitted') && <Link href="/applications?view=decisions" className="text-secondary underline hover:text-ink"><T>{"Compare offers"}</T></Link>}
      </p>
    </nav>
  );
}
