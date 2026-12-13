'use client';
import { T } from '@/components/t';
import { useLang, useT } from '@/components/lang';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import * as Icons from 'lucide-react';
import { ArrowRight, CalendarDays, CheckCircle2, ChevronDown, Sparkles } from 'lucide-react';
import { ErrorBox, Loading } from '@/components/ui';
import { PassportView } from '@/components/journey/passport';
import { AdviceCard } from '@/components/overview/school-next';
import { useOverviewData } from '@/components/overview/use-overview';
import { Mascot } from '@/components/mascot';
import { loadOnboarding } from '@/components/onboarding/data';
import { supabaseBrowser } from '@/lib/supabase/client';
import { buildPassport } from '@/lib/passport';
import { isSubmitted, reqDone } from '@/lib/overview-logic';
import { INTENTS, daysLeft, fmtDay, nextMilestone, planFor, type Intent } from '@/lib/companion';
import { whenLabel } from '@/lib/school-next';
import { mochiReact } from '@/lib/mochi-bus';
import { buzz } from '@/lib/haptics';
import { cn } from '@/lib/utils';

const TODAY_KEY = 'cq-today-intent';
const todayStr = () => new Date().toISOString().slice(0, 10);

/** First name for the greeting: preferred name, then full name, then the sign-in name, then nothing. */
function useFirstName() {
  const [name, setName] = useState<string | null>(null);
  const [degree, setDegree] = useState<string>('application');
  useEffect(() => {
    const sb = supabaseBrowser();
    void (async () => {
      const { data: u } = await sb.auth.getUser();
      const [p, ob] = await Promise.all([
        u.user ? sb.from('applicant_profiles').select('preferred_name, full_name').eq('user_id', u.user.id).maybeSingle() : Promise.resolve({ data: null }),
        loadOnboarding(sb).catch(() => null),
      ]);
      const meta = (u.user?.user_metadata ?? {}) as { full_name?: string; name?: string };
      const row = p.data as { preferred_name: string | null; full_name: string | null } | null;
      const full = row?.preferred_name || row?.full_name || meta.full_name || meta.name || '';
      // Last resort: the first part of the email, "octavia.wenisah@..." becomes Octavia.
      const fromEmail = (u.user?.email ?? '').split('@')[0].split(/[._\d-]/)[0];
      const first = full.trim().split(/\s+/)[0] || fromEmail;
      setName(first ? first[0].toUpperCase() + first.slice(1) : null);
      if (ob) setDegree(ob.track === 'undergrad' ? 'university' : ob.program?.[0] === 'mba' || !ob.program?.length ? 'MBA' : ob.program[0] === 'phd' ? 'PhD' : "master's");
    })();
  }, []);
  return { name, degree };
}

/**
 * Journey: a companion for the moment you sit down to work. It greets you, asks what you want to do today, turns that
 * into one real next step from your own applications, and keeps the rest (milestone, passport) a scroll away.
 */
