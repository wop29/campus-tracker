// "Pick up where you left off": the last thing the student touched, their own note, and one small next step.
// Pure logic. Tested in tests/resume.test.ts.
import { isActiveApp, reqDone } from './overview-logic.ts';
import type { OverviewData } from './overview-data.ts';

export type ResumeNote = { text: string; at: string };
export type ResumeCard = {
  last: { kind: 'essay' | 'item'; title: string; school: string; at: string; href: string } | null;
  next: { title: string; school: string; href: string } | null;
  awayDays: number | null;
};

const DAY = 86_400_000;

export function parseResumeNote(v: unknown): ResumeNote | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  return typeof o.text === 'string' && o.text.trim() && typeof o.at === 'string' ? { text: o.text.slice(0, 500), at: o.at } : null;
}

/** The newest edit across essays and checklist items of live applications, and the next undone required step for that application. */
/** Real actions from the XP log (completing an item, saving an essay draft). Database repairs never create these. */
export type ActionEvent = { kind: string; occurred_at: string; source_table: string | null; source_id: string | null };

export function resumeCard(d: OverviewData, now: Date, actions: ActionEvent[] = []): ResumeCard {
  const live = new Set(d.applications.filter(isActiveApp).map((a) => a.id));
  const schoolOf = (appId: string | null, schoolId?: string | null) => {
    const app = appId ? d.applications.find((a) => a.id === appId) : undefined;
    const s = d.schools.find((x) => x.id === (schoolId ?? app?.school_id));
    return s?.short_name || s?.name || 'General';
  };
  type Cand = { kind: 'essay' | 'item'; title: string; appId: string | null; schoolId: string | null; at: string; href: string };
  const cands: Cand[] = [];
  for (const e of d.essays) {
    const at = e.updated_at ?? e.created_at;
    // A fresh essay that was only created by the checklist is not "something you did".
    if (at && (e.draft.trim() || e.status !== 'not_started') && (!e.application_id || live.has(e.application_id))) cands.push({ kind: 'essay', title: e.title, appId: e.application_id, schoolId: e.school_id, at, href: `/essays/${e.id}` });
  }
  // Checklist items count only when the student completed them (an XP event), so a data repair never shows up as "you did this".
  for (const a of actions) {
    if (a.source_table !== 'application_requirements' || !a.source_id) continue;
    const r = d.requirements.find((x) => x.id === a.source_id);
    if (r && live.has(r.application_id)) cands.push({ kind: 'item', title: r.name, appId: r.application_id, schoolId: null, at: a.occurred_at, href: '/applications' });
  }
  const last = cands.sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;

  // The next step: on the same application as the last thing touched, else the application with the nearest deadline.
  const nearest = [...d.deadlines].filter((x) => live.has(x.application_id) && new Date(x.due_at).getTime() >= now.getTime()).sort((a, b) => a.due_at.localeCompare(b.due_at))[0];
  const appId = (last?.appId && live.has(last.appId) ? last.appId : null) ?? nearest?.application_id ?? null;
  let next: ResumeCard['next'] = null;
  if (appId) {
    const todo = d.requirements.filter((r) => r.application_id === appId && r.mandatory && !reqDone(r) && r.name !== 'Submission confirmation')
      .sort((a, b) => (a.status === 'in_progress' ? 0 : 1) - (b.status === 'in_progress' ? 0 : 1) || (a.sort_order ?? 999) - (b.sort_order ?? 999));
    const r = todo[0];
    if (r) next = { title: r.essay_id ? `Keep going on ${r.name}` : r.name, school: schoolOf(appId), href: r.essay_id ? `/essays/${r.essay_id}` : '/applications' };
  }
  return {
    last: last ? { kind: last.kind, title: last.title, school: schoolOf(last.appId, last.schoolId), at: last.at, href: last.href } : null,
    next,
    awayDays: last ? Math.floor((now.getTime() - new Date(last.at).getTime()) / DAY) : null,
  };
}

/** A kind line for coming back, with no guilt: the longer the gap, the gentler it gets. */
export function welcomeBack(awayDays: number | null): string {
  if (awayDays == null) return 'Start anywhere. One small step is enough today.';
  if (awayDays <= 1) return 'You were here recently. Pick up where you left off.';
  if (awayDays <= 6) return `Welcome back. It's been ${awayDays} days, and your progress is still here.`;
  return `Welcome back. Taking ${awayDays} days off during application season is normal. Here's where you left off.`;
}
