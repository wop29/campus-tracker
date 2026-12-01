import { test } from 'node:test';
import assert from 'node:assert/strict';
import { thisWeek, dayLabel } from '../lib/this-week.ts';
import type { OverviewData } from '../lib/overview-data.ts';

const now = new Date(2026, 10, 30, 12, 0); // 30 Nov 2026, local noon
const base = {
  schools: [{ id: 's1', name: 'Duke Fuqua', short_name: 'Fuqua' }, { id: 's2', name: 'Stanford GSB', short_name: null }],
  applications: [{ id: 'a1', school_id: 's1', stage: 'preparing', submission_confirmed_at: null }, { id: 'a2', school_id: 's2', stage: 'submitted', submission_confirmed_at: '2026-11-01' }],
  deadlines: [{ id: 'd1', application_id: 'a1', name: 'Round 2', due_at: new Date(2026, 11, 3, 23, 59).toISOString() }, { id: 'd2', application_id: 'a2', name: 'Round 1', due_at: new Date(2026, 11, 2).toISOString() }],
  requirements: [{ id: 'r1', application_id: 'a1', name: 'Resume', status: 'in_progress', due_date: '2026-11-28', mandatory: true }, { id: 'r2', application_id: 'a1', name: 'Transcript', status: 'complete', due_date: '2026-12-01', mandatory: true }],
  tasks: [{ id: 't1', application_id: null, title: 'Book GMAT', status: 'todo', due_date: '2026-11-30' }, { id: 't2', application_id: null, title: 'Far away', status: 'todo', due_date: '2027-03-01' }],
  essays: [{ id: 'e1', application_id: 'a1', school_id: 's1', title: 'Essay 1', status: 'draft', deadline: '2026-12-02' }],
  interviews: [], decisions: [],
} as unknown as OverviewData;

test('this week groups by day, puts overdue first, skips done and submitted and far-off items', () => {
  const w = thisWeek(base, now);
  assert.equal(w.overdue, 1);
  assert.deepEqual(w.groups.map((g) => g.label), ['Overdue', 'Today', 'Wednesday, Dec 2', 'Thursday, Dec 3']);
  assert.equal(w.groups[0].items[0].title, 'Resume');
  assert.ok(!w.groups.some((g) => g.items.some((i) => i.title === 'Transcript' || i.title === 'Far away' || i.id === 'dl-d2')));
  assert.equal(w.total, 4);
});
test('day labels', () => {
  assert.equal(dayLabel('2026-12-01', '2026-11-30'), 'Tomorrow');
  assert.equal(dayLabel('2026-11-29', '2026-11-30'), 'Overdue');
});
