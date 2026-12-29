'use client';
import { applyLink } from '@/lib/apply-link';
import { ApplyButton } from '@/components/apply-button';
import { T } from '@/components/t';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Bookmark, BookmarkCheck, ChevronDown, Columns3, ExternalLink, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { Button, Card, EmptyState, ErrorBox, Input, Loading, Pill } from '@/components/ui';
import { PageHero } from '@/components/page-hero';
import { supabaseBrowser } from '@/lib/supabase/client';
import { loadSettings } from '@/components/onboarding/data';
import { UNDERGRAD_COMING_SOON, parseOnboarding, type Onboarding } from '@/lib/onboarding';
import { PROGRAM_COLS } from '@/lib/programs';
import { COST_CURRENCIES, convert, costLine, costOf, formatMoney } from '@/lib/cost';
import { parseSettings } from '@/lib/settings';
import { fitFor, myGmat, type MyGmat } from '@/lib/fit';
import { visaFor, VISA_REVIEWED } from '@/lib/visa';
import {
  FIELDS, applyMoreFilters, buildCatalogue, planAdd, programStats, catalogueCountries, chipsFor, countriesFromDestinations, fieldsFromOnboarding, filterCatalogue, schoolKey, SORT_LABEL, sortUniversities, tidyIntake,
  type CatalogueProgram, type MoreFilters, type SortBy, type ExistingSchool, type FieldKey, type Level, type University,
} from '@/lib/catalogue';
import { cn } from '@/lib/utils';
import { DUAL_LABEL, PROGRAM_TYPE_HINT, PROGRAM_TYPE_LABEL, PROGRAM_TYPE_ORDER, programKindLabel, type DualWith, type ProgramType } from '@/lib/program-type';
import { FilterSelect } from '@/components/filter-select';
import { useToast } from '@/components/toast';
import { must } from '@/lib/hooks';
import { buzz } from '@/lib/haptics';
import { SHELVES, shelfOf, type ShelfKey } from '@/lib/shelves';
import { CatalogueAddModal } from './catalogue-add';
import { SchoolFormModal } from './school-form';

const PAGE = 24;
const MBA_TYPES = PROGRAM_TYPE_ORDER.filter((t) => t.startsWith('mba-'));
const MASTERS_TYPES = PROGRAM_TYPE_ORDER.filter((t) => t.startsWith('ms-') || t === 'pro' || t === 'research');
const typeGroup = (t: ProgramType) => (t.startsWith('mba-') ? 'MBA' : MASTERS_TYPES.includes(t) ? "Master's" : 'Other');
/** Program types picked from onboarding: every MBA type for an MBA applicant, every master's type for a master's one. */
const typesFromProgram = (p: string | null | undefined): ProgramType[] => (p === 'mba' ? MBA_TYPES : p === 'masters' ? MASTERS_TYPES : []);
type Mine = ExistingSchool & { tier?: string | null };
type Loaded = { me: MyGmat | null; unis: University[]; ob: Onboarding; fields: FieldKey[]; mine: Mine[]; started: Set<string> };

/** A toggle chip (real button with aria-pressed) for the country and field filters. */
function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={cn('min-h-11 rounded-full border-2 px-3 text-sm font-bold transition-colors', on ? 'border-accent bg-accent/10 text-primary' : 'border-line bg-surface text-secondary hover:text-ink')}>
      {children}
    </button>
  );
}

