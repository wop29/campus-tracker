import { test } from 'node:test';
import assert from 'node:assert/strict';
import { essayStarter, INTENTS, nextMilestone, planFor } from '../lib/companion.ts';

const now = new Date(2026, 11, 9, 17, 0);
const app = (id: string, school_id: string) => ({ id, school_id, program: 'MBA', intake: 'Fall 2027', round: 'Round 2', priority: 1, application_fee: null, fee_currency: 'USD', stage: 'preparing', submission_confirmed_at: null, submitted_at: null, created_at: '2026-11-01' });
const req = (id: string, application_id: string, name: string, category = 'essays', status = 'not_started', sort_order = 0) => ({ id, application_id, name, category, status, mandatory: true, due_date: null, essay_id: null, recommendation_id: null, sort_order });
const data = {
  schools: [{ id: 's1', name: 'Columbia Business School', short_name: 'CBS', country: 'US', location: 'New York', tier: null, in_portfolio: true, priority: 1 },
    { id: 's2', name: 'Harvard Business School', short_name: 'HBS', country: 'US', location: 'Boston', tier: null, in_portfolio: true, priority: 1 },
    { id: 's3', name: 'Yale SOM', short_name: 'SOM', country: 'US', location: 'New Haven', tier: null, in_portfolio: true, priority: 1 }],
  applications: [app('a1', 's1'), app('a2', 's2')],
  deadlines: [{ id: 'd1', application_id: 'a1', name: 'Round 2', due_at: '2027-01-05T17:00:00Z', timezone: 'America/New_York', kind: 'submission', is_primary: true },
    { id: 'd2', application_id: 'a2', name: 'Round 2', due_at: '2027-01-06T17:00:00Z', timezone: 'America/New_York', kind: 'submission', is_primary: true }],
  requirements: [req('r1', 'a1', 'Essay 1: Short answer (50 characters max): immediate post-MBA professional goal.'), req('r2', 'a1', 'Resume', 'resume', 'not_started', 2), req('r3', 'a2', 'Online application form', 'forms')],
  essays: [
    { id: 'e2', application_id: 'a1', school_id: 's1', title: 'Essay 2: career goals over the next three to five years', word_limit: 500, draft: '', status: 'not_started', deadline: null, created_at: '' },
    { id: 'e1', application_id: 'a1', school_id: 's1', title: 'Essay 1: Short answer (50 characters max): immediate post-MBA professional goal.', word_limit: null, draft: '', status: 'not_started', deadline: null, created_at: '' },
    { id: 'e9', application_id: 'a2', school_id: 's2', title: 'Essay 1: Business-minded', word_limit: 300, draft: '', status: 'submitted', deadline: null, created_at: '' },
  ],
  recommendations: [{ id: 'rc1', recommender_id: 'p1', application_id: 'a2', status: 'agreed', deadline: null, submitted_at: null }],
  recommenders: [{ id: 'p1', name: 'Professor Lim' }],
  scholarships: [],
};

test('eight intentions, ending with not sure', () => {
  assert.equal(INTENTS.length, 8);
  assert.equal(INTENTS[7].key, 'unsure');
});
test('essay intention picks the real next essay at the nearest school, with a specific way in', () => {
  const p = planFor('essay', data, now);
  assert.equal(p.headline, "Let's work on your CBS application.");
  assert.equal(p.task?.href, '/essays/e1');
  assert.equal(p.task?.cta, 'Start writing');
  assert.equal(p.task?.status, 'Not started');
  assert.match(p.start, /role you want right after your degree/);
  assert.equal(p.more[0].title.startsWith('Essay 2'), true);
});
test('recommenders, research, form, resume and not sure each lead somewhere real', () => {
  assert.equal(planFor('recommenders', data, now).task?.title, 'Follow up with Professor Lim for HBS');
  assert.match(planFor('research', data, now).headline, /1 saved school without an application/);
  assert.equal(planFor('form', data, now).task?.title, 'Online application form');
  assert.equal(planFor('resume', data, now).task?.href, '/applications?a=a1');
  assert.equal(planFor('unsure', data, now).task?.school, 'CBS');
});
test('next milestone and the one after it', () => {
  const m = nextMilestone(data, now)!;
  assert.equal(m.school.school, 'CBS'); assert.match(m.first, /^Essay 1/); assert.equal(m.then, 'Resume');
});
test('starters differ by kind of prompt and never use em dashes', () => {
  const s = ['career goals', 'why Columbia', 'a time you were challenged', 'optional essay', 'What matters most to you', 'something else'].map((t) => essayStarter(t));
  assert.equal(new Set(s).size, s.length);
  for (const x of s) assert.ok(!x.includes('—'));
  assert.match(essayStarter('x', 'word '.repeat(60)), /You already have 60 words/);
});
