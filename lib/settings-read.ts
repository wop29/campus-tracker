import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * One read of the signed-in user's profile settings, shared by everything that mounts together on a page load
 * (shell, theme, gamification chips, onboarding). Reads within 1.5 seconds reuse the same request; writers call
 * invalidateSettingsRead() so nothing ever reads a value older than its own save.
 */
type Result = { settings: unknown; error: string | null };
let cached: { at: number; p: Promise<Result> } | null = null;
const TTL_MS = 1500;

export function invalidateSettingsRead() { cached = null; }

export function readSettingsRow(sb: SupabaseClient): Promise<Result> {
  const now = Date.now();
  if (cached && now - cached.at < TTL_MS) return cached.p;
  const p: Promise<Result> = Promise.resolve(sb.from('applicant_profiles').select('settings').is('deleted_at', null).maybeSingle())
    .then(({ data, error }) => ({ settings: (data as { settings?: unknown } | null)?.settings ?? null, error: error?.message ?? null }));
  cached = { at: now, p };
  void p.then((r) => { if (r.error && cached?.p === p) cached = null; });
  return p;
}
