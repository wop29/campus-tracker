import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPassport, tiltFor } from '../lib/passport.ts';

const school = (id: string, name: string, location: string, country = 'United States') => ({ id, name, short_name: null, country, location, tier: null, in_portfolio: true, priority: 3 });
const app = (id: string, school_id: string, extra: Record<string, unknown> = {}) => ({ id, school_id, program: 'MBA', intake: 'Fall 2027', round: null, priority: 3, application_fee: null, fee_currency: 'USD', stage: 'preparing', submission_confirmed_at: null, submitted_at: null, created_at: '2026-11-01', ...extra });
const req = (application_id: string, status: string, mandatory = true, name = 'Essay') => ({ id: Math.random().toString(), application_id, name, category: null, status, mandatory, due_date: null, essay_id: null, recommendation_id: null, sort_order: 0, updated_at: '' });

test('stamps follow real records: submitted, admitted, close, preparing', () => {
  const d = {
    schools: [school('s1', 'Harvard Business School', 'Boston, MA'), school('s2', 'Kellogg', 'Evanston, IL'), school('s3', 'Wharton', 'Philadelphia, PA'), school('s4', 'INSEAD', 'Fontainebleau', 'France')],
    applications: [app('a1', 's1', { submission_confirmed_at: '2026-12-01' }), app('a2', 's2', { stage: 'admitted' }), app('a3', 's3'), app('a4', 's4'), app('a5', 's1', { stage: 'withdrawn' })],
    requirements: [req('a3', 'complete'), req('a3', 'complete'), req('a3', 'complete'), req('a3', 'not_started'), req('a3', 'not_started', false), req('a4', 'not_started'), req('a4', 'complete', true, 'Submission confirmation')],
  } as never;
  const p = buildPassport(d);
  assert.deepEqual(p.map((x) => [x.school, x.state, x.stamp]), [
    ['Kellogg', 'admitted', 'evanston'], ['Harvard Business School', 'submitted', 'boston'], ['Wharton', 'close', 'philadelphia'], ['INSEAD', 'preparing', 'fontainebleau'],
  ]);
  const w = p.find((x) => x.school === 'Wharton')!;
  assert.equal(w.total, 4); assert.equal(w.done, 3); assert.equal(w.pct, 75);
  assert.equal(p.find((x) => x.school === 'INSEAD')!.total, 1);
});

test('tilt is steady and gentle', () => {
  assert.equal(tiltFor('abc'), tiltFor('abc'));
  for (const id of ['a', 'b', 'xyz', '123']) assert.ok(Math.abs(tiltFor(id)) <= 10);
});
