import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_PEP, POKES, TICK_CHEERS, TIPS, dailyPep, dailyTip, pokeLine, tickCheer, progressLine } from '../lib/pep.ts';

test('every line fits the house style: short, no em dashes, no banned words, no admission promises', () => {
  for (const line of [...DAILY_PEP, ...POKES, ...TICK_CHEERS, ...TIPS]) {
    assert.ok(line.length <= 130, line);
    assert.ok(!/[—–]/.test(line), line);
    assert.ok(!/\bactually\b|guarantee|will get in|you will be admitted/i.test(line), line);
  }
});
test('daily lines are stable within a day and change the next day', () => {
  const a = new Date(2026, 11, 3, 8), b = new Date(2026, 11, 3, 23), c = new Date(2026, 11, 4, 8);
  assert.equal(dailyPep(a), dailyPep(b)); assert.notEqual(dailyPep(a), dailyPep(c));
  assert.ok(TIPS.includes(dailyTip(a) as never));
});
test('pokes escalate then hold on the last line, cheers rotate', () => {
  assert.equal(pokeLine(1), POKES[0]); assert.equal(pokeLine(99), POKES[POKES.length - 1]); assert.equal(pokeLine(0), POKES[0]);
  assert.notEqual(tickCheer(1), tickCheer(2));
});
test('progress line', () => {
  assert.match(progressLine(11, 12), /^One left/); assert.match(progressLine(12, 12), /^Everything is ready/);
  assert.match(progressLine(0, 12), /easiest/); assert.equal(progressLine(7, 12), 'More than halfway. 5 to go.');
  assert.equal(progressLine(1, 12), '1 down, 11 to go. Steady wins this one.');
});
