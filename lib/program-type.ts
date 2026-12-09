/**
 * What kind of program something is, read from its name and degree type: "MBA, full-time", "MBA, dual degree (with
 * Law)", "Master's in business analytics". Every MBA option starts with "MBA" and every master's with "Master's",
 * so the one Program type list keeps each family together. A master's can sit in two subjects (NUS Marketing
 * Analytics is marketing and analytics).
 */
export type ProgramType =
  | 'mba-full' | 'mba-part' | 'mba-online' | 'mba-exec' | 'mba-deferred' | 'mba-special' | 'mba-dual'
  | 'ms-mgmt' | 'ms-analytics' | 'ms-finance' | 'ms-accounting' | 'ms-marketing' | 'ms-econ' | 'ms-ops' | 'ms-entre' | 'ms-sustain' | 'ms-health' | 'ms-tech' | 'ms-other'
  | 'pro' | 'research' | 'other';
export type DualWith = 'law' | 'health' | 'policy' | 'tech' | 'education';

export const PROGRAM_TYPE_LABEL: Record<ProgramType, string> = {
  'mba-full': 'MBA, full-time', 'mba-part': 'MBA, part-time', 'mba-online': 'MBA, online', 'mba-exec': 'MBA, executive', 'mba-deferred': 'MBA, deferred',
  'mba-special': 'MBA, specialised', 'mba-dual': 'MBA, dual degree',
  'ms-mgmt': "Master's in management", 'ms-analytics': "Master's in business analytics", 'ms-finance': "Master's in finance", 'ms-accounting': "Master's in accounting",
  'ms-marketing': "Master's in marketing", 'ms-econ': "Master's in economics", 'ms-ops': "Master's in operations and supply chain", 'ms-entre': "Master's in entrepreneurship and innovation",
  'ms-sustain': "Master's in sustainability and social impact", 'ms-health': "Master's in health care management", 'ms-tech': "Master's in technology and information systems",
  'ms-other': "Master's, other specialised", pro: "Master's for experienced professionals", research: "Research master's", other: 'Other program',
};
/** One line under each label in the dropdown, for anyone new to the words. */
export const PROGRAM_TYPE_HINT: Partial<Record<ProgramType, string>> = {
  'mba-full': 'Study full-time for one or two years', 'mba-part': 'Keep working; classes on evenings or weekends', 'mba-online': 'Mostly online',
  'mba-exec': 'For senior managers, mostly weekends', 'mba-deferred': 'Apply in your final year of college, start after working 2 to 4 years',
  'mba-special': 'An MBA built around one industry', 'mba-dual': 'An MBA plus a second degree, earned together',
  pro: 'One year, for people with about 8 or more years of work',
};
export const DUAL_LABEL: Record<DualWith, string> = { law: 'Law', health: 'Medicine and health', policy: 'Public policy and international affairs', tech: 'Engineering, tech and science', education: 'Education and social work' };
export const PROGRAM_TYPE_ORDER = Object.keys(PROGRAM_TYPE_LABEL) as ProgramType[];

export type ProgramKind = { types: ProgramType[]; dualWith: DualWith | null; oneYear: boolean; doubleDegree: boolean };

/** Programs taken out of the list on purpose (Yale MAM is only for people who already hold an MBA). */
export function hiddenProgram(school: string, name: string): boolean {
  return /yale/i.test(school) && /advanced management/i.test(name);
}

