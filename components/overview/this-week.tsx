'use client';
import { useState } from 'react';
import Link from 'next/link';
import { thisWeek, type WeekKind } from '@/lib/this-week';
import type { OverviewData } from '@/lib/overview-data';
import { Card } from '@/components/ui';

const KIND: Record<WeekKind, string> = { deadline: 'Deadline', requirement: 'Requirement', task: 'Task', essay: 'Essay', interview: 'Interview', decision: 'Deposit' };
const COLLAPSED = 8;

/** One list for the next 7 days across every school. The first thing on the page, because students think in weeks, not schools. */
export function ThisWeek({ data, now }: { data: OverviewData; now: Date }) {
  const w = thisWeek(data, now);
  const [all, setAll] = useState(false);
  if (w.total === 0) return <Card className="mb-4"><h2 className="text-base font-extrabold">Due this week</h2><p className="mt-1 text-sm text-secondary">Nothing is due in the next 7 days. Good time to work on an essay or a checklist item.</p></Card>;
  let shown = 0;
  return (
    <Card className="mb-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-extrabold">Due this week</h2>
        <p className="text-xs font-bold text-secondary">{w.total} {w.total === 1 ? 'item' : 'items'}{w.overdue ? `, ${w.overdue} overdue` : ''}</p>
      </div>
      <div className="mt-2 space-y-3">
        {w.groups.map((g) => {
          const items = g.items.filter(() => all || shown++ < COLLAPSED);
          if (items.length === 0) return null;
          return (
            <section key={g.day} aria-label={g.label}>
              <h3 className={`text-xs font-extrabold uppercase tracking-wide ${g.day === 'overdue' ? 'text-danger' : 'text-secondary'}`}>{g.label}</h3>
              <ul className="mt-1 divide-y divide-line">
                {items.map((i) => (
                  <li key={i.id}>
                    <Link href={i.href} className="flex min-h-11 items-center gap-2 py-1 text-sm hover:text-accent">
                      <span className="w-24 shrink-0 text-xs font-bold text-secondary">{KIND[i.kind]}</span>
                      <span className="min-w-0 flex-1 break-words font-medium">{i.title}</span>
                      <span className="shrink-0 text-xs text-secondary">{i.school}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {w.total > COLLAPSED && <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 min-h-11 text-sm font-bold text-accent underline">{all ? 'Show fewer' : `Show all ${w.total}`}</button>}
    </Card>
  );
}
