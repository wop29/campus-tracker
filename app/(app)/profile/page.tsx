'use client';
import { T } from '@/components/t';
import { Suspense, useCallback, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ErrorBox, Loading } from '@/components/ui';
import { PageHero } from '@/components/page-hero';
import { SPOT_ART } from '@/lib/art';
import { Award, BarChart3, BookOpen, Briefcase, GraduationCap, Layers, Plus, RefreshCw, Target, User, Users, type LucideIcon } from 'lucide-react';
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
const TAB_ICON: Record<SectionKey, LucideIcon> = { goals: Target, work: Briefcase, education: GraduationCap, tests: BarChart3, personal: User, leadership: Users, achievements: Award, narrative: BookOpen };
const WHY: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: RefreshCw, title: 'Write once, reuse everywhere.', text: 'Your answers sit next to every essay you open, ready to copy.' },
  { icon: BarChart3, title: 'See how your scores compare.', text: 'Add your GMAT or GRE score, and Find universities will compare it with each class profile.' },
  { icon: Layers, title: 'Be ready for the forms.', text: 'Key dates, titles and scores in one place, no digging through old files.' },
];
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
      <PageHero title="Your story" subtitle="Keep answers to common university questions in one place. Fill in only what you want." pose="book" scene="library-steps" />
      <section aria-labelledby="why-h" className="mb-5 grid gap-4 rounded-3xl border-2 border-fun-purple/25 bg-lavender p-4 sm:p-5 @4xl:grid-cols-[auto_repeat(3,minmax(0,1fr))] @4xl:items-center">
        <div className="flex items-center gap-3 @4xl:border-r-2 @4xl:border-fun-purple/15 @4xl:pr-5">
          {/* eslint-disable-next-line @next/next/no-img-element -- painted clipboard */}
          <img src={SPOT_ART.clipboard.src} alt="" aria-hidden className="h-16 w-16 shrink-0 object-contain" />
          <h2 id="why-h" className="font-display text-2xl font-bold text-heading"><T>{"Why fill this in?"}</T></h2>
        </div>
        {WHY.map((w) => (
          <div key={w.title} className="flex items-start gap-3 @4xl:border-r-2 @4xl:border-fun-purple/15 @4xl:pr-4 @4xl:last:border-r-0">
            <w.icon size={26} className="mt-0.5 shrink-0 text-fun-purple-dark" aria-hidden />
            <p className="text-sm text-ink"><b className="block text-base text-heading"><T>{w.title}</T></b>{w.text}</p>
          </div>
        ))}
      </section>
      <div className="mb-3 flex gap-1 overflow-x-auto border-b-2 border-border" role="tablist" aria-label="Sections">
        {main.map((t) => { const Icon = TAB_ICON[t.key]; return (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={cn('-mb-0.5 inline-flex min-h-12 shrink-0 items-center gap-2 rounded-t-2xl border-b-[3px] px-4 text-base transition', tab === t.key ? 'border-fun-purple-dark bg-lavender font-extrabold text-heading' : 'border-transparent text-ink hover:bg-surface')}>
            <Icon size={18} aria-hidden /><T>{t.label}</T>
          </button>
        ); })}
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-2" role="tablist" aria-label="Optional extras">
        <span className="mr-1 text-sm text-secondary"><T>{"Optional extras:"}</T></span>
        {extra.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={cn('inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 px-3 text-sm font-bold transition', tab === t.key ? 'border-fun-green-dark bg-fun-green/25 text-ink' : 'border-fun-green/40 bg-fun-green/10 text-ink hover:bg-fun-green/20')}>
            <Plus size={14} aria-hidden /><T>{t.label}</T>
          </button>
        ))}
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
