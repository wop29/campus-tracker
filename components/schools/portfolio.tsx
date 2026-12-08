'use client';
import { useMemo, useState, type DragEvent } from 'react';
import Link from 'next/link';
import { GripVertical, Plus, Search } from 'lucide-react';
import { Button, ConfirmButton, EmptyState, ErrorBox, Input, Loading, PageHeader } from '@/components/ui';
import { useToast } from '@/components/toast';
import { useQuery, must } from '@/lib/hooks';
import { supabaseBrowser } from '@/lib/supabase/client';
import { SHELVES, groupByShelf, type ShelfKey } from '@/lib/shelves';
import { cn } from '@/lib/utils';
import { SCHOOL_COLS, type SchoolRow } from './shared';
import { CatalogueNav } from './catalogue-nav';
import { SchoolFormModal } from './school-form';

// Full class names so Tailwind can see them. Each shelf has a soft fill and a matching edge; text stays ink.
const LOOK: Record<ShelfKey, { box: string; chip: string }> = {
  dream: { box: 'border-fun-yellow-dark bg-fun-yellow/15', chip: 'border-fun-yellow-dark bg-fun-yellow/30' },
  target: { box: 'border-fun-blue-dark bg-fun-blue/15', chip: 'border-fun-blue-dark bg-fun-blue/20' },
  safer: { box: 'border-fun-green-dark bg-fun-green/10', chip: 'border-fun-green-dark bg-fun-green/20' },
};
const DRAG_TYPE = 'text/x-campus-school';

export function PortfolioList({ portfolioOnly }: { portfolioOnly: boolean }) {
  const toast = useToast();
  const schools = useQuery<SchoolRow[]>((sb) => sb.from('schools').select(SCHOOL_COLS).is('deleted_at', null).order('name'), []);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  // Moves show at once; the saved value replaces this after the reload.
  const [pending, setPending] = useState<Record<string, string>>({});

  // My list holds only the schools the student picked. The researched catalogue lives in Find universities.
  const mine = useMemo(() => (schools.data ?? []).filter((x) => !portfolioOnly || x.in_portfolio).map((x) => (pending[x.id] ? { ...x, tier: pending[x.id] } : x)), [schools.data, portfolioOnly, pending]);
  const shown = useMemo(() => (q ? mine.filter((s) => `${s.name} ${s.short_name ?? ''} ${s.location ?? ''}`.toLowerCase().includes(q.toLowerCase())) : mine), [mine, q]);

  async function moveTo(s: SchoolRow, shelf: ShelfKey) {
    if (s.tier === shelf) return;
    setPending((p) => ({ ...p, [s.id]: shelf }));
    try { await must(supabaseBrowser().from('schools').update({ tier: shelf }).eq('id', s.id).select('id')); await schools.reload(); toast(`${s.short_name || s.name} moved to ${SHELVES.find((x) => x.key === shelf)?.title}`); }
    catch (e) { toast((e as Error).message, 'err'); }
    finally { setPending((p) => { const n = { ...p }; delete n[s.id]; return n; }); }
  }
  async function remove(s: SchoolRow) {
    try { await must(supabaseBrowser().from('schools').update({ in_portfolio: false }).eq('id', s.id).select('id')); toast(`${s.name} taken off your list`); await schools.reload(); } catch (e) { toast((e as Error).message, 'err'); }
  }
  const total = mine.length;
  return (
    <div>
      <PageHeader title="My list" subtitle="The schools you picked. Sort each one onto a shelf. Drag cards, or use the Move to buttons." actions={<Button variant="secondary" onClick={() => setAdding(true)} className="min-h-11"><Plus size={14} aria-hidden /> Add your own</Button>} />
      <CatalogueNav active="mine" />
      {schools.loading && !schools.data ? <Loading /> : schools.error ? <ErrorBox message={schools.error} onRetry={() => void schools.reload()} /> : total === 0 ? (
        <EmptyState pose="search" title="Your list is empty. Dream a little." hint="Pick from the universities we have already researched, or add one you have your eye on." action={<div className="flex flex-wrap justify-center gap-2"><Link href="/schools?view=find" className="btn-3d inline-flex min-h-11 items-center rounded-2xl border-2 border-b-4 border-fun-green-dark bg-fun-green px-4 text-sm font-bold text-on-fun">Find universities</Link><Button variant="secondary" onClick={() => setAdding(true)} className="min-h-11">Add a university yourself</Button></div>} />
      ) : (
        <>
          {total > 8 && (
            <div className="relative mb-4 max-w-sm">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary" aria-hidden />
              <Input type="search" aria-label="Search your list" placeholder="Search your list" value={q} onChange={(e) => setQ(e.target.value)} className="min-h-11 pl-9" />
            </div>
          )}
          <ShelfBoard schools={shown} pending={pending} onMove={(x, k) => void moveTo(x, k)} onRemove={(x) => void remove(x)} />
          {q && shown.length === 0 && <p className="mt-4 text-sm text-secondary" role="status">No school on your list matches that search.</p>}
          <p className="mt-4 text-xs text-secondary">Your shelves are your own call, based on your goals and chances as you see them, not only a ranking.</p>
        </>
      )}
      <SchoolFormModal open={adding} onClose={() => setAdding(false)} onSaved={() => { void schools.reload(); }} />
    </div>
  );
}

