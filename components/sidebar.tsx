'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import * as Icons from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { APP_NAME, NAV_GROUPS, NAV_SETTINGS, type NavItem } from '@/lib/constants';
import { activeNav } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { Mascot } from '@/components/mascot';
import { useT } from '@/components/lang';

// One active look for every item, so the highlight always means "you are here".
const ACTIVE = 'bg-fun-green/25 font-extrabold text-heading shadow-[inset_0_0_0_2px_color-mix(in_srgb,var(--color-fun-green)_45%,transparent)]';

function Item({ n, tile, active, collapsed, onGo }: { n: NavItem; tile: string; active: boolean; collapsed: boolean; onGo: () => void }) {
  const t = useT();
  const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[n.icon] ?? Icons.Circle;
  return (
    <Link href={n.href} onClick={onGo} title={t(n.label)} aria-current={active ? 'page' : undefined}
      className={cn('group flex min-h-12 items-center gap-3 rounded-2xl px-2.5 py-1.5 text-[15px] transition', collapsed && 'justify-center', active ? ACTIVE : 'font-bold text-heading hover:bg-surface hover:shadow-sm')}>
      <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform group-hover:scale-110', tile)} aria-hidden><Icon size={19} /></span>
      {!collapsed && <span className="truncate">{t(n.label)}</span>}
    </Link>
  );
}

function Nav({ view, collapsed, onGo }: { view: string | null; collapsed: boolean; onGo: () => void }) {
  const t = useT();
  const path = usePathname();
  const current = activeNav(path, view)?.href;
  return (
    <>
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label={t('Main')}>
        {NAV_GROUPS.map((g, gi) => (
          <div key={g.id} role="group" aria-label={t(g.label ?? 'Home')} className={cn('space-y-1', gi > 0 && 'mt-6')}>
            {g.label && (collapsed
              ? <hr className="mx-2 mb-2 border-line" aria-hidden />
              : <p className="px-3 pb-1.5 text-xs font-extrabold uppercase tracking-wider text-heading">{t(g.label)}</p>)}
            {(g.items as readonly NavItem[]).map((n) => <Item key={n.href} n={n} tile={g.tile} active={current === n.href} collapsed={collapsed} onGo={onGo} />)}
          </div>
        ))}
      </nav>
      {!collapsed && (
        // Painted books and globe above Settings, like the reference screens. Hidden on short screens so the menu never scrolls for it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/art/spot/books-globe.webp" alt="" aria-hidden className="pointer-events-none -mb-2 ml-2 hidden w-44 select-none object-contain [@media(min-height:640px)]:block" />
      )}
      <div className="p-3 pt-0">
        <div className="rounded-2xl bg-surface shadow-[0_4px_14px_-6px_rgb(42_27_92/0.25)]"><Item n={NAV_SETTINGS} tile="bg-bg text-heading border-2 border-line/40" active={current === NAV_SETTINGS.href} collapsed={collapsed} onGo={onGo} /></div>
      </div>
    </>
  );
}

function NavWithView(props: { collapsed: boolean; onGo: () => void }) {
  return <Nav view={useSearchParams().get('view')} {...props} />;
}

/** True while the window is mid-sized (tablet up to `px`), updated live as the window is resized. Phones use the drawer, which always shows labels. */
function useNarrower(px: number) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: 768px) and (max-width: ${px - 1}px)`);
    const on = () => setNarrow(mq.matches);
    on(); mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [px]);
  return narrow;
}

/** The five places students open most, as a tab bar along the bottom on phones. Everything else stays in the menu. */
const TABS = [
  { href: '/journey', label: 'Journey', icon: Icons.Map },
  { href: '/', label: 'To-do', icon: Icons.ListChecks },
  { href: '/schools?view=find', label: 'Find', icon: Icons.Search },
  { href: '/applications', label: 'Apply', icon: Icons.Send },
  { href: '/events', label: 'Events', icon: Icons.CalendarDays },
] as const;
function TabBarInner({ view }: { view: string | null }) {
  const tr = useT();
  const current = activeNav(usePathname(), view)?.href;
  return (
    <nav aria-label={tr('Quick links')} className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-border/70 bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {TABS.map((t) => {
          const on = current === t.href;
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={on ? 'page' : undefined} className={cn('flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold transition', on ? 'text-heading' : 'text-secondary')}>
                <span className={cn('flex h-8 w-12 items-center justify-center rounded-full transition', on && 'bg-fun-green/30')} aria-hidden><t.icon size={20} /></span>
                {tr(t.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
function TabBarWithView() { return <TabBarInner view={useSearchParams().get('view')} />; }
export function TabBar() { return <Suspense fallback={<TabBarInner view={null} />}><TabBarWithView /></Suspense>; }

export function Sidebar() {
  const t = useT();
  // The menu narrows to icons on its own when the window gets mid-sized, so the page keeps its room.
  // A tap on the arrow overrides that until the window crosses the size again.
  const narrow = useNarrower(1200);
  const [choice, setChoice] = useState<boolean | null>(null);
  useEffect(() => { setChoice(null); }, [narrow]);
  const collapsed = choice ?? narrow;
  const setCollapsed = (f: (c: boolean) => boolean) => setChoice(f(collapsed));
  const [mobileOpen, setMobileOpen] = useState(false);
  const go = () => setMobileOpen(false);
  return (
    <>
      <button className="btn-3d fixed left-3 top-3 z-40 rounded-2xl border-2 border-b-4 border-fun-green-dark bg-fun-green p-2 text-on-fun md:hidden" onClick={() => setMobileOpen(true)} aria-label={t('Open navigation')}><Icons.Menu size={18} /></button>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-ink/50 md:hidden" onClick={() => setMobileOpen(false)} />}
      <aside className={cn('z-50 flex flex-col border-r-2 border-border/70 bg-gradient-to-b from-surface via-bg to-bg text-ink transition-all', 'fixed inset-y-0 left-0 w-64 md:static', mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0', collapsed && 'md:w-20')}>
        <div className={cn('flex items-center justify-between gap-2 border-b-2 border-border/60 px-3', collapsed ? 'md:h-auto md:flex-col md:py-2 h-20' : 'h-20')}>
          <div className="flex min-w-0 shrink-0 items-center gap-2"><Mascot pose="happy" size={collapsed ? 38 : 52} decorative priority className="mochi-idle" />{!collapsed && <span className="font-display text-2xl font-bold leading-[0.95] text-heading">{APP_NAME.split(' ').map((w) => <span key={w} className="block">{w}</span>)}</span>}</div>
          <button onClick={() => setCollapsed((c) => !c)} className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl text-secondary hover:bg-bg hover:text-ink md:flex" aria-label={t(collapsed ? 'Expand sidebar' : 'Collapse sidebar')}>{collapsed ? <Icons.ChevronsRight size={16} /> : <Icons.ChevronsLeft size={16} />}</button>
        </div>
        <Suspense fallback={<Nav view={null} collapsed={collapsed} onGo={go} />}><NavWithView collapsed={collapsed} onGo={go} /></Suspense>
      </aside>
    </>
  );
}
