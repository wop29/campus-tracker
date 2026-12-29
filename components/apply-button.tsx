'use client';
import { ExternalLink } from 'lucide-react';
import { T } from '@/components/t';
import { useT } from '@/components/lang';
import type { ApplyLink } from '@/lib/apply-link';
import { cn } from '@/lib/utils';

/** The button that takes a student to the school's application form (or the page that links to it). */
export function ApplyButton({ link, className, big }: { link: ApplyLink; className?: string; big?: boolean }) {
  const tr = useT();
  const label = link.kind === 'platform' ? tr('Apply on {name}', { name: link.platform ?? '' }) : link.kind === 'form' ? tr('Go to the application form') : tr('Go to the application');
  const hint = link.kind === 'platform' ? tr('This school takes applications through {name}. Opens in a new tab.', { name: link.platform ?? '' })
    : link.kind === 'form' ? tr("Opens the school's application form in a new tab.") : tr("Opens the school's how-to-apply page, which links to the form. Opens in a new tab.");
  return (
    <span className={cn('inline-flex flex-col gap-0.5', className)}>
      <a href={link.url} target="_blank" rel="noopener noreferrer" title={hint}
        className={cn('inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 border-b-4 border-fun-blue-dark bg-fun-blue font-bold text-on-fun transition hover:brightness-105 active:translate-y-px',
          big ? 'min-h-12 px-5 text-base' : 'min-h-11 px-4 text-sm')}>
        {label} <ExternalLink size={big ? 16 : 14} aria-hidden /><span className="sr-only"><T>{"(opens in a new tab)"}</T></span>
      </a>
      {!link.exact && <span className="text-[11px] text-secondary"><T>{"Opens the school's how-to-apply page, which links to the form."}</T></span>}
    </span>
  );
}
