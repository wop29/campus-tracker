import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adviceForNow, daysLeft, nextDeadlineLine, schoolNextSteps, whenLabel } from '../lib/school-next.ts';

const now = new Date(2026, 11, 8, 21, 0);
const app = (id: string, school_id: string, extra: Record<string, unknown> = {}) => ({ id, school_id, program: 'MBA', intake: 'Fall 2027', round: 'Round 2', priority: 1, application_fee: null, fee_currency: 'USD', stage: 'preparing', submission_confirmed_at: null, submitted_at: null, created_at: '2026-11-01', ...extra });
const req = (id: string, application_id: string, name: string, status = 'not_started', mandatory = true, sort_order = 0) => ({ id, application_id, name, category: 'x', status, mandatory, due_date: null, essay_id: null, recommendation_id: null, sort_order });
const data = {
  schools: [{ id: 's1', name: 'Harvard Business School', short_name: 'HBS', country: 'US', location: 'Boston', tier: null, in_portfolio: true, priority: 1 },
    { id: 's2', name: 'Columbia Business School', short_name: 'CBS', country: 'US', location: 'New York', tier: null, in_portfolio: true, priority: 1 },
    { id: 's3', name: 'Yale SOM', short_name: null, country: 'US', location: 'New Haven', tier: null, in_portfolio: true, priority: 1 }],
  applications: [app('a1', 's1'), app('a2', 's2'), app('a3', 's3', { submission_confirmed_at: '2026-12-01' })],
  deadlines: [
    { id: 'd1', application_id: 'a1', name: 'Round 2', due_at: '2027-01-05T17:00:00Z', timezone: 'America/New_York', kind: 'submission', is_primary: true },
    { id: 'd2', application_id: 'a2', name: 'Round 2', due_at: '2026-12-20T17:00:00Z', timezone: 'America/New_York', kind: 'submission', is_primary: true },
  ],
  requirements: [
    req('r1', 'a1', 'Essay 1', 'complete'), req('r2', 'a1', 'Resume', 'not_started', true, 2), req('r3', 'a1', 'Interview', 'not_started', false, 1), req('r4', 'a1', 'Fee', 'not_started', true, 1),
    req('r5', 'a2', 'Essay', 'complete'),
  ],
};

test('next steps: nearest deadline first, submitted apps left out, required items first in order', () => {
  const rows = schoolNextSteps(data, now);
  assert.deepEqual(rows.map((r) => r.school), ['CBS', 'HBS']);
  const hbs = rows[1];
  assert.deepEqual(hbs.next.map((n) => n.name), ['Fee', 'Resume', 'Interview']);
  assert.equal(hbs.next[2].optional, true);
  assert.equal(hbs.done, 1); assert.equal(hbs.total, 3); assert.equal(hbs.left, 2);
  assert.equal(rows[0].daysLeft, 12);
});
test('headline names the school, round and days', () => {
  const rows = schoolNextSteps(data, now);
  assert.equal(nextDeadlineLine(rows), 'Your next deadline is CBS (Round 2) in 12 days. Everything required is ready, so you can submit.');
  assert.match(nextDeadlineLine([]), /Add a school/);
});
test('day counting and labels', () => {
  assert.equal(daysLeft('2026-12-09T10:00:00', now), 1);
  assert.equal(whenLabel(0), 'today'); assert.equal(whenLabel(1), 'tomorrow'); assert.equal(whenLabel(5), 'in 5 days'); assert.equal(whenLabel(-1), '1 day ago');
});
test('advice changes with time left and has no em dashes', () => {
  const titles = [null, 90, 45, 20, 10, 3, -2].map((d) => adviceForNow(d).title);
  assert.equal(new Set(titles).size, titles.length);
  for (const d of [null, 90, 45, 20, 10, 3, -2]) for (const p of adviceForNow(d).points) assert.ok(!p.includes('—'));
});
test('schools due the same day are named together', () => {
  const r = (school: string, left: number) => ({ appId: school, school, round: 'Round 2', dueAt: '2027-01-05', daysLeft: 28, deadlineName: null, done: 0, total: 1, left, next: [] });
  assert.equal(nextDeadlineLine([r('CBS', 7), r('HBS', 9)]), 'Your next deadlines are CBS and HBS, both in 28 days. 16 required items are still open across them.');
});
test('banner counts and Mochi tip come from the real list', async () => {
  const { overallCounts, mochiTip } = await import('../lib/school-next.ts');
  const rows = schoolNextSteps(data, now);
  assert.deepEqual(overallCounts(rows), { schools: 2, done: 2, total: 4, nextDays: 12 });
  assert.match(mochiTip(rows), /HBS/);
  assert.match(mochiTip([]), /Save a few schools/);
  assert.equal(rows[1].next[0].dueAt, '2027-01-05T17:00:00Z');
});

test('To-do lines in Bahasa', async () => {
  const { mochiTip } = await import('../lib/school-next.ts');
  assert.equal(whenLabel(0, 'id'), 'hari ini'); assert.equal(whenLabel(1, 'id'), 'besok'); assert.equal(whenLabel(23, 'id'), '23 hari lagi'); assert.equal(whenLabel(-2, 'id'), '2 hari yang lalu');
  assert.match(nextDeadlineLine([], 'id'), /Tambahkan kampus/);
  assert.match(mochiTip([], 'id'), /Cari kampus/);
});
