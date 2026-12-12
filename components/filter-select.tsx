'use client';
import { T } from '@/components/t';
import { useT } from '@/components/lang';
import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/** `group` puts a small heading above the first option of each group; `hint` is a grey line under the label. */
type Opt = { value: string; label: string; group?: string; hint?: string };
type Props = {
  label: string; options: Opt[]; className?: string;
  /** Text on the button when nothing is picked. */
  anyLabel?: string;
  /** Custom button text for a multi pick, e.g. "Any MBA" when every MBA type is ticked. */
  summarize?: (picked: string[]) => string | null;
} & ({ multi: true; value: string[]; onChange: (v: string[]) => void } | { multi?: false; value: string; onChange: (v: string) => void });

/**
 * A labelled dropdown for filters, with a list of options in a small popover. Multi mode keeps the popover open and
 * shows ticks; single mode closes on pick. Closes on Escape or a click outside, and works with the keyboard.
 */
export function FilterSelect(props: Props) {
  const t = useT();
  const { className } = props;
  const label = t(props.label), anyLabel = t(props.anyLabel ?? 'Any');
  const options = props.options.map((o) => ({ ...o, label: t(o.label), group: o.group && t(o.group), hint: o.hint && t(o.hint) }));
  const [open, setOpen] = useState(false);
  const id = useId(); const box = useRef<HTMLDivElement>(null);
  const picked = props.multi ? props.value : props.value ? [props.value] : [];
  const custom = picked.length > 0 && props.summarize ? props.summarize(picked) : null;
  const summary = custom ? custom : picked.length === 0 ? anyLabel : picked.length === 1 ? options.find((o) => o.value === picked[0])?.label ?? picked[0] : `${options.find((o) => o.value === picked[0])?.label ?? picked[0]} +${picked.length - 1}`;

  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); };
  }, [open]);

  function pick(v: string) {
    if (props.multi) props.onChange(props.value.includes(v) ? props.value.filter((x) => x !== v) : [...props.value, v]);
    else { props.onChange(props.value === v ? '' : v); setOpen(false); }
  }
  return (
    <div ref={box} className={cn('relative min-w-[150px]', className)}>
      <span id={`${id}-l`} className="mb-1 block text-xs font-extrabold text-secondary"><T>{label}</T></span>
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-labelledby={`${id}-l ${id}-b`} id={`${id}-b`} onClick={() => setOpen((o) => !o)}
        className={cn('flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border-2 px-3 text-left text-sm font-bold transition',
          picked.length ? 'border-fun-purple-dark/50 bg-lavender text-heading' : 'border-line/40 bg-surface text-ink hover:border-line')}>
        <span className="truncate">{summary}</span>
        <ChevronDown size={16} aria-hidden className={cn('shrink-0 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul role="listbox" aria-multiselectable={props.multi || undefined} aria-labelledby={`${id}-l`}
          className="pop-in absolute left-0 z-30 mt-1 max-h-96 w-max min-w-full max-w-[min(24rem,90vw)] overflow-auto rounded-2xl border-2 bg-surface p-1 shadow-lg">
          {props.multi && picked.length > 0 && (
            <li><button type="button" onClick={() => props.onChange([])} className="w-full rounded-xl px-3 py-2 text-left text-xs font-extrabold text-accent hover:bg-bg"><T>{"Clear"}</T></button></li>
          )}
          {!props.multi && (
            <li role="option" aria-selected={!props.value}><button type="button" onClick={() => { props.onChange(''); setOpen(false); }} className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-sm hover:bg-bg">{anyLabel}{!props.value && <Check size={14} aria-hidden />}</button></li>
          )}
          {options.map((o, i) => {
            const on = picked.includes(o.value);
            const heading = o.group && o.group !== options[i - 1]?.group ? o.group : null;
            return [
              heading && <li key={`g-${heading}`} role="presentation" className="px-3 pb-1 pt-3 text-[11px] font-extrabold uppercase tracking-wide text-secondary first:pt-1"><T>{heading}</T></li>,
              <li key={o.value} role="option" aria-selected={on}>
                <button type="button" onClick={() => pick(o.value)} className={cn('flex min-h-10 w-full items-center justify-between gap-3 rounded-xl px-3 py-1.5 text-left text-sm hover:bg-bg', on && 'font-extrabold text-heading')}>
                  <span className="min-w-0"><span className="block"><T>{o.label}</T></span>{o.hint && <span className="block text-xs font-normal text-secondary"><T>{o.hint}</T></span>}</span>{on && <Check size={14} aria-hidden className="shrink-0" />}
                </button>
              </li>,
            ];
          })}
        </ul>
      )}
    </div>
  );
}
