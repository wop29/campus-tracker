// Mochi reacts to what the student does. Any part of the app can call mochiReact(); every Mochi on screen listens.
// Pure browser events, so nothing here needs React.
import { buzz } from './haptics.ts';

export type MochiMood = 'cheer' | 'proud' | 'oops' | 'stuck' | 'saved';
export type MochiReaction = { mood: MochiMood; line?: string };
export const MOCHI_EVENT = 'mochi:react';

const DEFAULT_LINE: Record<MochiMood, string> = {
  cheer: 'Ticked! One less thing living in your head.',
  proud: 'That is a big one. I am doing a little dance.',
  oops: 'Hmm, that did not save. Nothing is lost, try once more.',
  stuck: 'Stuck? Pick the smallest item on the list. Ten minutes counts.',
  saved: 'Saved. Future you says thanks.',
};
const BUZZ: Partial<Record<MochiMood, Parameters<typeof buzz>[0]>> = { cheer: 'success', proud: 'celebrate', oops: 'warn', saved: 'tap' };

export function mochiLine(r: MochiReaction): string { return r.line ?? DEFAULT_LINE[r.mood]; }

/** Tell every Mochi on screen to react (hop, cheer, or look worried), with an optional line, plus a gentle buzz. */
export function mochiReact(mood: MochiMood, line?: string): void {
  if (typeof window === 'undefined') return;
  const b = BUZZ[mood]; if (b) buzz(b);
  window.dispatchEvent(new CustomEvent<MochiReaction>(MOCHI_EVENT, { detail: { mood, line } }));
}
