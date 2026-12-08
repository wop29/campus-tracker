/**
 * The application passport: one stamp per application. Pure, so it is tested on its own.
 * Stamps come from real records only: a stamp is inked when the student confirmed they submitted, gold on an admit.
 */
import { cityName, cityStampFor, type CityStamp } from './art.ts';
import { isSubmitted, reqDone } from './overview-logic.ts';
import type { OverviewData } from './overview-data.ts';

export type StampState = 'preparing' | 'close' | 'submitted' | 'admitted';
export type PassportStamp = {
  appId: string; school: string; city: string; stamp: CityStamp; state: StampState;
  done: number; total: number; pct: number; submittedOn: string | null; rotate: number;
};

/** A steady tilt per application (-10 to 10 degrees), so stamps look hand-pressed but never jump around. */
export function tiltFor(id: string): number {
  let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (h % 21) - 10;
}

export function buildPassport(d: Pick<OverviewData, 'applications' | 'schools' | 'requirements'>): PassportStamp[] {
  const schools = new Map(d.schools.map((s) => [s.id, s]));
  const out: PassportStamp[] = [];
  for (const a of d.applications) {
    if (a.stage === 'withdrawn') continue;
    const s = schools.get(a.school_id);
    // Optional items and the submit tick itself do not count toward how ready an application is.
    const reqs = d.requirements.filter((r) => r.application_id === a.id && r.mandatory && r.name !== 'Submission confirmation');
    const done = reqs.filter(reqDone).length, total = reqs.length, pct = total ? Math.round((done / total) * 100) : 0;
    const state: StampState = a.stage === 'admitted' ? 'admitted' : isSubmitted(a) ? 'submitted' : pct >= 70 ? 'close' : 'preparing';
    out.push({
      appId: a.id, school: s?.short_name || s?.name || 'School', city: cityName(s?.location) || s?.country || '',
      stamp: cityStampFor(s?.location, s?.country), state, done, total, pct,
      submittedOn: a.submission_confirmed_at ?? a.submitted_at ?? null, rotate: tiltFor(a.id),
    });
  }
  // Inked stamps first (newest first), then the ones still being prepared, closest to ready first.
  const rank: Record<StampState, number> = { admitted: 0, submitted: 1, close: 2, preparing: 3 };
  return out.sort((x, y) => rank[x.state] - rank[y.state] || (y.submittedOn ?? '').localeCompare(x.submittedOn ?? '') || y.pct - x.pct || x.school.localeCompare(y.school));
}
