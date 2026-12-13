// Short, plain notes on the student visa and working after study, per destination. These are summaries, not legal advice:
// rules change, so every note links to the official page and shows when it was last reviewed.
export const VISA_REVIEWED = 'Nov 2026';
export type VisaNote = { country: string; visa: string; work: string; link: string | null; linkLabel: string };

const NOTES: VisaNote[] = [
  { country: 'United States', visa: 'F-1 student visa. The school sends an I-20 after you accept the offer and show enough funds. Then you pay the SEVIS fee and book a visa interview.', work: 'Limited on-campus work during study. After graduation, Optional Practical Training (OPT) allows work in your field, and STEM degrees can qualify for an extension.', link: 'https://studyinthestates.dhs.gov', linkLabel: 'Study in the States (official)' },
  { country: 'United Kingdom', visa: 'The school issues a CAS (Confirmation of Acceptance for Studies). You also need to show proof of funds and pay the health surcharge.', work: 'A post-study work route (Graduate Route) exists, but its length has been under review. Check the official page for the current length.', link: 'https://www.gov.uk/student-visa', linkLabel: 'UK student visa (official)' },
  { country: 'Canada', visa: 'Study permit. You need a letter of acceptance and proof of funds, and sometimes a provincial attestation letter.', work: 'A post-graduation work permit may be available depending on the school and program. Check that the school is on the eligible list.', link: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada.html', linkLabel: 'Study in Canada (official)' },
  { country: 'Australia', visa: 'Student visa (subclass 500). You need a confirmation of enrolment, health cover for students and a statement showing you are a genuine student.', work: 'A temporary graduate visa may allow work after study. Length depends on the degree and current rules.', link: 'https://immi.homeaffairs.gov.au', linkLabel: 'Australian Home Affairs (official)' },
  { country: 'Singapore', visa: 'Student\'s Pass. The school starts the application for you after you accept the offer.', work: 'Work options after study are limited and depend on the pass and job. Check the official page.', link: 'https://www.ica.gov.sg', linkLabel: 'ICA Singapore (official)' },
  { country: 'France', visa: 'Long-stay student visa. Many applicants apply through Campus France before the visa step.', work: 'A residence permit for job search after a master\'s degree may be available. Check the official page.', link: 'https://www.campusfrance.org', linkLabel: 'Campus France (official)' },
  { country: 'Spain', visa: 'Student visa from the Spanish consulate after you have an offer, proof of funds and health insurance.', work: 'Rules for working after study differ by program. Check the official page.', link: 'https://www.exteriores.gob.es', linkLabel: 'Spanish foreign ministry (official)' },
  { country: 'Switzerland', visa: 'National (D) visa and then a residence permit. The school or canton often helps, and proof of funds is strict.', work: 'Staying to work after study is limited. Check the official page.', link: 'https://www.sem.admin.ch', linkLabel: 'Swiss migration office (official)' },
  { country: 'Hong Kong', visa: 'Student entry visa. The university usually applies on your behalf after you accept.', work: 'Some graduates can stay to look for work. Check the official page.', link: 'https://www.immd.gov.hk', linkLabel: 'HK Immigration (official)' },
  { country: 'China', visa: 'X1 or X2 student visa, based on an admission notice from the university.', work: 'Working after study is limited. Check with the embassy.', link: null, linkLabel: '' },
];

export function visaFor(country: string | null | undefined): VisaNote | null {
  if (!country) return null;
  const c = country.trim().toLowerCase();
  const alias: Record<string, string> = { usa: 'united states', us: 'united states', uk: 'united kingdom', 'hong kong sar': 'hong kong', prc: 'china' };
  const key = alias[c] ?? c;
  return NOTES.find((n) => n.country.toLowerCase() === key) ?? null;
}
