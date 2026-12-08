/**
 * My list shelves. Three shelves the student sorts their picked schools onto, plus a tray for unsorted ones.
 * The stored tier keeps all five older values; reach shows on Dream and competitive shows on Target,
 * so nothing a student set before is lost or rewritten.
 */
export type ShelfKey = 'dream' | 'target' | 'safer';
export const SHELVES: { key: ShelfKey; title: string; hint: string }[] = [
  { key: 'dream', title: 'Dream', hint: 'The ones you would say yes to tomorrow.' },
  { key: 'target', title: 'Target', hint: 'A good match for where you are now.' },
  { key: 'safer', title: 'Safer', hint: 'Schools you feel confident about.' },
];

/** Which shelf a stored tier sits on. null means not sorted yet. */
export function shelfOf(tier: string | null | undefined): ShelfKey | null {
  if (tier === 'dream' || tier === 'reach') return 'dream';
  if (tier === 'target' || tier === 'competitive') return 'target';
  if (tier === 'safer') return 'safer';
  return null;
}

type Sortable = { id: string; name: string; tier: string | null; priority: number };

/** Groups schools by shelf, each in priority order (1 first), then by name. */
export function groupByShelf<T extends Sortable>(schools: T[]): { unsorted: T[] } & Record<ShelfKey, T[]> {
  const out = { unsorted: [] as T[], dream: [] as T[], target: [] as T[], safer: [] as T[] };
  for (const s of schools) { const k = shelfOf(s.tier); (k ? out[k] : out.unsorted).push(s); }
  const order = (a: T, b: T) => a.priority - b.priority || a.name.localeCompare(b.name);
  out.unsorted.sort(order); out.dream.sort(order); out.target.sort(order); out.safer.sort(order);
  return out;
}
