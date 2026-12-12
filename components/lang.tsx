'use client';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LANG_COOKIE, translate, type Lang } from '@/lib/i18n';
import { supabaseBrowser } from '@/lib/supabase/client';
import { saveSettingsPatch } from '@/lib/settings';
import { cn } from '@/lib/utils';

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (en: string, vars?: Record<string, string | number>) => string };
const LangCtx = createContext<Ctx>({ lang: 'en', setLang: () => {}, t: (en, vars) => translate('en', en, vars) });

export function LangProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);
  const router = useRouter();
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    // A year-long cookie so the server renders the right language on the next visit, then the account copy so it
    // follows the student to other devices. A signed-out visitor just keeps the cookie.
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = l;
    try { localStorage.setItem(LANG_COOKIE, l); } catch { /* private mode */ }
    void (async () => {
      try {
        const sb = supabaseBrowser();
        const { data } = await sb.auth.getUser();
        if (data.user) await saveSettingsPatch(sb, { lang: l });
      } catch { /* the cookie is enough */ }
    })();
    router.refresh();
  }, [router]);
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (en, vars) => translate(lang, en, vars) }), [lang, setLang]);
  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export function useLang() { return useContext(LangCtx); }
export function useT() { return useContext(LangCtx).t; }

/** ID | EN pill for the top bar and the signed-out pages. */
export function LangToggle({ className }: { className?: string }) {
  const { lang, setLang, t } = useLang();
  return (
    <div role="group" aria-label={t('Language')} className={cn('inline-flex shrink-0 rounded-full border-2 border-border bg-surface p-0.5 text-xs font-extrabold', className)}>
      {(['id', 'en'] as Lang[]).map((l) => (
        <button key={l} type="button" aria-pressed={lang === l} onClick={() => lang !== l && setLang(l)}
          title={l === 'id' ? t('Switch to Bahasa Indonesia') : t('Switch to English')}
          className={cn('min-h-9 min-w-10 rounded-full px-2.5 transition', lang === l ? 'bg-fun-green text-on-fun' : 'text-secondary hover:text-ink')}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
