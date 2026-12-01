import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rangeOf, myGmat, fitFor } from '../lib/fit.ts';

const prof = { gmat_median: 730, gmat_avg: null, gmat_range: 'middle 80%: 669-767 (GMAT Classic)', gmat_focus_median: 675, gmat_focus_range: 'middle 80%: 637-725 (GMAT Focus)' };
test('range parsing', () => { assert.deepEqual(rangeOf('middle 80%: 669-767'), [669, 767]); assert.equal(rangeOf('no numbers'), null); });
test('best GMAT prefers Focus, ignores planned', () => {
  assert.deepEqual(myGmat([{ test_type: 'GMAT', exam_version: 'Classic (10th Edition)', overall: 700 }, { test_type: 'GMAT', exam_version: 'Focus Edition', overall: 655 }, { test_type: 'GMAT', status: 'planned', overall: 800 }]), { overall: 655, version: 'focus' });
  assert.equal(myGmat([{ test_type: 'GRE', overall: 300 }]), null);
});
test('reach, match, safe', () => {
  assert.equal(fitFor({ overall: 620, version: 'focus' }, prof)!.tag, 'reach');
  assert.equal(fitFor({ overall: 660, version: 'focus' }, prof)!.tag, 'match');
  assert.equal(fitFor({ overall: 730, version: 'focus' }, prof)!.tag, 'safe');
  assert.equal(fitFor({ overall: 700, version: 'classic' }, prof)!.tag, 'match');
  assert.equal(fitFor(null, prof), null);
  assert.equal(fitFor({ overall: 700, version: 'classic' }, { ...prof, gmat_median: null, gmat_avg: null, gmat_range: null }), null);
});