export function classifyProgram(name: string, degree: string | null): ProgramKind {
  const t = name.toLowerCase();
  const oneYear = /one-year|1-year|\bone year\b|\(nyc, one-year\)|accelerated/.test(t);
  const doubleDegree = /double degree|\+ cems|cems mim|x-hec|dual/.test(t) && degree !== 'mba';
  if (degree === 'mba') {
    let dualWith: DualWith | null = null;
    if (/\bjd\b|law school|\blaw\b/.test(t)) dualWith = 'law';
    else if (/\bmd\b|dmd|gphap|medicine|medical/.test(t)) dualWith = 'health';
    else if (/mpp|mpa|international relations|lauder|international studies|public policy/.test(t)) dualWith = 'policy';
    else if (/mpcs|computer science|electrical|engineering|biotech|\bmmm\b|design innovation|mbai|\blgo\b|e-iper|environment and resources/.test(t)) dualWith = 'tech';
    else if (/education|\bssa\b|social work/.test(t)) dualWith = 'education';
    const type: ProgramType = dualWith ? 'mba-dual'
      : /business fellows|evening|weekend|part-time|fully employed|professional mba|promba|flex/.test(t) ? 'mba-part'
      : /2\+2|scholars|\bearly\b|future leaders|future tech leaders|silver scholars|deferred/.test(t) ? 'mba-deferred'
      : /online/.test(t) ? 'mba-online'
      : /executive|\bemba\b/.test(t) ? 'mba-exec'
      : /finance mba|luxury|technology and entrepreneurship/.test(t) ? 'mba-special'
      : 'mba-full';
    return { types: [type], dualWith, oneYear: type === 'mba-full' && oneYear, doubleDegree: false };
  }
  if (degree !== 'masters') return { types: ['other'], dualWith: null, oneYear, doubleDegree };
  if (/msx|sloan masters|advanced management/.test(t)) return { types: ['pro'], dualWith: null, oneYear: true, doubleDegree };
  if (/research in management/.test(t)) return { types: ['research'], dualWith: null, oneYear, doubleDegree };
  const types: ProgramType[] = [];
  const add = (k: ProgramType, re: RegExp) => { if (re.test(t) && !types.includes(k)) types.push(k); };
  add('ms-health', /health/);
  add('ms-analytics', /analytic|\bmban\b|\bmsqm\b|\bmqm\b|data science|data &/);
  add('ms-accounting', /accounting|\bmacc\b|msafa/);
  add('ms-marketing', /marketing/);
  add('ms-finance', /financ|\bmfin\b|\bmif\b|msqf|\bmfe\b|fintech/);
  add('ms-econ', /economics/);
  add('ms-ops', /supply chain|operations|programme management|system design/);
  add('ms-entre', /entrepreneur|innovation|family business/);
  add('ms-sustain', /sustainab|social innovation|climate/);
  add('ms-tech', /information|cyber|technology policy/);
  add('ms-other', /hospitality|real estate|media|droit|llm|human capital/);
  // Economics alone is its own subject; "applied economics and management" is a management degree.
  if (types.includes('ms-econ') && /management/.test(t) && !/financ/.test(t)) types.splice(types.indexOf('ms-econ'), 1);
  // Social innovation is sustainability, not entrepreneurship.
  if (types.includes('ms-sustain') && types.includes('ms-entre') && /social/.test(t)) types.splice(types.indexOf('ms-entre'), 1);
  if (/manag|\bmim\b|\bmms\b|\bmm\b|grande/.test(t) && (types.length === 0 || /cems|master in management|masters in management|msc in management|mpaa|applied economics/.test(t))) types.unshift('ms-mgmt');
  return { types: types.length ? types : ['ms-mgmt'], dualWith: null, oneYear, doubleDegree };
}

/** The short label shown on a program card: "MBA, dual degree with Law", plus small extras. */
export function programKindLabel(k: ProgramKind): { main: string; extras: string[] } {
  const main = k.types[0] === 'mba-dual' && k.dualWith ? `MBA, dual degree with ${DUAL_LABEL[k.dualWith]}` : PROGRAM_TYPE_LABEL[k.types[0]];
  const extras = [...k.types.slice(1).map((x) => PROGRAM_TYPE_LABEL[x].replace(/^Master's in /, 'also ')), ...(k.oneYear ? ['One year'] : []), ...(k.doubleDegree ? ['Double degree'] : [])];
  return { main, extras };
}
