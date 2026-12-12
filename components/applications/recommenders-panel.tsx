'use client';
import { T } from '@/components/t';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Input, Select } from '@/components/ui';
import { useToast } from '@/components/toast';
import { supabaseBrowser } from '@/lib/supabase/client';
import { must, useQuery } from '@/lib/hooks';
import { cn, fmtDate } from '@/lib/utils';
import { daysSince, recRisk, reminderText, type RecStatus } from '@/lib/recommendations';
import type { AppView } from './view-model';

type Row = { id: string; status: RecStatus; deadline: string | null; last_contact_at: string | null; created_at: string; recommender: { id: string; name: string } | { id: string; name: string }[] | null };
const SIMPLE: { value: RecStatus; label: string }[] = [
  { value: 'not_contacted', label: 'Not asked yet' }, { value: 'contacted', label: 'Asked' }, { value: 'agreed', label: 'Agreed' },
  { value: 'briefing_sent', label: 'Info sent to them' }, { value: 'submitted', label: 'Letter submitted' },
];
const ASK_WEEKS = 6;
const today = () => new Date().toISOString().slice(0, 10);

/** A small tracker for this application's recommendation letters: who, how far along, and when to ask by. */
export function RecommendersPanel({ v }: { v: AppView }) {
  const toast = useToast();
  const q = useQuery<Row[]>((sb) => sb.from('recommendations').select('id,status,deadline,last_contact_at,created_at,recommender:recommenders(id,name)').eq('application_id', v.row.id).order('created_at'), [v.row.id]);
  const [name, setName] = useState(''); const [busy, setBusy] = useState(false);
  // Everyone the student has added before, on any application, so a recommender is typed once and reused.
  const people = useQuery<{ id: string; name: string }[]>((sb) => sb.from('recommenders').select('id,name').order('name'), [v.row.id]);
  const due = v.due ? new Date(v.due.due_at) : null;
  const rows = q.data ?? [];
  const nameOf = (r: Row) => (Array.isArray(r.recommender) ? r.recommender[0]?.name : r.recommender?.name) ?? 'Recommender';
  const open = rows.filter((r) => r.status !== 'submitted').length;

  async function add(existingId?: string) {
    const n = name.trim(); if ((!n && !existingId) || busy) return;
    setBusy(true);
    try {
      const sb = supabaseBrowser();
      const known = existingId ?? people.data?.find((p) => p.name.trim().toLowerCase() === n.toLowerCase())?.id;
      const recId = known ?? ((await must(sb.from('recommenders').insert({ name: n }).select('id'))) as { id: string }[])[0].id;
      await must(sb.from('recommendations').insert({ recommender_id: recId, application_id: v.row.id, deadline: due ? due.toISOString() : null }).select('id'));
      setName(''); await Promise.all([q.reload(), people.reload()]);
    } catch (e) { toast((e as Error).message, 'err'); } finally { setBusy(false); }
  }
  async function setStatus(r: Row, status: RecStatus) {
    setBusy(true);
    try {
      const sb = supabaseBrowser();
      await must(sb.from('recommendations').update({ status, last_contact_at: today(), submitted_at: status === 'submitted' ? new Date().toISOString() : null }).eq('id', r.id).select('id'));
      // Keep the "Recommendations" checklist item in step: done when every letter is in, in progress once anyone has been asked.
      const after = rows.map((x) => (x.id === r.id ? status : x.status));
      const target = after.every((x) => x === 'submitted') ? 'complete' : after.some((x) => x !== 'not_contacted') ? 'in_progress' : null;
      if (target) await sb.from('application_requirements').update({ status: target }).eq('application_id', v.row.id).eq('category', 'recommendations').neq('status', 'waived');
      await q.reload();
    } catch (e) { toast((e as Error).message, 'err'); } finally { setBusy(false); }
  }
  async function remove(r: Row) {
    setBusy(true);
    try { await must(supabaseBrowser().from('recommendations').delete().eq('id', r.id).select('id')); await q.reload(); }
    catch (e) { toast((e as Error).message, 'err'); } finally { setBusy(false); }
  }

  const askBy = due ? new Date(due.getTime() - ASK_WEEKS * 7 * 86_400_000) : null;
  return (
    <details open className="rounded-2xl border-2 bg-surface px-5 py-3">
      <summary className="min-h-11 cursor-pointer py-2 text-base font-black text-ink"><T>{"Recommenders"}</T>{rows.length ? ` · ${rows.length - open} of ${rows.length} letters in` : ''}</summary>
      <p className="mb-2 text-sm text-secondary">{askBy && askBy.getTime() < Date.now()
        ? <><T>{"It is less than"}</T>{" "}{ASK_WEEKS} <T>{"weeks to the deadline, so ask anyone you still need"}</T>{" "}<b><T>{"this week"}</T></b><T>{". Give them the deadline and a short brief about you."}</T></>
        : <><T>{"Ask about"}</T>{" "}{ASK_WEEKS} <T>{"weeks before the deadline"}</T>{askBy ? <><T>{", so by"}</T>{" "}<b>{fmtDate(askBy)}</b></> : ''}<T>{". Give them the deadline and a short brief about you."}</T></>}</p>
      {q.error && <p className="text-sm text-danger">{q.error}</p>}
      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const risk = recRisk({ status: r.status, deadline: r.deadline });
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-0 flex-1 text-sm font-bold text-ink">{nameOf(r)}
                {r.status !== 'not_contacted' && r.status !== 'submitted' && (() => { const d = daysSince(r.last_contact_at ?? r.created_at); return d != null ? <span className="ml-2 text-xs font-medium text-secondary">{d === 0 ? 'updated today' : `${d} ${d === 1 ? 'day' : 'days'} since you last checked in`}</span> : null; })()}
                {risk === 'overdue' && <span className="ml-2 text-xs font-bold text-danger"><T>{"Overdue"}</T></span>}{risk === 'at_risk' && <span className="ml-2 text-xs font-bold text-warning-ink"><T>{"Due soon"}</T></span>}</span>
              <Select aria-label={`Status for ${nameOf(r)}`} value={SIMPLE.some((s) => s.value === r.status) ? r.status : 'contacted'} disabled={busy} onChange={(e) => void setStatus(r, e.target.value as RecStatus)} className={cn('w-40')}>
                {SIMPLE.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </Select>
              {r.status !== 'submitted' && (
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => {
                  const text = reminderText({ recommender: nameOf(r), school: v.school, deadline: due, status: r.status });
                  void navigator.clipboard?.writeText(text).then(() => toast(r.status === 'not_contacted' ? 'Request copied. Paste it into an email or chat.' : 'Reminder copied. Paste it into an email or chat.', 'ok'), () => toast('Could not copy. Your browser blocked it.', 'err'));
                }}>{r.status === 'not_contacted' ? 'Copy request' : 'Copy reminder'}</Button>
              )}
              <Button size="sm" variant="ghost" aria-label={`Remove ${nameOf(r)}`} disabled={busy} onClick={() => void remove(r)}><Trash2 size={14} /></Button>
            </li>
          );
        })}
      </ul>
      {(() => {
        const here = new Set(rows.map((r) => (Array.isArray(r.recommender) ? r.recommender[0]?.id : r.recommender?.id)));
        const reuse = (people.data ?? []).filter((p) => !here.has(p.id));
        return reuse.length ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-secondary"><T>{"Already asked for another school:"}</T></span>
            {reuse.map((p) => <button key={p.id} type="button" disabled={busy} onClick={() => void add(p.id)} className="min-h-9 rounded-full border-2 px-3 font-bold text-ink hover:border-accent">+ {p.name}</button>)}
          </div>
        ) : null;
      })()}
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <Input aria-label="Recommender name" placeholder="Add a recommender, for example Pak Budi, my manager" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
        <Button type="submit" disabled={busy || !name.trim()}><Plus size={14} /> <T>{"Add"}</T></Button>
      </form>
    </details>
  );
}
