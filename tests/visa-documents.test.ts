import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visaFor } from '../lib/visa.ts';
import { documentsFor, startBy } from '../lib/doc-readiness.ts';

test('visa notes by country with aliases', () => {
  assert.equal(visaFor('USA')!.country, 'United States'); assert.equal(visaFor('united kingdom')!.country, 'United Kingdom');
  assert.equal(visaFor('Atlantis'), null); assert.equal(visaFor(null), null);
  assert.ok(visaFor('Canada')!.link!.startsWith('https://'));
});
test('document list by level and country, longest lead first', () => {
  const g = documentsFor('grad', 'United States'); const u = documentsFor('undergrad', 'Australia');
  assert.ok(g.some((d) => d.id === 'gmat') && !g.some((d) => d.id === 'sat') && g.some((d) => d.id === 'finance'));
  assert.ok(u.some((d) => d.id === 'sat') && u.some((d) => d.id === 'gte'));
  assert.ok(g[0].weeks >= g[g.length - 1].weeks);
});
test('start-by date leaves a one week buffer', () => {
  assert.equal(startBy(new Date('2027-01-15T00:00:00Z'), 3).toISOString().slice(0, 10), '2026-12-18');
});
