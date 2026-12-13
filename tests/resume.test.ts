import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumeCard, welcomeBack, parseResumeNote } from '../lib/resume.ts';
import type { OverviewData } from '../lib/overview-data.ts';

const now = new Date('2026-12-07T15:00:00Z');
const d = {
  schools: [{ id: 's1', name: 'Harvard Business School', short_name: 'HBS' }, { id: 's2', name: 'Stanford GSB', short_name: 'GSB' }],
  applications: [{ id: 'a1', school_id: 's1', stage: 'preparing', submission_confirmed_at: null }, { id: 'a2', school_id: 's2', stage: 'preparing', submission_confirmed_at: null }],
  deadlines: [{ id: 'd1', application_id: 'a2', due_at: '2027-01-06T17:00:00Z' }, { id: 'd2', application_id: 'a1', due_at: '2027-01-05T17:00:00Z' }],
  requirements: [
    { id: 'r1', application_id: 'a1', name: 'Resume', status: 'complete', mandatory: true, essay_id: null, sort_order: 3, updated_at: '2026-11-20T10:00:00Z' },
    { id: 'r2', application_id: 'a1', name: 'Essay 1: Business-minded', status: 'not_started', mandatory: true, essay_id: 'e1', sort_order: 4, updated_at: '2026-11-01T10:00:00Z' },
    { id: 'r3', application_id: 'a1', name: 'Recommendations', status: 'in_progress', mandatory: true, essay_id: null, sort_order: 6, updated_at: '2026-11-02T10:00:00Z' },
  ],
  essays: [{ id: 'e1', application_id: 'a1', school_id: 's1', title: 'Essay 1: Business-minded', draft: 'Some words', status: 'first_draft', deadline: null, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-29T09:00:00Z' },
    { id: 'e2', application_id: 'a2', school_id: 's2', title: 'Essay 1: What matters', draft: '', status: 'not_started', deadline: null, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }],
  tasks: [], interviews: [], decisions: [],
} as unknown as OverviewData;

test('resume card finds the last real edit and an in-progress next step on the same application', () => {
  const c = resumeCard(d, now);
  assert.equal(c.last?.title, 'Essay 1: Business-minded'); assert.equal(c.last?.school, 'HBS'); assert.equal(c.awayDays, 8);
  assert.equal(c.next?.title, 'Recommendations'); assert.equal(c.next?.school, 'HBS');
  // r1's updated_at is newer than nothing here, but without an action event it is not "something you did"
  const withAction = resumeCard(d, now, [{ kind: 'requirement_complete', occurred_at: '2026-12-05T10:00:00Z', source_table: 'application_requirements', source_id: 'r1' }]);
  assert.equal(withAction.last?.title, 'Resume'); assert.equal(withAction.awayDays, 2);
});
test('welcome back is gentle, and notes are validated', () => {
  assert.match(welcomeBack(8), /during application season is normal/); assert.match(welcomeBack(0), /recently/);
  assert.equal(parseResumeNote({ text: '  ', at: 'x' }), null); assert.deepEqual(parseResumeNote({ text: 'Fix intro', at: '2026-12-01' }), { text: 'Fix intro', at: '2026-12-01' });
});
