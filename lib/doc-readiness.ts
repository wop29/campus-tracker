// Documents most programs ask for, with how long each usually takes, so students start early. A general guide: each school's own list wins.
export type DocItem = { id: string; name: string; weeks: number; note: string };

const BASE: DocItem[] = [
  { id: 'passport', name: 'Passport valid for at least 6 months after you arrive', weeks: 6, note: 'Renew first if it is close to expiry. Renewal can take weeks.' },
  { id: 'transcripts', name: 'Official transcripts from every university you attended', weeks: 4, note: 'Ask your registrar early. Some need a stamp, a sealed envelope or an e-transcript.' },
  { id: 'degree', name: 'Degree certificate or proof of expected graduation', weeks: 4, note: 'Students still studying can usually send a letter from the registrar.' },
  { id: 'translation', name: 'Sworn translation of documents not in English', weeks: 2, note: 'Indonesian transcripts and certificates usually need a sworn translator. Ask the school if it also wants a legalised copy.' },
  { id: 'english', name: 'English test score (IELTS, TOEFL, PTE or Duolingo)', weeks: 8, note: 'Book early and leave time for a retake. Some schools waive it for English-taught degrees. Check the page.' },
  { id: 'cv', name: 'CV or resume in the school\'s format', weeks: 1, note: 'Keep one master version and trim it for each school.' },
  { id: 'recs', name: 'Recommendation letters', weeks: 6, note: 'Ask your recommenders at least 6 weeks before the deadline, and give them the deadline and a short brief.' },
  { id: 'funds', name: 'Proof of funds (bank statements, sponsor letter or scholarship letter)', weeks: 3, note: 'Needed for the visa. Banks can take time to issue statements, and sponsors need to sign.' },
  { id: 'photos', name: 'Passport-style photos', weeks: 1, note: 'Check the size each country asks for.' },
];
const GRAD_ONLY: DocItem[] = [
  { id: 'gmat', name: 'GMAT or GRE score report sent to each school', weeks: 3, note: 'Pick the schools when you book, or pay for extra score reports. Check each school\'s policy first.' },
  { id: 'essays', name: 'Essays and short answers', weeks: 6, note: 'Start with the school with the earliest deadline, then reuse your answers.' },
  { id: 'work', name: 'Employer details or work verification', weeks: 2, note: 'Some schools ask for a letter or contact. Tell your manager early if so.' },
];
const UNDERGRAD_ONLY: DocItem[] = [
  { id: 'school-reports', name: 'School reports and predicted or final grades', weeks: 4, note: 'Your counselor or teacher sends these. Ask early.' },
  { id: 'sat', name: 'SAT or ACT score report, if the school asks for one', weeks: 3, note: 'Many schools are test optional. Check each school.' },
  { id: 'personal-statement', name: 'Personal statement and supplemental essays', weeks: 6, note: 'Draft one main essay, then adapt it.' },
];
const COUNTRY_EXTRA: Record<string, DocItem[]> = {
  'united kingdom': [{ id: 'tb', name: 'Health checks that your country requires for UK visas', weeks: 4, note: 'Some countries need a tuberculosis test from an approved clinic. Check the UK official page.' }],
  australia: [{ id: 'gte', name: 'Statement about why you want to study in Australia', weeks: 2, note: 'Part of the genuine student requirement. Be specific about your plans.' }],
  'united states': [{ id: 'finance', name: 'Financial certification form for the I-20', weeks: 3, note: 'The school sends the form. You return it with bank statements.' }],
};

/** The list for one student: graduate or undergraduate, plus anything specific to the destination. Sorted longest lead time first. */
export function documentsFor(level: 'grad' | 'undergrad', country: string | null | undefined): DocItem[] {
  const extra = COUNTRY_EXTRA[(country ?? '').trim().toLowerCase()] ?? [];
  return [...BASE, ...(level === 'grad' ? GRAD_ONLY : UNDERGRAD_ONLY), ...extra].sort((a, b) => b.weeks - a.weeks || a.name.localeCompare(b.name));
}

/** The date by which to start a document, given the deadline: deadline minus lead time minus a one-week buffer. */
export function startBy(deadline: Date, weeks: number): Date { return new Date(deadline.getTime() - (weeks + 1) * 7 * 86_400_000); }
