import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarDaysLeft, daysLeftText, dotPosition, monthTicks, urgency } from '../lib/deadline-chart.ts';

const now = new Date('2026-12-07T15:00:00Z');

test('days left counts calendar days in the deadline time zone', () => {
  assert.equal(calendarDaysLeft('2026-12-11T23:59:00-05:00', now, 'America/New_York'), 4);
  assert.equal(calendarDaysLeft('2026-12-07T23:00:00-05:00', now, 'America/New_York'), 0);
  assert.equal(calendarDaysLeft('2026-12-05T12:00:00Z', now, 'UTC'), -2);
});

test('dots stay inside the window', () => {
  assert.equal(dotPosition(-3), 0); assert.equal(dotPosition(0), 0); assert.equal(dotPosition(31, 62), 50); assert.equal(dotPosition(90), 100);
});

test('urgency and words', () => {
  assert.equal(urgency(-1), 'overdue'); assert.equal(urgency(14), 'soon'); assert.equal(urgency(15), 'later');
  assert.equal(daysLeftText(0), 'Due today'); assert.equal(daysLeftText(1), 'Due tomorrow'); assert.equal(daysLeftText(29), '29 days left'); assert.equal(daysLeftText(-1), '1 day overdue');
});

test('month ticks fall on the first of each month in the window', () => {
  const t = monthTicks(now, 62);
  assert.deepEqual(t.map((x) => x.label), ['1 Jan', '1 Feb']);
  assert.ok(t[0].pct > 30 && t[0].pct < 50);
});