/** The three shelves plus the unsorted tray. Drawing only: moving and removing are handled by the caller. */
export function ShelfBoard({ schools, pending, onMove, onRemove }: { schools: SchoolRow[]; pending: Record<string, string>; onMove: (s: SchoolRow, shelf: ShelfKey) => void; onRemove: (s: SchoolRow) => void }) {
  const [over, setOver] = useState<ShelfKey | null>(null);
  const g = useMemo(() => groupByShelf(schools), [schools]);
  const onDrop = (shelf: ShelfKey) => (e: DragEvent) => { e.preventDefault(); setOver(null); const s = schools.find((x) => x.id === e.dataTransfer.getData(DRAG_TYPE)); if (s) onMove(s, shelf); };
  const dropZone = (shelf: ShelfKey) => ({
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); setOver(shelf); } },
    onDragLeave: () => setOver((o) => (o === shelf ? null : o)),
    onDrop: onDrop(shelf),
  });

  const SchoolCard = ({ s, here }: { s: SchoolRow; here: ShelfKey | null }) => (
    <li draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG_TYPE, s.id); e.dataTransfer.effectAllowed = 'move'; }}
      className={cn('flex gap-2 rounded-2xl border-2 border-b-4 border-line/40 bg-surface p-3 transition', pending[s.id] && 'opacity-70')}>
      <GripVertical size={18} aria-hidden className="mt-0.5 hidden shrink-0 cursor-grab text-secondary/60 md:block" />
      <div className="min-w-0 flex-1">
        <Link href={`/schools/${s.id}`} className="block truncate text-base font-extrabold text-ink hover:underline">{s.name}</Link>
        <p className="truncate text-sm text-secondary">{[s.location, s.country].filter(Boolean).join(', ') || 'Location not set'}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {here && <span className="text-xs font-bold text-secondary">Move to</span>}
          {SHELVES.filter((x) => x.key !== here).map((x) => (
            <button key={x.key} type="button" onClick={() => onMove(s, x.key)} aria-label={`Move ${s.name} to ${x.title}`}
              className={cn('min-h-11 rounded-xl border-2 px-3 text-sm font-extrabold text-ink hover:brightness-95', here ? 'border-line/50 bg-bg' : LOOK[x.key].chip, !here && 'flex-1')}>{x.title}</button>
          ))}
          <ConfirmButton size="sm" variant="ghost" className="ml-auto min-h-11" message={`Take ${s.name} off your list? It stays in Find universities, and any application you started is kept.`} onConfirm={() => onRemove(s)}>Remove</ConfirmButton>
        </div>
      </div>
    </li>
  );

  return (
    <>
          {g.unsorted.length > 0 && (
            <section aria-labelledby="shelf-unsorted" className="mb-5 rounded-2xl border-2 border-dashed border-line/60 bg-surface/60 p-4">
              <h2 id="shelf-unsorted" className="mb-3 text-xs font-extrabold uppercase tracking-wider text-secondary">Not sorted yet · {g.unsorted.length}</h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{g.unsorted.map((s) => <SchoolCard key={s.id} s={s} here={null} />)}</ul>
            </section>
          )}
          <div className="grid gap-4 lg:grid-cols-3">
            {SHELVES.map((sh) => {
              const items = g[sh.key];
              return (
                <section key={sh.key} aria-labelledby={`shelf-${sh.key}`} {...dropZone(sh.key)}
                  className={cn('flex flex-col gap-3 rounded-2xl border-2 p-4 transition', LOOK[sh.key].box, over === sh.key && 'ring-4 ring-accent/40')}>
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 id={`shelf-${sh.key}`} className="text-xl font-extrabold">{sh.title}</h2>
                    <span className="text-sm font-bold text-secondary">{items.length} {items.length === 1 ? 'school' : 'schools'}</span>
                  </div>
                  <p className="-mt-2 text-sm text-secondary">{sh.hint}</p>
                  {items.length ? <ul className="flex flex-col gap-3">{items.map((s) => <SchoolCard key={s.id} s={s} here={sh.key} />)}</ul>
                    : <p className="rounded-2xl border-2 border-dashed border-line/50 p-5 text-center text-sm text-secondary">Nothing here yet. Move a school over.</p>}
                </section>
              );
            })}
          </div>
    </>
  );
}
