/**
 * Where a student goes to fill in the application form for a program.
 *
 * Order: the program's own application form link (researched), then a shared
 * application system (Common App, UCAS, OUAC and the Australian/HK centres), then
 * the school's how-to-apply / deadlines page, then the program page.
 */
import { safeUrl } from './programs.ts';

export type ApplyLink = { url: string; kind: 'form' | 'platform' | 'page'; platform: string | null; exact: boolean };

const PLATFORMS: { match: RegExp; name: string; url: string }[] = [
  { match: /common\s*app/i, name: 'Common App', url: 'https://apply.commonapp.org' },
  { match: /coalition/i, name: 'Coalition', url: 'https://www.coalitionforcollegeaccess.org' },
  { match: /\bucas\b/i, name: 'UCAS', url: 'https://www.ucas.com/apply' },
  { match: /\bouac\b/i, name: 'OUAC', url: 'https://www.ouac.on.ca' },
  { match: /\buac\b/i, name: 'UAC', url: 'https://www.uac.edu.au' },
  { match: /\bvtac\b/i, name: 'VTAC', url: 'https://vtac.edu.au' },
  { match: /\bqtac\b/i, name: 'QTAC', url: 'https://www.qtac.edu.au' },
  { match: /\btisc\b/i, name: 'TISC', url: 'https://www.tisc.edu.au' },
  { match: /\bsatac\b/i, name: 'SATAC', url: 'https://www.satac.edu.au' },
  { match: /\bjupas\b/i, name: 'JUPAS', url: 'https://www.jupas.edu.hk' },
];

export function platformOf(system: string | null | undefined) {
  if (!system) return null;
  // A school's own portal ("Direct") wins over a shared system listed beside it only when nothing shared is named.
  return PLATFORMS.find((p) => p.match.test(system)) ?? null;
}

export function applyLink(input: {
  apply_url?: unknown; application_system?: string | null; deadlines_url?: string | null; program_url?: string | null;
}): ApplyLink | null {
  const own = safeUrl(input.apply_url);
  if (own) return { url: own, kind: 'form', platform: null, exact: true };
  const pf = platformOf(input.application_system);
  if (pf) return { url: pf.url, kind: 'platform', platform: pf.name, exact: true };
  const how = safeUrl(input.deadlines_url) ?? safeUrl(input.program_url);
  if (how) return { url: how, kind: 'page', platform: null, exact: false };
  return null;
}
