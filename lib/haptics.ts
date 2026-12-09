// Gentle vibration for meaningful moments (a ticked item, a saved essay, a stamp). Off when the student turns it off in
// Settings, and silently nothing where the browser has no vibration (iPhone Safari and most desktops).

export type BuzzKind = 'tap' | 'success' | 'celebrate' | 'warn';
const PATTERN: Record<BuzzKind, number | number[]> = { tap: 8, success: [12, 40, 18], celebrate: [15, 50, 15, 50, 30], warn: [30, 60, 30] };
const KEY = 'cq-haptics';

export function hapticsOn(): boolean {
  try { return typeof window !== 'undefined' && window.localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function setHaptics(on: boolean): void {
  try { window.localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode: nothing to keep */ }
}
export function hapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}
/** One short vibration. Never throws. */
export function buzz(kind: BuzzKind = 'tap'): void {
  if (!hapticsSupported() || !hapticsOn()) return;
  try { navigator.vibrate(PATTERN[kind]); } catch { /* ignored */ }
}
