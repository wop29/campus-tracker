'use client';
import { T } from '@/components/t';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, BookOpen, Check, Compass, GraduationCap, ListChecks, PartyPopper, School, Send, Sparkles } from 'lucide-react';
import { Button, ErrorBox } from '@/components/ui';
import { Mascot, type MascotPose } from '@/components/mascot';
import { Confetti } from '@/components/confetti';
import { supabaseBrowser } from '@/lib/supabase/client';
import { THEMES, DEFAULT_THEME, applyTheme, isThemeId, readThemeCookie, writeThemeCookie, type ThemeId } from '@/components/theme/themes';
import { COMING_SOON_DESTINATIONS,
  DEFAULT_ONBOARDING, STATUS_FOR_TRACK, STATUS_LABEL, parseAbout, FUNDINGS_ORDER, FUNDING_LABEL, FUNDING_QUESTION, FUNDING_HINT, ENGLISH_QUESTION, ENGLISH_TESTS, ENGLISH_TEST_LABEL, REMINDER_FREQUENCY_LABEL, intakeLabel, INTAKE_HINT, LPDP_STATUSES, LPDP_LABEL, ENGLISH_STATUSES, ENGLISH_LABEL, WORRIES, WORRY_LABEL, DESTINATIONS, DESTINATION_LABEL, FIELDS, FIELD_LABEL, REMINDER_HOURS, browserTimeZone, intakeOptions, parseOnboarding, timeZoneOptions,
  type CurrentStatus, type EnglishStatus, type EnglishTest, type ReminderFrequency, type Funding, type LpdpStatus, type Worry, type Destination, type Field, type Onboarding, type Program, type Stage, type Track,
} from '@/lib/onboarding';
import { cn } from '@/lib/utils';
import { OptionCard, onGroupKeyDown } from './option-card';
import { Combobox } from './combobox';
import { citiesFor, countryNames, INDONESIAN_HIGH_SCHOOLS, INDONESIAN_UNIVERSITIES, splitLegacyCity, type Choice } from '@/lib/places';
import { loadSettings, saveOnboarding } from './data';
import { OnboardingSkeleton } from './skeleton';

const STEPS = 5;
const MASCOT_LINES: { pose: MascotPose; line: string }[] = [
  { pose: 'wave', line: 'Hi, I am Mochi! Five quick steps and you are set. No essays today, promise.' },
  { pose: 'wave', line: 'Nice to meet you! A few quick questions about you. Skip any you like.' },
  { pose: 'search', line: 'Dream big. You can pick more than one country.' },
  { pose: 'thinking', line: 'No wrong answers here. Pick the ones closest to how you feel today.' },
  { pose: 'cheer', line: 'Last one! Make this space feel like yours.' },
];
const PROGRAM_OPTIONS: { id: Program; label: string }[] = [{ id: 'mba', label: 'MBA' }, { id: 'masters', label: "Master's" }, { id: 'phd', label: 'PhD' }];
const DEST_SHORT: Record<Destination, string> = { us: 'US', canada: 'CA', australia: 'AU', uk: 'UK', singapore: 'SG', hongkong: 'HK' };
const STAGE_OPTIONS: { id: Stage; title: string; subtitle: string; icon: React.ReactNode }[] = [
  { id: 'exploring', title: 'Just exploring', subtitle: 'Still figuring out if and where to apply.', icon: <Compass size={24} /> },
  { id: 'shortlisting', title: 'Picking schools', subtitle: 'Building a list of places I like.', icon: <ListChecks size={24} /> },
  { id: 'applying', title: 'Already applying', subtitle: 'Working on applications right now.', icon: <BookOpen size={24} /> },
  { id: 'submitted', title: 'Already submitted', subtitle: 'At least one application is in.', icon: <Send size={24} /> },
];
const HOUR_OPTIONS: { hour: (typeof REMINDER_HOURS)[number]; label: string }[] = [{ hour: 8, label: 'Morning (8:00)' }, { hour: 12, label: 'Lunch (12:00)' }, { hour: 19, label: 'Evening (19:00)' }];
const NOT_SURE = 'not-sure';
const WORRY_TIP: Record<Exclude<Worry, 'none'>, string> = {
  schools: 'Choosing schools gets easier with Find universities. We’ve already researched the options for you.',
  essays: 'Essays feel big, so we break them into small drafts.',
  tests: 'We will remind you to book your test early, so the dates never sneak up on you.',
  money: 'You will see costs and scholarships on every program, so there are no surprises.',
  deadlines: 'Every application shows the next open round and a countdown, so you don’t miss a deadline.',
};

