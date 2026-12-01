// Reach, match or safe: a rough guide from the student's GMAT and the school's published class profile.
// It is not a prediction of admission. Pure logic. Tested in tests/fit.test.ts.

export type FitTag = 'reach' | 'match' | 'safe';
export type Fit = { tag: FitTag; text: string; basis: string };
export type FitProfile = { gmat_median: number | null; gmat_avg: number | null; gmat_range: string | null; gmat_focus_median: number | null; gmat_focus_range: string | null };
export type MyGmat = { overall: number; version: 'classic' | 'focus' };

/** "middle 80%: 669-767 (GMAT Classic)" gives [669, 767]. */
export function rangeOf(text: string | null | undefined): [number, number] | null {
  const m = text?.match(/(\d{3})\s*(?:-|–|to)\s*(\d{3})/);
  if (!m) return null;
  const lo = Number(m[1]), hi = Number(m[2]);
  return lo < hi ? [lo, hi] : null;
}

/** The student's best GMAT from test rows (highest total per version), or null when none is entered. */
export function myGmat(tests: { test_type: string; exam_version?: string | null; overall?: number | null; status?: string | null }[]): MyGmat | null {
  let best: MyGmat | null = null;
  for (const t of tests) {
    if (t.test_type !== 'GMAT' || t.status === 'planned' || typeof t.overall !== 'number') continue;
    const version: MyGmat['version'] = t.exam_version && /classic/i.test(t.exam_version) ? 'classic' : 'focus';
    // Prefer Focus scores when both exist (the current test); otherwise the highest score wins.
    if (!best || (version === 'focus' && best.version === 'classic') || (version === best.version && t.overall > best.overall)) best = { overall: t.overall, version };
  }
  return best;
}

export function fitFor(me: MyGmat | null, p: FitProfile | null): Fit | null {
  if (!me || !p) return null;
  const focus = me.version === 'focus';
  const median = focus ? p.gmat_focus_median : p.gmat_median ?? p.gmat_avg;
  const range = rangeOf(focus ? p.gmat_focus_range : p.gmat_range);
  if (median == null && !range) return null;
  const name = focus ? 'GMAT Focus' : 'GMAT Classic';
  let tag: FitTag;
  if (range) tag = me.overall >= range[1] ? 'safe' : me.overall >= range[0] ? 'match' : 'reach';
  else tag = me.overall >= median! + 30 ? 'safe' : me.overall >= median! - 30 ? 'match' : 'reach';
  // At the middle of the class or above counts as a match even when the top of the range is close.
  if (tag === 'reach' && median != null && me.overall >= median) tag = 'match';
  const basis = `Your ${name} ${me.overall} against ${median != null ? `a class median of ${median}` : ''}${median != null && range ? ' ' : ''}${range ? `(middle 80%: ${range[0]} to ${range[1]})` : ''}`.trim();
  const word = tag === 'safe' ? 'Safer' : tag === 'match' ? 'Match' : 'Reach';
  return { tag, text: word, basis };
}
