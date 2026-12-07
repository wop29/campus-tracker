import { test } from 'node:test';
import assert from 'node:assert/strict';

test('days since and polite reminder text', async () => {
  const { daysSince, reminderText } = await import('../lib/recommendations.ts');
  assert.equal(daysSince('2026-11-27', new Date('2026-12-07T15:00:00')), 10);
  assert.equal(daysSince(null), null);
  const t = reminderText({ recommender: 'Pak Budi Santoso', school: 'HBS', deadline: new Date(2027, 0, 5), status: 'contacted' });
  assert.match(t, /^Hi Pak,/); assert.match(t, /recommendation for HBS\. The deadline is January 5\./);
  assert.ok(!/[—–]/.test(t));
  assert.match(reminderText({ recommender: 'Dr. Lee', school: 'CBS', deadline: null, status: 'not_contacted' }), /Would you be willing/);
});
