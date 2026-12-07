import { test } from 'node:test';
import assert from 'node:assert/strict';
import { themesOf, similarEssays } from '../lib/essay-reuse.ts';

test('themes and similar drafts', () => {
  assert.deepEqual(themesOf('Career goals (short answer): Briefly tell us more about your career aspirations.'), ['goals']);
  assert.ok(themesOf('What experiences have shaped how you invest in others and how you lead?').includes('leadership'));
  const target = { id: 't', title: 'Essay 2: career goals over the next three to five years', prompt: 'career goals and long-term dream job' };
  const others = [
    { id: 'a', title: 'Essay 1: Business-minded', prompt: 'how your choices have influenced your career path and aspirations', draft: 'x', words: 300, school: 'HBS' },
    { id: 'b', title: 'Essay 1: Professional Aspirations', prompt: 'What are your short-term career goals?', draft: 'x', words: 20, school: 'Stern' },
    { id: 'c', title: 'Essay 2: Why Stanford', prompt: 'Why Stanford for you?', draft: 'x', words: 350, school: 'GSB' },
    { id: 't', title: 'same', prompt: 'career', draft: 'x', words: 500, school: 'CBS' },
  ];
  assert.deepEqual(similarEssays(target, others).map((e) => e.id), ['a']);
  assert.deepEqual(similarEssays({ id: 'z', title: 'Essay 9', prompt: 'Upload a photo' }, others), []);
});
