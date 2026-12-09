import { NAV, type NavItem } from './constants.ts';

/** The one menu item for this page, so exactly one item is highlighted. */
export function activeNav(path: string, view: string | null): NavItem | undefined {
  // Every universities page (find, saved, compare, one school) lives under Find universities: My list was folded into it.
  if (path === '/schools' || path.startsWith('/schools/')) return NAV.find((n) => n.href === '/schools?view=find');
  void view;
  return [...NAV].filter((n) => !n.href.includes('?')).sort((a, b) => b.href.length - a.href.length)
    .find((n) => (n.href === '/' ? path === '/' : path === n.href || path.startsWith(n.href + '/')));
}