export default function JourneyPage() {
  const { data, error, loading, reload, now } = useOverviewData();
  const { name, degree } = useFirstName();
  const [intent, setIntentRaw] = useState<Intent | null>(null);
  const [showMore, setShowMore] = useState(false);
  // Today's choice is remembered until tomorrow, so coming back mid-session lands on the same step.
  useEffect(() => {
    try { const v = JSON.parse(window.localStorage.getItem(TODAY_KEY) ?? 'null') as { d: string; k: Intent } | null; if (v?.d === todayStr()) setIntentRaw(v.k); } catch { /* nothing saved */ }
  }, []);
  const setIntent = (k: Intent) => {
    setIntentRaw(k); setShowMore(false); buzz('tap');
    try { window.localStorage.setItem(TODAY_KEY, JSON.stringify({ d: todayStr(), k })); } catch { /* private mode */ }
  };
  const tr = useT();
  const { lang } = useLang();
  const plan = useMemo(() => (data && intent ? planFor(intent, data, now) : null), [data, intent, now]);
  const milestone = useMemo(() => (data ? nextMilestone(data, now) : null), [data, now]);
  const stamps = useMemo(() => (data ? buildPassport(data) : []), [data]);
  const rowsForAdvice = useMemo(() => (milestone ? [milestone.school] : []), [milestone]);
  if (loading && !data) return <Loading label="Getting your day ready..." />;
  if (error || !data) return <ErrorBox message={error ?? 'Could not load your journey'} onRetry={() => void reload()} />;

  const apps = data.applications.filter((a) => a.stage !== 'withdrawn');
  const sent = apps.filter(isSubmitted).length;
  const doneItems = data.requirements.filter(reqDone).length;
  const hello = name ? tr('Hi, {name}! Welcome back.', { name }) : tr('Hi! Welcome back.');
  const sub = sent > 0 ? tr(sent === 1 ? 'You have already sent {n} application. Let’s figure out your next step.' : 'You have already sent {n} applications. Let’s figure out your next step.', { n: sent })
    : doneItems > 10 ? tr('You have already come a long way. Let’s figure out your next step.')
    : tr('Ready to make a little progress on your {degree} journey today?', { degree });

  return (
    <div className="space-y-5">
      {/* 1. Welcome */}
      <header className="flex flex-wrap items-center gap-4 rounded-3xl border-2 bg-surface px-4 py-3 shadow-[0_3px_0_var(--color-border)] sm:px-5">
        <Mascot pose="wave" size={84} decorative priority className="mochi-idle shrink-0" />
        <div className="min-w-[220px] flex-1">
          <h1 className="font-display text-3xl font-bold leading-tight text-heading sm:text-4xl">{hello}</h1>
          <p className="mt-0.5 text-base text-secondary">{sub}</p>
        </div>
        <dl className="flex flex-wrap gap-2 text-sm">
          <div className="rounded-2xl bg-lavender px-3 py-2"><dt className="text-xs text-secondary"><T>{"Applying to"}</T></dt><dd className="font-extrabold text-heading">{apps.length} {apps.length === 1 ? 'school' : 'schools'}</dd></div>
          <div className="rounded-2xl bg-fun-green/15 px-3 py-2"><dt className="text-xs text-secondary"><T>{"Submitted"}</T></dt><dd className="font-extrabold text-heading">{sent} of {apps.length}</dd></div>
          {milestone?.school.daysLeft != null && <div className="rounded-2xl bg-fun-yellow/25 px-3 py-2"><dt className="text-xs text-secondary"><T>{"Next deadline"}</T></dt><dd className="font-extrabold text-heading">{milestone.school.school}, {whenLabel(milestone.school.daysLeft, lang)}</dd></div>}
        </dl>
      </header>

      {/* 2 and 3. What would you like to work on today, and the next step it leads to */}
      <section aria-labelledby="today-h" className="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="rounded-3xl border-2 border-fun-purple/25 bg-lavender p-4 sm:p-5">
          <h2 id="today-h" className="font-display text-2xl font-bold text-heading"><T>{"What would you like to work on today?"}</T></h2>
          <p className="mb-3 text-sm text-secondary"><T>{"Pick one. I will find the right next step in your applications."}</T></p>
          <div role="radiogroup" aria-labelledby="today-h" className="grid gap-2 grid-cols-1 min-[420px]:grid-cols-2">
            {INTENTS.map((i) => {
              const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[i.icon] ?? Sparkles; const on = intent === i.key;
              return (
                <button key={i.key} type="button" role="radio" aria-checked={on} onClick={() => setIntent(i.key)}
                  className={cn('lift flex min-h-12 items-center gap-2.5 rounded-2xl border-2 px-3 py-2 text-left text-sm font-bold transition',
                    on ? 'border-fun-purple-dark bg-surface text-heading shadow-[0_3px_0_var(--color-fun-purple-dark)]' : 'border-transparent bg-surface/70 text-ink hover:border-fun-purple/30 hover:bg-surface',
                    i.key === 'unsure' && !on && 'border-dashed border-fun-purple/40')}>
                  <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', on ? 'bg-fun-purple text-on-fun' : 'bg-lavender text-fun-purple-dark')} aria-hidden><Icon size={16} /></span>
                  <T>{i.label}</T>
                </button>
              );
            })}
          </div>
        </div>

        <div aria-live="polite" className="flex flex-col rounded-3xl border-2 bg-surface p-4 shadow-[0_3px_0_var(--color-border)] sm:p-5">
          {!plan ? (
            <div className="m-auto flex max-w-sm flex-col items-center py-6 text-center">
              <Mascot pose="pointing" size={110} decorative className="mochi-idle" />
              <p className="mt-2 font-display text-xl font-bold text-heading"><T>{"Pick something on the left"}</T></p>
              <p className="text-sm text-secondary"><T>{"Even twenty minutes counts. If nothing feels right, choose “I'm not sure where to start” and I will pick the nearest thing."}</T></p>
            </div>
          ) : (
            <div key={intent} className="page-in flex flex-1 flex-col">
              <p className="text-xs font-extrabold uppercase tracking-wide text-fun-purple-dark"><T>{"Your next step"}</T></p>
              <h2 className="font-display text-2xl font-bold leading-tight text-heading"><T>{plan.headline}</T></h2>
              {plan.task && (
                <div className="mt-3 rounded-2xl border-2 border-fun-green/40 bg-fun-green/10 p-3">
                  <p className="break-words text-base font-extrabold text-ink"><T>{plan.task.title}</T></p>
                  <dl className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink">
                    {plan.task.school && <div className="flex gap-1"><dt className="text-secondary">School:</dt><dd className="font-bold">{plan.task.school}</dd></div>}
                    {plan.task.dueAt && <div className="flex gap-1"><dt className="text-secondary"><T>{"Deadline:"}</T></dt><dd className="font-bold">{fmtDay(plan.task.dueAt)} ({whenLabel(daysLeft(plan.task.dueAt, now), lang)})</dd></div>}
                    {plan.task.status && <div className="flex gap-1"><dt className="text-secondary">Status:</dt><dd className="font-bold">{plan.task.status}</dd></div>}
                  </dl>
                </div>
              )}
              <div className="mt-3 flex gap-2 rounded-2xl bg-fun-yellow/20 p-3">
                <Sparkles size={18} className="mt-0.5 shrink-0 text-fun-orange-dark" aria-hidden />
                <p className="text-sm text-ink"><b><T>{"A good way to start:"}</T></b> {plan.start}</p>
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
                {plan.task && (
                  <Link href={plan.task.href} onClick={() => mochiReact('cheer', 'Lovely. One step at a time.')}
                    className="btn-3d inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 border-b-4 border-fun-green-dark bg-fun-green px-5 text-base font-extrabold text-on-fun transition hover:-translate-y-0.5 active:translate-y-[2px] active:border-b-2">
                    <T>{plan.task.cta}</T><ArrowRight size={18} aria-hidden />
                  </Link>
                )}
                {plan.more.length > 0 && (
                  <button type="button" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)} className="inline-flex min-h-11 items-center gap-1 text-sm font-extrabold text-accent">
                    {showMore ? 'Hide other options' : `Other options (${plan.more.length})`}<ChevronDown size={16} aria-hidden className={cn('transition-transform', showMore && 'rotate-180')} />
                  </button>
                )}
              </div>
              {showMore && (
                <ul className="pop-in mt-2 space-y-1.5">
                  {plan.more.map((m) => (
                    <li key={m.title + m.href}><Link href={m.href} className="flex items-start justify-between gap-3 rounded-xl px-3 py-2 text-sm hover:bg-bg"><span className="min-w-0 break-words font-bold text-ink"><T>{m.title}</T></span>{m.meta && <span className="shrink-0 text-xs text-secondary">{m.meta}</span>}</Link></li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 4. Your next milestone */}
      <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="milestone-h" className="rounded-3xl border-2 border-fun-green/40 bg-gradient-to-r from-fun-green/20 to-fun-green/5 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- painted flag on a hill */}
            <img src="/art/spot/flag-hill.webp" alt="" aria-hidden className="h-16 w-16 shrink-0 object-contain" />
            <div className="min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-wide text-ink"><T>{"Your next milestone"}</T></p>
              {milestone ? (
                <>
                  <h2 id="milestone-h" className="break-words font-display text-xl font-bold text-heading">{milestone.first} ({milestone.school.school})</h2>
                  <ul className="mt-2 space-y-1 text-sm text-ink">
                    <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-fun-green-dark" aria-hidden />{milestone.school.done} of {milestone.school.total} {milestone.school.school} <T>{"requirements done"}</T></li>
                    {milestone.school.daysLeft != null && <li className="flex items-center gap-2"><CalendarDays size={16} className="text-fun-orange-dark" aria-hidden />{milestone.school.daysLeft >= 0 ? tr('{n} days until the deadline', { n: milestone.school.daysLeft }) : tr('Deadline was {when}', { when: whenLabel(milestone.school.daysLeft, lang) })}</li>}
                    {milestone.then && <li className="break-words text-secondary"><T>{"After that:"}</T>{" "}{milestone.then}</li>}
                  </ul>
                  <Link href={`/applications?a=${milestone.school.appId}`} className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-extrabold text-accent underline underline-offset-4"><T>{"Open the"}</T>{" "}{milestone.school.school} checklist</Link>
                </>
              ) : <h2 id="milestone-h" className="font-display text-xl font-bold text-heading"><T>{"Start an application to see your first milestone."}</T></h2>}
            </div>
          </div>
        </section>
        <AdviceCard rows={rowsForAdvice} />
      </div>

      {/* 5. The passport, a scroll away */}
      <PassportView stamps={stamps} loading={false} />
    </div>
  );
}
