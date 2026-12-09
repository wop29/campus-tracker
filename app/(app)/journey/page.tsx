'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays, CheckCircle2, ClipboardList } from 'lucide-react';
import { SPOT_ART } from '@/lib/art';
import { MochiSays } from '@/components/mochi';
import { ErrorBox, Loading } from '@/components/ui';
import { PassportView } from '@/components/journey/passport';
import { AdviceCard } from '@/components/overview/school-next';
import { useOverviewData } from '@/components/overview/use-overview';
import { Sparkle } from '@/components/page-hero';
import { buildPassport } from '@/lib/passport';
import { isSubmitted } from '@/lib/overview-logic';
import { schoolNextSteps, whenLabel } from '@/lib/school-next';
import { cn } from '@/lib/utils';

/**
 * Journey: your passport and what is useful to know right now. No points, levels, streaks or badges: every number on
 * this page is a real count of your own schools, items and deadlines.
 */
export default function JourneyPage() {
  const { data, error, loading, reload, now } = useOverviewData();
  const rows = useMemo(() => (data ? schoolNextSteps(data, now) : []), [data, now]);
  const stamps = useMemo(() => (data ? buildPassport(data) : []), [data]);
  if (loading && !data) return <Loading label="Opening your passport..." />;
  if (error || !data) return <ErrorBox message={error ?? 'Could not load your journey'} onRetry={() => void reload()} />;

  const apps = data.applications.filter((a) => a.stage !== 'withdrawn');
  const sent = apps.filter(isSubmitted).length;
  const admitted = apps.filter((a) => a.stage === 'admitted').length;
  const next = rows.find((r) => r.daysLeft !== null && r.daysLeft >= 0) ?? rows[0] ?? null;
  const facts = [
    { label: 'Applying to', value: `${apps.length} ${apps.length === 1 ? 'school' : 'schools'}`, icon: <ClipboardList size={24} aria-hidden />, cls: 'bg-lavender text-fun-purple-dark' },
    { label: 'Submitted', value: `${sent} of ${apps.length}${admitted ? `, ${admitted} admitted` : ''}`, icon: <CheckCircle2 size={24} aria-hidden />, cls: 'bg-fun-green/15 text-fun-green-dark' },
    { label: 'Next deadline', value: next && next.daysLeft !== null ? `${next.school}, ${whenLabel(next.daysLeft)}` : 'None set yet', icon: <CalendarDays size={24} aria-hidden />, cls: 'bg-fun-yellow/25 text-fun-orange-dark' },
  ];

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-center gap-4 rounded-3xl border-2 bg-surface p-4 shadow-[0_3px_0_var(--color-border)] sm:p-5">
        {/* eslint-disable-next-line @next/next/no-img-element -- painted Mochi with a passport */}
        <img src="/art/mochi/airport.webp" alt="" aria-hidden className="mochi-idle h-28 w-28 shrink-0 object-contain sm:h-32 sm:w-32" />
        <div className="min-w-[220px] flex-1">
          <h1 className="flex items-start gap-1 font-display text-4xl font-bold leading-tight text-heading sm:text-5xl">Your journey<Sparkle className="-mt-2" /></h1>
          <p className="mt-1 text-base text-secondary">Every school you apply to gets a stamp in your passport. It is inked the day you submit.</p>
        </div>
        <dl className="grid w-full gap-3 sm:grid-cols-3 xl:w-auto xl:border-l-2 xl:border-border xl:pl-5">
          {facts.map((f) => (
            <div key={f.label} className={cn('flex items-center gap-3 rounded-2xl px-4 py-3', f.cls)}>
              {f.icon}
              <div><dt className="text-sm text-ink">{f.label}</dt><dd className="text-lg font-extrabold leading-tight text-heading">{f.value}</dd></div>
            </div>
          ))}
        </dl>
      </header>

      {next && next.left > 0 && (
        <Link href={`/applications?a=${next.appId}`} className="lift group relative mb-5 flex flex-wrap items-center gap-4 overflow-hidden rounded-3xl border-2 border-fun-green/40 bg-gradient-to-r from-fun-green/25 via-fun-green/15 to-fun-green/25 p-4 sm:p-5">
          {/* eslint-disable-next-line @next/next/no-img-element -- painted flag on a hill */}
          <img src={SPOT_ART['flag-hill'].src} alt="" aria-hidden className="h-20 w-20 shrink-0 object-contain transition-transform group-hover:-rotate-3 group-hover:scale-105" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold uppercase tracking-wide text-ink">Next stamp to earn</p>
            <p className="font-display text-2xl font-bold text-heading sm:text-3xl">Finish {next.school} to stamp your passport</p>
            <p className="break-words text-sm text-ink">{next.done} of {next.total} required items ready.{next.next[0] ? ` Next: ${next.next[0].name}` : ''}</p>
          </div>
          <span className="btn-3d inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-2xl border-2 border-b-4 border-fun-yellow-dark bg-fun-yellow px-5 text-base font-extrabold text-on-fun transition group-hover:-translate-y-0.5">Do the next step<ArrowRight size={18} aria-hidden /></span>
        </Link>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0"><PassportView stamps={stamps} loading={false} /></div>
        <aside className="space-y-4">
          <AdviceCard rows={rows} />
          <MochiSays />
        </aside>
      </div>
    </div>
  );
}
