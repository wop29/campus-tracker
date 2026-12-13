'use client';
import { T } from '@/components/t';
import { useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, ChevronRight, Clock } from 'lucide-react';
import { Badge, Button, Card, EmptyState } from '@/components/ui';
import { useToast } from '@/components/toast';
import { supabaseBrowser } from '@/lib/supabase/client';
import { fmtDate } from '@/lib/utils';
import { SNOOZE_OPTIONS, isVisibleRec } from '@/lib/nba';
import { setRecStatus, snoozeRec } from '@/lib/nba-store';
import { notifyXpChanged } from '@/lib/gamification-data';
import type { SchoolRow, StoredRecommendation } from '@/lib/overview-data';

const BREAKDOWN_LABEL: Record<string, string> = { deadline: 'Deadline is close', mandatory: 'Required item', readiness: 'Application not ready yet', weakness: 'Fills a gap', impact: 'How much it helps', effort: 'Quick win', stage: 'You are already applying' };

/** Renders the given suggestions (already chosen by the caller, see secondarySuggestions in lib/nba.ts). */
export function NbaPanel({ recs, schools, now, onChanged, error, note = true, emptyHint }: { recs: StoredRecommendation[]; schools: SchoolRow[]; now: Date; onChanged: () => void; error?: string | null; note?: boolean; emptyHint?: string }) {
  const toast = useToast();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [snoozeFor, setSnoozeFor] = useState<string | null>(null);
  const visible = recs.filter((r) => isVisibleRec(r, now)).sort((a, b) => Number(b.score) - Number(a.score));
  const snoozed = recs.filter((r) => r.status === 'snoozed' && !visible.includes(r)).length;
  const schoolName = (id: string | null) => { const s = schools.find((x) => x.id === id); return s ? s.short_name || s.name : null; };

  const run = async (id: string, label: string, fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(id);
    try { await fn(); toast(label); notifyXpChanged(); onChanged(); } catch (e) { toast((e as Error).message, 'err'); }
    setBusy(null); setSnoozeFor(null);
  };
  const sb = supabaseBrowser();

  return (
    <div>
      {note && <p className="mb-2 text-xs text-secondary"><T>{"Picked from your own lists using simple rules. Time estimates are approximate."}</T></p>}
      {error && <p className="mb-2 text-xs text-danger" role="alert"><T>{"Could not refresh recommendations:"}</T>{" "}{error}</p>}
      {visible.length === 0 ? (emptyHint ? <p className="text-sm text-secondary">{emptyHint}</p> : <EmptyState title="Nothing else right now. Go stretch." hint="This list refreshes each time you open this page." />) : (
        <ul className="space-y-2">
          {visible.map((r) => {
            const expanded = open === r.id, disabled = busy === r.id;
            const school = schoolName(r.school_id);
            return (
              <li key={r.id}><Card className="p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {r.status === 'accepted' && <Badge tone="accent"><T>{"Accepted"}</T></Badge>}
                      {school && <span className="text-xs text-secondary">{school}</span>}
                    </div>
                    <p className="mt-1 text-sm font-medium"><T>{r.title}</T></p>
                    {r.description && <p className="text-sm text-secondary">{r.description}</p>}
                    <p className="mt-1 text-xs text-secondary">
                      {r.due_date && <><T>{"Due"}</T>{" "}{fmtDate(r.due_date)} · </>}{r.effort_minutes ? <><T>{"About"}</T>{" "}{r.effort_minutes} <T>{"min (estimate)"}</T></> : null}
                    </p>
                    {r.expected_benefit && <p className="text-xs text-secondary"><T>{"Why it helps:"}</T>{" "}{r.expected_benefit}</p>}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Button size="sm" disabled={disabled} onClick={() => run(r.id, 'Done. Nice.', () => setRecStatus(sb, r.id, 'completed'))}><Check size={12} /> <T>{"Done"}</T></Button>
                  <span className="relative">
                    <Button size="sm" variant="secondary" disabled={disabled} aria-expanded={snoozeFor === r.id} onClick={() => setSnoozeFor(snoozeFor === r.id ? null : r.id)}><Clock size={12} /> <T>{"Later"}</T></Button>
                    {snoozeFor === r.id && (
                      <span role="menu" className="absolute left-0 top-full z-10 mt-1 w-28 rounded-md border bg-white p-1 shadow-lg">
                        {SNOOZE_OPTIONS.map((o) => <button key={o.days} role="menuitem" className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-bg" onClick={() => run(r.id, `Snoozed for ${o.label}`, () => snoozeRec(sb, r.id, o.days, new Date()))}><T>{o.label}</T></button>)}
                      </span>
                    )}
                  </span>
                  <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : r.id)}>{expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />} <T>{"Why this?"}</T></Button>
                </div>
                {expanded && (
                  <div className="mt-2 rounded-md bg-bg p-3 text-xs">
                    <p><span className="font-medium">Reason:</span> {r.reason ?? 'Not recorded'}</p>
                    <p className="mt-1 text-secondary"><T>{"Picked by simple rules from your own data, not AI."}</T></p>
                    <button type="button" className="mt-2 min-h-9 text-xs font-bold text-secondary underline" disabled={disabled} onClick={() => run(r.id, 'Hidden. It will not come back.', () => setRecStatus(sb, r.id, 'dismissed'))}><T>{"Not for me, hide it"}</T></button>
                    <p className="mt-1 font-medium"><T>{"Score"}</T>{" "}{Number(r.score)} <T>{"out of 100"}</T></p>
                    {r.score_breakdown && Object.keys(r.score_breakdown).length > 0 ? (
                      <ul className="mt-0.5 grid grid-cols-1 gap-x-4 sm:grid-cols-2">{Object.entries(r.score_breakdown).map(([k, v]) => <li key={k} className="flex justify-between"><span>{BREAKDOWN_LABEL[k] ?? k}</span><span>+{v}</span></li>)}</ul>
                    ) : <p className="text-secondary"><T>{"No breakdown stored for this item."}</T></p>}
                    <p className="mt-1 text-secondary"><T>{"High priority is 55 or more, medium 30 or more."}</T></p>
                    {r.application_id && <p className="mt-1"><Link className="text-accent underline" href={`/applications?a=${r.application_id}`}><T>{"Open this application"}</T></Link></p>}
                  </div>
                )}
              </Card></li>
            );
          })}
        </ul>
      )}
      {snoozed > 0 && <p className="mt-2 text-xs text-secondary">{snoozed} <T>{"snoozed item"}</T>{snoozed === 1 ? '' : 's'} <T>{"hidden until the snooze ends."}</T></p>}
    </div>
  );
}
