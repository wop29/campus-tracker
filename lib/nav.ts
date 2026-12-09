import { NAV, type NavItem } from './constants.ts';

// Views of /schools that belong to the student's own list rather than the catalogue.
const MINE_VIEWS = new Set(['mine', 'portfolio', 'all', 'compare']);

/** The one menu item for this page, so exactly one item is highlighted. */
export function activeNav(path: string, view: string | null): NavItem | undefined {
  if (path === '/schools' || path.startsWith('/schools/')) {
    const mine = path.startsWith('/schools/') || (view != null && MINE_VIEWS.has(view));
    return NAV.find((n) => n.href === (mine ? '/schools?view=mine' : '/schools?view=find'));
  }
  return [...NAV].filter((n) => !n.href.includes('?')).sort((a, b) => b.href.length - a.href.length)
    .find((n) => (n.href === '/' ? path === '/' : path === n.href || path.startsWith(n.href + '/')));
}
