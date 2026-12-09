'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { MochiSays, PokeMochi } from '@/components/mochi';
import { ErrorBox, Loading } from '@/components/ui';
import { PassportView } from '@/components/journey/passport';
import { buildPassport } from '@/lib/passport';
import { AdviceCard } from '@/components/overview/school-next';
import { useOverviewData } from '@/components/overview/use-overview';
import { isSubmitted } from '@/lib/overview-logic';
import { schoolNextSteps, whenLabel } from '@/lib/school-next';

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
    { label: 'Applying to', value: `${apps.length} ${apps.length === 1 ? 'school' : 'schools'}` },
    { label: 'Submitted', value: `${sent} of ${apps.length}${admitted ? `, ${admitted} admitted` : ''}` },
    { label: 'Next deadline', value: next && next.daysLeft !== null ? `${next.school}, ${whenLabel(next.daysLeft)}` : 'None set yet' },
  ];

  return (
    <div>
      <header className="mb-6 rounded-3xl border bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-4">
          <PokeMochi pose={sent ? 'cheer' : 'reading'} size={88} side="below" />
          <div className="min-w-[200px] flex-1">
            <h1 className="text-2xl font-extrabold">Your journey</h1>
            <p className="text-sm text-secondary">Every school you apply to gets a stamp in your passport. It is inked the day you submit.</p>
          </div>
          <dl className="grid w-full gap-2 sm:w-auto sm:grid-cols-3">
            {facts.map((f) => (
              <div key={f.label} className="rounded-2xl border-2 bg-bg px-3 py-2">
                <dt className="text-xs font-bold text-secondary">{f.label}</dt>
                <dd className="text-sm font-extrabold">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      {next && next.left > 0 && (
        <Link href={`/applications?a=${next.appId}`} className="group mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-b-[6px] border-fun-green-dark bg-fun-green p-4 text-on-fun hover:brightness-105 sm:p-5">
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-wide opacity-80">Next stamp to earn</p>
            <p className="mt-0.5 text-lg font-extrabold sm:text-xl">Finish {next.school} to stamp your passport</p>
            <p className="text-sm font-bold opacity-90">{next.done} of {next.total} required items ready.{next.next[0] ? ` Next: ${next.next[0].name}.` : ''}</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl border-2 border-b-4 border-fun-yellow-dark bg-fun-yellow px-4 py-2 text-sm font-extrabold group-hover:-translate-y-0.5">Do the next step<ArrowRight size={16} aria-hidden /></span>
        </Link>
      )}

      <PassportView stamps={stamps} loading={false} />

      <div className="grid gap-4 lg:grid-cols-2">
        <AdviceCard rows={rows} />
        <MochiSays />
      </div>
    </div>
  );
}
