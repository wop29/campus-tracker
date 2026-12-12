'use client';
import { T } from '@/components/t';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui';
import { useQuery } from '@/lib/hooks';
import { countWords } from '@/lib/logic/text';
import { similarEssays, THEMES, type ReuseEssay } from '@/lib/essay-reuse';

type Row = { id: string; title: string; prompt: string | null; draft: string; updated_at: string | null; schools: { name: string; short_name: string | null } | null };

/**
 * Shown while this essay is still empty: drafts you already wrote for other schools that answer a similar question.
 * "Start from this" copies the text into this editor only. The other essay is never changed, and nothing saves until you do.
 */
export function ReuseDraftPanel({ essay, onUse }: { essay: { id: string; title: string; prompt: string | null }; onUse: (text: string) => void }) {
  const q = useQuery<Row[]>((sb) => sb.from('essays').select('id,title,prompt,draft,updated_at,schools(name,short_name)').is('deleted_at', null).neq('id', essay.id).neq('draft', '') as never, [essay.id]);
  const [peek, setPeek] = useState<string | null>(null);
  const matches = useMemo(() => similarEssays(essay, (q.data ?? []).map((r): ReuseEssay => ({
    id: r.id, title: r.title, prompt: r.prompt, draft: r.draft, words: countWords(r.draft), school: r.schools?.short_name || r.schools?.name || 'No school', updated_at: r.updated_at,
  }))), [q.data, essay]);
  if (!matches.length) return null;
  return (
    <section aria-label="Start from a draft you already wrote" className="rounded-2xl border-2 border-fun-blue-dark/40 bg-surface p-4">
      <h2 className="text-base font-extrabold"><T>{"You have already written something like this"}</T></h2>
      <p className="mt-0.5 text-sm text-secondary"><T>{"Start from one of your drafts instead of a blank page. The original stays untouched, and nothing is saved until you press Save draft."}</T></p>
      <ul className="mt-2 divide-y divide-line">
        {matches.map((m) => (
          <li key={m.id} className="py-2">
            <p className="text-sm font-bold"><Link href={`/essays/${m.id}`} className="text-accent hover:underline">{m.title}</Link> <span className="font-medium text-secondary">({m.school}, {m.words} <T>{"words, also about"}</T>{" "}{m.shared.map((t) => THEMES[t].label).join(' and ')})</span></p>
            {peek === m.id && <p className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-bg p-2 text-sm">{m.draft}</p>}
            <div className="mt-1 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => onUse(m.draft)}><T>{"Start from this"}</T></Button>
              <Button size="sm" variant="ghost" onClick={() => setPeek(peek === m.id ? null : m.id)}>{peek === m.id ? 'Hide' : 'Read it first'}</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
