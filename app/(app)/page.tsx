'use client';
import { T } from '@/components/t';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ErrorBox, Loading } from '@/components/ui';
import { useQuery } from '@/lib/hooks';
import { supabaseBrowser } from '@/lib/supabase/client';
import { syncRecommendations } from '@/lib/nba-store';
import { secondarySuggestions } from '@/lib/nba';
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
import { AdviceCard, MochiTipCard, NextActions, NextDeadlineBanner, WhatNextCard } from '@/components/overview/school-next';
import { PageHero } from '@/components/page-hero';
import { CalendarRange, GanttChart, List } from 'lucide-react';
import { schoolNextSteps } from '@/lib/school-next';
import { ResumeCardPanel } from '@/components/overview/resume-card';

const Section = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
  <section className="mt-8"><h2 className="text-base font-semibold"><T>{title}</T></h2>{hint && <p className="mb-3 text-xs text-secondary"><T>{hint}</T></p>}<div className={hint ? '' : 'mt-3'}>{children}</div></section>
);

export default function OverviewPage() {
  const { data, error, loading, reload, now } = useOverviewData();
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
  // What to do next, school by school (nearest deadline first). Suggestions from the rules engine sit below, folded away.
  const bySchool = useMemo(() => (data ? schoolNextSteps(data, now) : []), [data, now]);
  const suggestions = useMemo(() => secondarySuggestions(recsQ.data ?? [], { now, stepId: null, track: ob.track, max: Infinity }), [recsQ.data, now, ob.track]);
  const afterChange = async () => { await Promise.all([recsQ.reload(), reload()]); };

  if (loading) return <Loading label="Loading your dashboard..." />;
  if (error || !data || !kpis) return <ErrorBox message={error ?? 'Could not load data'} onRetry={() => void reload()} />;
  return (
    <div>
      <PageHero title="To-do and deadlines" subtitle="Your next deadline first, then what to do next for each school." pose="clipboard" scene="campus-lawn">
        <NextDeadlineBanner rows={bySchool} className="relative z-10 -mt-2" />
      </PageHero>
      <div className="grid gap-5 @5xl:grid-cols-[minmax(0,1fr)_20rem] @7xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="deadlines-h" className="min-w-0 rounded-3xl border-2 bg-surface p-4 shadow-[0_3px_0_var(--color-border)] sm:p-5">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-lavender text-fun-purple-dark" aria-hidden><CalendarRange size={22} /></span>
              <h2 id="deadlines-h" className="font-display text-2xl font-bold text-heading"><T>{"Application deadlines"}</T></h2>
            </div>
            <button type="button" onClick={() => setAsList((v) => !v)} aria-pressed={asList} className="inline-flex min-h-11 items-center gap-2 rounded-2xl border-2 border-b-4 bg-surface px-4 text-sm font-extrabold text-ink transition hover:bg-bg active:translate-y-[2px] active:border-b-2">
              {asList ? <><GanttChart size={16} aria-hidden /><T>{"See as timeline"}</T></> : <><List size={16} aria-hidden /><T>{"See as list"}</T></>}
            </button>
          </div>
          {asList ? (
            <>
              <p className="mb-3 text-xs text-secondary"><T>{"The next 30 days. Overdue deadlines on unsubmitted applications are included. Edit a date to update it."}</T></p>
              <DeadlineTimeline rows={timeline} now={now} onChanged={() => void reload()} totalDeadlines={data.deadlines.length} />
            </>
          ) : <DeadlineChart rows={chartRows} now={now} undated={undated} totalDeadlines={data.deadlines.length} />}
        </section>
        <aside className="space-y-4">
          <WhatNextCard rows={bySchool} />
          <MochiTipCard rows={bySchool} />
        </aside>
      </div>
      <div className="mt-8"><NextActions rows={bySchool} now={now} /></div>
      <div className="mt-8 grid gap-4 @4xl:grid-cols-2">
        <AdviceCard rows={bySchool} />
        <ResumeCardPanel data={data} now={now} />
      </div>
      {(suggestions.length > 0 || syncError || recsQ.error) && (
        <section className="mt-8" aria-labelledby="sugg-h">
          <button type="button" id="sugg-h" className="min-h-[44px] text-sm font-extrabold text-accent underline underline-offset-4" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}>
            {showMore ? 'Hide other suggestions' : `Other suggestions (${suggestions.length})`}
          </button>
          {showMore && (recsQ.error ? <ErrorBox message={recsQ.error} onRetry={() => void recsQ.reload()} /> : (
            <div className="mt-2"><NbaPanel recs={suggestions} schools={data.schools} now={now} onChanged={afterChange} error={syncError} note emptyHint="Nothing else needs you right now. Nice." /></div>
          ))}
        </section>
      )}
      <div className="mt-6"><KpiCards k={kpis} /></div>
    </div>
  );
}
