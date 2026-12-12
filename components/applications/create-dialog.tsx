'use client';
import { T } from '@/components/t';
import { useEffect, useRef, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { must } from '@/lib/hooks';
import { Button, Field, Input, Modal, Select, Textarea } from '@/components/ui';
import {
  CURRENCIES, ApplicationSchema, NewApplicationSchema, TIMEZONES, applicationPlans, currencyForCountry, defaultIntake, defaultProgram, intakeOptions, timezoneForSchool, wallToIso, zodFieldErrors,
  type Application, type FieldErrors, type School,
} from '@/lib/applications';
import { loadOnboarding } from '@/components/onboarding/data';
import type { Onboarding } from '@/lib/onboarding';
import { useAction } from './data';
import { applyProgramChecklist, intakeFor } from './program-start';
import { PROGRAM_COLS, deadlineTimeFrom, parseFee, parsePrograms, type Program } from '@/lib/programs';
import { programForRounds, programRounds, type RoundDate } from '@/lib/results';

type Form = { school_id: string; program: string; intake: string; round: string; priority: string; application_fee: string; fee_currency: string; stage: string; notes: string; deadline_date: string; deadline_time: string; deadline_tz: string };
const blank = (school = ''): Form => ({ school_id: school, program: '', intake: '', round: '', priority: '3', application_fee: '', fee_currency: 'USD', stage: 'researching', notes: '', deadline_date: '', deadline_time: '23:59', deadline_tz: 'America/New_York' });
/** Fields that follow the chosen school until the student edits them. */
type AutoKey = 'program' | 'intake' | 'fee_currency' | 'deadline_tz';
const OTHER = '__other__';
const fmtDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function ApplicationDialog({ open, onClose, schools, presetSchoolId, editing, onSaved }: {
  open: boolean; onClose: () => void; schools: School[]; presetSchoolId?: string | null; editing?: Application | null; onSaved: (id: string) => void;
}) {
  const [f, setF] = useState<Form>(blank());
  const [errs, setErrs] = useState<FieldErrors>({});
  const [programs, setPrograms] = useState<string[]>([]);
  const [researched, setResearched] = useState<Program[]>([]);
  const [programId, setProgramId] = useState('');
  const [ob, setOb] = useState<Onboarding | null>(null);
  const [location, setLocation] = useState<string | null>(null);
  const [intakeOther, setIntakeOther] = useState(false);
  const [roundOpts, setRoundOpts] = useState<RoundDate[]>([]);
  const [roundTime, setRoundTime] = useState<string | null>(null);
  const [roundOther, setRoundOther] = useState(false);
  const [syncDeadline, setSyncDeadline] = useState(true);
  const touched = useRef<Set<keyof Form>>(new Set());
  const { busy, run } = useAction();
  const set = (k: keyof Form, v: string) => { touched.current.add(k); setF((s) => ({ ...s, [k]: v })); };
  const track = ob?.track ?? 'grad';
  const school = schools.find((s) => s.id === f.school_id) ?? null;
  const country = school?.country ?? null;

  useEffect(() => {
    if (!open) return;
    let live = true;
    loadOnboarding(supabaseBrowser()).then((o) => { if (live) setOb(o); }).catch(() => { if (live) setOb(null); });
    return () => { live = false; };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setErrs({}); setProgramId(''); setIntakeOther(false); setRoundOther(false); setSyncDeadline(true); touched.current = new Set();
    if (editing) setF({ ...blank(editing.school_id), program: editing.program, intake: editing.intake, round: editing.round ?? '', priority: String(editing.priority), application_fee: editing.application_fee == null ? '' : String(editing.application_fee), fee_currency: editing.fee_currency, notes: editing.notes ?? '' });
    else setF(blank(presetSchoolId && schools.some((s) => s.id === presetSchoolId) ? presetSchoolId : ''));
  }, [open, editing, presetSchoolId, schools]);

  useEffect(() => {
    if (!open || !f.school_id) { setPrograms([]); setLocation(null); return; }
    let live = true;
    const sb = supabaseBrowser();
    void sb.from('school_programs').select('name').eq('school_id', f.school_id).then(({ data }) => { if (live) setPrograms(((data ?? []) as { name: string }[]).map((p) => p.name)); });
    void sb.from('schools').select('location').eq('id', f.school_id).maybeSingle().then(({ data }) => { if (live) setLocation((data as { location: string | null } | null)?.location ?? null); });
    return () => { live = false; };
  }, [open, f.school_id]);

  // New applications: program, intake, currency and time zone follow the school and the student's track until edited by hand.
  useEffect(() => {
    if (!open || editing) return;
    const auto: Record<AutoKey, string> = {
      program: defaultProgram(track, programs, ob?.program),
      intake: defaultIntake(country, ob?.intake),
      fee_currency: currencyForCountry(country),
      deadline_tz: timezoneForSchool(country, location),
    };
    setF((s) => {
      const next = { ...s };
      for (const k of Object.keys(auto) as AutoKey[]) if (!touched.current.has(k)) next[k] = auto[k];
      if (track === 'undergrad' && !touched.current.has('round') && s.round && !applicationPlans(country).includes(s.round)) next.round = '';
      return next;
    });
  }, [open, editing, track, programs, ob, country, location]);

  // Researched programs for the chosen school (matched by school name), offered as an optional checklist source.
  useEffect(() => {
    setProgramId('');
    const school = schools.find((s) => s.id === f.school_id);
    if (!open || editing || !school) { setResearched([]); return; }
    let live = true;
    void supabaseBrowser().from('program_requirements').select(PROGRAM_COLS).in('school_name', [school.name, school.short_name].filter((n): n is string => !!n)).order('program_name')
      .then(({ data }) => { if (live) setResearched(parsePrograms(data)); });
    return () => { live = false; };
  }, [open, editing, f.school_id, schools]);

  // The rounds of the program this application is for: its linked program, else the best match among the school's programs.
  useEffect(() => {
    const sch = schools.find((x) => x.id === f.school_id);
    if (!open || !sch || track === 'undergrad') { setRoundOpts([]); return; }
    let live = true;
    const names = [sch.name, sch.short_name].filter((n): n is string => !!n);
    void supabaseBrowser().from('program_requirements').select('id, school_name, program_name, degree_type, format, decision_dates, deadlines_info:data->deadlines').in('school_name', names)
      .then(({ data }) => {
        if (!live) return;
        const rows = (data ?? []) as unknown as { id: string; program_name: string; degree_type: string | null; format: string | null; decision_dates: unknown; deadlines_info: unknown }[];
        const linked = editing?.program_requirement_id ?? programId;
        const hit = (linked ? rows.find((r) => r.id === linked) : null) ?? programForRounds(f.program, rows);
        setRoundOpts(hit ? programRounds(hit.decision_dates, hit.deadlines_info) : []);
        const info = hit?.deadlines_info as { value?: unknown } | string | null | undefined;
        setRoundTime(deadlineTimeFrom(typeof info === 'string' ? info : typeof info?.value === 'string' ? info.value : null));
      });
    return () => { live = false; };
  }, [open, editing, programId, f.school_id, f.program, schools, track]);

  function pickRound(v: string) {
    if (v === OTHER) { setRoundOther(true); return; }
    set('round', v);
    const r = roundOpts.find((x) => x.round === v);
    if (r && !editing && !touched.current.has('deadline_date')) setF((s) => ({ ...s, deadline_date: r.deadline, ...(roundTime && !touched.current.has('deadline_time') ? { deadline_time: roundTime } : {}) }));
  }

  function pickProgram(id: string) {
    setProgramId(id);
    const p = researched.find((x) => x.id === id);
    if (!p) return;
    const fee = parseFee(p.application_fee?.value, CURRENCIES);
    for (const k of ['program', 'intake', ...(fee ? ['fee_currency'] : [])] as (keyof Form)[]) touched.current.add(k);
    setF((s) => ({ ...s, program: p.program_name.slice(0, 120), intake: intakeFor(p, s.intake), ...(fee ? { application_fee: String(fee.amount), fee_currency: fee.currency } : {}) }));
  }

  async function save() {
    const sb = supabaseBrowser();
    if (editing) {
      const p = ApplicationSchema.safeParse(f);
      if (!p.success) { setErrs(zodFieldErrors(p.error)); return; }
      setErrs({});
      const chosen = roundOpts.find((x) => x.round === p.data.round);
      const ok = await run(async () => {
        await must(sb.from('applications').update(p.data).eq('id', editing.id));
        // Moving to another round moves the primary deadline too, so essays and the checklist follow it.
        if (syncDeadline && chosen && p.data.round !== (editing.round ?? null)) {
          const ds = await must(sb.from('deadlines').select('id,timezone,is_primary,kind').eq('application_id', editing.id)) as { id: string; timezone: string | null; is_primary: boolean; kind: string }[];
          const primary = ds.find((d) => d.is_primary) ?? ds.find((d) => d.kind === 'submission');
          const tz = primary?.timezone ?? timezoneForSchool(country, location);
          const due_at = wallToIso(chosen.deadline, roundTime ?? '23:59', tz);
          if (primary) await must(sb.from('deadlines').update({ due_at }).eq('id', primary.id).select('id'));
          else await must(sb.from('deadlines').insert({ application_id: editing.id, name: 'Submission deadline', kind: 'submission', is_primary: true, timezone: tz, due_at }).select('id'));
        }
      }, 'Application updated');
      if (ok) { onSaved(editing.id); onClose(); }
      return;
    }
    const p = NewApplicationSchema.safeParse(f);
    if (!p.success) { setErrs(zodFieldErrors(p.error)); return; }
    setErrs({});
    let newId = '';
    const ok = await run(async () => {
      const { stage, deadline_date, deadline_time, deadline_tz, ...app } = p.data;
      const program = researched.find((x) => x.id === programId) ?? null;
      const created = await must(sb.from('applications').insert({ ...app, stage, ...(program ? { program_requirement_id: program.id } : {}) }).select('id').single()) as { id: string };
      newId = created.id;
      let essayIds: string[] = [];
      if (program) {
        try { essayIds = await applyProgramChecklist(sb, created.id, app.school_id, program); }
        catch (e) {
          await sb.from('applications').delete().eq('id', created.id);
          newId = '';
          throw new Error(`The program checklist could not be set up, so the application was not created. ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      if (deadline_date) {
        const { error } = await sb.from('deadlines').insert({ application_id: created.id, name: 'Submission deadline', kind: 'submission', is_primary: true, timezone: deadline_tz, due_at: wallToIso(deadline_date, deadline_time ?? '23:59', deadline_tz ?? 'America/New_York') });
        if (error) {
          // keep the pair consistent: remove the application (and any program essays) we just created
          if (essayIds.length) await sb.from('essays').delete().in('id', essayIds);
          await sb.from('applications').delete().eq('id', created.id);
          newId = '';
          throw new Error(`The deadline could not be saved, so the application was not created. ${error.message}`);
        }
      }
    }, 'Application created');
    if (ok && newId) { onSaved(newId); onClose(); }
  }

  const intakeList = (() => { const l = intakeOptions(country); return f.intake && !l.includes(f.intake) ? [f.intake, ...l] : l; })();
  const plans = applicationPlans(country);
  const planList = f.round && !plans.includes(f.round) ? [f.round, ...plans] : plans;

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit application' : 'Add an application'} wide>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="grid gap-3 sm:grid-cols-2" noValidate>
        <Field label="School" error={errs.school_id} className="sm:col-span-2">
          <Select value={f.school_id} onChange={(e) => set('school_id', e.target.value)} disabled={!!editing} aria-label="School">
            <option value="">Choose a school</option>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.name}{s.country ? ` (${s.country})` : ''}</option>)}
          </Select>
        </Field>
        {!editing && researched.length > 0 && (
          <Field label="Program checklist (optional)" hint="Pick a researched program to get its own checklist and essay prompts instead of the general one." className="sm:col-span-2">
            <Select value={programId} onChange={(e) => pickProgram(e.target.value)} aria-label="Program checklist">
              <option value="">General checklist</option>
              {researched.map((p) => <option key={p.id} value={p.id}>{p.program_name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Program" error={errs.program}><Input list="app-programs" value={f.program} onChange={(e) => set('program', e.target.value)} placeholder={track === 'undergrad' ? 'For example Bachelor of Computer Science' : 'For example MBA or MSc Finance'} /><datalist id="app-programs">{programs.map((p) => <option key={p} value={p} />)}</datalist></Field>
        <Field label="Intake" error={errs.intake} hint={/semester/i.test(intakeList.join(' ')) ? 'Australian universities start in February (Semester 1) or July (Semester 2).' : undefined}>
          {intakeOther
            ? <Input value={f.intake} onChange={(e) => set('intake', e.target.value)} placeholder="For example Fall 2028" autoFocus />
            : (
              <Select value={f.intake} onChange={(e) => { if (e.target.value === OTHER) { setIntakeOther(true); return; } set('intake', e.target.value); }} aria-label="Intake">
                {!f.intake && <option value="">Choose an intake</option>}
                {intakeList.map((i) => <option key={i} value={i}>{i}</option>)}
                <option value={OTHER}>Another intake...</option>
              </Select>
            )}
        </Field>
        {track === 'undergrad'
          ? plans.length > 0 && (
            <Field label="Application plan (optional)" error={errs.round} hint="You can change this later.">
              <Select value={f.round} onChange={(e) => set('round', e.target.value)} aria-label="Application plan">
                <option value="">Not sure yet</option>
                {planList.map((p) => <option key={p} value={p}>{p}</option>)}
              </Select>
            </Field>
          )
          : roundOpts.length > 0 && !roundOther
            ? (
              <Field label="Round" error={errs.round} hint={editing ? undefined : 'Pick the round you are aiming for.'}>
                <Select value={f.round} onChange={(e) => pickRound(e.target.value)} aria-label="Round">
                  <option value="">No round / single deadline</option>
                  {f.round && !roundOpts.some((r) => r.round === f.round) && <option value={f.round}>{f.round}</option>}
                  {roundOpts.map((r) => <option key={r.round} value={r.round}>{r.round} ({fmtDay(r.deadline)})</option>)}
                  <option value={OTHER}>Another round...</option>
                </Select>
                {editing && roundOpts.some((r) => r.round === f.round) && f.round !== (editing.round ?? '') && (
                  <label className="mt-1 flex items-center gap-2 text-xs text-secondary"><input type="checkbox" checked={syncDeadline} onChange={(e) => setSyncDeadline(e.target.checked)} /> <T>{"Also move my submission deadline to"}</T>{" "}{fmtDay(roundOpts.find((r) => r.round === f.round)!.deadline)}</label>
                )}
              </Field>
            )
            : <Field label="Round" error={errs.round} hint="For example Round 1. Leave blank if the school has a single deadline."><Input value={f.round} onChange={(e) => set('round', e.target.value)} autoFocus={roundOther} /></Field>}
        <Field label="Priority (1 = highest)" error={errs.priority}><Select value={f.priority} onChange={(e) => set('priority', e.target.value)}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
        {!editing && (
          <>
            <Field label="Submission deadline date" error={errs.deadline_date} hint="Optional. Creates the primary deadline."><Input type="date" value={f.deadline_date} onChange={(e) => set('deadline_date', e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Time" error={errs.deadline_time}><Input type="time" value={f.deadline_time} onChange={(e) => set('deadline_time', e.target.value)} /></Field>
              <Field label="Timezone" error={errs.deadline_tz}><Select value={f.deadline_tz} onChange={(e) => set('deadline_tz', e.target.value)}>{TIMEZONES.map((t) => <option key={t}>{t}</option>)}</Select></Field>
            </div>
          </>
        )}
        <details className="rounded-xl border-2 px-3 py-1 sm:col-span-2" open={!!(errs.application_fee || errs.notes || f.application_fee || f.notes)}>
          <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-bold text-ink"><T>{"More details (fee and notes)"}</T></summary>
          <div className="grid gap-3 pb-2 sm:grid-cols-2">
          <Field label="Application fee" error={errs.application_fee}><Input inputMode="decimal" value={f.application_fee} onChange={(e) => set('application_fee', e.target.value)} placeholder="Leave blank if unknown" /></Field>
          <Field label="Fee currency"><Select value={f.fee_currency} onChange={(e) => set('fee_currency', e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Notes" error={errs.notes} className="sm:col-span-2"><Textarea value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
          </div>
        </details>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="secondary" onClick={onClose}><T>{"Cancel"}</T></Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving...' : editing ? 'Save changes' : 'Create application'}</Button>
        </div>
      </form>
    </Modal>
  );
}
