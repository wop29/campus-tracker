'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ErrorBox, Loading, PageHeader } from '@/components/ui';
import { useQuery } from '@/lib/hooks';
import { supabaseBrowser } from '@/lib/supabase/client';
import { syncRecommendations } from '@/lib/nba-store';
import { secondarySuggestions } from '@/lib/nba';
import { nextStep } from '@/lib/journey';
import { parseOnboarding } from '@/lib/onboarding';
import { NOTIFICATIONS_CHANGED, syncNotifications } from '@/lib/notifications';
import { parseSettings } from '@/lib/settings';
import { computeKpis, deadlineTimeline } from '@/lib/overview-logic';
import type { StoredRecommendation } from '@/lib/overview-data';
import { useOverviewData } from '@/components/overview/use-overview';
import { KpiCards } from '@/components/overview/kpi-cards';
import { DeadlineTimeline } from '@/components/overview/deadline-timeline';
import { DeadlineChart } from '@/components/overview/deadline-chart';
import { CHART_DAYS } from '@/lib/deadline-chart';
import { isSubmitted } from '@/lib/overview-logic';
import { NbaPanel } from '@/components/overview/nba-panel';
import { NextStepCard } from '@/components/overview/next-step-card';
import { ResumeCardPanel } from '@/components/overview/resume-card';
import { ThisWeek } from '@/components/overview/this-week';
import { useGamification } from '@/components/gamification/use-gamification';

const Section = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
  <section className="mt-8"><h2 className="text-base font-semibold">{title}</h2>{hint && <p className="mb-3 text-xs text-secondary">{hint}</p>}<div className={hint ? '' : 'mt-3'}>{children}</div></section>
);

export default function OverviewPage() {
  const { data, error, loading, reload, now } = useOverviewData();
  const g = useGamification(true);
  const recsQ = useQuery<StoredRecommendation[]>((sb) => sb.from('ai_recommendations').select('*').order('score', { ascending: false }), []);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [asList, setAsList] = useState(false);
  const synced = useRef(false);
  const ob = useMemo(() => parseOnboarding(data?.settings), [data]);

  // Once per page load: refresh rule-based recommendations and in-app notifications from the loaded data.
  useEffect(() => {
    if (!data || synced.current) return;
    synced.current = true;
    const sb = supabaseBrowser();
    const settings = parseSettings(data.settings);
    void (async () => {
      try {
        await syncRecommendations(sb, { ...data, now: new Date(), weights: settings.weights, profile: { track: ob.track, stage: ob.stage, program: ob.program } });
        await recsQ.reload();
        await syncNotifications(sb, data);
        window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
        setSyncError(null);
      } catch (e) { setSyncError((e as Error).message); }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const settings = useMemo(() => parseSettings(data?.settings), [data]);
  const timeline = useMemo(() => (data ? deadlineTimeline(data, data.applications, now) : []), [data, now]);
  const chartRows = useMemo(() => (data ? deadlineTimeline(data, data.applications, now, CHART_DAYS) : []), [data, now]);
  // Open applications with no deadline at all: shown under the timeline so they are not forgotten.
  const undated = useMemo(() => {
    if (!data) return [];
    const dated = new Set(data.deadlines.map((d) => d.application_id));
    const names = new Map(data.schools.map((s) => [s.id, s.short_name || s.name]));
    return data.applications.filter((a) => !dated.has(a.id) && !isSubmitted(a) && !['withdrawn', 'rejected', 'admitted'].includes(a.stage))
      .map((a) => ({ id: a.id, label: names.get(a.school_id) ?? a.program }));
  }, [data]);
  const kpis = useMemo(() => (data ? computeKpis(data, settings.baseCurrency, now) : null), [data, settings.baseCurrency, now]);
  // One "what's next": the journey step first, then at most two suggestions from the rules engine (no repeats of the step).
  const step = useMemo(() => nextStep(g.journey), [g.journey]);
  const suggestions = useMemo(() => secondarySuggestions(recsQ.data ?? [], { now, stepId: step?.id ?? null, track: ob.track, max: Infinity }), [recsQ.data, now, step, ob.track]);
  const afterChange = async () => { await Promise.all([recsQ.reload(), reload(), g.reload()]); };

  if (loading) return <Loading label="Loading your dashboard..." />;
  if (error || !data || !kpis) return <ErrorBox message={error ?? 'Could not load data'} onRetry={() => void reload()} />;
  const top = suggestions.slice(0, 2), rest = suggestions.slice(2);
  return (
    <div>
      <PageHeader title="To-do and deadlines" subtitle="What is due soon and what to do next. Your learning path is on Journey." />
      <ResumeCardPanel data={data} now={now} />
      <ThisWeek data={data} now={now} />
      <Section title="Do these next">
        {g.loading && !g.events.length ? <p className="text-sm text-secondary" role="status">Finding your next step...</p> : <NextStepCard step={step} total={g.journey.total} />}
        <div className="mt-4">
          {recsQ.error ? <ErrorBox message={recsQ.error} onRetry={() => void recsQ.reload()} /> : (
            <>
              {top.length > 0 && <h3 className="mb-2 text-sm font-semibold">{step ? 'Also worth doing' : 'Worth doing next'}</h3>}
              <NbaPanel recs={top} schools={data.schools} now={now} onChanged={afterChange} error={syncError} note={top.length > 0} emptyHint="Nothing else needs you right now. Nice." />
              {rest.length > 0 && (
                <div className="mt-3">
                  <button type="button" className="min-h-[44px] text-sm font-semibold text-accent underline" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}>
                    {showMore ? 'Hide other suggestions' : `Show ${rest.length} more suggestion${rest.length === 1 ? '' : 's'}`}
                  </button>
                  {showMore && <div className="mt-2"><NbaPanel recs={rest} schools={data.schools} now={now} onChanged={afterChange} note={false} /></div>}
                </div>
              )}
            </>
          )}
        </div>
      </Section>
      <section className="mt-8" aria-labelledby="deadlines-h">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="deadlines-h" className="text-base font-semibold">Deadlines</h2>
          <button type="button" onClick={() => setAsList((v) => !v)} aria-pressed={asList} className="min-h-11 rounded-2xl border-2 border-b-4 bg-surface px-4 text-sm font-extrabold text-ink hover:bg-bg">{asList ? 'See as timeline' : 'See as list'}</button>
        </div>
        {asList ? (
          <>
            <p className="mb-3 text-xs text-secondary">The next 30 days. Overdue deadlines on unsubmitted applications are included. Edit a date to update it.</p>
            <DeadlineTimeline rows={timeline} now={now} onChanged={() => void reload()} totalDeadlines={data.deadlines.length} />
          </>
        ) : <DeadlineChart rows={chartRows} now={now} undated={undated} totalDeadlines={data.deadlines.length} />}
      </section>
      <div className="mt-6"><KpiCards k={kpis} /></div>
    </div>
  );
}