export function OnboardingWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [track, setTrack] = useState<Track | null>(null);
  const [programs, setPrograms] = useState<Program[]>([]); // first choice first
  const [fields, setFields] = useState<Field[]>([]);
  const [loading, setLoading] = useState(true);
  const [timezone, setTimezone] = useState<string>(DEFAULT_ONBOARDING.timezone);
  const [tzOpen, setTzOpen] = useState(false);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [intake, setIntake] = useState<string>(NOT_SURE);
  const [stage, setStage] = useState<Stage | null>(null);
  const [status, setStatus] = useState<CurrentStatus | null>(null);
  const [school, setSchool] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [funding, setFunding] = useState<Funding | null>(null);
  const [lpdp, setLpdp] = useState<LpdpStatus | null>(null);
  const [english, setEnglish] = useState<EnglishStatus | null>(null);
  const [englishTest, setEnglishTest] = useState<EnglishTest | null>(null);
  const [worry, setWorry] = useState<Worry | null>(null);
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME);
  const [email, setEmail] = useState(true);
  const [hour, setHour] = useState<number>(DEFAULT_ONBOARDING.reminders.hourLocal);
  const [frequency, setFrequency] = useState<ReminderFrequency>('helpful');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fire, setFire] = useState(0);
  const [finished, setFinished] = useState(false);
  const initialTheme = useRef<ThemeId>(DEFAULT_THEME);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const intakes = useMemo(() => intakeOptions(destinations, new Date()), [destinations]);
  const tzList = useMemo(() => (tzOpen ? timeZoneOptions() : []), [tzOpen]);
  const countryChoices = useMemo<Choice[]>(() => countryNames().map((c) => ({ value: c, label: c })), []);
  const cityChoices = useMemo<Choice[]>(() => citiesFor(country).map((c) => ({ value: c, label: c })), [country]);

  // Prefill from anything saved before (for example when the user comes back to /welcome).
  useEffect(() => {
    const t = readThemeCookie() ?? DEFAULT_THEME;
    setTheme(t); initialTheme.current = t;
    setTimezone(browserTimeZone());
    let cancelled = false;
    void (async () => {
      try {
        const s = await loadSettings(supabaseBrowser());
        if (cancelled || !s) return;
        if (isThemeId(s.theme)) { setTheme(s.theme); initialTheme.current = s.theme; }
        if (!s.onboarding) return;
        const ob = parseOnboarding(s);
        setTrack(ob.track); setPrograms(ob.programs ?? (ob.program ? [ob.program] : [])); setFields(ob.fields ?? []);
        setDestinations(ob.destinations); setStage(ob.stage);
        if (ob.intake) setIntake(ob.intake);
        if (ob.about) { const a = ob.about; setStatus(a.status ?? null); setSchool(a.school ?? ''); const loc = splitLegacyCity(a.city, a.country); setCountry(loc.country ?? ''); setCity(loc.city ?? ''); setFunding(a.funding ?? null); setLpdp(a.lpdp ?? null); setEnglish(a.english ?? null); setEnglishTest(a.englishTest ?? null); setWorry(a.worry ?? null); }
        setEmail(ob.reminders.email); setHour(ob.reminders.hourLocal); setFrequency(ob.reminders.frequency ?? 'helpful');
        if (ob.done) setTimezone(ob.timezone);
      } catch { /* start fresh */ } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  // Move focus to the new question so keyboard and screen reader users land in the right place.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    heading.current?.focus();
  }, [step]);

  const valid = [
    track === 'undergrad' || (track === 'grad' && programs.length > 0),
    true,
    destinations.length > 0,
    stage !== null && worry !== null,
    true,
  ][step];

  function pickTheme(id: ThemeId) { setTheme(id); applyTheme(id); }
  const toggle = <T,>(x: T) => (cur: T[]) => (cur.includes(x) ? cur.filter((y) => y !== x) : [...cur, x]);
  function toggleDest(d: Destination) { setDestinations(toggle(d)); }

  async function save(ob: Onboarding, extra: Record<string, unknown>) {
    setSaving(true); setError(null);
    try {
      await saveOnboarding(supabaseBrowser(), ob, extra);
      if (isThemeId(extra.theme)) writeThemeCookie(extra.theme);
      return true;
    } catch (e) {
      setError(`We could not save that. ${e instanceof Error ? e.message : ''} Please try again.`.trim());
      return false;
    } finally { setSaving(false); }
  }

  const about = parseAbout({ status: status && track && STATUS_FOR_TRACK[track].includes(status) ? status : undefined, school, country, city, funding, lpdp, english, englishTest: english && english !== 'not_yet' ? englishTest ?? undefined : undefined, worry });

  async function finish() {
    const ob: Onboarding = {
      done: true, track: track ?? 'grad', ...(track === 'grad' && programs.length ? { program: programs[0], programs } : {}),
      ...(fields.length ? { fields } : {}), destinations,
      ...(intake !== NOT_SURE ? { intake } : {}), stage: stage ?? 'exploring',
      reminders: { email, hourLocal: hour, ...(frequency === 'important' ? { frequency } : {}) }, timezone,
      ...(about ? { about } : {}),
    };
    if (!(await save(ob, { theme }))) return;
    setFinished(true); setFire((f) => f + 1);
    window.setTimeout(() => router.push('/journey'), 1400);
  }

  async function skip() {
    applyTheme(initialTheme.current); setTheme(initialTheme.current);
    const ob: Onboarding = { ...DEFAULT_ONBOARDING, reminders: { ...DEFAULT_ONBOARDING.reminders }, done: true, timezone };
    if (await save(ob, {})) router.push('/journey');
  }

  function next() { if (!valid || saving) return; if (step < STEPS - 1) setStep(step + 1); else void finish(); }

  if (finished) {
    return (
      <div className="flex flex-col items-center text-center" role="status">
        <Confetti fire={fire} intense />
        <Mascot pose="party" size={140} priority />
        <h1 className="mt-4 text-3xl font-extrabold"><T>{"You are all set!"}</T></h1>
        <p className="mt-2 max-w-sm text-secondary"><T>{"Your plan is ready. It’s short, and each step has just one small action."}</T>{worry && worry !== 'none' ? ` ${WORRY_TIP[worry]}` : ''} <T>{"Taking you there now..."}</T></p>
      </div>
    );
  }

  if (loading) return <OnboardingSkeleton />;

  const m = MASCOT_LINES[step];
  const radioTab = <T,>(value: T, selected: T | null, first: T) => (selected === null ? value === first : value === selected);

  return (
    <div className="w-full">
      <div className="mb-5 flex items-center justify-between gap-3">
        <ol className="flex items-center gap-2" aria-label={`Step ${step + 1} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => (
            <li key={i} className={cn('h-3 rounded-full transition-all', i === step ? 'w-8 bg-fun-green' : i < step ? 'w-3 bg-fun-green-dark' : 'w-3 bg-border')} aria-current={i === step ? 'step' : undefined}>
              <span className="sr-only"><T>{"Step"}</T>{" "}{i + 1}{i < step ? ', done' : i === step ? ', current' : ''}</span>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => void skip()} disabled={saving} className="rounded-xl px-2 py-1 text-sm font-bold text-secondary underline-offset-4 hover:text-ink hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"><T>{"Skip for now"}</T></button>
      </div>

      {step === 0 && <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-fun-yellow/30 px-3 py-1 text-xs font-extrabold"><Sparkles size={14} aria-hidden /><T>{"Takes about 1 minute"}</T></p>}

      <div className="mb-5 flex items-end gap-3">
        <Mascot key={m.pose} pose={m.pose} size={72} decorative priority className="pop-in" />
        <p className="relative rounded-2xl border-2 bg-surface px-4 py-3 text-sm font-bold shadow-[0_3px_0_var(--color-border)]" aria-live="polite"><T>{m.line}</T></p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); next(); }}>
        {step === 0 && (
          <fieldset>
            <legend className="sr-only"><T>{"What are you applying for?"}</T></legend>
            <h1 ref={heading} tabIndex={-1} className="mb-4 text-2xl font-extrabold outline-none sm:text-3xl"><T>{"What are you applying for?"}</T></h1>
            <div role="radiogroup" aria-label="Level of study" className="grid gap-3" onKeyDown={(e) => onGroupKeyDown(e, true)}>
              <OptionCard selected={track === 'grad'} tabbable={radioTab<Track>('grad', track, 'grad')} onSelect={() => setTrack('grad')} title="Grad school" subtitle="MBA, Master's or PhD" icon={<GraduationCap size={24} />} />
              <OptionCard selected={track === 'undergrad'} tabbable={radioTab<Track>('undergrad', track, 'grad')} onSelect={() => setTrack('undergrad')} title="Undergraduate" subtitle="A bachelor's degree. School data coming soon" icon={<School size={24} />} />
            </div>
            {track === 'grad' && (
              <div className="mt-5">
                <p id="program-label" className="text-sm font-extrabold"><T>{"Which programs?"}</T></p>
                <p id="program-hint" className="mb-2 text-xs text-secondary"><T>{"Pick all you are thinking about. Your first pick is your main one."}</T></p>
                <div role="group" aria-labelledby="program-label" aria-describedby="program-hint" className="grid gap-2" onKeyDown={(e) => onGroupKeyDown(e, false)}>
                  {PROGRAM_OPTIONS.map((p) => (
                    <OptionCard key={p.id} size="row" multi selected={programs.includes(p.id)} onSelect={() => setPrograms(toggle(p.id))} title={programs[0] === p.id && programs.length > 1 ? `${p.label} (main)` : p.label} />
                  ))}
                </div>
              </div>
            )}
            {track !== null && (
              <div className="mt-5">
                <p id="fields-label" className="text-sm font-extrabold"><T>{"What do you want to study?"}</T>{" "}<span className="font-bold text-secondary">(optional)</span></p>
                <p id="fields-hint" className="mb-2 text-xs text-secondary"><T>{"Tap any that fit, or skip it."}</T></p>
                <div role="group" aria-labelledby="fields-label" aria-describedby="fields-hint" className="grid gap-2" onKeyDown={(e) => onGroupKeyDown(e, false)}>
                  {FIELDS.map((f) => (
                    <OptionCard key={f} size="row" multi selected={fields.includes(f)} onSelect={() => setFields(toggle(f))} title={FIELD_LABEL[f]} />
                  ))}
                </div>
              </div>
            )}
          </fieldset>
        )}

        {step === 1 && (
          <fieldset>
            <legend className="sr-only"><T>{"About you"}</T></legend>
            <h1 ref={heading} tabIndex={-1} className="mb-1 text-2xl font-extrabold outline-none sm:text-3xl"><T>{"A little about you"}</T></h1>
            <p className="mb-4 text-sm text-secondary"><T>{"All optional. It helps us suggest the right next steps."}</T></p>
            <p id="status-label" className="mb-2 text-sm font-extrabold"><T>{"What are you doing now?"}</T></p>
            <div role="radiogroup" aria-labelledby="status-label" className="grid gap-2" onKeyDown={(e) => onGroupKeyDown(e, true)}>
              {STATUS_FOR_TRACK[track ?? 'grad'].map((st, i) => (
                <OptionCard key={st} size="row" selected={status === st} tabbable={status === st || (status === null && i === 0)} onSelect={() => setStatus(status === st ? null : st)} title={STATUS_LABEL[st]} />
              ))}
            </div>
            <div className="mt-5">
              <Combobox label={track === 'undergrad' ? 'Your school' : 'Your university (current or most recent)'}
                hint={track === 'undergrad' ? 'Start typing to search. If your school is not listed, just type its name.' : 'Start typing to search, for example ITB or Gadjah Mada. Not listed? Type the name.'}
                value={school} onChange={setSchool} allowCustom choices={track === 'undergrad' ? INDONESIAN_HIGH_SCHOOLS : INDONESIAN_UNIVERSITIES}
                placeholder={track === 'undergrad' ? 'Search, e.g. SMAN 3 Bandung' : 'Search, e.g. Institut Teknologi Bandung'} />
            </div>
            <p className="mb-2 mt-5 text-sm font-extrabold"><T>{"Where do you live now?"}</T></p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Combobox label="Country" labelClassName="text-xs" value={country} choices={countryChoices} placeholder="Search a country"
                onChange={(v) => { if (v !== country) setCity(''); setCountry(v); }} />
              <Combobox label="City" labelClassName="text-xs" value={city} onChange={setCity} allowCustom disabled={!country} choices={cityChoices}
                placeholder={country ? 'Search or type your city' : 'Pick a country first'} emptyText="Type your city and pick it from the list." />
            </div>
            <p id="funding-label" className="mt-5 text-sm font-extrabold">{FUNDING_QUESTION}</p>
            <p id="funding-hint" className="mb-2 text-xs text-secondary">{FUNDING_HINT}</p>
            <div role="radiogroup" aria-labelledby="funding-label" aria-describedby="funding-hint" className="grid gap-2" onKeyDown={(e) => onGroupKeyDown(e, true)}>
              {FUNDINGS_ORDER.map((x, i) => (
                <OptionCard key={x} size="row" selected={funding === x} tabbable={funding === x || (funding === null && i === 0)} onSelect={() => setFunding(funding === x ? null : x)} title={FUNDING_LABEL[x]} />
              ))}
            </div>
            {funding === 'lpdp' && (<>
            <p id="lpdp-label" className="mb-2 mt-5 text-sm font-extrabold"><T>{"Where are you with LPDP?"}</T></p>
            <div role="radiogroup" aria-labelledby="lpdp-label" className="grid gap-2" onKeyDown={(e) => onGroupKeyDown(e, true)}>
              {LPDP_STATUSES.map((x, i) => (
                <OptionCard key={x} size="row" selected={lpdp === x} tabbable={lpdp === x || (lpdp === null && i === 0)} onSelect={() => setLpdp(lpdp === x ? null : x)} title={LPDP_LABEL[x]} />
              ))}
            </div>
            </>)}
            <p id="english-label" className="mb-2 mt-5 text-sm font-extrabold">{ENGLISH_QUESTION}</p>
            <div role="radiogroup" aria-labelledby="english-label" className="grid gap-2" onKeyDown={(e) => onGroupKeyDown(e, true)}>
              {ENGLISH_STATUSES.map((x, i) => (
                <OptionCard key={x} size="row" selected={english === x} tabbable={english === x || (english === null && i === 0)} onSelect={() => setEnglish(english === x ? null : x)} title={ENGLISH_LABEL[x]} />
              ))}
            </div>
            {english && english !== 'not_yet' && (<>
            <p id="english-test-label" className="mb-2 mt-4 text-sm font-extrabold"><T>{"Which test?"}</T></p>
            <div role="radiogroup" aria-labelledby="english-test-label" className="grid gap-2" onKeyDown={(e) => onGroupKeyDown(e, true)}>
              {ENGLISH_TESTS.map((x, i) => (
                <OptionCard key={x} size="row" selected={englishTest === x} tabbable={englishTest === x || (englishTest === null && i === 0)} onSelect={() => setEnglishTest(englishTest === x ? null : x)} title={ENGLISH_TEST_LABEL[x]} />
              ))}
            </div>
            </>)}
          </fieldset>
        )}

        {step === 2 && (
          <fieldset>
            <legend className="sr-only"><T>{"Where do you want to study?"}</T></legend>
            <h1 ref={heading} tabIndex={-1} className="mb-1 text-2xl font-extrabold outline-none sm:text-3xl"><T>{"Where do you want to study?"}</T></h1>
            <p className="mb-4 text-sm text-secondary"><T>{"Pick all that apply."}</T></p>
            <div role="group" aria-label="Countries" className="grid gap-3 sm:grid-cols-2" onKeyDown={(e) => onGroupKeyDown(e, false)}>
              {DESTINATIONS.map((d) => (
                <OptionCard key={d} multi selected={destinations.includes(d)} onSelect={() => toggleDest(d)} title={DESTINATION_LABEL[d]} subtitle={COMING_SOON_DESTINATIONS.includes(d) ? 'Schools coming soon. You can still plan and add your own' : undefined} icon={<span className="text-sm font-extrabold">{DEST_SHORT[d]}</span>} />
              ))}
            </div>
            <p id="intake-label" className="mt-5 text-sm font-extrabold"><T>{"When do you want to start?"}</T></p>
            <p id="intake-hint" className="mb-2 text-xs text-secondary">{INTAKE_HINT}</p>
            <div role="radiogroup" aria-labelledby="intake-label" aria-describedby="intake-hint" className="grid gap-2" onKeyDown={(e) => onGroupKeyDown(e, true)}>
              {intake !== NOT_SURE && !intakes.includes(intake) && (
                <OptionCard size="row" selected tabbable onSelect={() => undefined} title={intakeLabel(intake)} />
              )}
              {[...intakes, NOT_SURE].map((i) => (
                <OptionCard key={i} size="row" selected={intake === i} tabbable={intake === i} onSelect={() => setIntake(i)} title={i === NOT_SURE ? 'Not sure yet' : intakeLabel(i)} />
              ))}
            </div>
          </fieldset>
        )}

        {step === 3 && (
          <fieldset>
            <legend className="sr-only"><T>{"Where are you right now?"}</T></legend>
            <h1 ref={heading} tabIndex={-1} className="mb-1 text-2xl font-extrabold outline-none sm:text-3xl"><T>{"Where are you right now?"}</T></h1>
            <p className="mb-4 text-sm text-secondary"><T>{"Joining late is fine, we will start you where you are."}</T></p>
            <div role="radiogroup" aria-label="Your stage" className="grid gap-3" onKeyDown={(e) => onGroupKeyDown(e, true)}>
              {STAGE_OPTIONS.map((s) => (
                <OptionCard key={s.id} selected={stage === s.id} tabbable={radioTab<Stage>(s.id, stage, 'exploring')} onSelect={() => setStage(s.id)} title={s.title} subtitle={s.subtitle} icon={s.icon} />
              ))}
            </div>
            <p id="worry-label" className="mt-5 text-sm font-extrabold"><T>{"What worries you most right now?"}</T></p>
            <p id="worry-hint" className="mb-2 text-xs text-secondary"><T>{"Pick one. We will help with that part first."}</T></p>
            <div role="radiogroup" aria-labelledby="worry-label" aria-describedby="worry-hint" aria-required="true" className="grid gap-2" onKeyDown={(e) => onGroupKeyDown(e, true)}>
              {WORRIES.map((x, i) => (
                <OptionCard key={x} size="row" selected={worry === x} tabbable={worry === x || (worry === null && i === 0)} onSelect={() => setWorry(x)} title={WORRY_LABEL[x]} />
              ))}
            </div>
          </fieldset>
        )}

        {step === 4 && (
          <fieldset>
            <legend className="sr-only"><T>{"Make it yours"}</T></legend>
            <h1 ref={heading} tabIndex={-1} className="mb-4 text-2xl font-extrabold outline-none sm:text-3xl"><T>{"Make it yours"}</T></h1>
            <p id="theme-label" className="mb-2 text-sm font-extrabold"><T>{"Pick a colour theme"}</T></p>
            <div role="radiogroup" aria-labelledby="theme-label" className="grid grid-cols-2 gap-3" onKeyDown={(e) => onGroupKeyDown(e, true)}>
              {THEMES.map((t) => {
                const selected = t.id === theme;
                return (
                  <button key={t.id} type="button" data-option role="radio" aria-checked={selected} tabIndex={selected ? 0 : -1} onClick={() => pickTheme(t.id)} data-theme={t.id}
                    className={cn('btn-3d rounded-2xl border-2 border-b-4 bg-bg p-3 text-left text-ink transition active:translate-y-[2px] active:border-b-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent', selected ? 'border-fun-green-dark' : 'border-border hover:border-line')}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold"><T>{t.label}</T></span>
                      {selected && <span className="flex h-5 w-5 items-center justify-center rounded-full bg-fun-green text-on-fun" aria-hidden><Check size={12} strokeWidth={3} /></span>}
                    </span>
                    <span className="mt-2 flex items-center gap-1" aria-hidden>
                      {['green', 'blue', 'orange', 'pink', 'yellow', 'purple'].map((c) => <span key={c} className="h-4 w-4 rounded-full border-b-2" style={{ background: `var(--color-fun-${c})`, borderColor: `var(--color-fun-${c}-dark)` }} />)}
                    </span>
                    <span className="mt-2 block rounded-xl border-2 bg-surface p-2" aria-hidden>
                      <span className="block h-1.5 w-2/3 rounded-full bg-ink/80" />
                      <span className="mt-1.5 inline-block rounded-lg border-b-2 border-fun-green-dark bg-fun-green px-2 py-0.5 text-[10px] font-extrabold text-on-fun"><T>{"Go"}</T></span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 rounded-2xl border-2 bg-surface p-4">
              <div className="flex items-center justify-between gap-3">
                <span id="nudge-label" className="text-sm font-extrabold"><T>{"Gentle email reminders (only when it helps, never daily)"}</T></span>
                <button type="button" role="switch" aria-checked={email} aria-labelledby="nudge-label" onClick={() => setEmail((v) => !v)}
                  className={cn('relative h-8 w-14 shrink-0 rounded-full border-2 border-b-4 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent', email ? 'border-fun-green-dark bg-fun-green' : 'border-border bg-bg')}>
                  <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', email ? 'left-7' : 'left-1')} aria-hidden />
                </button>
              </div>
              <p className="mt-1 text-xs text-secondary"><T>{"A short note when a deadline is close or you have been away for a while. You can change this anytime in Settings: turn it on or off, choose how often, and pick the time."}</T></p>
              {email && (
                <>
                  <p id="freq-label" className="mb-2 mt-3 text-xs font-extrabold"><T>{"How often"}</T></p>
                  <div role="radiogroup" aria-labelledby="freq-label" className="grid gap-2" onKeyDown={(e) => onGroupKeyDown(e, true)}>
                    {(['helpful', 'important'] as const).map((f) => (
                      <OptionCard key={f} size="row" selected={frequency === f} tabbable={frequency === f} onSelect={() => setFrequency(f)} title={REMINDER_FREQUENCY_LABEL[f]} />
                    ))}
                  </div>
                  <p id="time-label" className="mb-2 mt-3 text-xs font-extrabold"><T>{"Best time for you"}</T></p>
                  <div role="radiogroup" aria-labelledby="time-label" className="grid gap-2" onKeyDown={(e) => onGroupKeyDown(e, true)}>
                    {HOUR_OPTIONS.map((h) => (
                      <OptionCard key={h.hour} size="row" selected={hour === h.hour} tabbable={hour === h.hour || (!HOUR_OPTIONS.some((x) => x.hour === hour) && h.hour === 19)} onSelect={() => setHour(h.hour)} title={h.label} />
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-secondary">
                    <span>{hour}<T>{":00 in"}</T>{" "}<span className="font-extrabold text-ink">{timezone.replace(/_/g, ' ')}</span></span>
                    {!tzOpen && (
                      <button type="button" onClick={() => setTzOpen(true)} className="min-h-11 rounded-lg px-2 font-extrabold text-accent underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"><T>{"Change time zone"}</T></button>
                    )}
                  </div>
                  {tzOpen && (
                    <label className="mt-2 block text-xs font-extrabold">
                      <T>{"Your time zone"}</T>
                      <select value={timezone} onChange={(e) => setTimezone(e.target.value)}
                        className="mt-1 block min-h-11 w-full rounded-xl border-2 bg-bg px-3 text-sm font-bold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
                        {(tzList.includes(timezone) ? tzList : [timezone, ...tzList]).map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
                      </select>
                    </label>
                  )}
                </>
              )}
            </div>
          </fieldset>
        )}

        {error && <div className="mt-4"><ErrorBox message={error} /></div>}

        <div className="mt-6 flex items-center justify-between gap-3">
          {step > 0
            ? <Button type="button" variant="secondary" onClick={() => setStep(step - 1)} disabled={saving}><ArrowLeft size={16} aria-hidden /><T>{"Back"}</T></Button>
            : <span />}
          <Button type="submit" disabled={!valid || saving} className="min-w-[140px] px-6 py-3 text-base">
            {step < STEPS - 1 ? <><T>{"Continue"}</T><ArrowRight size={16} aria-hidden /></> : saving ? 'Saving...' : <><T>{"Let's go"}</T><PartyPopper size={16} aria-hidden /></>}
          </Button>
        </div>
      </form>
    </div>
  );
}
