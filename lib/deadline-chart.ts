/**
 * Layout maths for the deadline timeline on the home screen. Pure functions, so they are tested on their own.
 * Positions are percentages of the visible window, which starts today.
 */
const DAY = 86_400_000;
export const CHART_DAYS = 62;
export const SOON_DAYS = 14;

/** Whole calendar days from now to the due time, counted in the deadline's own time zone. Negative when overdue. */
export function calendarDaysLeft(dueIso: string, now: Date, timeZone: string): number {
  const ymd = (d: Date) => {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); }
    catch { return d.toISOString().slice(0, 10); }
  };
  const a = Date.parse(`${ymd(now)}T00:00:00Z`), b = Date.parse(`${ymd(new Date(dueIso))}T00:00:00Z`);
  return Math.round((b - a) / DAY);
}

/** Where a dot sits, from 0 (today) to 100 (end of the window). Overdue items sit at 0. */
export function dotPosition(daysLeft: number, span = CHART_DAYS): number {
  return Math.max(0, Math.min(100, (daysLeft / span) * 100));
}

export type Urgency = 'overdue' | 'soon' | 'later';
export function urgency(daysLeft: number): Urgency {
  return daysLeft < 0 ? 'overdue' : daysLeft <= SOON_DAYS ? 'soon' : 'later';
}

/** Plain words for the time left, used next to each dot and in the headline. */
export function daysLeftText(daysLeft: number): string {
  if (daysLeft < -1) return `${-daysLeft} days overdue`;
  if (daysLeft === -1) return '1 day overdue';
  if (daysLeft === 0) return 'Due today';
  if (daysLeft === 1) return 'Due tomorrow';
  return `${daysLeft} days left`;
}

/** The first day of each month inside the window, as tick marks. */
export function monthTicks(now: Date, span = CHART_DAYS): { label: string; pct: number }[] {
  const out: { label: string; pct: number }[] = [];
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let y = now.getUTCFullYear(), m = now.getUTCMonth() + 1;
  for (;;) {
    if (m > 11) { m = 0; y += 1; }
    const t = Date.UTC(y, m, 1), days = Math.round((t - start) / DAY);
    if (days > span) break;
    if (days > 3) out.push({ label: new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }), pct: (days / span) * 100 });
    m += 1;
  }
  return out;
}
