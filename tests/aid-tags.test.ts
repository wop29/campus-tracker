import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverageOf, eligibilityOf, kindLabel, providerOf } from '../lib/aid-tags.ts';
import { LPDP_ENTRY, type AidEntry } from '../lib/aid.ts';

const e = (over: Partial<AidEntry>): AidEntry => ({ key: 's:x', kind: 'scholarship', name: 'X', school: 'School', programs: [], country: null, level: 'grad', amount: null, eligibility: null, internationalOk: null, sourceUrl: null, ...over });

test('who gives it', () => {
  assert.equal(providerOf(LPDP_ENTRY), 'id-gov');
  assert.equal(providerOf(e({ name: 'Eiffel Excellence Scholarship' })), 'gov');
  assert.equal(providerOf(e({ name: 'Laidlaw Scholars' })), 'sponsor');
  assert.equal(providerOf(e({ name: 'Johnson merit scholarships' })), 'university');
  assert.equal(providerOf(e({ kind: 'fee_waiver', name: 'HBS application fee waiver' })), 'university');
});

test('what it covers, split into parts', () => {
  assert.deepEqual(coverageOf(LPDP_ENTRY).map((c) => c.tag), ['full-tuition', 'living', 'travel']);
  assert.deepEqual(coverageOf(e({ amount: 'up to 50% of tuition' })), [{ tag: 'part-tuition', text: 'Up to 50% of tuition' }]);
  assert.deepEqual(coverageOf(e({ amount: 'full tuition, monthly stipend, flight and book allowance' })).map((c) => c.tag), ['full-tuition', 'living', 'travel']);
  assert.deepEqual(coverageOf(e({ amount: 'CHF 50,000' })), [{ tag: 'set-amount', text: 'CHF 50,000' }]);
  assert.equal(coverageOf(e({ amount: null }))[0].tag, 'unknown');
  assert.equal(coverageOf(e({ kind: 'fee_waiver', eligibility: 'Early Action applicants receive an application fee rebate upon enrolment' }))[0].text, 'Application fee refunded when you enrol');
});

test('who can get it, as labelled bullets', () => {
  const w = eligibilityOf(e({ name: 'Fundacion Gondra Barandiaran', eligibility: 'Two Spanish nationals with engineering degrees' }));
  assert.deepEqual(w, [{ label: 'Citizenship', text: 'Spanish nationals only' }, { label: 'Field or background', text: 'Engineering degree' }]);
  const m = eligibilityOf(e({ kind: 'fee_waiver', eligibility: 'Waiver for current Peace Corps members and US veterans/active-duty military' }));
  assert.ok(m.some((x) => x.text === 'Military or veterans'));
  assert.ok(m.some((x) => x.text.startsWith('Peace Corps')));
  assert.ok(eligibilityOf(e({ eligibility: 'All applicants automatically considered' })).some((x) => x.label === 'How it is chosen'));
  assert.deepEqual(eligibilityOf(e({ eligibility: null })), [{ label: 'Who', text: 'Not stated on the official page' }]);
  assert.equal(eligibilityOf(LPDP_ENTRY)[0].text, 'Indonesian citizens');
});

test('fee waivers say which fee', () => {
  assert.equal(kindLabel(e({ kind: 'fee_waiver', eligibility: 'Fee $250. Waiver for military' })), 'Application fee waiver');
});
