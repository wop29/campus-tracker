// Starting points for a new essay: the student's own drafts for other schools that answer a similar question.
// Pure logic. Tested in tests/essay-reuse.test.ts.

export const THEMES = {
  goals: { label: 'career goals', re: /\b(career|goals?|aspirations?|post-?mba|short[- ]term|long[- ]term|professional (?:goal|aspiration)|dream job)\b/i },
  why: { label: 'why this school', re: /\bwhy (?:this|our|the)?\s*(?:school|program|mba|[A-Z][a-z]+)\b|\bfit\b|\bcontribute\b|\bcommunity\b|\benhance\b/i },
  leadership: { label: 'leadership', re: /\blead(?:er|ers|ership|ing)?\b|\binvest in others\b|\bteam\b/i },
  challenge: { label: 'a challenge', re: /\bchalleng\w*|\bsetback\b|\bfail\w*|\bobstacle\b|\bdifficult\w*/i },
  personal: { label: 'who you are', re: /\bmatters most\b|\bintroduce yourself\b|\bwho you are\b|\bpersonal\b|\bcuriosity\b|\byour (?:life )?story\b|\btable of contents\b/i },
} as const;
export type Theme = keyof typeof THEMES;

export function themesOf(text: string | null | undefined): Theme[] {
  const t = text ?? '';
  return (Object.keys(THEMES) as Theme[]).filter((k) => THEMES[k].re.test(t));
}

export type ReuseEssay = { id: string; title: string; prompt: string | null; draft: string; words: number; school: string; updated_at?: string | null };
export type ReuseMatch = ReuseEssay & { shared: Theme[] };

/** Other essays with a real draft (40+ words) that share a theme with this one, best first: more shared themes, then longer, then newer. */
export function similarEssays(target: { id: string; title: string; prompt: string | null }, others: ReuseEssay[], limit = 3): ReuseMatch[] {
  const mine = themesOf(`${target.title} ${target.prompt ?? ''}`);
  if (!mine.length) return [];
  return others
    .filter((e) => e.id !== target.id && e.words >= 40)
    .map((e) => ({ ...e, shared: themesOf(`${e.title} ${e.prompt ?? ''}`).filter((t) => mine.includes(t)) }))
    .filter((e) => e.shared.length > 0)
    .sort((a, b) => b.shared.length - a.shared.length || b.words - a.words || String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')))
    .slice(0, limit);
}
