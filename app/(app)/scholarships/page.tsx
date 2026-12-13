'use client';
import { T } from '@/components/t';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, Bookmark, BookmarkCheck, ChevronDown, CircleHelp, CircleSlash, ExternalLink, Search } from 'lucide-react';
import { EmptyState, ErrorBox, Input, Loading } from '@/components/ui';
import { PageHero } from '@/components/page-hero';
import { FilterSelect } from '@/components/filter-select';
import { useToast } from '@/components/toast';
import { supabaseBrowser } from '@/lib/supabase/client';
import { must } from '@/lib/hooks';
import { buzz } from '@/lib/haptics';
import { loadOnboarding } from '@/components/onboarding/data';
import { PROGRAM_COLS } from '@/lib/programs';
import { aidProfile, buildAid, rankAid, type AidEntry, type AidKind, type AidProfile, type Fit, type RankedAid } from '@/lib/aid';
import { DESTINATION_LABEL, FUNDING_LABEL, type Onboarding } from '@/lib/onboarding';
import { cn } from '@/lib/utils';
import { COVERAGE_LABEL, PROVIDER_LABEL, coverageOf, eligibilityOf, kindLabel, providerOf, type Coverage, type Provider } from '@/lib/aid-tags';

type SavedRow = { id: string; name: string; institution: string | null; notes: string | null; website_url: string | null; status: string };
type Loaded = { aid: AidEntry[]; ob: Onboarding; onList: string[]; applying: { school: string; program: string }[]; saved: SavedRow[] };
const FIT_UI: Record<Fit, { label: string; icon: React.ReactNode; cls: string }> = {
  good: { label: 'Likely fits you', icon: <BadgeCheck size={14} aria-hidden />, cls: 'border-fun-green-dark/60 bg-fun-green/15 text-ink' },
  check: { label: 'Worth checking', icon: <CircleHelp size={14} aria-hidden />, cls: 'border-fun-yellow-dark/60 bg-fun-yellow/25 text-ink' },
  no: { label: 'Probably not for you', icon: <CircleSlash size={14} aria-hidden />, cls: 'border-border bg-bg text-secondary' },
};
const KIND_LABEL: Record<AidKind, string> = { scholarship: 'Scholarship', fee_waiver: 'Fee waiver', government: 'Government award' };
const MARK = 'campus-quest:'; // notes marker that links a saved row to its catalogue entry
const provider = (e: AidEntry) => {
  const p = providerOf(e);
  if (p === 'id-gov') return 'Indonesian government';
  if (p === 'university') return e.school ?? 'The university';
  return `${p === 'gov' ? 'A government or international body' : 'A foundation or company'}${e.school ? `, through ${e.school}` : ''}`;
};
const WHO_TONE: Record<string, string> = { Citizenship: 'text-fun-blue-dark', Who: 'text-fun-purple-dark', 'Field or background': 'text-fun-orange-dark', 'How it is chosen': 'text-fun-green-dark' };
/** What it covers, as small chips. */
function Covers({ e }: { e: AidEntry }) {
  return <ul className="flex flex-wrap gap-1.5">{coverageOf(e).map((c) => <li key={c.text} className={cn('rounded-xl px-2.5 py-1 text-xs font-bold', c.tag === 'unknown' ? 'bg-bg text-secondary' : 'bg-lavender text-heading')}>{c.text}</li>)}</ul>;
}
/** Who can get it, as labelled bullets. */
function WhoList({ e, max }: { e: AidEntry; max?: number }) {
  const all = eligibilityOf(e); const list = max ? all.slice(0, max) : all;
  return (
    <ul className="space-y-1">
      {list.map((w) => <li key={w.label + w.text} className="flex gap-1.5 text-sm"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-60" /><span><b className={cn('font-extrabold', WHO_TONE[w.label])}><T>{w.label}</T>:</b> {w.text}</span></li>)}
      {max && all.length > max && <li className="text-xs font-bold text-secondary">+{all.length - max} <T>{"More details"}</T></li>}
    </ul>
  );
}
const short = (t: string | null, n = 140) => (!t ? null : t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, '')}...` : t);
type Tab = 'all' | 'saved' | 'compare';
type SortKey = 'fit' | 'name' | 'school';

export default function ScholarshipsPage() {
  const toast = useToast();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [countries, setCountries] = useState<string[] | null>(null);
  const [givers, setGivers] = useState<string[]>([]);
  const [covers, setCovers] = useState<string[]>([]);
  const [fit, setFit] = useState('');
  const [hideNo, setHideNo] = useState(true);
  const [sort, setSort] = useState<SortKey>('fit');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(24);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const sb = supabaseBrowser();
      const [ob, rows, schools, apps, saved] = await Promise.all([
        loadOnboarding(sb),
        sb.from('program_requirements').select(PROGRAM_COLS),
        sb.from('schools').select('name, short_name, in_portfolio').is('deleted_at', null),
        sb.from('applications').select('program, schools(name, short_name), program_info:program_requirements(school_name, program_name)').is('deleted_at', null),
        sb.from('scholarships').select('id, name, institution, notes, website_url, status').is('deleted_at', null),
      ]);
      if (rows.error) throw new Error(rows.error.message);
      const onList = (schools.data ?? []).filter((s) => s.in_portfolio).flatMap((s) => [s.name, s.short_name].filter((n): n is string => !!n));
      type AppRow = { program: string; schools: { name: string; short_name: string | null } | null; program_info: { school_name: string; program_name: string } | null };
      const applying = ((apps.data ?? []) as unknown as AppRow[]).flatMap((a) => {
        const school = a.program_info?.school_name ?? a.schools?.name; const program = a.program_info?.program_name ?? a.program;
        return school ? [{ school, program }, ...(a.schools?.short_name ? [{ school: a.schools.short_name, program }] : [])] : [];
      });
      setData({ aid: buildAid(rows.data), ob, onList, applying, saved: (saved.data ?? []) as SavedRow[] });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load scholarships'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const profile: AidProfile | null = useMemo(() => (data ? aidProfile(data.ob, data.onList, data.applying) : null), [data]);
  const picked = countries ?? profile?.countries ?? [];
  const allCountries = useMemo(() => [...new Set([...(data?.aid ?? []).map((a) => a.country).filter((c): c is string => !!c), ...(profile?.countries ?? [])])].sort(), [data, profile]);
  // Everything that matches the plan, before the fit filter, so the counts and the Saved tab see the whole list.
  const ranked: RankedAid[] = useMemo(() => (data && profile ? rankAid(data.aid, profile, { level: profile.level, countries: picked, q, fitsOnly: false, kinds: ['government', 'scholarship', 'fee_waiver'] }) : []).filter((e) => (!givers.length || givers.includes(providerOf(e))) && (!covers.length || coverageOf(e).some((c) => covers.includes(c.tag)))), [data, profile, picked, q, givers, covers]);
  const savedKey = useMemo(() => new Map((data?.saved ?? []).flatMap((r) => (r.notes?.startsWith(MARK) ? [[r.notes.slice(MARK.length), r.id] as const] : []))), [data]);
  const savedFree = useMemo(() => (data?.saved ?? []).filter((r) => !r.notes?.startsWith(MARK)), [data]);
  const allRanked: RankedAid[] = useMemo(() => (data && profile ? rankAid(data.aid, profile, { level: profile.level, countries: [], q: '', fitsOnly: false, kinds: ['government', 'scholarship', 'fee_waiver'] }) : []), [data, profile]);
  const savedList = useMemo(() => allRanked.filter((e) => savedKey.has(e.key)), [allRanked, savedKey]);
  const list = useMemo(() => {
    const f = ranked.filter((e) => (!fit || e.fit === fit) && (!hideNo || e.fit !== 'no' || fit === 'no'));
    if (sort === 'name') return [...f].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'school') return [...f].sort((a, b) => provider(a).localeCompare(provider(b)) || a.name.localeCompare(b.name));
    return f;
  }, [ranked, fit, hideNo, sort]);
  const counts = useMemo(() => ({ good: ranked.filter((e) => e.fit === 'good').length, check: ranked.filter((e) => e.fit === 'check').length }), [ranked]);

  async function toggleSave(e: RankedAid) {
    if (busy) return; setBusy(e.key);
    const sb = supabaseBrowser(); const id = savedKey.get(e.key);
    try {
      if (id) { await must(sb.from('scholarships').update({ deleted_at: new Date().toISOString() }).eq('id', id).select('id')); toast(`${e.name} removed from saved`); }
      else {
        await must(sb.from('scholarships').insert({ name: e.name.slice(0, 200), institution: provider(e), eligibility: e.eligibility, website_url: e.sourceUrl, notes: `${MARK}${e.key}`, status: 'identified' }).select('id'));
        buzz('success'); toast(`${e.name} saved. Find it under Saved.`);
      }
      await load();
    } catch (err) { toast((err as Error).message, 'err'); } finally { setBusy(null); }
  }

  if (error) return <ErrorBox message={error} onRetry={() => void load()} />;
  if (!data || !profile) return <Loading label="Loading scholarships..." />;
  const ob = data.ob;
  const planBits = [ob.track === 'undergrad' ? 'Undergraduate' : 'Graduate school', ob.destinations.map((d) => DESTINATION_LABEL[d]).join(', ') || 'any country', ob.about?.funding ? `Paying with: ${FUNDING_LABEL[ob.about.funding]}` : null].filter(Boolean);
  const savedTotal = savedList.length + savedFree.length;
  const rows = tab === 'saved' ? savedList : list;

  return (
    <div>
      <PageHero title="Scholarships" subtitle="Scholarships and fee waivers from the universities we researched, matched to your plan." pose="ribbon" scene="campus-lawn" />
      <nav className="mb-4 flex gap-1 border-b-2 border-border" aria-label="Scholarship views">
        {([['all', 'All scholarships'], ['saved', `Saved (${savedTotal})`], ['compare', 'Compare']] as const).map(([k, label]) => (
          <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => { setTab(k); setShown(24); }}
            className={cn('-mb-0.5 min-h-12 border-b-[3px] px-4 text-base transition', tab === k ? 'border-fun-green-dark font-extrabold text-heading' : 'border-transparent text-ink hover:text-heading')}><T>{label}</T></button>
        ))}
      </nav>

      {tab === 'compare' ? <CompareSaved items={savedList} onBrowse={() => setTab('all')} /> : (
        <>
          {tab === 'all' && (
            <section className="mb-4 space-y-3 rounded-3xl border-2 bg-surface p-4 shadow-[0_3px_0_var(--color-border)] sm:p-5">
              <div className="relative">
                <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-secondary" aria-hidden />
                <Input type="search" value={q} onChange={(e) => { setQ(e.target.value); setShown(24); }} placeholder="Search by school, program or scholarship name" aria-label="Search scholarships" className="min-h-12 rounded-2xl pl-11" />
              </div>
              <div className="grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-5 @4xl:items-end">
                <FilterSelect multi label="Country" anyLabel="All countries" options={allCountries.map((c) => ({ value: c, label: c }))} value={picked} onChange={(v) => setCountries(v)} />
                <FilterSelect multi label="Given by" anyLabel="Anyone" options={(Object.keys(PROVIDER_LABEL) as Provider[]).map((k) => ({ value: k, label: PROVIDER_LABEL[k] }))} value={givers} onChange={(v) => { setGivers(v); setShown(24); }} />
                <FilterSelect multi label="What it covers" anyLabel="Anything" options={(Object.keys(COVERAGE_LABEL) as Coverage[]).map((k) => ({ value: k, label: COVERAGE_LABEL[k] }))} value={covers} onChange={(v) => { setCovers(v); setShown(24); }} />
                <FilterSelect label="How well it fits" anyLabel="Any fit" value={fit} onChange={setFit} options={[{ value: 'good', label: `Likely fits you (${counts.good})` }, { value: 'check', label: `Worth checking (${counts.check})` }, { value: 'no', label: 'Probably not for you' }]} />
                <label className="flex min-h-11 items-center gap-2 text-sm font-bold text-ink"><input type="checkbox" checked={hideNo} onChange={(e) => setHideNo(e.target.checked)} className="size-5 accent-[var(--color-accent)]" /><T>{"Hide ones that don't fit me"}</T></label>
              </div>
              <p className="text-xs text-secondary"><b className="text-ink"><T>{"Matched to your plan:"}</T></b> {planBits.join(' · ')}. <Link href="/settings#plan" className="font-bold text-accent underline"><T>{"Change your plan"}</T></Link></p>
              <details className="text-sm">
                <summary className="min-h-10 cursor-pointer py-2 font-bold text-accent"><T>{"How do we decide what fits?"}</T></summary>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-secondary">
                  <li><b className="text-ink"><T>{"Likely fits you:"}</T></b> <T>{"LPDP or another Indonesian government award, or the published rules say it is open to international students or students from Indonesia or Southeast Asia, every admitted student is considered, or it is need-based and you said you need support."}</T></li>
                  <li><b className="text-ink"><T>{"Worth checking:"}</T></b> <T>{"the rules do not say clearly whether you qualify. For example the page does not say who can apply, it is for a different program from the one you are applying to, or it is only for women or veterans."}</T></li>
                  <li><b className="text-ink"><T>{"Probably not for you:"}</T></b> <T>{"only for citizens of another country, not open to international students, or for another level of study."}</T></li>
                </ul>
              </details>
            </section>
          )}

          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-base text-ink" role="status">{tab === 'saved' ? `${savedTotal} saved` : `${list.length} ${list.length === 1 ? 'scholarship matches' : 'scholarships match'} your filters.`}</p>
            {tab === 'all' && (
              <label className="flex items-center gap-2 text-sm font-bold text-secondary"><T>{"Sort by"}</T>
                <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="min-h-11 rounded-2xl border-2 border-line/40 bg-surface px-3 text-sm font-bold text-ink">
                  <option value="fit">Likely fit (high to low)</option><option value="name">Name (A to Z)</option><option value="school">Provider (A to Z)</option>
                </select>
              </label>
            )}
          </div>

          {rows.length === 0 && !(tab === 'saved' && savedFree.length) ? (
            <EmptyState art={tab === 'saved' ? 'saved-scholarships' : undefined} pose="search" title={tab === 'saved' ? 'Nothing saved yet' : ob.track === 'undergrad' ? "We haven't added undergraduate scholarships yet" : 'No scholarships match these filters'}
              hint={tab === 'saved' ? 'Tap Save on any scholarship to keep it here and compare them.' : ob.track === 'undergrad' ? 'We are still researching undergraduate funding.' : 'Try another country or type, or clear the search.'} />
          ) : (
            <div className="overflow-hidden rounded-3xl border-2 bg-surface shadow-[0_3px_0_var(--color-border)]">
              <table className="w-full text-sm">
                <thead className="hidden border-b-2 border-border text-left text-sm text-secondary md:table-header-group">
                  <tr><th className="p-4 font-bold"><T>{"Scholarship"}</T></th><th className="p-4 font-bold"><T>{"Given by"}</T></th><th className="p-4 font-bold"><T>{"What it covers"}</T></th><th className="p-4 font-bold"><T>{"Who can get it"}</T></th><th className="p-4"><span className="sr-only"><T>{"Save"}</T></span></th></tr>
                </thead>
                <tbody>
                  {rows.slice(0, shown).map((e) => {
                    const f = FIT_UI[e.fit]; const isOpen = open === e.key; const saved = savedKey.has(e.key);
                    return (
                      <Fragment key={e.key}>
                        <tr className={cn('border-t-2 border-border/60 align-top transition first:border-t-0 hover:bg-bg/60', saved && 'bg-fun-green/5')}>
                          <td className="p-4">
                            <button type="button" onClick={() => setOpen(isOpen ? null : e.key)} aria-expanded={isOpen} className="text-left font-display text-lg font-bold text-heading hover:underline">{e.name}</button>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className={cn('inline-flex items-center gap-1 rounded-full border-2 px-2 py-0.5 text-xs font-bold', f.cls)}>{f.icon}<T>{f.label}</T></span>
                              <span className="text-xs text-secondary">{kindLabel(e)}</span>
                            </div>
                            <p className="mt-1 text-xs text-secondary md:hidden">{provider(e)}</p>
                          </td>
                          <td className="hidden p-4 text-ink md:table-cell">{provider(e)}{e.country ? <span className="block text-xs text-secondary">{e.country}</span> : null}</td>
                          <td className="hidden p-4 md:table-cell"><Covers e={e} /></td>
                          <td className="hidden max-w-sm p-4 text-ink md:table-cell"><WhoList e={e} max={4} /></td>
                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button type="button" aria-pressed={saved} disabled={busy === e.key} onClick={() => void toggleSave(e)} aria-label={saved ? `Saved. Remove ${e.name}` : `Save ${e.name}`}
                                className={cn('btn-3d inline-flex min-h-11 items-center gap-1.5 rounded-2xl border-2 border-b-4 px-3 text-sm font-extrabold transition active:translate-y-[2px] active:border-b-2', saved ? 'border-fun-green-dark bg-fun-green/25 text-ink' : 'border-border bg-surface text-heading hover:bg-lavender')}>
                                {saved ? <BookmarkCheck size={16} aria-hidden /> : <Bookmark size={16} aria-hidden />}{saved ? 'Saved' : 'Save'}
                              </button>
                              <button type="button" onClick={() => setOpen(isOpen ? null : e.key)} aria-expanded={isOpen} aria-label={`${isOpen ? 'Hide' : 'Show'} details`} className="rounded-xl p-2 text-secondary hover:bg-bg hover:text-ink"><ChevronDown size={18} aria-hidden className={cn('transition-transform', isOpen && 'rotate-180')} /></button>
                            </div>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-bg/50">
                            <td colSpan={5} className="pop-in space-y-2 px-4 pb-4 pt-1">
                              <div className="grid gap-4 md:hidden"><div><p className="mb-1 text-xs font-extrabold uppercase text-secondary"><T>{"What it covers"}</T></p><Covers e={e} /></div></div>
                              <div><p className="mb-1 text-xs font-extrabold uppercase text-secondary"><T>{"Who can get it"}</T></p><WhoList e={e} /></div>
                              <p><b><T>{"Amount, as stated by the university:"}</T></b> {e.amount ?? 'Not published. The university decides on a case-by-case basis.'}</p>
                              {e.eligibility && <p><b><T>{"Eligibility, as stated by the university:"}</T></b> {e.eligibility}</p>}
                              {e.programs.length > 0 && <p className="text-secondary"><b className="text-ink">For:</b> {e.programs.join(', ')}</p>}
                              {e.reasons.length > 0 && <ul className="flex flex-wrap gap-1.5" aria-label="Why">{e.reasons.map((r) => <li key={r} className="rounded-full bg-surface px-2 py-0.5 text-xs text-secondary">{r}</li>)}</ul>}
                              {e.sourceUrl && <a href={e.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-bold text-accent underline underline-offset-4"><T>{"Official page"}</T>{" "}<ExternalLink size={13} aria-hidden /></a>}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
              {tab === 'saved' && savedFree.length > 0 && (
                <div className="border-t-2 border-border p-4">
                  <p className="mb-2 text-sm font-extrabold text-ink"><T>{"Saved elsewhere in the app"}</T></p>
                  <ul className="space-y-1 text-sm">{savedFree.map((r) => <li key={r.id}>{r.name}{r.institution ? <span className="text-secondary"> · {r.institution}</span> : null}{r.website_url && <a href={r.website_url} target="_blank" rel="noreferrer" className="ml-2 font-bold text-accent underline"><T>{"Official page"}</T></a>}</li>)}</ul>
                </div>
              )}
            </div>
          )}
          {rows.length > shown && <div className="mt-4 text-center"><button type="button" onClick={() => setShown(shown + 24)} className="min-h-11 rounded-2xl border-2 bg-surface px-4 text-sm font-bold"><T>{"Show more ("}</T>{rows.length - shown} left)</button></div>}
        </>
      )}
    </div>
  );
}

/** Saved scholarships side by side: who gives it, how much, who can get it, and how well it fits. */
function CompareSaved({ items, onBrowse }: { items: RankedAid[]; onBrowse: () => void }) {
  if (items.length < 2) return <EmptyState art="compare" title="Save two or more to compare" hint="Tap Save on the scholarships you like, then come back here to see them side by side." action={<button type="button" onClick={onBrowse} className="min-h-11 rounded-2xl border-2 border-b-4 border-fun-green-dark bg-fun-green px-4 text-sm font-extrabold text-on-fun"><T>{"Browse scholarships"}</T></button>} />;
  const rows: { label: string; get: (e: RankedAid) => React.ReactNode }[] = [
    { label: 'Fit', get: (e) => <span className={cn('inline-flex items-center gap-1 rounded-full border-2 px-2 py-0.5 text-xs font-bold', FIT_UI[e.fit].cls)}>{FIT_UI[e.fit].icon}<T>{FIT_UI[e.fit].label}</T></span> },
    { label: 'Given by', get: (e) => provider(e) },
    { label: 'Type', get: (e) => kindLabel(e) },
    { label: 'What it covers', get: (e) => <Covers e={e} /> },
    { label: 'Who can get it', get: (e) => <WhoList e={e} /> },
    { label: 'For programs', get: (e) => e.programs.join(', ') || 'Any' },
    { label: 'Official page', get: (e) => e.sourceUrl ? <a href={e.sourceUrl} target="_blank" rel="noreferrer" className="font-bold text-accent underline"><T>{"Open"}</T></a> : 'Not linked' },
  ];
  return (
    <div className="overflow-x-auto rounded-3xl border-2 bg-surface shadow-[0_3px_0_var(--color-border)]">
      <table className="w-full min-w-[640px] text-sm">
        <thead><tr className="border-b-2 border-border"><th className="w-40 p-4 text-left text-secondary"><span className="sr-only"><T>{"Detail"}</T></span></th>{items.map((e) => <th key={e.key} className="p-4 text-left font-display text-lg font-bold text-heading">{e.name}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.label} className="border-t-2 border-border/60 align-top"><th scope="row" className="p-4 text-left font-bold text-secondary"><T>{r.label}</T></th>{items.map((e) => <td key={e.key} className="p-4 text-ink">{r.get(e)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
