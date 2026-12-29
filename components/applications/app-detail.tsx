'use client';
import { ApplyButton } from '@/components/apply-button';
import { T } from '@/components/t';
import { PokeMochi } from '@/components/mochi';
import { progressLine, tickCheer } from '@/lib/pep';
import { mochiReact } from '@/lib/mochi-bus';
import { visaFor } from '@/lib/visa';
import { RecommendersPanel } from './recommenders-panel';
import { documentsFor, startBy } from '@/lib/doc-readiness';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Check, Pencil, Trash2 } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { must } from '@/lib/hooks';
import { Badge, Button, ConfirmButton, Field, Input, Modal, Select } from '@/components/ui';
import { Confetti } from '@/components/confetti';
import { ArtImg } from '@/components/art';
import { Mascot, type MascotPose } from '@/components/mascot';
import { EMPTY_ART, reqIconFor, reqIconSrc } from '@/lib/art';
import { cn, fmtDate } from '@/lib/utils';
import { isoToWall, stageForDecision, todayStr, wallToIso, type DecisionStatus, type Requirement } from '@/lib/applications';
import {
  PHASES, PHASE_LABEL, RESULT_LABEL, ROUND_ITEM, SUBMIT_ITEM, bestProgramMatch, daysUntil, finishText, fmtDay, isDone, isInterviewStage, nextOpenRound, nextRoundText,
  readyText, reqAction, resultNote, shortDetail, fullDetail, isSharedItem, sharedSiblings, estimateMinutes, estimateLabel, todoStatus, type Phase, type RoundStatus,
} from '@/lib/results';
import { PROGRAM_COLS, parsePrograms, type Program } from '@/lib/programs';
import { useToast } from '@/components/toast';
import { useEmailConfigured } from '@/components/settings/use-email-status';
import { useAction } from './data';
import { updateChecklistFromProgram } from './program-start';
import type { AppView } from './view-model';

const panel = 'rounded-2xl border-2 bg-surface';
const outlineBtn = 'btn-3d inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-2xl border-2 border-b-4 border-fun-green-dark bg-surface px-4 text-sm font-extrabold text-primary transition hover:bg-bg active:translate-y-[2px] active:border-b-2 disabled:cursor-not-allowed disabled:opacity-50';
const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

/* ------------------------------------------------------------------ header pieces */
function Steps({ phase }: { phase: Phase }) {
  const at = PHASES.indexOf(phase);
  return (
    <ol className="flex flex-wrap items-center gap-2" aria-label="Where this application is">
      {PHASES.map((p, i) => {
        // a recorded result means every step is behind you
        const done = i < at || (phase === 'result' && i === at);
        const current = i === at && !done;
        return (
          <li key={p} className="flex items-center gap-2" aria-current={i === at ? 'step' : undefined}>
            <span className={cn('flex h-7 w-7 items-center justify-center rounded-full text-sm font-black', done || current ? 'bg-fun-green-dark text-white' : 'bg-border/70 text-secondary')}>
              {done ? <Check size={15} strokeWidth={4} aria-label="Done" /> : i + 1}
            </span>
            <span className={cn('text-[15px]', done || current ? 'font-black text-ink' : 'font-bold text-secondary')}><T>{PHASE_LABEL[p]}</T></span>
            {i < PHASES.length - 1 && <span aria-hidden className={cn('h-[3px] w-6 rounded-sm sm:w-10', i < at ? 'bg-fun-green-dark' : 'bg-border')} />}
          </li>
        );
      })}
    </ol>
  );
}

function DeadlineBadge({ v, onEdit }: { v: AppView; onEdit: () => void }) {
  if (!v.due) return <button type="button" onClick={onEdit} className={outlineBtn}><T>{"Set your deadline"}</T></button>;
  const n = daysUntil(v.due.due_at);
  const late = n < 0;
  return (
    <button type="button" onClick={onEdit} title="Change the deadline" className={cn('rounded-2xl px-4 py-2.5 text-right transition hover:brightness-95', late ? 'bg-danger/10 text-danger-ink' : 'bg-fun-yellow/30 text-warning-ink')}>
      <span className="block font-display text-[30px] font-bold leading-tight">{n === 0 ? 'Today' : days(Math.abs(n))}</span>
      <span className="block text-[13px] font-bold">{n === 0 ? 'is the deadline' : late ? 'past the deadline' : 'until the deadline'}</span>
    </button>
  );
}

