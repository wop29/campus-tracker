import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countryNames, citiesFor, filterChoices, INDONESIAN_UNIVERSITIES, normalize, splitLegacyCity } from '../lib/places.ts';

test('countries: Indonesia first, real countries only, no duplicates', () => {
  const c = countryNames();
  assert.equal(c[0], 'Indonesia');
  assert.ok(c.length > 180, `got ${c.length}`);
  assert.ok(c.includes('Netherlands') && c.includes('Japan'));
  assert.ok(!c.includes('European Union') && !c.includes('Unknown Region'));
  assert.equal(new Set(c).size, c.length);
});
test('school search finds short names and ignores case and accents', () => {
  assert.equal(filterChoices(INDONESIAN_UNIVERSITIES, 'itb')[0].label, 'Institut Teknologi Bandung');
  assert.equal(filterChoices(INDONESIAN_UNIVERSITIES, 'gadjah')[0].label, 'Universitas Gadjah Mada');
  assert.equal(filterChoices(INDONESIAN_UNIVERSITIES, 'UGM')[0].label, 'Universitas Gadjah Mada');
  assert.ok(filterChoices(INDONESIAN_UNIVERSITIES, 'zzzz').length === 0);
  assert.equal(normalize('  Universitás  Indonesia '), 'universitas indonesia');
});
test('university list has no duplicate names', () => {
  const names = INDONESIAN_UNIVERSITIES.map((u) => u.label);
  assert.equal(new Set(names).size, names.length);
});
test('cities follow the country, with typing allowed elsewhere', () => {
  assert.ok(citiesFor('Indonesia').includes('Bandung'));
  assert.deepEqual(citiesFor('Iceland'), []);
  assert.deepEqual(citiesFor(undefined), []);
  for (const country of ['Indonesia', 'Singapore', 'Malaysia', 'United States', 'United Kingdom', 'Australia']) assert.ok(countryNames().includes(country), country);
});
test('old "City, Country" answers are split', () => {
  assert.deepEqual(splitLegacyCity('Jakarta, Indonesia', undefined), { city: 'Jakarta', country: 'Indonesia' });
  assert.deepEqual(splitLegacyCity('Bandung', undefined), { city: 'Bandung' });
  assert.deepEqual(splitLegacyCity('Bandung', 'Indonesia'), { city: 'Bandung', country: 'Indonesia' });
});
