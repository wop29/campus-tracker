// Mochi art (public/art). Pure helpers: which picture goes where. All files are square and transparent.
// Kept free of React and path aliases so the tests can import it directly.

export const MASCOT_NAME = 'Mochi';

export const MASCOT_POSES = {
  wave: { src: '/art/mascot/wave.webp', alt: 'Mochi waving hello' },
  thinking: { src: '/art/mascot/thinking.webp', alt: 'Mochi thinking with a pencil' },
  cheer: { src: '/art/mascot/cheer.webp', alt: 'Mochi cheering' },
  sleepy: { src: '/art/mascot/sleepy.webp', alt: 'Mochi napping' },
  checklist: { src: '/art/mascot/checklist.webp', alt: 'Mochi holding a checklist with every box ticked' },
  party: { src: '/art/mascot/party.webp', alt: 'Mochi celebrating with a party popper' },
  search: { src: '/art/mascot/search.webp', alt: 'Mochi looking through a magnifying glass' },
  reading: { src: '/art/mascot/reading.webp', alt: 'Mochi reading a book' },
  happy: { src: '/art/character/face-happy.webp', alt: 'Mochi smiling' },
  surprised: { src: '/art/character/face-surprised.webp', alt: 'Mochi looking surprised' },
  admitted: { src: '/art/result/admitted.webp', alt: 'Mochi opening an acceptance letter, eyes sparkling' },
  waitlisted: { src: '/art/result/waitlisted.webp', alt: 'Mochi waiting patiently with a coffee' },
  'not-admitted': { src: '/art/result/not-admitted.webp', alt: 'Mochi wrapped in a blanket with a warm drink' },
  interview: { src: '/art/result/interview.webp', alt: 'Mochi dressed up in a batik shirt' },
  // Page header poses (Dec 2026 sheet)
  clipboard: { src: '/art/mochi/header-clipboard.webp', alt: 'Mochi holding a clipboard with three ticks' },
  book: { src: '/art/mochi/header-book.webp', alt: 'Mochi hugging an open purple book' },
  magnifier: { src: '/art/mochi/header-magnifier.webp', alt: 'Mochi peering through a magnifying glass' },
  ribbon: { src: '/art/mochi/header-ribbon.webp', alt: 'Mochi holding up a gold ribbon' },
  pencil: { src: '/art/mochi/header-pencil.webp', alt: 'Mochi writing in a notebook' },
  laptop: { src: '/art/mochi/header-laptop.webp', alt: 'Mochi typing on a laptop' },
  // Reactions
  worried: { src: '/art/mochi/react-worried.webp', alt: 'Mochi looking a little worried' },
  pointing: { src: '/art/mochi/react-pointing.webp', alt: 'Mochi pointing helpfully' },
  relieved: { src: '/art/mochi/react-relieved.webp', alt: 'Mochi wiping its forehead, relieved' },
  'proud-stamp': { src: '/art/mochi/react-proud-stamp.webp', alt: 'Mochi holding a stamp high, proud' },
} as const;

/** Small painted spot illustrations for banners and cards. */
export const SPOT_ART = {
  'flag-hill': { src: '/art/spot/flag-hill.webp', alt: 'A pink flag on a small grassy hill' },
  clipboard: { src: '/art/spot/clipboard.webp', alt: 'A clipboard with three ticks and a pencil' },
  'books-globe': { src: '/art/spot/books-globe.webp', alt: 'A stack of books and a small globe on the grass' },
  envelope: { src: '/art/spot/envelope.webp', alt: 'An open envelope with a letter and a gold star' },
} as const;
export type SpotArt = keyof typeof SPOT_ART;

/** Wide header paintings: the scene sits on the right and fades to cream on the left, where the title goes. */
export const HERO_SCENES = {
  'campus-lawn': '/art/scene/hero-campus-lawn.webp',
  'library-steps': '/art/scene/hero-library-steps.webp',
  'city-park': '/art/scene/hero-city-park.webp',
} as const;
export type HeroScene = keyof typeof HERO_SCENES;
export type MascotPose = keyof typeof MASCOT_POSES;
export const isMascotPose = (x: unknown): x is MascotPose => typeof x === 'string' && Object.hasOwn(MASCOT_POSES, x);

