'use client';
import { Suspense, useCallback, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ErrorBox, Loading, PageHeader } from '@/components/ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { must } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { currentUserId, useProfileData } from '@/components/profile/data';
import type { Verification } from '@/components/profile/forms';
import { AchievementsTab, EducationTab, GoalsTab, LeadershipTab, NarrativeTab, PersonalTab, TestsTab, WorkTab } from '@/components/profile/sections';
import { parseOnboarding } from '@/lib/onboarding';
import { sectionLabels, type SectionKey } from '@/lib/profile';

type Tab = SectionKey;
type TabDef = { key: Tab; label: string };
// Main tabs are the few things everyone needs. The rest are optional extras, shown smaller so they do not overwhelm.
// Undergrads rarely have work history, so it moves to the extras, and activities move up to the main tabs.
function tabsFor(track: 'grad' | 'undergrad', program?: 'mba' | 'masters' | 'phd'): { main: TabDef[]; extra: TabDef[] } {
  const L = sectionLabels(track, program); const sec = (k: SectionKey): TabDef => ({ key: k, label: L[k] });
  // Completeness and Competitiveness scores were removed: they were numbers without a clear use.
  const tail: TabDef[] = [];
  if (track === 'undergrad') return { main: [...(['goals', 'education', 'tests', 'leadership', 'personal'] as SectionKey[]).map(sec)], extra: [...(['achievements', 'narrative', 'work'] as SectionKey[]).map(sec), ...tail] };
  return { main: [...(['goals', 'work', 'education', 'tests', 'personal'] as SectionKey[]).map(sec)], extra: [...(['leadership', 'achievements', 'narrative'] as SectionKey[]).map(sec), ...tail] };
}
const TAB_KEYS: Tab[] = ['personal', 'education', 'tests', 'work', 'leadership', 'achievements', 'goals', 'narrative'];

function ProfileInner() {
  const router = useRouter(); const sp = useSearchParams();
  const tab = (TAB_KEYS.find((k) => k === sp.get('tab')) ?? 'goals') as Tab;
  const { data, error, loading, reload } = useProfileData();
  const ob = parseOnboarding(data?.profile?.settings);
  const { main, extra } = tabsFor(ob.track, ob.program);
  const [local, setLocal] = useState<Record<string, boolean> | null>(null);
  const latest = useRef<Record<string, boolean>>({}); latest.current = local ?? data?.profile?.field_verification ?? {};
  const setTab = (k: Tab) => router.replace(`/profile?tab=${k}`);

  const toggle = useCallback(async (key: string, on: boolean) => {
    const next = { ...latest.current, [key]: on }; if (!on) delete next[key];
    const sb = supabaseBrowser();
    await must(sb.from('applicant_profiles').upsert({ user_id: await currentUserId(sb), field_verification: next }, { onConflict: 'user_id' }).select('id'));
    setLocal(next); await reload();
  }, [reload]);
  const reloadAll = useCallback(async () => { await reload(); }, [reload]);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? 'Could not load your profile'} onRetry={() => void reload()} />;
  const ver: Verification = { map: local ?? data.profile?.field_verification ?? {}, toggle };
  const props = { data, ver, reload: reloadAll };
  return (
    <div>
      <PageHeader title="Your story" subtitle="Optional. Fill in what you like, skip the rest." />
      <section aria-label="What this is for" className="mb-4 rounded-2xl border-2 bg-surface p-4 text-sm">
        <p className="font-extrabold">Why fill this in?</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-secondary">
          <li><b className="text-ink">Type it once, reuse it everywhere.</b> Every school asks for the same things: your goals, your jobs, your education, your scores. Write them here and they sit next to every essay you open, ready to copy.</li>
          <li><b className="text-ink">See where you stand.</b> Add your GMAT or GRE score and Find universities shows how it compares with each school&apos;s class.</li>
          <li><b className="text-ink">Ready for the forms.</b> Application forms ask for dates, titles and scores. Having them in one place saves digging through old files.</li>
        </ul>
        <p className="mt-2 text-xs text-secondary">Start with the first tab and your test scores. The optional extras are there if you want them.</p>
      </section>
      <div className="mb-2 flex flex-wrap gap-1 border-b" role="tablist">
        {main.map((t) => <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={cn('-mb-px border-b-2 px-3 py-2 text-sm', tab === t.key ? 'border-accent font-medium text-primary' : 'border-transparent text-secondary hover:text-primary')}>{t.label}</button>)}
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-1 text-xs" role="tablist" aria-label="Optional extras">
        <span className="mr-1 text-secondary">Optional extras:</span>
        {extra.map((t) => <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={cn('rounded-full border px-2.5 py-1', tab === t.key ? 'border-accent font-medium text-primary' : 'text-secondary hover:text-primary')}>{t.label}</button>)}
      </div>
      <div role="tabpanel">
        {tab === 'personal' && <PersonalTab {...props} />}
        {tab === 'education' && <EducationTab {...props} />}
        {tab === 'tests' && <TestsTab {...props} />}
        {tab === 'work' && <WorkTab {...props} />}
        {tab === 'leadership' && <LeadershipTab {...props} />}
        {tab === 'achievements' && <AchievementsTab {...props} />}
        {tab === 'goals' && <GoalsTab {...props} />}
        {tab === 'narrative' && <NarrativeTab {...props} />}
      </div>
    </div>
  );
}
export default function ProfilePage() { return <Suspense fallback={<Loading />}><ProfileInner /></Suspense>; }