/** "Next open round: Round 2, 5 Jan 2027 (43 days)" plus every round, with past ones marked closed. */
function RoundsLine({ v }: { v: AppView }) {
  const t = v.rounds;
  const line = nextRoundText(t);
  if (!line) return null;
  const mine = v.row.round ? t.find((r) => r.round.toLowerCase() === v.row.round!.toLowerCase()) : null;
  return (
    <div className="flex flex-col gap-2">
      <p className={cn('text-[15px] font-extrabold', nextOpenRound(t) ? 'text-ink' : 'text-secondary')}><T>{line}</T></p>
      {mine?.closed && <p className="text-sm font-bold text-danger-ink"><T>{"Your round ("}</T>{mine.round}<T>{") closed on"}</T>{" "}{fmtDay(mine.deadline)}<T>{". You can still pick the next open round."}</T></p>}
      <ul className="flex flex-wrap gap-2" aria-label="Application rounds">
        {t.map((r) => (
          <li key={`${r.round}-${r.deadline}`} className={cn('rounded-full border-2 px-3 py-1 text-[13px] font-bold',
            r.closed ? 'border-border bg-bg text-secondary' : r.next ? 'border-fun-green-dark bg-fun-green/20 text-ink' : 'border-line bg-surface text-ink')}>
            <span className={cn(r.closed && 'line-through')}>{r.round}, {fmtDay(r.deadline)}</span>
            {r.closed ? <span className="ml-1.5 no-underline">(closed)</span> : r.next ? <span className="ml-1.5">(next)</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DeadlineDialog({ v, open, onClose, onSaved }: { v: AppView; open: boolean; onClose: () => void; onSaved: () => void }) {
  const tz = v.due?.timezone ?? 'America/New_York';
  const [date, setDate] = useState('');
  const [round, setRound] = useState('');
  const { busy, run } = useAction();
  const openRounds = v.rounds.filter((r) => !r.closed);
  useEffect(() => { if (open) { setDate(v.due ? isoToWall(v.due.due_at, tz).date : ''); setRound(v.row.round ?? ''); } }, [open, v.due, v.row.round, tz]);
  function pick(r: RoundStatus) { setRound(r.round); setDate(r.deadline); }
  async function save() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const sb = supabaseBrowser();
    const time = v.due ? isoToWall(v.due.due_at, tz).time : '23:59';
    const ok = await run(async () => {
      if (v.due) await must(sb.from('deadlines').update({ due_at: wallToIso(date, time, tz) }).eq('id', v.due.id));
      else await must(sb.from('deadlines').insert({ application_id: v.row.id, name: 'Submission deadline', kind: 'submission', is_primary: true, timezone: tz, due_at: wallToIso(date, time, tz) }));
      if (round.trim() !== (v.row.round ?? '')) await must(sb.from('applications').update({ round: round.trim().slice(0, 40) || null }).eq('id', v.row.id));
      // choosing a round and its date is the first checklist item
      await must(sb.from('application_requirements').update({ status: 'complete' }).eq('application_id', v.row.id).eq('name', ROUND_ITEM).neq('status', 'complete'));
    }, 'Deadline saved');
    if (ok) { onSaved(); onClose(); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Pick your round and deadline">
      <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-4">
        {openRounds.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-bold text-ink"><T>{"Rounds still open"}</T></legend>
            {openRounds.map((r) => (
              <label key={`${r.round}-${r.deadline}`} className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border-2 px-3 py-2 text-[15px]', round === r.round && date === r.deadline ? 'border-fun-green-dark bg-fun-green/15' : 'border-line hover:bg-bg')}>
                <input type="radio" name="round" checked={round === r.round && date === r.deadline} onChange={() => pick(r)} className="h-4 w-4" />
                <span className="flex-1 font-bold text-ink">{r.round}</span>
                <span className="text-secondary">{fmtDay(r.deadline)} · {r.daysLeft === 0 ? 'today' : days(r.daysLeft)}</span>
              </label>
            ))}
            {v.rounds.some((r) => r.closed) && <p className="text-xs text-secondary"><T>{"Rounds whose deadline has passed are not shown."}</T></p>}
          </fieldset>
        )}
        <Field label="Deadline date" hint={openRounds.length ? 'It’s filled in based on the round you choose. Check the date on the school website.' : 'Copy the date from the school website.'}><Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Round (optional)" hint="For example Round 2. Leave blank if the school has a single deadline."><Input value={round} maxLength={40} onChange={(e) => setRound(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}><T>{"Cancel"}</T></Button><Button type="submit" disabled={busy || !date}>{busy ? 'Saving...' : 'Save deadline'}</Button></div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ checklist rows */
function Tick({ checked, label, disabled, onChange }: { checked: boolean; label: string; disabled?: boolean; onChange: (next: boolean) => void }) {
  // The button is 44px so it is easy to tap; the visible box inside stays small and pops when ticked.
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className="group -m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl disabled:opacity-60">
      <span className={cn('flex h-[26px] w-[26px] items-center justify-center rounded-lg border-2 transition', checked ? 'tick-pop border-fun-green-dark bg-fun-green-dark text-white' : 'border-line bg-surface group-hover:border-fun-green-dark')}>
        {checked && <Check size={16} strokeWidth={4} aria-hidden />}
      </span>
    </button>
  );
}
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={cn(panel, 'overflow-hidden')}>
      <h3 className="border-b bg-bg px-4 py-3 text-[13px] font-black uppercase tracking-wider text-secondary"><T>{title}</T></h3>
      <ul className="divide-y">{children}</ul>
    </section>
  );
}
function Row({ r, v, busy, onToggle, readOnly, struck, onPickRound }: {
  r: Requirement; v: AppView; busy: boolean; onToggle: (r: Requirement, done: boolean) => void; readOnly?: boolean;
  /** Just ticked: shown done with a line through it, still in its old place for a moment. */
  struck?: boolean; onPickRound?: () => void;
}) {
  const essay = r.essay_id ? v.essays.get(r.essay_id) ?? null : null;
  const done = isDone(r) || !!struck;
  const detail = shortDetail(r, essay);
  const full = fullDetail(r);
  const [open, setOpen] = useState(false);
  const status = todoStatus(r, essay);
  const action = reqAction(r, essay);
  const icon = reqIconFor(r.name, r.category);
  return (
    <li className="flex flex-wrap items-center gap-3.5 px-4 py-3.5">
      {readOnly
        ? <span aria-hidden className={cn('flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg border-2', done ? 'border-fun-green-dark bg-fun-green-dark text-white' : 'border-line bg-surface')}>{done && <Check size={16} strokeWidth={4} />}</span>
        : <Tick checked={done} disabled={busy} label={`${r.name}: ${done ? 'done, untick to reopen' : 'tick when done'}`} onChange={(next) => onToggle(r, next)} />}
      {icon ? <ArtImg src={reqIconSrc(icon)} alt="" size={36} className={cn(done && 'opacity-60')} /> : <span aria-hidden className="w-9 shrink-0" />}
      <span className="flex min-w-[220px] flex-1 flex-col gap-0.5">
        <span className={cn('flex flex-wrap items-center gap-2 text-base font-extrabold text-ink', struck && 'text-secondary line-through')}>{r.name}{!r.mandatory && <span className="rounded-full border-2 px-2 py-px text-[11px] font-extrabold uppercase tracking-wide text-secondary"><T>{"Optional"}</T></span>}</span>
        {detail && !open && <span className="text-sm text-secondary">{detail}</span>}
        {!done && (() => { const t = estimateLabel(estimateMinutes(r, essay)); return t ? <span className="text-xs font-bold text-secondary">{t} <T>{"(rough estimate)"}</T></span> : null; })()}
        {open && (
          <span className="flex flex-col gap-1 text-sm text-secondary">
            {full.points.length > 1
              ? <ul className="list-disc space-y-1 pl-5">{full.points.map((t) => <li key={t}>{t}</li>)}</ul>
              : <span>{full.points[0] ?? detail}</span>}
            {full.source && <a href={full.source} target="_blank" rel="noopener noreferrer" className="font-bold text-accent hover:underline"><T>{"See it on the school's official page"}</T></a>}
          </span>
        )}
        {full.more && (
          <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="min-h-9 self-start text-sm font-bold text-accent underline">
            {open ? 'Hide details' : 'Show full details'}
          </button>
        )}
      </span>
      <Badge tone={done ? 'success' : status === 'in_progress' ? 'accent' : 'warning'} className="whitespace-nowrap px-2.5 py-1 font-extrabold">{done ? (r.status === 'waived' ? 'Not needed' : 'Done') : status === 'in_progress' ? 'In progress' : 'Not started'}</Badge>
      {!done && !readOnly && (r.name === ROUND_ITEM && onPickRound
        ? <button type="button" disabled={busy} onClick={onPickRound} className={outlineBtn}><T>{"Pick a round"}</T></button>
        : action.kind === 'link'
        ? <Link href={action.href} className={outlineBtn}><T>{action.label}</T></Link>
        : <button type="button" disabled={busy} onClick={() => onToggle(r, true)} className={outlineBtn}><T>{action.label}</T></button>)}
    </li>
  );
}

/* ------------------------------------------------------------------ before submit */
function PrepareView({ v, reload, onSubmitted, onPickRound }: { v: AppView; reload: () => void; onSubmitted: () => void; onPickRound: () => void }) {
  const { busy, run } = useAction();
  const [confirm, setConfirm] = useState(false);
  // A ticked row stays where it is, crossed out, for a moment before it moves to Done, so the next row
  // does not slide under the cursor. While any row is settling, the "still to do" order is frozen.
  const [frozen, setFrozen] = useState<string[] | null>(null);
  const [struck, setStruck] = useState<Set<string>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const p = v.progress;
  const sb = supabaseBrowser();

  function settle(id: string) {
    setFrozen((f) => f ?? p.todo.map((r) => r.id));
    setStruck((s) => new Set(s).add(id));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { setFrozen(null); setStruck(new Set()); timer.current = null; }, 1500);
  }
  // Shared items (GMAT, English test, transcripts, CV) are the same for every school: ticking one ticks the others too, with an undo.
  const [shared, setShared] = useState<{ name: string; ids: string[] } | null>(null);
  async function toggle(r: Requirement, done: boolean) {
    if (done) settle(r.id);
    let others: string[] = [];
    const ok = await run(async () => {
      await must(sb.from('application_requirements').update({ status: done ? 'complete' : 'not_started' }).eq('id', r.id));
      if (done && isSharedItem(r)) {
        const rows = await must(sb.from('application_requirements').select('id,application_id,status,app:applications!inner(stage,deleted_at,submission_confirmed_at)').eq('name', r.name).eq('category', r.category));
        others = sharedSiblings(rows as never, v.row.id);
        if (others.length) await must(sb.from('application_requirements').update({ status: 'complete' }).in('id', others).select('id'));
      }
    }, done ? (others.length ? undefined : tickCheer(p.done.length + 1)) : undefined);
    // Mochi hops on a tick, and does a bigger dance when the last required item is done.
    if (ok && done) mochiReact(p.todo.length <= 1 ? 'proud' : 'cheer', p.todo.length <= 1 ? 'Every required item is ready. Time to submit on the school site!' : undefined);
    if (ok && done && others.length) setShared({ name: r.name, ids: others });
    if (ok && !done) setShared(null);
    if (ok) reload();
    else if (done) setStruck((s) => { const n = new Set(s); n.delete(r.id); return n; });
  }
  async function submit() {
    const ok = await run(async () => {
      await must(sb.from('applications').update({ stage: 'submitted', submission_confirmed_at: new Date().toISOString(), submitted_at: todayStr() }).eq('id', v.row.id));
      await must(sb.from('application_requirements').update({ status: 'complete' }).eq('application_id', v.row.id).eq('name', SUBMIT_ITEM));
      await must(sb.from('admissions_decisions').upsert({ application_id: v.row.id, decision: 'awaiting' }, { onConflict: 'application_id', ignoreDuplicates: true }));
    }, 'Submitted! That took real work. Go celebrate a little.');
    setConfirm(false);
    if (ok) { mochiReact('proud', 'Your passport just got a new stamp. So proud of you.'); onSubmitted(); reload(); }
  }
  const byId = new Map((v.row.application_requirements ?? []).map((r) => [r.id, r]));
  // while frozen: the old order, with fresh data; rows added since then go at the end
  const todoRows = frozen
    ? [...frozen.map((id) => byId.get(id)).filter((r): r is Requirement => !!r), ...p.todo.filter((r) => !frozen.includes(r.id))]
    : p.todo;
  const doneRows = p.done.filter((r) => !(frozen?.includes(r.id)));
  const left = todoRows.length;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-heading">{left > 0 && <PokeMochi pose="checklist" size={44} side="below" />}<T>{"What you still need"}</T></h2>
        <span className="text-sm font-bold text-secondary">{readyText(p)}</span>
      </div>
      <p className="-mt-1 text-sm font-bold text-accent-ink">{progressLine(p.done.length, p.done.length + p.todo.length)}</p>
      {shared && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-fun-green-dark bg-fun-green/15 px-4 py-2 text-sm">
          <span className="min-w-0 flex-1"><b>{shared.name}</b> <T>{"is the same for every school, so I ticked it on your"}</T>{" "}{shared.ids.length} <T>{"other open"}</T>{" "}{shared.ids.length === 1 ? 'application' : 'applications'} too.</span>
          <button type="button" disabled={busy} className="min-h-11 font-bold text-accent underline" onClick={async () => {
            const ids = shared.ids;
            const ok = await run(async () => { await must(sb.from('application_requirements').update({ status: 'not_started' }).in('id', ids).select('id')); }, 'Undone for the other schools.');
            if (ok) { setShared(null); reload(); }
          }}><T>{"Undo for the others"}</T></button>
          <button type="button" className="min-h-11 text-secondary underline" onClick={() => setShared(null)}>OK</button>
        </div>
      )}
      {left > 0
        ? <Group title={`Still to do · ${p.todo.length}`}>{todoRows.map((r) => <Row key={r.id} r={r} v={v} busy={busy} onToggle={toggle} struck={struck.has(r.id)} onPickRound={onPickRound} />)}</Group>
        : p.total
          ? <div className={cn(panel, 'flex flex-wrap items-center gap-4 border-fun-green-dark p-5')}>
              <ArtImg src={EMPTY_ART['all-done'].src} alt={EMPTY_ART['all-done'].alt} size={112} priority />
              <p className="min-w-[200px] flex-1 text-[15px] font-bold text-ink"><T>{"Everything on your list is ticked off. Nice work! Mochi is taking a well earned break."}</T></p>
            </div>
          : <div className={cn(panel, 'border-fun-green-dark p-5 text-[15px] font-bold text-ink')}><T>{"There is nothing on this checklist yet."}</T></div>}
      {doneRows.length > 0 && <Group title={`Done · ${p.done.length}`}>{doneRows.map((r) => <Row key={r.id} r={r} v={v} busy={busy} onToggle={toggle} />)}</Group>}
      <RecommendersPanel v={v} />
      <DocsReady v={v} />
      <div className={cn(panel, 'flex flex-wrap items-center justify-between gap-4 px-5 py-4')}>
        <p className="text-[15px] text-secondary">{finishText(p)}</p>
        {v.apply && <ApplyButton link={v.apply} big />}
        <Button className="min-h-12 px-6 text-base font-black" disabled={busy} onClick={() => (p.mandatoryOpen.length ? setConfirm(true) : void submit())}><T>{"I have submitted my application"}</T></Button>
      </div>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Some items are not ticked off yet">
        <p className="text-[15px] text-secondary">{p.mandatoryOpen.length === 1 ? 'This required item is still incomplete:' : `These ${p.mandatoryOpen.length} required items are still incomplete:`}</p>
        <ul className="my-3 list-disc space-y-1 pl-5 text-[15px] font-bold text-ink">{p.mandatoryOpen.map((r) => <li key={r.id}>{r.name}</li>)}</ul>
        <p className="text-sm text-secondary"><T>{"If you have already sent your application to the school, you can still mark it as submitted."}</T></p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirm(false)}><T>{"Go back"}</T></Button>
          <Button disabled={busy} onClick={() => void submit()}>{busy ? 'Saving...' : 'Mark as submitted anyway'}</Button>
        </div>
      </Modal>
    </>
  );
}

