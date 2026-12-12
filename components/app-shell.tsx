'use client';
import { T } from '@/components/t';
import { readSettingsRow } from '@/lib/settings-read';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sidebar, TabBar } from '@/components/sidebar';
import { HeaderExtras } from '@/components/header-extras';
import { ToastProvider } from '@/components/toast';
import { ConfirmHost } from '@/components/confirm';
import { supabaseBrowser, supabaseConfigured } from '@/lib/supabase/client';
import { Button, Loading } from '@/components/ui';
import { Mascot } from '@/components/mascot';
import { ThemeLoader } from '@/components/theme/theme-loader';
import { parseOnboarding } from '@/lib/onboarding';
import { ONBOARDING_DONE_EVENT } from '@/components/onboarding/data';
import { APP_NAME } from '@/lib/constants';
import { activeNav } from '@/lib/nav';
import { useLang } from '@/components/lang';
import { isLang, LANG_COOKIE } from '@/lib/i18n';
import { syncEventNotifications } from '@/lib/events-sync';
import { NOTIFICATIONS_CHANGED } from '@/lib/notifications';

const WELCOME = '/welcome';

/** Email and Sign out live in one small menu, so the header stays about the student's work. */
function AccountMenu({ email, onSignOut }: { email: string | null; onSignOut: () => void }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const initial = (email ?? '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="true" aria-expanded={open} aria-label={t('Account menu')}
        className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-fun-green-dark bg-fun-green text-sm font-extrabold text-on-fun">{initial}</button>
      {open && (
        <div className="absolute right-0 z-40 mt-1 w-64 rounded-2xl border-2 bg-surface p-3 shadow-xl" role="region" aria-label={t('Account')}>
          <p className="truncate text-xs text-secondary">{t('Signed in as')}</p>
          <p className="truncate text-sm font-bold">{email ?? t('Your account')}</p>
          <Button variant="secondary" size="sm" className="mt-3 min-h-11 w-full" onClick={onSignOut}>{t('Sign out')}</Button>
        </div>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [email, setEmail] = useState<string | null>(null);
  // null while we check; true sends the user to the first-run welcome until they finish or skip it.
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean | null>(null);
  const configured = supabaseConfigured();
  const { t, setLang } = useLang();
  useEffect(() => {
    if (!configured) return;
    const sb = supabaseBrowser();
    void sb.auth.getUser().then(async ({ data }) => {
      if (!data.user) { router.replace('/login'); return; }
      setEmail(data.user.email ?? null);
      // First login: create the school research list (names only, no statistics).
      const { count } = await sb.from('schools').select('id', { count: 'exact', head: true });
      if (!count) await sb.rpc('seed_my_schools');
      // First run: send new users to the short welcome. A failed read never locks anyone out.
      try {
        const { settings, error } = await readSettingsRow(sb);
        // A language saved on another device applies here too, unless this browser already chose one.
        const saved = (settings as Record<string, unknown> | null)?.lang;
        if (isLang(saved) && !document.cookie.includes(`${LANG_COOKIE}=`)) setLang(saved);
        setNeedsOnboarding(error ? false : !parseOnboarding(settings).done);
        // Event reminders, recordings and feedback requests reach the bell when the app opens, at most every 10 minutes.
        const lastSync = Number(sessionStorage.getItem('cq-event-sync') ?? 0);
        if (Date.now() - lastSync > 600_000) {
          sessionStorage.setItem('cq-event-sync', String(Date.now()));
          const lang = isLang(saved) ? saved : (document.documentElement.lang === 'id' ? 'id' : 'en');
          void syncEventNotifications(sb, lang).then((n) => { if (n) window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED)); }).catch(() => {});
        }
      } catch { setNeedsOnboarding(false); }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured, router]);
  useEffect(() => {
    const done = () => setNeedsOnboarding(false);
    window.addEventListener(ONBOARDING_DONE_EVENT, done);
    return () => window.removeEventListener(ONBOARDING_DONE_EVENT, done);
  }, []);
  useEffect(() => {
    if (needsOnboarding && pathname !== WELCOME) router.replace(WELCOME);
  }, [needsOnboarding, pathname, router]);
  // Each page gets its own tab title, so students with many tabs open can find the right one.
  useEffect(() => {
    const titleNow = () => {
      const item = activeNav(pathname, new URLSearchParams(window.location.search).get('view'));
      return item ? `${t(item.label)} · ${APP_NAME}` : APP_NAME;
    };
    const apply = () => { const t = titleNow(); if (document.title !== t) document.title = t; };
    apply();
    const obs = new MutationObserver(apply);
    obs.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => obs.disconnect();
  }, [pathname, t]);
  const onWelcome = pathname === WELCOME;
  if (!configured) {
    return (
      <div className="mx-auto max-w-xl p-10"><ThemeLoader fromDb={false} /><Mascot pose="thinking" size={96} priority /><h1 className="text-2xl font-extrabold"><T>{"Setup required"}</T></h1>
        <p className="mt-2 text-sm text-secondary"><T>{"Supabase is not configured. Copy"}</T>{" "}<code>.env.example</code> to <code>.env.local</code><T>{", set"}</T>{" "}<code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code><T>{", run the SQL in"}</T>{" "}<code>supabase/migrations</code><T>{", then restart. See README.md."}</T></p></div>
    );
  }
  if (onWelcome) {
    return (
      <ToastProvider>
        <ThemeLoader />
        <main className="flex min-h-screen overflow-auto bg-bg">{children}</main>
        <ConfirmHost />
      </ToastProvider>
    );
  }
  return (
    <ToastProvider>
      <ThemeLoader />
      <div className="flex h-dvh">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="m-2 mb-0 flex h-14 shrink-0 items-center gap-2 rounded-2xl sm:m-3 sm:mb-0 sm:gap-3 border-2 bg-surface px-3 pl-14 shadow-[0_3px_0_var(--color-border)] md:pl-4">
            <HeaderExtras />
            <AccountMenu email={email} onSignOut={async () => { // Only this device: someone else using the same account elsewhere stays signed in.
              await supabaseBrowser().auth.signOut({ scope: 'local' }); router.replace('/login'); }} />
          </header>
          <main className="flex-1 overflow-auto px-[clamp(0.75rem,2.2vw,1.5rem)] pb-24 pt-[clamp(0.75rem,2vw,1.5rem)] md:pb-6"><div key={pathname} className="page-in @container mx-auto max-w-[1600px]">{needsOnboarding === true && pathname !== WELCOME ? <Loading label={t('Getting things ready...')} /> : children}</div></main>
          <ConfirmHost />
        </div>
        <TabBar />
      </div>
    </ToastProvider>
  );
}
