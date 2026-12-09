import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeNav } from '../lib/nav.ts';

test('exactly one menu item matches each page', () => {
  assert.equal(activeNav('/', null)?.label, 'To-do and deadlines');
  assert.equal(activeNav('/journey', null)?.label, 'Journey');
  assert.equal(activeNav('/schools', null)?.label, 'Find universities');
  assert.equal(activeNav('/schools', 'research')?.label, 'Find universities');
  assert.equal(activeNav('/schools', 'mine')?.label, 'My list');
  assert.equal(activeNav('/schools', 'compare')?.label, 'My list');
  assert.equal(activeNav('/schools/abc', null)?.label, 'My list');
  assert.equal(activeNav('/essays/x', null)?.label, 'Essays and documents');
  assert.equal(activeNav('/settings', null)?.label, 'Settings');
  assert.equal(activeNav('/notifications', null), undefined);
});
