'use client';
import { T } from '@/components/t';
import Link from 'next/link';
import { Card } from '@/components/ui';
import type { Kpis } from '@/lib/overview-logic';

/** Four tiles. Application tiles open the Applications page; the schools tile opens Schools. */
export function KpiCards({ k }: { k: Kpis }) {
  const cards: { label: string; value: string | number; sub?: string; href: string }[] = [
    { label: 'Saved schools', value: k.targetSchools, sub: 'Your shortlist, applied or not', href: '/schools?view=saved' },
    { label: 'Applying to', value: k.applyingTo, sub: 'Schools with an application started', href: '/applications' },
    { label: 'Submitted', value: k.submitted, href: '/applications' },
    { label: 'Deadlines soon', value: k.upcomingDeadlines, sub: k.overdueDeadlines ? `${k.overdueDeadlines} overdue, not submitted` : 'Next 30 days', href: '/applications' },
  ];
  return (
    <section aria-label="Key figures" className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {cards.map((c) => (
        <Link key={c.label} href={c.href} className="group block min-h-[44px] rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          <Card className="h-full transition group-hover:border-accent">
            <p className="text-xs font-medium text-secondary"><T>{c.label}</T></p>
            <p className={typeof c.value === 'number' ? 'mt-1 text-2xl font-semibold' : 'mt-1 text-lg font-semibold'}>{c.value}</p>
            {c.sub && <p className="mt-0.5 text-xs text-secondary">{c.sub}</p>}
          </Card>
        </Link>
      ))}
    </section>
  );
}
