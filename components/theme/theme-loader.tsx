'use client';
import { readSettingsRow } from '@/lib/settings-read';
import { useEffect, useLayoutEffect } from 'react';
import { supabaseBrowser, supabaseConfigured } from '@/lib/supabase/client';
import { DEFAULT_THEME, applyTheme, isThemeId, readThemeCookie, writeThemeCookie } from './themes';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Renders nothing. Applies the cookie hint immediately, then (when `fromDb`) reads the saved theme from
 * applicant_profiles.settings.theme and applies it. A failed read keeps whatever is already applied.
 */
export function ThemeLoader({ fromDb = true }: { fromDb?: boolean }) {
  useIsoLayoutEffect(() => { applyTheme(readThemeCookie() ?? DEFAULT_THEME); }, []);
  useEffect(() => {
    if (!fromDb || !supabaseConfigured()) return;
    let cancelled = false;
    const sb = supabaseBrowser();
    void (async () => {
      try {
        const { settings, error } = await readSettingsRow(sb);
        if (error || cancelled) return;
        const t = (settings as Record<string, unknown> | null)?.theme;
        if (isThemeId(t)) { applyTheme(t); writeThemeCookie(t); }
      } catch { /* keep current theme */ }
    })();
    return () => { cancelled = true; };
  }, [fromDb]);
  return null;
}
