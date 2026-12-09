'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import * as Icons from 'lucide-react';
import { Suspense, useState } from 'react';
import { APP_NAME, NAV_GROUPS, NAV_SETTINGS, type NavItem } from '@/lib/constants';
import { activeNav } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { Mascot } from '@/components/mascot';

// One active look for every item, so the highlight always means "you are here".
const ACTIVE = 'border-fun-green bg-fun-green/20 font-extrabold text-ink';

function Item({ n, tile, active, collapsed, onGo }: { n: NavItem; tile: string; active: boolean; collapsed: boolean; onGo: () => void }) {
  const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[n.icon] ?? Icons.Circle;
  return (
    <Link href={n.href} onClick={onGo} title={n.label} aria-current={active ? 'page' : undefined}
      className={cn('flex min-h-11 items-center gap-3 rounded-2xl border-2 px-2 py-1 text-sm transition', collapsed && 'justify-center', active ? ACTIVE : 'border-transparent font-bold text-secondary hover:bg-bg hover:text-ink')}>
      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-on-fun', tile)} aria-hidden><Icon size={17} /></span>
      {!collapsed && <span className="truncate">{n.label}</span>}
    </Link>
  );
}

function Nav({ view, collapsed, onGo }: { view: string | null; collapsed: boolean; onGo: () => void }) {
  const path = usePathname();
  const current = activeNav(path, view)?.href;
  return (
    <>
      <nav className="flex-1 overflow-y-auto p-2" aria-label="Main">
        {NAV_GROUPS.map((g, gi) => (
          <div key={g.id} role="group" aria-label={g.label ?? 'Home'} className={cn('space-y-0.5', gi > 0 && 'mt-4')}>
            {g.label && (collapsed
              ? <hr className="mx-2 mb-2 border-line" aria-hidden />
              : <p className="flex items-center gap-2 px-2 pb-1 text-xs font-extrabold text-ink">
                  <span className={cn('flex h-5 w-5 items-center justify-center rounded-full text-[11px] text-on-fun', g.tile)} aria-hidden>{g.step}</span>
                  {g.label}
                </p>)}
            {(g.items as readonly NavItem[]).map((n) => <Item key={n.href} n={n} tile={g.tile} active={current === n.href} collapsed={collapsed} onGo={onGo} />)}
          </div>
        ))}
      </nav>
      {!collapsed && (
        // Painted books and globe above Settings, like the reference screens. Only on tall screens, never in the way.
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/art/spot/books-globe.webp" alt="" aria-hidden className="pointer-events-none mx-auto hidden w-36 select-none object-contain opacity-95 [@media(min-height:820px)]:block" />
      )}
      <div className="border-t-2 p-2"><Item n={NAV_SETTINGS} tile="border-2 border-line bg-bg !text-ink" active={current === NAV_SETTINGS.href} collapsed={collapsed} onGo={onGo} /></div>
    </>
  );
}

function NavWithView(props: { collapsed: boolean; onGo: () => void }) {
  return <Nav view={useSearchParams().get('view')} {...props} />;
}

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const go = () => setMobileOpen(false);
  return (
    <>
      <button className="btn-3d fixed left-3 top-3 z-40 rounded-2xl border-2 border-b-4 border-fun-green-dark bg-fun-green p-2 text-on-fun md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Icons.Menu size={18} /></button>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-ink/50 md:hidden" onClick={() => setMobileOpen(false)} />}
      <aside className={cn('z-50 flex flex-col border-r-2 bg-surface text-ink transition-all', 'fixed inset-y-0 left-0 w-64 md:static', mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0', collapsed && 'md:w-20')}>
        <div className="flex h-16 items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 items-center gap-2"><Mascot pose="happy" size={collapsed ? 34 : 40} decorative priority />{!collapsed && <span className="truncate text-base font-extrabold">{APP_NAME}</span>}</div>
          <button onClick={() => setCollapsed((c) => !c)} className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl text-secondary hover:bg-bg hover:text-ink md:flex" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <Icons.ChevronsRight size={16} /> : <Icons.ChevronsLeft size={16} />}</button>
        </div>
        <Suspense fallback={<Nav view={null} collapsed={collapsed} onGo={go} />}><NavWithView collapsed={collapsed} onGo={go} /></Suspense>
      </aside>
    </>
  );
}