export const EMPTY_ART = {
  'no-applications': { src: '/art/empty/no-applications.webp', alt: 'Mochi packing a suitcase, ready to start' },
  'no-essays': { src: '/art/empty/no-essays.webp', alt: 'Mochi writing in a notebook' },
  'all-done': { src: '/art/empty/all-done.webp', alt: 'Mochi in a graduation gown holding a diploma' },
  'saved-schools': { src: '/art/empty/saved-schools.webp', alt: 'Mochi peeking out of an empty bookmark pocket' },
  'saved-scholarships': { src: '/art/empty/saved-scholarships.webp', alt: 'Mochi holding an empty gift box' },
  compare: { src: '/art/empty/compare.webp', alt: 'Mochi between two blank cards, thinking' },
  'nothing-due': { src: '/art/empty/nothing-due.webp', alt: 'Mochi relaxing in a hammock with a warm drink' },
} as const;
export type EmptyArt = keyof typeof EMPTY_ART;

// ------------------------------------------------------------------ checklist icon tiles
export type ReqIcon = 'essay' | 'test-score' | 'english-test' | 'recommendation' | 'resume' | 'transcript' | 'fee' | 'interview' | 'video' | 'deadline';
export const REQ_ICON_LABEL: Record<ReqIcon, string> = {
  essay: 'Essay', 'test-score': 'Test score', 'english-test': 'English test', recommendation: 'Recommendation', resume: 'Resume',
  transcript: 'Transcript', fee: 'Fee', interview: 'Interview', video: 'Video', deadline: 'Deadline',
};
const CATEGORY_ICON: Record<string, ReqIcon> = { essays: 'essay', tests: 'test-score', recommendations: 'recommendation', resume: 'resume', academics: 'transcript' };
/** The icon tile for a checklist item, from its name first (more specific), then its category. null when nothing fits. */
export function reqIconFor(name: string, category?: string | null): ReqIcon | null {
  const n = name.toLowerCase();
  // Most specific first: "Video essay" is a video, "English proficiency" is filed under tests.
  if (/\bvideo\b/.test(n)) return 'video';
  if (/\binterview/.test(n)) return 'interview';
  if (/\bfees?\b/.test(n)) return 'fee';
  if (/\bdeadline/.test(n)) return 'deadline';
  if (/english|toefl|ielts|duolingo|\bpte\b|cambridge/.test(n)) return 'english-test';
  if (/gmat|\bgre\b|\bsat\b|\bact\b|\blsat\b|test score/.test(n)) return 'test-score';
  if (/essay|statement|\bsop\b/.test(n)) return 'essay';
  if (/recommend|reference|referee/.test(n)) return 'recommendation';
  if (/resume|résumé|\bcv\b|curriculum vitae/.test(n)) return 'resume';
  if (/transcript|academic record|marksheet|diploma/.test(n)) return 'transcript';
  return (category && CATEGORY_ICON[category]) || null;
}
export const reqIconSrc = (icon: ReqIcon) => `/art/icon/${icon}.webp`;

// ------------------------------------------------------------------ country stamps
export type Stamp = 'us' | 'uk' | 'canada' | 'australia' | 'europe' | 'asia';
export const STAMP_LABEL: Record<Stamp, string> = { us: 'United States', uk: 'United Kingdom', canada: 'Canada', australia: 'Australia', europe: 'Europe', asia: 'Asia' };
const EXACT: Record<string, Stamp> = {
  'united states': 'us', 'united states of america': 'us', usa: 'us', us: 'us', 'u.s.': 'us', 'u.s.a.': 'us', america: 'us',
  'united kingdom': 'uk', uk: 'uk', 'u.k.': 'uk', 'great britain': 'uk', britain: 'uk', england: 'uk', scotland: 'uk', wales: 'uk', 'northern ireland': 'uk',
  canada: 'canada', australia: 'australia',
};
const EUROPE = ['france', 'spain', 'switzerland', 'germany', 'italy', 'netherlands', 'belgium', 'ireland', 'portugal', 'austria', 'denmark', 'sweden', 'norway',
  'finland', 'poland', 'czech', 'hungary', 'greece', 'luxembourg', 'monaco', 'iceland', 'estonia', 'latvia', 'lithuania', 'slovenia', 'slovakia', 'croatia', 'romania', 'bulgaria', 'europe'];
const ASIA = ['singapore', 'hong kong', 'china', 'japan', 'korea', 'india', 'indonesia', 'malaysia', 'thailand', 'vietnam', 'philippines', 'taiwan', 'macau', 'macao',
  'united arab emirates', 'uae', 'qatar', 'israel', 'saudi', 'pakistan', 'bangladesh', 'sri lanka', 'nepal', 'kazakhstan', 'asia'];
