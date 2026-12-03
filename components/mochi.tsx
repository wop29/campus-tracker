'use client';
import { useEffect, useRef, useState } from 'react';
import { Mascot, type MascotPose } from '@/components/mascot';
import { dailyPep, dailyTip, pokeLine } from '@/lib/pep';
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
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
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
        <span key={wiggle} className={cn('block', wiggle > 0 && 'mochi-wiggle')}><Mascot pose={count > 0 && count % 3 === 0 ? 'surprised' : pose} size={size} decorative priority /></span>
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
    <aside aria-label="Mochi says" className={cn('flex flex-wrap items-start gap-3 rounded-2xl border-2 border-fun-yellow-dark bg-fun-yellow/20 p-4', className)}>
      <PokeMochi pose="reading" size={56} side="below" />
      <div className="min-w-[220px] flex-1">
        <p className="text-xs font-extrabold uppercase tracking-wide text-secondary">Mochi says</p>
        <p className="mt-0.5 text-base font-extrabold text-ink">{dailyPep(now)}</p>
        <p className="mt-2 text-sm text-secondary"><b className="text-ink">Tip of the day:</b> {dailyTip(now)}</p>
      </div>
    </aside>
  );
}