export function CatalogueView({ saved = false }: { saved?: boolean }) {
  const router = useRouter(); const toast = useToast();
  const [savedOnly, setSavedOnlyRaw] = useState(saved); const [showMore, setShowMore] = useState(false); const [busySave, setBusySave] = useState<string | null>(null);
  // The address follows the toggle, so the Saved view can be bookmarked and the back button works.
  const setSavedOnly = (on: boolean) => { setSavedOnlyRaw(on); router.replace(on ? '/schools?view=saved' : '/schools?view=find', { scroll: false }); };
  const [st, setSt] = useState<Loaded | null>(null); const [error, setError] = useState<string | null>(null);
  const [track, setTrack] = useState<Level>('grad'); const [countries, setCountries] = useState<string[]>([]); const [fields, setFields] = useState<FieldKey[]>([]);
  const [types, setTypes] = useState<ProgramType[]>([]); const [dualWith, setDualWith] = useState<DualWith[]>([]);
  const [q, setQ] = useState(''); const [limit, setLimit] = useState(PAGE); const [sel, setSel] = useState<Set<string>>(new Set());
  const [sortBy, setSortBy] = useState<SortBy>('name');
  const [more, setMore] = useState<MoreFilters>({});
  const [gmatBand, setGmatBand] = useState(''); const [tuitionMax, setTuitionMax] = useState('');
  const [home, setHome] = useState('IDR');
  const [confirming, setConfirming] = useState(false); const [adding, setAdding] = useState(false);

  const load = useCallback(async (first: boolean) => {
    try {
      const sb = supabaseBrowser();
      const [settings, rows, mine, apps, tests] = await Promise.all([
        loadSettings(sb),
        sb.from('program_requirements').select(PROGRAM_COLS).order('school_name'),
        sb.from('schools').select('id, name, deleted_at, in_portfolio, tier'),
        sb.from('applications').select('program_requirement_id').is('deleted_at', null).not('program_requirement_id', 'is', null),
        sb.from('test_scores').select('test_type, exam_version, overall, status').is('deleted_at', null),
      ]);
      for (const r of [rows, mine, apps]) if (r.error) throw new Error(r.error.message);
      const ob = parseOnboarding(settings);
      const loaded: Loaded = {
        me: tests.error ? null : myGmat((tests.data ?? []) as never), unis: buildCatalogue(rows.data), ob, fields: fieldsFromOnboarding(settings), mine: (mine.data ?? []) as Mine[],
        started: new Set(((apps.data ?? []) as { program_requirement_id: string }[]).map((a) => a.program_requirement_id)),
      };
      setSt(loaded); setError(null);
      if (first) { const bc = (settings as Record<string, unknown> | null)?.base_currency; if (typeof bc === 'string') setHome(parseSettings({ base_currency: bc }).baseCurrency); setTrack(ob.track); setCountries(countriesFromDestinations(ob.destinations)); setFields(loaded.fields); setTypes(typesFromProgram(ob.program)); }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, []);
  useEffect(() => { void load(true); }, [load]);

  const filtered = useMemo(() => {
    if (!st) return [];
    const band = { high: [700, null], mid: [650, 699], low: [null, 649] }[gmatBand as 'high'] ?? [null, null];
    const f = applyMoreFilters(filterCatalogue(st.unis, { track, countries, fields: track === 'grad' ? [] : fields, q, preferred: st.ob.program }),
      { ...more, types: track === 'grad' ? types : [], dualWith: track === 'grad' && types.includes('mba-dual') ? dualWith : [], minGmat: band[0], maxGmat: band[1], maxTuitionUsd: tuitionMax ? Number(tuitionMax) : null }, new Date());
    const live = new Set(st.mine.filter((m) => !m.deleted_at && m.in_portfolio).map((m) => schoolKey(m.name)));
    const g = savedOnly ? f.filter((u) => live.has(schoolKey(u.name))) : f;
    return sortBy === 'name' && track === 'undergrad' ? g : sortUniversities(g, sortBy, new Date());
  }, [st, track, countries, fields, types, dualWith, q, sortBy, more, gmatBand, tuitionMax, savedOnly]);
  const countryOptions = useMemo(() => (st ? catalogueCountries(st.unis.filter((u) => u.programs.some((p) => p.level === track)), countriesFromDestinations(st.ob.destinations)) : []), [st, track]);
  const onList = useMemo(() => new Map((st?.mine ?? []).filter((s) => !s.deleted_at && s.in_portfolio).map((s) => [schoolKey(s.name), s.id])), [st]);
  const byId = useMemo(() => new Map((st?.unis ?? []).flatMap((u) => u.programs.map((p) => [p.program.id, p] as const))), [st]);
  const picks = useMemo(() => [...sel].map((id) => byId.get(id)).filter((p): p is CatalogueProgram => !!p), [sel, byId]);
  const today = useMemo(() => new Date(), []);
  // Saved schools the student added by hand (not in the researched list): shown under Saved so nothing is lost.
  const customSaved = useMemo(() => {
    if (!st) return [];
    const known = new Set(st.unis.map((u) => schoolKey(u.name)));
    return st.mine.filter((m) => !m.deleted_at && m.in_portfolio && !known.has(schoolKey(m.name)) && (!q || m.name.toLowerCase().includes(q.toLowerCase())));
  }, [st, q]);

  async function toggleSave(u: Pick<University, 'name' | 'country' | 'city'>, listedId: string | undefined) {
    if (!st || busySave) return;
    setBusySave(u.name);
    const sb = supabaseBrowser();
    try {
      if (listedId) {
        await must(sb.from('schools').update({ in_portfolio: false }).eq('id', listedId).select('id'));
        toast(`${u.name} removed from saved. Any application you started is kept.`);
      } else {
        const plan = planAdd([u], st.mine);
        if (plan.existing.size) await must(sb.from('schools').update({ in_portfolio: true }).in('id', [...plan.existing.values()]).select('id'));
        if (plan.restore.length) await must(sb.from('schools').update({ deleted_at: null, in_portfolio: true }).in('id', plan.restore.map((r) => r.id)).select('id'));
        if (plan.create.length) await must(sb.from('schools').insert(plan.create.map((c) => ({ ...c, in_portfolio: true }))).select('id'));
        buzz('success'); toast(`${u.name} saved`);
      }
      await load(false);
    } catch (e) { toast((e as Error).message, 'err'); } finally { setBusySave(null); }
  }
  async function setShelf(id: string, tier: ShelfKey | null) {
    try { await must(supabaseBrowser().from('schools').update({ tier }).eq('id', id).select('id')); buzz('tap'); await load(false); }
    catch (e) { toast((e as Error).message, 'err'); }
  }

  useEffect(() => { setLimit(PAGE); }, [track, countries, fields, types, dualWith, q, sortBy, more, gmatBand, tuitionMax, savedOnly]);
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const flip = (ids: string[], on: boolean) => setSel((s) => { const n = new Set(s); ids.forEach((id) => (on ? n.add(id) : n.delete(id))); return n; });
  const filtersOn = countries.length > 0 || (track === 'grad' ? types.length > 0 : fields.length > 0) || q.trim() !== '' || !!gmatBand || !!tuitionMax || Object.values(more).some(Boolean);
  const clearAll = () => { setCountries([]); setFields([]); setTypes([]); setDualWith([]); setQ(''); setMore({}); setGmatBand(''); setTuitionMax(''); };
  // The Toggle chips are still used inside More filters.
  void toggle;

  const addForm = <SchoolFormModal open={adding} onClose={() => setAdding(false)} onSaved={(id) => router.push(`/schools/${id}`)} />;
  if (error) return <div><Header onAdd={() => setAdding(true)} /><ErrorBox message={error} onRetry={() => void load(false)} />{addForm}</div>;
  if (!st) return <div><Header onAdd={() => setAdding(true)} /><Loading />{addForm}</div>;

  const savedCount = onList.size + customSaved.length;
  const shown = filtered.slice(0, limit);
  const countryOpts = countryOptions.map((c) => ({ value: c, label: c }));
  const fieldOpts = FIELDS.map((f) => ({ value: f.key, label: f.label }));
  // Only types that have at least one program, MBA first, then master's.
  const present = new Set(st.unis.flatMap((u) => u.programs.filter((p) => p.level === 'grad').flatMap((p) => p.kind.types)));
  const typeOpts = PROGRAM_TYPE_ORDER.filter((t) => present.has(t)).map((t) => ({ value: t, label: PROGRAM_TYPE_LABEL[t], group: typeGroup(t), hint: PROGRAM_TYPE_HINT[t] }));
  const presentDual = new Set(st.unis.flatMap((u) => u.programs.map((p) => p.kind.dualWith).filter(Boolean)));
  const summarizeTypes = (v: string[]) => {
    if (!present.size) return null;
    const has = (list: ProgramType[]) => list.filter((t) => present.has(t)).every((t) => v.includes(t));
    const mba = has(MBA_TYPES), ms = has(MASTERS_TYPES);
    const n = v.filter((t) => present.has(t as ProgramType)).length;
    if (mba && ms) return "Any MBA or master's";
    if (mba && n === MBA_TYPES.filter((t) => present.has(t)).length) return 'Any MBA';
    if (ms && n === MASTERS_TYPES.filter((t) => present.has(t)).length) return "Any master's";
    return null;
  };
  const moreOn = !!more.lpdpOnly || !!more.openOnly || !!more.withData;
  return (
    <div className="pb-24">
      <Header onAdd={() => setAdding(true)} />
      <Card className="mb-5 space-y-4 rounded-3xl p-4 sm:p-5">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-secondary" aria-hidden />
          <Input type="search" aria-label="Search universities, cities or programs" placeholder="Search a university, city or program" value={q} onChange={(e) => setQ(e.target.value)} className="min-h-12 rounded-2xl pl-11 text-base" />
        </div>
        <div className="grid gap-3 @xl:grid-cols-2 @5xl:grid-cols-[1fr_1fr_1fr_1fr_auto] @5xl:items-end">
          <FilterSelect multi label="Country" anyLabel="All countries" options={countryOpts} value={countries} onChange={setCountries} />
          {track === 'grad'
            ? <FilterSelect multi label="Program type" anyLabel="All programs" options={typeOpts} value={types} summarize={summarizeTypes} onChange={(v) => setTypes(v as ProgramType[])} />
            : <FilterSelect multi label="Field of study" anyLabel="All fields" options={fieldOpts} value={fields} onChange={(v) => setFields(v as FieldKey[])} />}
          {track === 'grad'
            ? <FilterSelect label="GMAT (class median)" value={gmatBand} onChange={setGmatBand} options={[{ value: 'high', label: '700 and above' }, { value: 'mid', label: '650 to 699' }, { value: 'low', label: 'Below 650' }]} />
            : <span className="hidden lg:block" />}
          <FilterSelect label="Tuition a year" value={tuitionMax} onChange={setTuitionMax} options={[{ value: '30000', label: 'Up to USD 30,000' }, { value: '50000', label: 'Up to USD 50,000' }, { value: '75000', label: 'Up to USD 75,000' }, { value: '100000', label: 'Up to USD 100,000' }]} />
          <button type="button" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}
            className={cn('inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-extrabold text-heading transition hover:bg-lavender', moreOn && 'bg-lavender')}>
            <SlidersHorizontal size={16} aria-hidden /><T>{"More filters"}</T>{moreOn ? ' (on)' : ''}
          </button>
        </div>
        {track === 'grad' && types.includes('mba-dual') && summarizeTypes(types) == null && (
          <div role="group" aria-label="Dual degree paired with" className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold text-secondary"><T>{"MBA dual degree with:"}</T></span>
            {(Object.keys(DUAL_LABEL) as DualWith[]).filter((k) => presentDual.has(k)).map((k) => (
              <Toggle key={k} on={dualWith.includes(k)} onClick={() => setDualWith((d) => toggle(d, k))}><T>{DUAL_LABEL[k]}</T></Toggle>
            ))}
            {dualWith.length > 0 && <button type="button" onClick={() => setDualWith([])} className="min-h-11 px-2 text-xs font-extrabold text-accent hover:underline"><T>{"Any pairing"}</T></button>}
          </div>
        )}
        {showMore && (
          <div className="pop-in flex flex-wrap items-center gap-2 rounded-2xl bg-bg/70 p-3">
            <Toggle on={!!more.lpdpOnly} onClick={() => setMore((m) => ({ ...m, lpdpOnly: !m.lpdpOnly }))}><T>{"LPDP partner schools"}</T></Toggle>
            <Toggle on={!!more.openOnly} onClick={() => setMore((m) => ({ ...m, openOnly: !m.openOnly }))}><T>{"Deadline still open"}</T></Toggle>
            {track === 'grad' && <Toggle on={!!more.withData} onClick={() => setMore((m) => ({ ...m, withData: !m.withData }))}><T>{"Includes class and salary data"}</T></Toggle>}
            <p className="basis-full text-xs text-secondary"><T>{"GMAT is the median score for the class on the classic scale (GMAT Focus uses a different scale). Salary is the median base salary reported in the school’s latest employment report."}</T></p>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-secondary">
          <p><T>{"Showing"}</T>{" "}<span className="font-bold text-ink">{track === 'undergrad' ? 'undergraduate' : 'graduate'}</span> <T>{"universities from your plan."}</T>{" "}<Link href="/settings#plan" className="font-bold text-accent underline"><T>{"Change your plan"}</T></Link></p>
          {filtersOn && <button type="button" onClick={clearAll} className="min-h-9 font-extrabold text-accent underline"><T>{"Clear all filters"}</T></button>}
        </div>
      </Card>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Which universities" className="inline-flex rounded-2xl border-2 bg-surface p-1">
            {([['all', 'All'], ['saved', `Saved (${savedCount})`]] as const).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={(k === 'saved') === savedOnly} onClick={() => setSavedOnly(k === 'saved')}
                className={cn('min-h-10 rounded-xl px-4 text-sm font-extrabold transition', (k === 'saved') === savedOnly ? 'bg-lavender text-heading' : 'text-secondary hover:text-ink')}><T>{label}</T></button>
            ))}
          </div>
          <p className="text-base text-ink" role="status">{filtered.length} {filtered.length === 1 ? 'university matches' : 'universities match'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {savedOnly && onList.size > 1 && <Link href="/schools?view=compare" className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl border-2 bg-surface px-3 text-sm font-extrabold text-heading hover:bg-lavender"><Columns3 size={16} aria-hidden /><T>{"Compare saved"}</T></Link>}
          <label className="flex items-center gap-2 text-sm font-bold text-secondary"><T>{"Costs in"}</T>
            <select value={home} onChange={(e) => setHome(e.target.value)} aria-label="Currency for cost estimates" className="min-h-11 rounded-2xl border-2 border-line/40 bg-surface px-2 text-sm font-bold text-ink">
              {[...new Set([home, ...COST_CURRENCIES])].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm font-bold text-secondary"><T>{"Sort by"}</T>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortBy)} aria-label="Sort universities" className="min-h-11 rounded-2xl border-2 border-line/40 bg-surface px-2 text-sm font-bold text-ink">
              {(Object.keys(SORT_LABEL) as SortBy[]).map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
            </select>
          </label>
        </div>
      </div>

      {filtered.length === 0 && !(savedOnly && customSaved.length) ? (
        <EmptyState art={savedOnly ? 'saved-schools' : undefined} pose="search" title={savedOnly ? 'No saved universities yet' : track === 'undergrad' ? 'Add the university you have in mind' : "We haven't researched universities for this filter yet"}
          hint={savedOnly ? 'Tap Save on any university to keep it here. Saved schools feed your scholarships and Compare.' : track === 'undergrad' ? UNDERGRAD_COMING_SOON : filtersOn ? 'Try another country or field, or add a university you like. You can still track it here.' : 'More universities are on the way. You can add a university you like in the meantime.'}
          action={<div className="flex flex-wrap justify-center gap-2">
            {savedOnly ? <Button onClick={() => setSavedOnly(false)} className="min-h-11"><T>{"Browse all universities"}</T></Button> : <Button onClick={() => setAdding(true)} className="min-h-11"><Plus size={14} aria-hidden /> <T>{"Add a university yourself"}</T></Button>}
            {filtersOn && <Button variant="secondary" onClick={clearAll} className="min-h-11"><T>{"Clear filters"}</T></Button>}
          </div>} />
      ) : (
        <>
          <ul className="space-y-4">
            {shown.map((u, ui) => {
              const ids = u.programs.map((p) => p.program.id); const count = ids.filter((id) => sel.has(id)).length;
              const listedId = onList.get(schoolKey(u.name));
              const row = listedId ? st.mine.find((m) => m.id === listedId) : undefined;
              return (
                <li key={u.name}>
                  <Card className={cn('space-y-3 rounded-3xl p-4 transition sm:p-5', count > 0 && 'border-accent')}>
                    <div className="flex items-start gap-3">
                      <input type="checkbox" id={`uni-${ui}`} aria-label={`Select every listed program at ${u.name}`} checked={count === ids.length}
                        ref={(el) => { if (el) el.indeterminate = count > 0 && count < ids.length; }} onChange={(e) => flip(ids, e.target.checked)}
                        className="mt-1.5 size-6 shrink-0 accent-[var(--color-accent)]" />
                      <div className="min-w-0 flex-1">
                        <label htmlFor={`uni-${ui}`} className="cursor-pointer font-display text-2xl font-bold text-heading">{u.name}</label>
                        <p className="text-sm text-secondary">{[u.city, u.country].filter(Boolean).join(', ') || 'Location not listed'}{u.ranking ? ` · Ranked #${u.ranking}` : ''}</p>
                        {listedId && <ShelfPicker tier={row?.tier ?? null} name={u.name} onPick={(t) => void setShelf(listedId, t)} />}
                      </div>
                      <SaveButton saved={!!listedId} busy={busySave === u.name} name={u.name} onClick={() => void toggleSave(u, listedId)} />
                    </div>
                    <ul className="space-y-2">
                      {u.programs.map((p) => <ProgramRow key={p.program.id} p={p} home={home} today={today} picked={sel.has(p.program.id)} started={st.started.has(p.program.id)} me={st.me} country={u.country} onPick={(on) => flip([p.program.id], on)} />)}
                    </ul>
                  </Card>
                </li>
              );
            })}
          </ul>
          {filtered.length > limit && (
            <div className="mt-4 flex justify-center"><Button variant="secondary" onClick={() => setLimit((n) => n + PAGE)} className="min-h-11"><T>{"Show more ("}</T>{filtered.length - limit} more)</Button></div>
          )}
          {savedOnly && customSaved.length > 0 && (
            <section aria-labelledby="own-h" className="mt-6">
              <h2 id="own-h" className="mb-2 font-display text-xl font-bold text-heading"><T>{"Universities you added yourself"}</T></h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {customSaved.map((c) => (
                  <li key={c.id}>
                    <Card className="flex items-start gap-3 rounded-3xl">
                      <div className="min-w-0 flex-1">
                        <Link href={`/schools/${c.id}`} className="font-display text-lg font-bold text-heading hover:underline">{c.name}</Link>
                        <ShelfPicker tier={c.tier ?? null} name={c.name} onPick={(t) => void setShelf(c.id, t)} />
                      </div>
                      <SaveButton saved busy={busySave === c.name} name={c.name} onClick={() => void toggleSave({ name: c.name, country: null, city: null } as never, c.id)} />
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {sel.size > 0 && (
        <div className="pop-in sticky bottom-3 z-20 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-accent bg-surface p-3 shadow-lg">
          <p className="text-sm font-bold text-ink">{sel.size} {sel.size === 1 ? 'program' : 'programs'} <T>{"picked at"}</T>{" "}{new Set(picks.map((p) => p.school)).size} {new Set(picks.map((p) => p.school)).size === 1 ? 'university' : 'universities'}</p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setSel(new Set())} className="min-h-11"><T>{"Clear"}</T></Button>
            <Button onClick={() => setConfirming(true)} className="min-h-11"><T>{"Save and start applications ("}</T>{sel.size})</Button>
          </div>
        </div>
      )}

      <CatalogueAddModal open={confirming} onClose={() => setConfirming(false)} picks={picks} unis={st.unis} mine={st.mine} started={st.started} intake={st.ob.intake}
        onDone={() => { setSel(new Set()); void load(false); }} />
      {addForm}
    </div>
  );
}

/** Save or unsave a university. Saved schools feed scholarships, Compare and the passport. */
function SaveButton({ saved, busy, name, onClick }: { saved: boolean; busy: boolean; name: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={saved} disabled={busy} onClick={onClick} aria-label={saved ? `Saved. Remove ${name} from your saved schools` : `Save ${name}`}
      className={cn('btn-3d inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl border-2 border-b-4 px-3 text-sm font-extrabold transition active:translate-y-[2px] active:border-b-2 disabled:opacity-60',
        saved ? 'border-fun-green-dark bg-fun-green/20 text-ink' : 'border-border bg-surface text-heading hover:bg-lavender')}>
      {saved ? <BookmarkCheck size={16} aria-hidden /> : <Bookmark size={16} aria-hidden />}{busy ? 'Saving...' : saved ? 'Saved' : 'Save'}
    </button>
  );
}

/** Dream, Target or Safer for a saved school: the shelves that used to live on My list. */
function ShelfPicker({ tier, name, onPick }: { tier: string | null; name: string; onPick: (t: ShelfKey | null) => void }) {
  const cur = shelfOf(tier);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={`How ${name} feels to you`}>
      {SHELVES.map((x) => (
        <button key={x.key} type="button" aria-pressed={cur === x.key} title={x.hint} onClick={() => onPick(cur === x.key ? null : x.key)}
          className={cn('min-h-9 rounded-full border-2 px-3 text-xs font-extrabold transition', cur === x.key ? SHELF_ON[x.key] : 'border-line/30 bg-surface text-secondary hover:text-ink')}><T>{x.title}</T></button>
      ))}
    </div>
  );
}
const SHELF_ON: Record<ShelfKey, string> = { dream: 'border-fun-yellow-dark bg-fun-yellow/40 text-ink', target: 'border-fun-blue-dark bg-fun-blue/25 text-ink', safer: 'border-fun-green-dark bg-fun-green/25 text-ink' };

/** One program as a row of the numbers students compare, with the rest one tap away. */
function ProgramRow({ p, home, today, picked, started, me, country, onPick }: { p: CatalogueProgram; home: string; today: Date; picked: boolean; started: boolean; me: MyGmat | null; country: string | null; onPick: (on: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const stats = programStats(p);
  const cost = costOf(p.tuition, p.living, p.program.duration);
  const tuitionTotal = cost?.tuitionYear != null ? cost.tuitionYear * cost.years : null;
  const tuitionHome = tuitionTotal != null && cost ? (convert(tuitionTotal, cost.currency, home) ?? null) : null;
  const chips = chipsFor(p, today); const fit = fitFor(me, p.program.class_profile);
  const cols: { label: string; value: string }[] = [
    { label: 'Median GMAT', value: stats.gmat != null ? String(stats.gmat) : stats.gmatFocus != null ? `${stats.gmatFocus} (Focus)` : 'Not published' },
    { label: 'Tuition (total)', value: tuitionHome != null ? `≈ ${formatMoney(tuitionHome, home)}` : 'Not published' },
    { label: 'Class size', value: stats.classSize != null ? stats.classSize.toLocaleString('en-US') : 'Not published' },
    { label: 'International', value: stats.intlPct != null ? `${stats.intlPct}%` : 'Not published' },
  ];
  const v = visaFor(country);
  return (
    <li className={cn('@container rounded-2xl border-2 bg-bg/60 transition', picked ? 'border-accent' : 'border-transparent')}>
      <div className="grid grid-cols-2 gap-3 p-3 @lg:grid-cols-4 @4xl:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))_auto] @4xl:items-center">
        <label className="col-span-2 flex min-h-11 cursor-pointer items-start gap-3 @lg:col-span-4 @4xl:col-span-1">
          <input type="checkbox" checked={picked} onChange={(e) => onPick(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent)]" aria-label={`Pick ${p.program.program_name} to start an application`} />
          <span className="min-w-0">
            <span className="block text-base font-extrabold text-ink">{p.program.program_name}</span>
            {p.level === 'grad' && (() => { const k = programKindLabel(p.kind); return (
              <span className="my-1 flex flex-wrap gap-1"><span className="rounded-full bg-lavender px-2.5 py-0.5 text-xs font-extrabold text-heading">{k.main}</span>{k.extras.map((x) => <Pill key={x} tone="neutral">{x}</Pill>)}</span>
            ); })()}
            <span className="block text-xs text-secondary">{[p.level === 'undergrad' ? 'Undergraduate' : null, p.program.duration, tidyIntake(p.program.intake)].filter(Boolean).join(' · ')}{started && ' · Application started'}</span>
          </span>
        </label>
        {cols.map((c) => (
          <div key={c.label} className="min-w-0 @4xl:border-l-2 @4xl:border-border @4xl:pl-3">
            <p className="text-xs font-bold text-secondary"><T>{c.label}</T></p>
            <p className={cn('text-sm font-extrabold', c.value === 'Not published' ? 'font-bold text-secondary' : 'text-ink')}>{c.value}</p>
          </div>
        ))}
        <button type="button" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} details for ${p.program.program_name}`} onClick={() => setOpen((o) => !o)}
          className="col-span-2 flex min-h-11 items-center justify-center gap-1 justify-self-stretch rounded-xl p-2 text-sm font-bold text-secondary transition hover:bg-surface hover:text-ink @lg:col-span-4 @4xl:col-span-1 @4xl:justify-self-end"><span className="@4xl:hidden">{open ? 'Hide details' : 'More details'}</span><ChevronDown size={20} aria-hidden className={cn('transition-transform', open && 'rotate-180')} /></button>
      </div>
      {open && (
        <div className="pop-in space-y-2 border-t-2 border-border px-3 pb-3 pt-2 text-sm">
          {stats.salaryText && <p><b><T>{"Median salary after graduating:"}</T></b> {stats.salaryText}</p>}
          {stats.workYears != null && <p><b><T>{"Work experience in the class:"}</T></b> {stats.workYears} <T>{"years on average"}</T></p>}
          {(() => { const line = costLine(cost, home); return line ? <p className="text-secondary"><T>{line}</T><T>{". Estimate: rates are rough and living costs are the school's own figure."}</T></p> : null; })()}
          {(fit || chips.length > 0) && <div className="flex flex-wrap gap-1.5">{fit && <span title={`${fit.basis}. A rough guide from the class profile, not a prediction.`}><Pill tone={fit.tag === 'reach' ? 'orange' : fit.tag === 'safe' ? 'green' : 'blue'}>{fit.text}</Pill></span>}{chips.map((c) => <Pill key={c.key} tone={c.tone}>{c.text}</Pill>)}</div>}
          {p.noVisa && <p className="flex items-start gap-1.5 text-xs font-bold text-warning-ink"><AlertTriangle size={14} className="mt-px shrink-0" aria-hidden /> <T>{"No student visa: this program does not sponsor a student visa, so check before you apply from Indonesia."}</T></p>}
          {v && <p className="text-xs text-secondary"><b className="text-ink">Visa:</b> {v.visa} <b className="text-ink"><T>{"After study:"}</T></b> {v.work} <T>{"Last reviewed"}</T>{" "}{VISA_REVIEWED}.{v.link && <> <a href={v.link} target="_blank" rel="noopener noreferrer" className="font-bold text-accent hover:underline">{v.linkLabel}</a></>}</p>}
          {(() => { const a = applyLink({ apply_url: p.program.apply_url, application_system: p.program.application_system, deadlines_url: p.program.deadlines?.source_url, program_url: p.program.program_url }); return a ? <ApplyButton link={a} /> : null; })()}
          {p.program.program_url && <a href={p.program.program_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-accent hover:underline"><T>{"Official page"}</T>{" "}<ExternalLink size={12} aria-hidden /><span className="sr-only"><T>{"(opens in a new tab)"}</T></span></a>}
        </div>
      )}
    </li>
  );
}

function Header({ onAdd }: { onAdd: () => void }) {
  return (
    <>
      <PageHero title="Find universities" subtitle="Universities we have researched for you, from their official pages. Save the ones you like." pose="magnifier" scene="city-park" actions={<Button variant="secondary" onClick={onAdd} className="min-h-11"><Plus size={14} aria-hidden /> <T>{"Add your own"}</T></Button>} />
    </>
  );
}
