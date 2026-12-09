import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeNav } from '../lib/nav.ts';
import { NAV } from '../lib/constants.ts';

test('exactly one menu item matches each page', () => {
  assert.equal(activeNav('/', null)?.label, 'To-do and deadlines');
  assert.equal(activeNav('/journey', null)?.label, 'Journey');
  assert.equal(activeNav('/schools', null)?.label, 'Find universities');
  assert.equal(activeNav('/schools', 'research')?.label, 'Find universities');
  assert.equal(activeNav('/schools', 'saved')?.label, 'Find universities');
  assert.equal(activeNav('/schools', 'compare')?.label, 'Find universities');
  assert.equal(activeNav('/schools/abc', null)?.label, 'Find universities');
  assert.ok(!NAV.some((n) => n.label === 'My list'), 'My list is no longer in the menu');
  assert.equal(activeNav('/essays/x', null)?.label, 'Essays and documents');
  assert.equal(activeNav('/settings', null)?.label, 'Settings');
  assert.equal(activeNav('/notifications', null), undefined);
});
