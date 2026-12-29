import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLink, platformOf } from '../lib/apply-link.ts';

test('apply link prefers the form, then a shared system, then the how-to-apply page', () => {
  assert.equal(applyLink({ apply_url: 'https://apply.example.edu/form', application_system: 'UCAS' })?.kind, 'form');
  const u = applyLink({ application_system: 'UCAS', deadlines_url: 'https://x.ac.uk/deadlines' });
  assert.equal(u?.kind, 'platform'); assert.equal(u?.url, 'https://www.ucas.com/apply'); assert.equal(u?.platform, 'UCAS');
  assert.equal(applyLink({ application_system: 'Common App, Coalition' })?.platform, 'Common App');
  const d = applyLink({ application_system: 'Direct (own portal)', deadlines_url: 'https://x.edu/apply', program_url: 'https://x.edu/p' });
  assert.equal(d?.kind, 'page'); assert.equal(d?.url, 'https://x.edu/apply'); assert.equal(d?.exact, false);
  assert.equal(applyLink({ program_url: 'https://x.edu/p' })?.url, 'https://x.edu/p');
  assert.equal(applyLink({ apply_url: 'javascript:alert(1)' }), null);
  assert.equal(platformOf('UAC'), platformOf('uac'));
  assert.equal(platformOf('VTAC')?.name, 'VTAC');
});
