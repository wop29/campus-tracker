'use client';
import { T } from '@/components/t';
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { filterChoices, normalize, type Choice } from '@/lib/places';
import { cn } from '@/lib/utils';

type Props = {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  choices: readonly Choice[];
  placeholder?: string;
  /** When true, whatever the student types is kept even if it is not in the list. */
  allowCustom?: boolean;
  disabled?: boolean;
  labelClassName?: string;
  emptyText?: string;
};

/** A searchable dropdown: type to filter, arrow keys to move, Enter to pick. Works like the native combobox pattern. */
export function Combobox({ label, hint, value, onChange, choices, placeholder, allowCustom, disabled, labelClassName, emptyText }: Props) {
  const id = useId();
  const [query, setQuery] = useState<string | null>(null); // null = not typing, show the value
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const shown = query ?? value;
  const results = useMemo(() => filterChoices(choices, query ?? ''), [choices, query]);
  const typed = (query ?? '').trim();
  const exact = typed && choices.some((c) => normalize(c.label) === normalize(typed));
  const custom = allowCustom && typed && !exact ? typed : null;
  const options: { value: string; label: string; custom?: boolean }[] = [...results, ...(custom ? [{ value: custom, label: `Use "${custom}"`, custom: true }] : [])];

  function pick(v: string) { onChange(v); setQuery(null); setOpen(false); }
  function close() {
    // Leaving the field: keep typed text when allowed, otherwise take an exact match or go back to the saved value.
    if (query !== null) {
      const match = choices.find((c) => normalize(c.label) === normalize(query));
      if (match) onChange(match.value);
      else if (allowCustom) onChange(query.trim());
    }
    setQuery(null); setOpen(false);
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, options.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && open) { e.preventDefault(); const o = options[active]; if (o) pick(o.value); else close(); }
    else if (e.key === 'Escape') { setQuery(null); setOpen(false); }
  }

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className={cn('block text-sm font-extrabold', labelClassName)}><T>{label}</T></label>
      {hint && <p id={`${id}-hint`} className="text-xs text-secondary"><T>{hint}</T></p>}
      <div className="relative mt-1">
        <input ref={input} id={`${id}-input`} role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={open && options[active] ? `${id}-opt-${active}` : undefined} aria-describedby={hint ? `${id}-hint` : undefined}
          value={shown} placeholder={placeholder} disabled={disabled} maxLength={120} autoComplete="off"
          onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
          onFocus={() => { setOpen(true); setActive(0); }} onBlur={close} onKeyDown={onKey}
          className="block min-h-11 w-full rounded-xl border-2 bg-bg py-2 pl-3 pr-16 text-sm font-bold text-ink placeholder:font-normal placeholder:text-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50" />
        <span className="absolute inset-y-0 right-1 flex items-center">
          {value && !disabled && (
            <button type="button" aria-label={`Clear ${label}`} onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(''); setQuery(''); input.current?.focus(); }}
              className="flex h-9 w-8 items-center justify-center rounded-lg text-secondary hover:text-ink"><X size={16} aria-hidden /></button>
          )}
          <ChevronDown size={16} className="mr-2 text-secondary" aria-hidden />
        </span>
      </div>
      {open && !disabled && (
        <ul id={`${id}-list`} role="listbox" aria-label={label}
          className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl border-2 bg-surface p-1 shadow-lg">
          {options.map((o, i) => (
            <li key={`${o.custom ? 'custom:' : ''}${o.value}`} id={`${id}-opt-${i}`} role="option" aria-selected={o.value === value && !o.custom}
              onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o.value)} onMouseEnter={() => setActive(i)}
              className={cn('flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm', i === active ? 'bg-bg' : '', o.custom ? 'font-extrabold text-accent' : 'font-bold text-ink')}>
              <span><T>{o.label}</T></span>
              {o.value === value && !o.custom && <Check size={14} strokeWidth={3} aria-hidden />}
            </li>
          ))}
          {!options.length && <li className="px-3 py-2 text-sm text-secondary">{emptyText ?? 'No matches. Try another spelling.'}</li>}
        </ul>
      )}
    </div>
  );
}
