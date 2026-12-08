import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupByShelf, shelfOf } from '../lib/shelves.ts';

test('older tiers land on the nearest shelf', () => {
  assert.equal(shelfOf('dream'), 'dream'); assert.equal(shelfOf('reach'), 'dream');
  assert.equal(shelfOf('target'), 'target'); assert.equal(shelfOf('competitive'), 'target');
  assert.equal(shelfOf('safer'), 'safer'); assert.equal(shelfOf(null), null); assert.equal(shelfOf('something'), null);
});

test('shelves are ordered by priority, then name', () => {
  const g = groupByShelf([
    { id: '1', name: 'Wharton', tier: 'dream', priority: 2 },
    { id: '2', name: 'HBS', tier: 'reach', priority: 2 },
    { id: '3', name: 'Stanford', tier: 'dream', priority: 1 },
    { id: '4', name: 'Kellogg', tier: null, priority: 3 },
    { id: '5', name: 'Haas', tier: 'safer', priority: 3 },
  ]);
  assert.deepEqual(g.dream.map((s) => s.name), ['Stanford', 'HBS', 'Wharton']);
  assert.deepEqual(g.unsorted.map((s) => s.name), ['Kellogg']);
  assert.deepEqual(g.safer.map((s) => s.name), ['Haas']);
  assert.equal(g.target.length, 0);
});
