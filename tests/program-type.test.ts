import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyProgram, hiddenProgram, programKindLabel } from '../lib/program-type.ts';
import { applyMoreFilters, buildCatalogue } from '../lib/catalogue.ts';

const main = (name: string, d: string) => programKindLabel(classifyProgram(name, d)).main;

test('MBA types lead with "MBA"', () => {
  assert.equal(main('Full-Time MBA', 'mba'), 'MBA, full-time');
  assert.equal(main('Evening MBA', 'mba'), 'MBA, part-time');
  assert.equal(main('Chicago Business Fellows (Booth Scholars-style part-time)', 'mba'), 'MBA, part-time');
  assert.equal(main('HBS 2+2 Program', 'mba'), 'MBA, deferred');
  assert.equal(main('Silver Scholars Program', 'mba'), 'MBA, deferred');
  assert.equal(main('Online MBA', 'mba'), 'MBA, online');
  assert.equal(main('MBA in Luxury and Retail', 'mba'), 'MBA, specialised');
});

test('dual MBAs name what they pair with', () => {
  assert.equal(main('JD/MBA', 'mba'), 'MBA, dual degree with Law');
  assert.equal(main('MD/MBA', 'mba'), 'MBA, dual degree with Medicine and health');
  assert.equal(main('MPCS/MBA', 'mba'), 'MBA, dual degree with Engineering, tech and science');
  assert.equal(main('MPP/MBA', 'mba'), 'MBA, dual degree with Public policy and international affairs');
  assert.equal(classifyProgram('MPCS/MBA', 'mba').dualWith, 'tech');
});

test("an MSBA is a master's in business analytics, not an MBA", () => {
  assert.deepEqual(classifyProgram('MS in Business Analytics (MSBA)', 'masters').types, ['ms-analytics']);
});

test("master's can sit in two subjects, with extra tags", () => {
  const k = classifyProgram('MSc in Marketing Analytics and Insights', 'masters');
  assert.ok(k.types.includes('ms-marketing') && k.types.includes('ms-analytics'));
  assert.ok(classifyProgram('MSc in Management + CEMS MIM (double degree)', 'masters').doubleDegree);
  assert.ok(classifyProgram('One-Year MBA', 'mba').oneYear);
  assert.equal(main('Sloan Masters in Leadership and Strategy', 'masters'), "Master's for experienced professionals");
});

test('Yale MAM is left out of the catalogue', () => {
  assert.ok(hiddenProgram('Yale SOM', 'Master of Advanced Management (MAM)'));
  const unis = buildCatalogue([
    { id: 'a', school_name: 'Yale SOM', program_name: 'Master of Advanced Management (MAM)', degree_type: 'masters', format: 'full-time', duration: null, intake: null, program_url: 'https://x.edu', data: {}, collected_on: '2026-11-16' },
    { id: 'b', school_name: 'Yale SOM', program_name: 'Yale MBA', degree_type: 'mba', format: 'full-time', duration: null, intake: null, program_url: 'https://x.edu', data: {}, collected_on: '2026-11-16' },
    { id: 'c', school_name: 'Yale SOM', program_name: 'JD/MBA', degree_type: 'mba', format: 'full-time', duration: null, intake: null, program_url: 'https://x.edu', data: {}, collected_on: '2026-11-16' },
  ]);
  assert.deepEqual(unis[0].programs.map((p) => p.program.program_name).sort(), ['JD/MBA', 'Yale MBA']);
  const today = new Date('2026-12-09');
  assert.deepEqual(applyMoreFilters(unis, { types: ['mba-dual'] }, today)[0].programs.map((p) => p.program.program_name), ['JD/MBA']);
  assert.equal(applyMoreFilters(unis, { types: ['mba-dual'], dualWith: ['health'] }, today).length, 0);
});
