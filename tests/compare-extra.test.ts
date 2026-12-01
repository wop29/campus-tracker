import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extraRows, pickProgram } from '../lib/compare-extra.ts';

const row = (id: string, school: string, name: string, extra: Record<string, unknown> = {}) => ({ id, school_name: school, program_name: name, degree_type: 'mba', format: 'full-time', duration: '2 years', intake: 'Fall 2027', program_url: null, data: { country: 'United States', cost: { tuition: { amount: 90000, currency: 'USD', basis: 'per year' }, living: { amount: 40000, currency: 'USD', basis: 'per year' } }, tests: { value: 'GMAT or GRE required' }, ...extra }, collected_on: '2026-11-16', class_profile: null, employment: null });
const rows = [row('1', 'Duke Fuqua', 'Daytime MBA'), row('2', 'Duke Fuqua', 'Weekend Executive MBA', { cost: null }), row('3', 'Stanford GSB', 'MBA')];
const schools = [{ id: 'a', name: 'Duke Fuqua', short_name: null, country: 'United States' }, { id: 'b', name: 'Stanford GSB', short_name: 'GSB', country: null }, { id: 'c', name: 'Unknown U', short_name: null, country: 'Canada' }];

test('picks the regular full-time program and tolerates unknown schools', async () => {
  const { buildCatalogue } = await import('../lib/catalogue.ts');
  const progs = buildCatalogue(rows).flatMap((u) => u.programs);
  assert.equal(pickProgram(schools[0], progs)!.program.program_name, 'Daytime MBA');
  assert.equal(pickProgram(schools[2], progs), null);
});
test('extra rows have one cell per school and mark missing data', () => {
  const r = extraRows(schools, rows, { overall: 700, version: 'classic' }, 'IDR', new Date('2026-11-30'));
  assert.ok(r.length >= 6 && r.every((x) => x.cells.length === 3 && x.best.length === 3));
  const cost = r.find((x) => x.key === 'x_cost')!;
  assert.match(cost.cells[0].text, /^About USD 130,000 a year/); assert.equal(cost.cells[2].missing, true);
  assert.equal(r.find((x) => x.key === 'x_visa')!.cells[0].missing, false);
  assert.deepEqual(extraRows([schools[2]], rows, null, 'IDR', new Date()), []);
});
