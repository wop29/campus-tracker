import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autosaveLabel, pickStartText } from '../lib/essay-autosave.ts';

test('opens the last version when nothing newer exists', () => {
  assert.deepEqual(pickStartText({ draft: 'v1' }, null), { text: 'v1', from: 'version', at: null });
  assert.equal(pickStartText({ draft: 'v1', autosave_text: 'v1', autosave_at: '2026-12-12T10:00:00Z' }, null).from, 'version');
});

test('opens the server autosave when it differs from the last version', () => {
  const r = pickStartText({ draft: 'v1', autosave_text: 'v1 plus more', autosave_at: '2026-12-12T10:00:00Z' }, null);
  assert.deepEqual([r.text, r.from], ['v1 plus more', 'server']);
});

test('a newer copy on this device wins (closed tab, no internet)', () => {
  const e = { draft: 'v1', autosave_text: 'v1 plus', autosave_at: '2026-12-12T10:00:00Z', updated_at: '2026-12-12T09:00:00Z' };
  assert.equal(pickStartText(e, { text: 'v1 plus even more', at: '2026-12-12T10:05:00Z' }).from, 'device');
  assert.equal(pickStartText(e, { text: 'old', at: '2026-12-12T09:30:00Z' }).from, 'server');
});

test('an old device copy does not beat a version saved later on another device', () => {
  assert.equal(pickStartText({ draft: 'v2', updated_at: '2026-12-12T11:00:00Z' }, { text: 'stale', at: '2026-12-12T10:00:00Z' }).from, 'version');
  assert.equal(pickStartText({ draft: 'v2', updated_at: '2026-12-12T11:00:00Z' }, { text: 'newer', at: '2026-12-12T11:30:00Z' }).from, 'device');
});

test('status line', () => {
  assert.equal(autosaveLabel('saving', null, true), 'Saving...');
  assert.equal(autosaveLabel('saved', new Date(2026, 11, 12, 9, 5), true), 'Autosaved at 09:05');
  assert.equal(autosaveLabel('idle', null, false), 'All changes saved');
});
