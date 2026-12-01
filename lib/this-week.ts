// "What's due this week": one list across every school, built from data the dashboard already loads.
// Pure logic. Tested in tests/this-week.test.ts.
import { isActiveApp, reqDone } from './overview-logic.ts';
import type { OverviewData } from './overview-data.ts';

export type WeekKind = 'deadline' | 'requirement' | 'task' | 'essay' | 'interview' | 'decision';
export type WeekItem = { id: string; kind: WeekKind; title: string; school: string; day: string; overdue: boolean; href: string };
export type WeekGroup = { day: string; label: string; items: WeekItem[] };

const pad = (n: number) => String(n).padStart(2, '0');
const localDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** "2027-01-05" stays as is; a timestamp becomes its day in the viewer's time zone. */
const dayOf = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : localDay(new Date(v)));
const addDays = (day: string, n: number) => { const [y, m, d] = day.split('-').map(Number); return localDay(new Date(y, m - 1, d + n)); };
const dayDiff = (a: string, b: string) => { const [y1, m1, d1] = a.split('-').map(Number); const [y2, m2, d2] = b.split('-').map(Number); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000); };

export function dayLabel(day: string, today: string): string {
  const n = dayDiff(today, day);
  if (n < 0) return 'Overdue';
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}

/** Everything due from now through `days` days ahead (default 7), plus anything overdue, grouped by day, overdue first. */
export function thisWeek(d: OverviewData, now: Date, days = 7): { groups: WeekGroup[]; total: number; overdue: number } {
  const today = localDay(now), last = addDays(today, days);
  const school = (appId: string | null, schoolId?: string | null) => {
    const app = appId ? d.applications.find((a) => a.id === appId) : undefined;
    const s = d.schools.find((x) => x.id === (schoolId ?? app?.school_id));
    return s?.short_name || s?.name || 'General';
  };
  const activeApps = new Set(d.applications.filter(isActiveApp).map((a) => a.id));
  const items: WeekItem[] = [];
  const add = (it: Omit<WeekItem, 'overdue'>) => { if (it.day <= last) items.push({ ...it, overdue: it.day < today }); };

  for (const dl of d.deadlines) if (activeApps.has(dl.application_id)) add({ id: `dl-${dl.id}`, kind: 'deadline', title: dl.name || 'Deadline', school: school(dl.application_id), day: dayOf(dl.due_at), href: '/applications' });
  for (const r of d.requirements) if (r.due_date && !reqDone(r) && activeApps.has(r.application_id) && r.name !== 'Submission confirmation') add({ id: `rq-${r.id}`, kind: 'requirement', title: r.name, school: school(r.application_id), day: dayOf(r.due_date), href: '/applications' });
  for (const t of d.tasks) if (t.due_date && t.status !== 'done' && (!t.application_id || activeApps.has(t.application_id))) add({ id: `tk-${t.id}`, kind: 'task', title: t.title, school: school(t.application_id), day: dayOf(t.due_date), href: '/applications' });
  for (const e of d.essays) if (e.deadline && !['approved', 'submitted'].includes(e.status) && (!e.application_id || activeApps.has(e.application_id))) add({ id: `es-${e.id}`, kind: 'essay', title: e.title, school: school(e.application_id, e.school_id), day: dayOf(e.deadline), href: `/essays/${e.id}` });
  for (const i of d.interviews) if (i.scheduled_at && i.status === 'scheduled') { const day = dayOf(i.scheduled_at); if (day >= today) add({ id: `iv-${i.id}`, kind: 'interview', title: 'Interview', school: school(i.application_id, i.school_id), day, href: '/interview' }); }
  for (const x of d.decisions) if (x.deposit_deadline && ['admitted', 'accepted'].includes(x.decision)) add({ id: `dc-${x.id}`, kind: 'decision', title: 'Deposit deadline', school: school(x.application_id), day: dayOf(x.deposit_deadline), href: '/applications' });

  // Essay deadlines mirror the application deadline: drop an essay line that falls on the same day as its school's own deadline, unless it is the only one.
  items.sort((a, b) => a.day.localeCompare(b.day) || a.school.localeCompare(b.school) || a.title.localeCompare(b.title));
  const byDay = new Map<string, WeekItem[]>();
  for (const it of items) { const key = it.overdue ? 'overdue' : it.day; byDay.set(key, [...(byDay.get(key) ?? []), it]); }
  const groups: WeekGroup[] = [...byDay.entries()].map(([day, list]) => ({ day, label: day === 'overdue' ? 'Overdue' : dayLabel(day, today), items: list }))
    .sort((a, b) => (a.day === 'overdue' ? -1 : b.day === 'overdue' ? 1 : a.day.localeCompare(b.day)));
  return { groups, total: items.length, overdue: items.filter((i) => i.overdue).length };
}
