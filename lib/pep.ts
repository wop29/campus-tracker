// Mochi's voice: short lines that lift the mood without being cringy. Warm, a little cheeky, never guilt-tripping,
// and never a promise about admission. Original lines (no borrowed quotes). Pure, tested in tests/pep.test.ts.

/** A small motivating thought, one per day. */
export const DAILY_PEP = [
  'Nobody finishes an application in one sitting. It gets done in twenty small sessions.',
  'A messy first draft beats a perfect blank page every single time.',
  'You don’t have to feel ready. You just have to do the next small thing.',
  'The admissions office isn’t looking for someone perfect. It wants to get to know the real you.',
  'Future you is already grateful for whatever you get done today.',
  'It’s okay to be tired. Ten minutes still counts.',
  'Every person who got in once stared at this exact kind of checklist, feeling exactly like this.',
  'Being nervous means you care. Caring is half the essay.',
  'One ticked box is not small. It is the whole method.',
  'Deadlines look scarier from far away. Up close they are a list.',
  'You are not behind. You are in the middle, and the middle always feels like this.',
  'Your story is more interesting than you think. You have just heard it too many times.',
  'Slow progress is still progress. Ask any bean.',
  'You can be scared and do it anyway. That is most of what courage is.',
] as const;

/** What Mochi says when poked, in order. The last line repeats. */
export const POKES = [
  'Hi! Yes, I am clickable. Good instinct.',
  'That tickles.',
  'I am a bean in a graduation cap. I believe in you professionally.',
  'Still here. Still rooting for you.',
  'You know what else you could click? One checklist item.',
  'Okay, okay. One more poke, then one small task. Deal?',
  'Boop received. Now go do the thing. I will be right here.',
] as const;

/** A quick cheer when a checklist item is ticked. */
export const TICK_CHEERS = [
  'Done! One less thing living in your head.',
  'Ticked. That one cannot scare you any more.',
  'Nice. Small step, real progress.',
  'Boom. The checklist just got shorter.',
  'Done and dusted. Mochi approves.',
  'That is how applications get finished: exactly like that.',
] as const;

/** Short, accurate, general tips. Each school's own rules always win. */
export const TIPS = [
  'Ask recommenders about six weeks before the deadline, and send them the date plus a short brief about you.',
  'Order official transcripts early. Registrars are rarely fast near deadlines.',
  'Deadlines are in the school\'s time zone, not yours. Submitting a day early removes the maths.',
  'Answer the essay prompt directly. A lovely answer to a different question does not count.',
  'Read each essay out loud once. Your ear catches what your eyes skip.',
  'Keep one master CV and trim it per school. Do not rewrite it from scratch each time.',
  'Check the test policy on the school\'s own page every year. Required, optional and waived change often.',
  'Total cost is tuition plus living costs plus fees. Compare that number, not the tuition alone.',
  'Specific beats impressive. One real example says more than three big adjectives.',
  'Save the confirmation email or page after you submit. You will want it later.',
] as const;

const dayNumber = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
const pick = <T,>(list: readonly T[], n: number): T => list[((n % list.length) + list.length) % list.length];

/** Same thought all day, a new one tomorrow. */
export const dailyPep = (now: Date): string => pick(DAILY_PEP, dayNumber(now));
export const dailyTip = (now: Date): string => pick(TIPS, dayNumber(now) + 3);
export const pokeLine = (count: number): string => POKES[Math.min(Math.max(count, 1), POKES.length) - 1];
/** A cheer that changes with how many items are now done, so the same one does not repeat back to back. */
export const tickCheer = (doneCount: number): string => pick(TICK_CHEERS, doneCount);

/** The line for a finished checklist, or a nudge that names how close the student is. */
export function progressLine(done: number, total: number): string {
  if (total <= 0) return 'Add a school and I will build the checklist for you.';
  const left = total - done;
  if (left <= 0) return 'Everything is ready. Look at you go.';
  if (done === 0) return 'Pick the easiest one first. Momentum is a real thing.';
  if (left === 1) return 'One left. One! You can almost hear the confetti.';
  if (done / total >= 0.5) return `More than halfway. ${left} to go.`;
  return `${done} down, ${left} to go. Steady wins this one.`;
}
