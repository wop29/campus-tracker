'use client';
import type { ReactNode } from 'react';
import { PokeMochi } from '@/components/mochi';
import type { MascotPose } from '@/components/mascot';
import { cn } from '@/lib/utils';
import { HERO_SCENES, type HeroScene } from '@/lib/art';

/** Three little strokes beside a title, like the doodles in the reference screens. Decorative only. */
export function Sparkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('sparkle inline-block h-7 w-7 shrink-0', className)}>
      <path d="M6 22 L2 30" stroke="#F4A62A" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M13 14 L11 4" stroke="#F4A62A" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M20 20 L30 15" stroke="#F4A62A" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * The storybook header for the main pages: a big display title, one line under it, a painted scene on the
 * right fading into the page, and Mochi, who can be poked and reacts to what you do. `scene={false}` keeps it plain.
 */
import { useT } from '@/components/lang';
export function PageHero({ title, subtitle, pose = 'wave', scene = 'campus-lawn', actions, children, className }: {
  title: string; subtitle?: ReactNode; pose?: MascotPose; scene?: HeroScene | false; actions?: ReactNode; children?: ReactNode; className?: string;
}) {
  const t = useT();
  return (
    <header className={cn('relative mb-5', className)}>
      <div className="relative overflow-hidden rounded-3xl">
        {scene && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- decorative painting; it already fades to cream on the left */}
            <img src={HERO_SCENES[scene]} alt="" aria-hidden className="pointer-events-none absolute inset-0 hidden h-full w-full object-cover object-right sm:block" />
            <div aria-hidden className="pointer-events-none absolute inset-0 hidden sm:block" style={{ backgroundImage: 'linear-gradient(90deg, var(--color-bg) 25%, color-mix(in srgb, var(--color-bg) 55%, transparent) 45%, transparent 65%)' }} />
          </>
        )}
        <div className="relative flex min-h-[132px] flex-wrap items-end justify-between gap-4 py-3 sm:min-h-[168px] sm:pr-2">
          <div className="min-w-0 max-w-2xl flex-1">
            <h1 className="flex items-start gap-1 font-display text-[clamp(2rem,1.3rem+2.4vw,3rem)] font-bold leading-tight text-heading">{t(title)}<Sparkle className="-mt-2" /></h1>
            {subtitle && <p className="mt-2 text-[clamp(1rem,0.92rem+0.35vw,1.125rem)] text-secondary">{typeof subtitle === 'string' ? t(subtitle) : subtitle}</p>}
            {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
          </div>
          <PokeMochi pose={pose} size={120} side="below" className="hidden self-end sm:inline-flex [&_[role=status]]:left-auto [&_[role=status]]:right-0" />
        </div>
      </div>
      {children}
    </header>
  );
}