/* ------------------------------------------------------------------ documents to get ready */
/** Documents most programs ask for with how long each takes and the date to start by, counted back from this application's deadline. */
function DocsReady({ v }: { v: AppView }) {
  const level = /bachelor|undergrad|\bB\.?(?:A|S|Sc|Eng|Com|Bus)\b|first[- ]year/i.test(v.row.program) ? 'undergrad' : 'grad';
  const list = documentsFor(level, v.row.school?.country);
  const due = v.due ? new Date(v.due.due_at) : null;
  return (
    <details className={cn(panel, 'px-5 py-3')}>
      <summary className="min-h-11 cursor-pointer py-2 text-base font-black text-ink"><T>{"Documents to get ready"}</T></summary>
      <p className="mb-2 text-sm text-secondary"><T>{"A general guide. Your school's own list comes first."}</T>{due ? ' Suggested start dates are calculated by counting back from your deadline.' : ''}</p>
      <ul className="divide-y divide-line">
        {list.map((d) => {
          const start = due ? startBy(due, d.weeks) : null;
          const late = start != null && start.getTime() < Date.now();
          return (
            <li key={d.id} className="py-2 text-sm">
              <p className="font-bold text-ink">{d.name}</p>
              <p className="text-xs text-secondary"><T>{"About"}</T>{" "}{d.weeks} {d.weeks === 1 ? 'week' : 'weeks'}.{start ? <> <span className={late ? 'font-bold text-danger' : 'font-bold'}>{late ? 'Start now.' : `Start by ${fmtDate(start.toISOString())}.`}</span></> : null} {d.note}</p>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/* ------------------------------------------------------------------ after submit */
function Submitted({ v, reload }: { v: AppView; reload: () => void }) {
  const { busy, run } = useAction();
  const p = v.progress;
  const sb = supabaseBrowser();
  async function undo() {
    const ok = await run(async () => {
      await must(sb.from('applications').update({ stage: 'preparing', submission_confirmed_at: null, submitted_at: null }).eq('id', v.row.id));
      await must(sb.from('application_requirements').update({ status: 'not_started' }).eq('application_id', v.row.id).eq('name', SUBMIT_ITEM));
      await must(sb.from('admissions_decisions').delete().eq('application_id', v.row.id));
    }, 'Moved back to Prepare');
    if (ok) reload();
  }
  const all = [...p.done, ...p.todo];
  return (
    <details className={cn(panel, 'px-5 py-4')}>
      <summary className="cursor-pointer text-base font-extrabold text-ink"><T>{"See what you submitted ("}</T>{p.done.length} of {p.total} items)</summary>
      <ul className="mt-3 divide-y border-t">{all.map((r) => <Row key={r.id} r={r} v={v} busy readOnly onToggle={() => undefined} />)}</ul>
      {v.phase === 'submitted' && (
        <p className="mt-3 border-t pt-3 text-sm text-secondary"><T>{"Marked this as submitted by mistake?"}</T>{' '}
          <ConfirmButton variant="ghost" size="sm" disabled={busy} message="Move this application back to Prepare? Your checklist is kept." onConfirm={() => void undo()}><T>{"Move it back to Prepare"}</T></ConfirmButton>
        </p>
      )}
    </details>
  );
}

function ResultCountdown({ v, reload }: { v: AppView; reload: () => void }) {
  const { busy, run } = useAction();
  const emailOn = useEmailConfigured() === true;
  const r = v.result;
  const rounds = v.dates?.rounds ?? [];
  const [own, setOwn] = useState(v.row.expected_result_on ?? '');
  useEffect(() => { setOwn(v.row.expected_result_on ?? ''); }, [v.row.id, v.row.expected_result_on]);
  const sb = supabaseBrowser();
  const patch = async (values: Record<string, unknown>, msg: string) => { if (await run(async () => { await must(sb.from('applications').update(values).eq('id', v.row.id)); }, msg)) reload(); };
  const submittedOn = fmtDay(v.row.submitted_at);
  const roundPicker = rounds.length > 1 || r.needsRoundChoice ? (
    <label className="flex flex-wrap items-center gap-2 text-sm font-bold text-secondary"><T>{"Which round did you apply in?"}</T>
      <Select className="w-auto min-w-[10rem]" value={r.round?.round ?? ''} disabled={busy} onChange={(e) => void patch({ result_round: e.target.value || null }, 'Round saved')}>
        {!r.round && <option value="">Pick your round</option>}
        {rounds.map((x) => <option key={x.round} value={x.round}>{x.round}</option>)}
      </Select>
    </label>
  ) : null;
  const ownDate = (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void patch({ expected_result_on: own || null }, own ? 'Date saved' : 'Date cleared'); }}>
      <Field label={r.from === 'you' ? 'Change your expected date' : 'When do you expect to hear back?'}><Input type="date" value={own} onChange={(e) => setOwn(e.target.value)} className="w-auto" /></Field>
      <Button type="submit" variant="secondary" disabled={busy || own === (v.row.expected_result_on ?? '')}><T>{"Save date"}</T></Button>
    </form>
  );
  const invited = isInterviewStage(v.row.stage);
  const waitPose: MascotPose = invited ? 'interview' : 'reading';
  const note = resultNote(r);
  const source = r.sourceUrl && <><T>{"You can check the latest dates on"}</T>{" "}<a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline"><T>{"the school's website"}</T></a>.</>;

  if (!r.date) {
    return (
      <section className={cn(panel, 'flex flex-col gap-3 border-fun-green-dark p-6')}>
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-display text-[22px] font-bold leading-tight text-heading">{r.needsRoundChoice ? 'Tell us your round to see the result date' : 'The school has not published result dates yet.'}</h2>
          <Mascot pose={waitPose} size={80} priority />
        </div>
        <p className="text-[15px] text-secondary">{submittedOn ? `You submitted on ${submittedOn}. ` : ''}<T>{"Nothing more to do for now."}</T></p>
        {(note || source) && <p className="text-[15px] text-ink">{note ? `The school says: ${note}. ` : ''}{source}</p>}
        {roundPicker}
        {!r.needsRoundChoice && <><p className="text-sm text-secondary"><T>{"If you have an idea of when you will hear back, add your own date and we will count down to it."}</T></p>{ownDate}</>}
      </section>
    );
  }
  const n = r.daysLeft ?? 0;
  return (
    <section className={cn(panel, 'flex flex-wrap items-center gap-7 border-fun-green-dark p-7')}>
      <div className="flex h-[150px] w-[150px] shrink-0 flex-col items-center justify-center rounded-full border-[10px] border-fun-green-dark" role="img" aria-label={n > 0 ? `${days(n)} to go` : 'The result is due'}>
        <span className="text-[44px] font-black leading-none text-ink">{Math.max(0, n)}</span>
        <span className="text-sm font-extrabold text-secondary">{n === 1 ? 'day to go' : 'days to go'}</span>
      </div>
      <div className="flex min-w-[240px] flex-1 flex-col gap-2">
        <h2 className="font-display text-[22px] font-bold leading-tight text-heading"><T>{"Result expected on"}</T>{" "}{fmtDay(r.date)}</h2>
        <p className="text-[15px] text-secondary">
          {submittedOn ? `You submitted on ${submittedOn}. ` : ''}
          {n > 0 ? (emailOn ? 'Nothing more to do for now. We will email you a reminder the day before results come out.' : 'Nothing more to do for now. We will remind you here the day before results come out.') : n === 0 ? 'Today is the day. Check your email and the school portal.' : 'The date has passed. Check your email and the school portal, then tell us how it went.'}
        </p>
        {r.from === 'school'
          ? <p className="text-sm text-secondary"><T>{"Date taken from the school's published decision calendar"}</T>{r.round ? ` (${r.round.round})` : ''}. {source}</p>
          : <p className="text-sm text-secondary"><T>{"This is your own estimate. The school has not published result dates yet."}</T>{" "}{note ? `The school says: ${note}. ` : ''}{source}</p>}
        {roundPicker}
        {r.from === 'you' && ownDate}
      </div>
      <Mascot pose={waitPose} size={96} priority className="hidden self-end sm:block" />
    </section>
  );
}

const OUTCOMES: { decision: DecisionStatus; label: string }[] = [
  { decision: 'admitted', label: 'Admitted' }, { decision: 'waitlisted', label: 'Waitlisted' }, { decision: 'rejected', label: 'Not admitted' }, { decision: 'interview_invited', label: 'Invited to interview' },
];
function useOutcome(v: AppView, reload: () => void, onAdmitted?: () => void) {
  const { busy, run } = useAction();
  async function record(decision: DecisionStatus, msg: string) {
    const sb = supabaseBrowser();
    const target = stageForDecision(decision, v.row.stage);
    const final = decision === 'admitted' || decision === 'waitlisted' || decision === 'rejected';
    const ok = await run(async () => {
      await must(sb.from('admissions_decisions').upsert({ application_id: v.row.id, decision, decision_date: final ? todayStr() : null }, { onConflict: 'application_id' }));
      if (target && target !== v.row.stage) await must(sb.from('applications').update({ stage: target }).eq('id', v.row.id));
    }, msg);
    if (ok) { if (decision === 'admitted') onAdmitted?.(); reload(); }
  }
  return { busy, record };
}
function OutcomeButtons({ v, reload, onAdmitted }: { v: AppView; reload: () => void; onAdmitted: () => void }) {
  const { busy, record } = useOutcome(v, reload, onAdmitted);
  const invited = isInterviewStage(v.row.stage);
  return (
    <section className={cn(panel, 'flex flex-col gap-3 p-5')}>
      <h2 className="font-display text-xl font-bold text-heading"><T>{"When the result arrives"}</T></h2>
      <p className="text-[15px] text-secondary"><T>{"Tell us how it went so your list stays up to date."}</T></p>
      <div className="flex flex-wrap gap-2.5">
        {OUTCOMES.map((o) => {
          const pressed = o.decision === 'interview_invited' && invited;
          return (
            <button key={o.decision} type="button" disabled={busy || pressed} aria-pressed={o.decision === 'interview_invited' ? pressed : undefined}
              onClick={() => void record(o.decision, o.decision === 'interview_invited' ? 'Interview invite saved. Good luck!' : 'Result saved')}
              className={cn('btn-3d min-h-12 rounded-2xl border-2 border-b-4 px-5 text-[15px] font-extrabold transition active:translate-y-[2px] active:border-b-2 disabled:cursor-not-allowed',
                pressed ? 'border-fun-blue-dark bg-fun-blue/25 text-ink' : 'border-line bg-surface text-ink hover:bg-bg')}>
              {pressed ? 'Invited to interview ✓' : o.label}
            </button>
          );
        })}
      </div>
      {invited && <p className="text-sm font-bold text-accent-ink"><T>{"You are invited to interview. Good luck! The countdown keeps running until the final result."}</T></p>}
    </section>
  );
}

function ResultCard({ v, reload, onAdmitted }: { v: AppView; reload: () => void; onAdmitted: () => void }) {
  const { busy, record } = useOutcome(v, reload, onAdmitted);
  const s = v.row.stage;
  const copy = {
    admitted: { title: 'You got in. Congratulations!', body: 'All that work paid off. Take a moment to enjoy it.', tone: 'border-fun-green-dark bg-fun-green/15',
      next: ['Note the deposit deadline and any scholarship offer in the offers comparison.', 'Read the offer letter for conditions, such as final transcripts or a test score.', 'Start the visa and proof of funds early, since both take weeks.', 'Thank your recommenders and tell them the news.'] },
    waitlisted: { title: 'You are on the waitlist', body: 'This is still open. Update it here when the school gets back to you.', tone: 'border-fun-yellow-dark bg-fun-yellow/20',
      next: ['Confirm you still want a place. Most schools ask for a short reply.', 'Send a brief update if something new has happened, such as a promotion or a better test score.', 'Keep your other applications moving, and do not skip a deposit elsewhere.'] },
    rejected: { title: 'Not admitted this time', body: 'That is tough news, and it says nothing about your worth. Your other applications are still moving.', tone: 'border-line bg-surface',
      next: ['Ask the school whether it gives feedback. Some do, and it is worth one polite email.', 'Check whether a later round or next year makes sense, and what you would change.', 'Put your energy into the applications that are still open.'] },
    withdrawn: { title: 'You withdrew this application', body: 'It stays here for your records.', tone: 'border-line bg-surface', next: [] as string[] },
  }[s as 'admitted' | 'waitlisted' | 'rejected' | 'withdrawn'] ?? { title: 'Result recorded', body: '', tone: 'border-line bg-surface', next: [] as string[] };
  const visa = s === 'admitted' ? visaFor(v.row.school?.country) : null;
  const pose = ({ admitted: 'admitted', waitlisted: 'waitlisted', rejected: 'not-admitted' } as Record<string, MascotPose>)[s];
  return (
    <section className={cn('flex flex-wrap items-center gap-5 rounded-2xl border-2 p-6', copy.tone)}>
      {pose && <Mascot pose={pose} size={120} priority />}
      <div className="flex min-w-[240px] flex-1 flex-col gap-3">
      <h2 className="font-display text-[22px] font-bold leading-tight text-heading"><T>{copy.title}</T></h2>
      {copy.body && <p className="text-[15px] text-secondary"><T>{copy.body}</T></p>}
      {copy.next.length > 0 && (
        <div>
          <p className="text-[13px] font-black uppercase tracking-wider text-secondary"><T>{"What to do next"}</T></p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[15px] text-ink">{copy.next.map((t) => <li key={t}>{t}</li>)}</ul>
          {visa?.link && <p className="mt-2 text-sm text-secondary"><T>{"Visa basics for"}</T>{" "}{visa.country}: <a href={visa.link} target="_blank" rel="noopener noreferrer" className="font-bold text-accent hover:underline">{visa.linkLabel}</a></p>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        {s === 'waitlisted' && <>
          <button type="button" disabled={busy} onClick={() => void record('admitted', 'Result saved')} className={outlineBtn}><T>{"Admitted"}</T></button>
          <button type="button" disabled={busy} onClick={() => void record('rejected', 'Result saved')} className={outlineBtn}><T>{"Not admitted"}</T></button>
        </>}
        {s === 'admitted' && <Link href="/applications?view=decisions" className={outlineBtn}><T>{"Compare your offers"}</T></Link>}
        <ConfirmButton variant="ghost" size="sm" disabled={busy} message="Clear this result and go back to waiting?" onConfirm={() => void record('awaiting', 'Result cleared')}><T>{"Change the result"}</T></ConfirmButton>
      </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ older applications */
/**
 * Applications made before program checklists existed use the general template. When the school has a researched
 * program, offer to switch to its own checklist. Completed and started items are kept.
 */
function UpdateChecklistBanner({ v, reload }: { v: AppView; reload: () => void }) {
  const a = v.row;
  const [programs, setPrograms] = useState<Program[]>([]);
  const [pickId, setPickId] = useState('');
  const [hidden, setHidden] = useState(false);
  const { busy, run } = useAction();
  const toast = useToast();
  const dismissKey = `cq-checklist-update-dismissed:${a.id}`;
  const names = [a.school?.name, a.school?.short_name].filter((n): n is string => !!n);
  const eligible = v.phase === 'prepare' && !a.program_requirement_id && names.length > 0;
  useEffect(() => {
    if (!eligible) return;
    try { if (localStorage.getItem(dismissKey)) { setHidden(true); return; } } catch { /* private mode */ }
    let live = true;
    void supabaseBrowser().from('program_requirements').select(PROGRAM_COLS).in('school_name', names).order('program_name').then(({ data }) => {
      if (!live) return;
      const list = parsePrograms(data);
      setPrograms(list);
      setPickId(bestProgramMatch(a.program, list)?.id ?? list[0]?.id ?? '');
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eligible, a.id, names.join('|')]);
  if (!eligible || hidden || !programs.length) return null;
  const program = programs.find((p) => p.id === pickId) ?? null;
  async function apply() {
    if (!program || !a.school_id) return;
    let added = 0;
    const ok = await run(async () => { added = await updateChecklistFromProgram(supabaseBrowser(), a.id, a.school_id, program); });
    if (ok) {
      reload(); setHidden(true);
      toast(added ? `Checklist updated with ${added} item${added === 1 ? '' : 's'} from ${v.school}. Your finished items are kept.` : 'Checklist updated. Your finished items are kept.');
    }
  }
  return (
    <section className={cn(panel, 'flex flex-col gap-3 border-fun-blue-dark bg-fun-blue/10 p-4')} aria-label="Update this checklist">
      <p className="text-[15px] font-extrabold text-ink"><T>{"Update this checklist from"}</T>{" "}{v.school}<T>{"'s official requirements"}</T></p>
      <p className="text-sm text-secondary"><T>{"This list uses our general template. We can switch it to the school's own items and essay prompts. Anything you have done or started stays."}</T></p>
      <div className="flex flex-wrap items-center gap-2">
        {programs.length > 1 && (
          <label className="flex flex-wrap items-center gap-2 text-sm font-bold text-secondary"><T>{"Program"}</T>
            <Select className="w-auto min-w-[12rem]" value={pickId} onChange={(e) => setPickId(e.target.value)}>
              {programs.map((p) => <option key={p.id} value={p.id}>{p.program_name}</option>)}
            </Select>
          </label>
        )}
        <Button disabled={busy || !program} onClick={() => void apply()} className="min-h-11">{busy ? 'Updating...' : 'Update checklist'}</Button>
        <Button variant="ghost" className="min-h-11" onClick={() => { setHidden(true); try { localStorage.setItem(dismissKey, '1'); } catch { /* ignore */ } }}><T>{"Not now"}</T></Button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ the pane */
export function ApplicationDetail({ v, reload, onEdit, onDelete }: { v: AppView; reload: () => void; onEdit: () => void; onDelete: () => void }) {
  const [deadlineOpen, setDeadlineOpen] = useState(false);
  const [party, setParty] = useState(0);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const a = v.row;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-[18px]">
      <header className={cn(panel, 'flex flex-col gap-4 p-5')}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-bold leading-tight text-heading sm:text-4xl">{v.school}</h1>
            <p className="mt-1 text-base text-secondary">{[a.program, a.intake, a.round].filter(Boolean).join(' · ')}</p>
          </div>
          {v.phase === 'prepare' ? <DeadlineBadge v={v} onEdit={() => setDeadlineOpen(true)} />
            : <span className="rounded-full bg-fun-green/25 px-3.5 py-1.5 text-sm font-extrabold text-primary">{v.phase === 'submitted' ? 'Submitted' : RESULT_LABEL[a.stage] ?? 'Result'}</span>}
        </div>
        {v.phase === 'prepare' && <RoundsLine v={v} />}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Steps phase={v.phase} />
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" className="min-h-11" onClick={onEdit}><Pencil size={13} /> <T>{"Edit"}</T></Button>
            <Button variant="ghost" size="sm" className="min-h-11" onClick={onDelete} aria-label={`Delete ${v.school}, ${a.program}`}><Trash2 size={13} /> <T>{"Delete"}</T></Button>
          </div>
        </div>
      </header>
      <UpdateChecklistBanner v={v} reload={reload} />
      {v.phase === 'prepare' && <PrepareView v={v} reload={reload} onPickRound={() => setDeadlineOpen(true)} onSubmitted={() => { setJustSubmitted(true); setParty((n) => n + 1); }} />}
      {justSubmitted && v.phase !== 'prepare' && (
        <div className={cn(panel, 'pop-in flex flex-wrap items-center gap-4 border-fun-green-dark bg-fun-green/15 p-5')} role="status">
          <Mascot pose="party" size={96} priority />
          <div className="min-w-[200px] flex-1">
            <p className="text-[20px] font-black leading-tight text-ink"><T>{"Submitted. You did it!"}</T></p>
            <p className="mt-1 text-[15px] text-secondary"><T>{"Your application to"}</T>{" "}{v.school} <T>{"is in. Mochi is throwing you a little party."}</T></p>
          </div>
        </div>
      )}
      {v.phase === 'submitted' && <><ResultCountdown v={v} reload={reload} /><OutcomeButtons v={v} reload={reload} onAdmitted={() => setParty((n) => n + 1)} /></>}
      {v.phase === 'result' && <ResultCard v={v} reload={reload} onAdmitted={() => setParty((n) => n + 1)} />}
      {v.phase !== 'prepare' && <Submitted v={v} reload={reload} />}
      <DeadlineDialog v={v} open={deadlineOpen} onClose={() => setDeadlineOpen(false)} onSaved={reload} />
      <Confetti fire={party} intense />
    </div>
  );
}
