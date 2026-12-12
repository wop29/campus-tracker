'use client';
import { T } from '@/components/t';
import { useEffect, useRef, useState } from 'react';
import { Mascot, type MascotPose } from '@/components/mascot';
import { dailyPep, dailyTip, pokeLine } from '@/lib/pep';
import { MOCHI_EVENT, mochiLine, type MochiMood, type MochiReaction } from '@/lib/mochi-bus';
import { cn } from '@/lib/utils';

/**
 * Mochi you can poke. A click makes it wiggle and say something; the lines escalate, then nudge the student back to work.
 * A real button, so it works with a keyboard, and what it says is announced politely to screen readers.
 */
export function PokeMochi({ pose, size = 88, side = 'right', className }: { pose: MascotPose; size?: number; side?: 'right' | 'below'; className?: string }) {
  const [count, setCount] = useState(0);
  const [say, setSay] = useState<string | null>(null);
  const [wiggle, setWiggle] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [react, setReact] = useState<{ n: number; mood: MochiMood } | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  // Reactions from the rest of the app: a hop for good news, a little shake for a problem, with a short line.
  useEffect(() => {
    const on = (e: Event) => {
      const r = (e as CustomEvent<MochiReaction>).detail;
      setReact((x) => ({ n: (x?.n ?? 0) + 1, mood: r.mood })); setSay(mochiLine(r));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => { setSay(null); setReact(null); }, 4000);
    };
    window.addEventListener(MOCHI_EVENT, on);
    return () => window.removeEventListener(MOCHI_EVENT, on);
  }, []);
  const REACT_POSE: Record<MochiMood, MascotPose> = { oops: 'worried', stuck: 'pointing', proud: 'proud-stamp', saved: 'relieved', cheer: 'cheer' };
  const reactPose: MascotPose | null = react ? REACT_POSE[react.mood] : null;
  function poke() {
    const n = count + 1;
    setCount(n); setSay(pokeLine(n)); setWiggle((w) => w + 1);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSay(null), 4500);
  }
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <button type="button" onClick={poke} aria-label="Poke Mochi" title="Poke me"
        className="cursor-pointer rounded-full transition-transform hover:scale-105 active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100">
        <span key={`${wiggle}-${react?.n ?? 0}`} className={cn('block', react ? (react.mood === 'oops' ? 'mochi-shake' : 'mochi-hop') : wiggle > 0 ? 'mochi-wiggle' : 'mochi-idle')}>
          <Mascot pose={reactPose ?? (count > 0 && count % 3 === 0 ? 'surprised' : pose)} size={size} decorative priority />
        </span>
      </button>
      <span role="status" aria-live="polite"
        className={cn('pointer-events-none absolute z-20 w-max max-w-[240px] rounded-2xl border-2 border-line bg-surface px-3 py-2 text-sm font-bold text-ink shadow-md',
          side === 'right' ? 'left-full top-1 ml-2' : 'left-0 top-full mt-2', say ? 'pop-in' : 'hidden')}>
        {say}
      </span>
    </span>
  );
}

/** One motivating thought for the day plus one practical tip. Quiet by design: it sits under the main content, never in the way. */
export function MochiSays({ className }: { className?: string }) {
  // Rendered after mount so the day is the student's own, not the server's.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); }, []);
  if (!now) return null;
  return (
    <aside aria-label="Mochi says" className={cn('flex flex-wrap items-start gap-3 rounded-3xl border-2 border-fun-yellow/50 bg-fun-yellow/20 p-4 sm:p-5', className)}>
      <PokeMochi pose="cheer" size={76} side="below" />
      <div className="min-w-[200px] flex-1">
        <h2 className="font-display text-xl font-bold text-heading"><T>{"Mochi says"}</T></h2>
        <p className="mt-0.5 font-display text-lg font-bold text-heading">{dailyPep(now)}</p>
        <p className="mt-2 text-sm text-ink"><b><T>{"Tip of the day:"}</T></b> {dailyTip(now)}</p>
      </div>
    </aside>
  );
}
