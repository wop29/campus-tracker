import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yearsFrom, costOf, convert, formatMoney, costLine } from '../lib/cost.ts';

test('years from duration text', () => {
  assert.equal(yearsFrom('2 years'), 2); assert.equal(yearsFrom('21 months'), 1.75); assert.equal(yearsFrom('12 months'), 1);
  assert.equal(yearsFrom('3-4 years'), 3); assert.equal(yearsFrom(null), null); assert.equal(yearsFrom('part-time'), null);
});
test('cost per year and in total', () => {
  const c = costOf({ amount: 89033, currency: 'USD', basis: 'per year' }, { amount: 44622, currency: 'USD', basis: 'per year' }, '2 years')!;
  assert.equal(c.yearly, 133655); assert.equal(c.total, 267310); assert.equal(c.partial, false);
  const t = costOf({ amount: 100000, currency: 'GBP', basis: 'total program' }, null, '1 year')!;
  assert.equal(t.total, 100000); assert.equal(t.yearly, 100000); assert.equal(t.partial, true);
  assert.equal(costOf({ amount: 1, currency: 'USD' }, { amount: 1, currency: 'EUR' }, '2 years'), null);
  assert.equal(costOf(null, null, '2 years'), null);
});
test('money formatting and conversion', () => {
  assert.equal(formatMoney(2_100_000_000, 'IDR'), 'Rp 2.1 billion'); assert.equal(formatMoney(850_000_000, 'IDR'), 'Rp 850 million');
  assert.equal(formatMoney(1234.5, 'usd'), 'USD 1,235');
  assert.equal(Math.round(convert(1, 'USD', 'IDR')!), 16393); assert.equal(convert(1, 'XXX', 'USD'), null);
  const line = costLine(costOf({ amount: 89033, currency: 'USD', basis: 'per year' }, { amount: 44622, currency: 'USD', basis: 'per year' }, '2 years'), 'IDR')!;
  assert.match(line, /^About USD 133,655 a year, USD 267,310 over 2 years \(about Rp [\d.]+ billion in total\)$/);
});