/** Passport stamp for a school country. null when the country is unknown or outside the six stamps. */
export function stampFor(country?: string | null): Stamp | null {
  const c = (country ?? '').trim().toLowerCase();
  if (!c) return null;
  if (EXACT[c]) return EXACT[c];
  if (EUROPE.some((x) => c.includes(x))) return 'europe';
  if (ASIA.some((x) => (x.length <= 3 ? c === x : c.includes(x)))) return 'asia';
  return null;
}
export const stampSrc = (s: Stamp) => `/art/stamp/${s}.webp`;

// ------------------------------------------------------------------ city stamps (passport)
/** Cities with their own ink stamp in public/art/stamp/city. Everything else gets the compass stamp. */
export const CITY_STAMPS = ['adelaide', 'amsterdam', 'ann-arbor', 'atlanta', 'auckland', 'austin', 'barcelona', 'berkeley', 'berlin', 'boston', 'brisbane', 'calgary', 'cambridge-ma', 'cambridge-uk',
  'canberra', 'charlottesville', 'chicago', 'dubai', 'durham', 'edinburgh', 'edmonton', 'evanston', 'fontainebleau', 'hamilton', 'hanover', 'hong-kong', 'ithaca', 'jakarta', 'kingston', 'kuala-lumpur', 'london',
  'lausanne', 'london-on', 'los-angeles', 'manchester', 'melbourne', 'montreal', 'munich', 'new-haven', 'new-york', 'ottawa', 'oxford', 'paris', 'perth', 'philadelphia', 'pittsburgh', 'san-francisco',
  'seattle', 'seoul', 'shanghai', 'singapore', 'stanford', 'sydney', 'tokyo', 'toronto', 'vancouver', 'washington-dc', 'waterloo', 'zurich'] as const;
export type CityStamp = (typeof CITY_STAMPS)[number] | 'generic';
const CITY_ALIAS: Record<string, CityStamp> = {
  'palo alto': 'stanford', 'jouy-en-josas': 'paris', 'hong kong': 'hong-kong', 'new york city': 'new-york', nyc: 'new-york', manhattan: 'new-york', brooklyn: 'new-york', 'washington': 'washington-dc', 'washington, d.c.': 'washington-dc',
  'los angeles': 'los-angeles', 'san francisco': 'san-francisco', 'kuala lumpur': 'kuala-lumpur', 'ann arbor': 'ann-arbor', 'new haven': 'new-haven',
};
/** Passport stamp for a school, from its city ("Boston, MA") and country. Falls back to the compass stamp. */
export function cityStampFor(location?: string | null, country?: string | null): CityStamp {
  const city = (location ?? '').split(',')[0].trim().toLowerCase();
  const c = (country ?? '').toLowerCase();
  if (!city) return 'generic';
  if (city === 'cambridge') return /kingdom|uk|england|britain/.test(c) ? 'cambridge-uk' : 'cambridge-ma';
  if (city === 'london') return /canada/.test(c) ? 'london-on' : 'london';
  if (CITY_ALIAS[city]) return CITY_ALIAS[city];
  const slug = city.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return (CITY_STAMPS as readonly string[]).includes(slug) ? (slug as CityStamp) : 'generic';
}
export const cityStampSrc = (s: CityStamp) => `/art/stamp/city/${s}.webp`;
/** Shown under a stamp: "Boston" from "Boston, MA". */
export const cityName = (location?: string | null) => (location ?? '').split(',')[0].trim();

// ------------------------------------------------------------------ badges and emails
/** Badge id (lib/gamification.ts) to ribbon art. Badges without art keep their icon. */
export const BADGE_ART: Record<string, string> = {
  'first-step': 'first-step', 'profile-pro': 'profile-complete', wordsmith: 'essay-wizard', 'streak-3': 'streak-7', 'streak-7': 'streak-7', 'streak-30': 'streak-7',
  'back-up-crew': 'recommender', submitted: 'submitted', admitted: 'admitted', 'all-ready': 'all-ready',
};
export const badgeArtSrc = (id: string): string | null => (BADGE_ART[id] ? `/art/badge/${BADGE_ART[id]}.webp` : null);

export type EmailSticker = 'nudge' | 'deadline-week' | 'result-soon' | 'milestone';
export const EMAIL_STICKER_ALT: Record<EmailSticker, string> = {
  nudge: 'Mochi peeking in to say hello', 'deadline-week': 'Mochi with a checklist and a calendar', 'result-soon': 'Mochi cheering with pom-poms', milestone: 'Mochi holding a trophy',
};
export function emailStickerFor(kind: 'nudge' | 'deadline_week' | 'result_soon' | 'celebration'): EmailSticker {
  return ({ nudge: 'nudge', deadline_week: 'deadline-week', result_soon: 'result-soon', celebration: 'milestone' } as const)[kind];
}
