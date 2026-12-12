/** The product name shown to users. */
export const APP_NAME = 'Campus Quest';
export const APP_TAGLINE = 'Find universities and keep every application on track';
/** AI Coach and Interview Practice are switched off for now (pages redirect, nothing links to them). Flip to bring their prompts back. */
export const COACH_AND_INTERVIEW_ENABLED = false;

export const STAGES = ['researching','shortlisted','preparing','ready','submitted','interview_invited','interview_scheduled','interview_completed','waitlisted','admitted','rejected','withdrawn'] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = {
  researching: 'Researching', shortlisted: 'Shortlisted', preparing: 'Preparing', ready: 'Ready for submission', submitted: 'Submitted',
  interview_invited: 'Interview invited', interview_scheduled: 'Interview scheduled', interview_completed: 'Interview completed',
  waitlisted: 'Waitlisted', admitted: 'Admitted', rejected: 'Rejected', withdrawn: 'Withdrawn',
};
/** Dashboard pipeline columns and the stages each one groups. */
export const PIPELINE: { key: string; label: string; stages: Stage[] }[] = [
  { key: 'research', label: 'Research', stages: ['researching'] },
  { key: 'shortlisted', label: 'Shortlisted', stages: ['shortlisted'] },
  { key: 'preparing', label: 'Preparing', stages: ['preparing'] },
  { key: 'ready', label: 'Ready', stages: ['ready'] },
  { key: 'submitted', label: 'Submitted', stages: ['submitted'] },
  { key: 'interview', label: 'Interview', stages: ['interview_invited', 'interview_scheduled', 'interview_completed'] },
  { key: 'decision', label: 'Decision', stages: ['waitlisted', 'admitted', 'rejected', 'withdrawn'] },
];
/** Stages that count as "in progress" (not yet submitted and not closed). */
export const IN_PROGRESS: Stage[] = ['researching', 'shortlisted', 'preparing', 'ready'];
export const SUBMITTED_OR_LATER: Stage[] = ['submitted', 'interview_invited', 'interview_scheduled', 'interview_completed', 'waitlisted', 'admitted', 'rejected'];
export const CLOSED: Stage[] = ['admitted', 'rejected', 'withdrawn'];

export const TIERS = ['dream', 'reach', 'competitive', 'target', 'safer'] as const;
export const TIER_LABEL: Record<string, string> = { dream: 'Dream', reach: 'Reach', competitive: 'Competitive', target: 'Target', safer: 'Safer option' };
export const REQ_STATUS = ['not_started', 'in_progress', 'complete', 'waived'] as const;
/**
 * Two journeys, kept apart: APPLY is the work of applying (applications, essays, and the answers you reuse in them),
 * EXPLORE is looking around (finding universities and scholarships). Applications come first.
 */
// The menu follows the order a student works in: home, then choose schools, then apply. Settings sits apart at the bottom.
export const NAV_GROUPS = [
  { id: 'home', label: null, step: null, tile: 'bg-fun-green/20 text-fun-green-dark', items: [
    { href: '/journey', label: 'Journey', icon: 'Map' },
    { href: '/', label: 'To-do and deadlines', icon: 'ListChecks' },
    { href: '/events', label: 'Events', icon: 'CalendarDays' },
  ] },
  { id: 'choose', label: 'Choose schools', step: 1, tile: 'bg-lavender text-fun-purple-dark', items: [
    { href: '/schools?view=find', label: 'Find universities', icon: 'Search' },
    { href: '/scholarships', label: 'Scholarships', icon: 'Award' },
  ] },
  { id: 'apply', label: 'Apply', step: 2, tile: 'bg-fun-orange/20 text-fun-orange-dark', items: [
    { href: '/applications', label: 'Applications', icon: 'Send' },
    { href: '/essays', label: 'Essays and documents', icon: 'FileText' },
    { href: '/profile', label: 'Your story', icon: 'BookUser' },
  ] },
] as const;
export const NAV_SETTINGS = { href: '/settings', label: 'Settings', icon: 'Settings' } as const;
export type NavItem = { href: string; label: string; icon: string };
/** Every item in menu order, settings last. */
export const NAV: readonly NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items as readonly NavItem[]), NAV_SETTINGS];
