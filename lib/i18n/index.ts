/**
 * Bahasa Indonesia / English. The English text itself is the key, so a line that has no Bahasa yet simply shows
 * in English. `id.json` comes from the copy sheet (English beside Bahasa) and is regenerated when the sheet changes.
 * Placeholders are written `{name}` in the English key and filled from `vars`.
 */
import ID from './id.json' with { type: 'json' };
import EXTRA from './id-extra.json' with { type: 'json' };

export type Lang = 'en' | 'id';
export const LANGS: Lang[] = ['id', 'en'];
export const LANG_COOKIE = 'cq-lang';
const DICT: Record<string, string> = { ...(ID as Record<string, string>), ...(EXTRA as Record<string, string>) };

export function isLang(v: unknown): v is Lang { return v === 'en' || v === 'id'; }

/** The language for a visitor with no saved choice: Bahasa when the browser prefers Indonesian. */
export function langFromAcceptLanguage(header: string | null | undefined): Lang {
  if (!header) return 'en';
  const first = header.split(',').map((p) => p.trim().split(';')[0].toLowerCase()).find(Boolean) ?? '';
  return first.startsWith('id') || first.startsWith('ms') ? 'id' : 'en';
}

export function translate(lang: Lang, en: string, vars?: Record<string, string | number>): string {
  let out = lang === 'id' ? (DICT[en] ?? en) : en;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/** True when a Bahasa line exists for this English text (used by tests and the copy check). */
export function hasTranslation(en: string): boolean { return en in DICT; }
