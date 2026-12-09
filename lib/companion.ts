/**
 * Journey as a companion: "What would you like to work on today?" turned into one real next step from the student's
 * own data (their essays, checklists, recommenders, saved schools), with a five-minute way to start.
 * Pure functions, so they are tested without a browser.
 */
import type { OverviewData } from './overview-data.ts';
import { ESSAY_STATUS_LABEL, type EssayStatus } from './essays.ts';
import { REC_STATUS_LABEL, type RecStatus } from './recommendations.ts';
import { daysLeft, schoolNextSteps, whenLabel, type SchoolNext } from './school-next.ts';

export type Intent = 'essay' | 'resume' | 'goals' | 'research' | 'form' | 'recommenders' | 'scholarships' | 'unsure';
export const INTENTS: { key: Intent; label: string; icon: string }[] = [
  { key: 'essay', label: 'Write or improve an essay', icon: 'PenLine' },
  { key: 'resume', label: 'Update my resume', icon: 'FileText' },
  { key: 'goals', label: 'Work on my career goals', icon: 'Target' },
  { key: 'research', label: 'Research universities and programs', icon: 'GraduationCap' },
  { key: 'form', label: 'Complete an application form', icon: 'ClipboardList' },
  { key: 'recommenders', label: 'Follow up with recommenders', icon: 'Handshake' },
  { key: 'scholarships', label: 'Explore scholarships', icon: 'BookOpen' },
  { key: 'unsure', label: "I'm not sure where to start", icon: 'Lightbulb' },
];

export type Task = { title: string; school: string | null; dueAt: string | null; status: string | null; href: string; cta: string };
export type Plan = { headline: string; task: Task | null; start: string; more: { title: string; href: string; meta?: string }[]; note?: string };

type Data = Pick<OverviewData, 'applications' | 'schools' | 'deadlines' | 'requirements' | 'essays' | 'recommendations' | 'recommenders' | 'scholarships'>;
const DONE_ESSAY = ['approved', 'submitted'];
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : null);
const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** A five-minute way into an essay, read from its prompt. Specific to the kind of question, never a generic quote. */
export function essayStarter(title: string, draft = ''): string {
  const t = title.toLowerCase(); const w = words(draft);
  if (w > 40) return `You already have ${w} words. Read the draft once, out loud, and improve just one paragraph: the one that sounds least like you.`;
  if (/matters most|who are you|introduce|personal|pick six|values|choices/.test(t)) return 'Write down three moments that shaped what you care about, or three choices you are proud of. Pick the one you can tell most honestly; that is your essay.';
  if (/post-mba|career goal|aspiration|short-term|long-term|goal/.test(t)) return 'Before writing, spend five minutes outlining the role you want right after your degree: the industry, the kind of company, and one problem you want to solve. Then add one line on why now.';
  if (/optional|additional information|clarify/.test(t)) return 'Only write this if something in your application needs context. Three short bullet points are often enough.';
  if (/characters|short answer|one sentence/.test(t)) return 'Short answers reward clarity. Write five versions in one sentence each, then keep the clearest one.';
  if (/why [a-z]|community|contribute|enhance|fit|impact on/.test(t)) return 'List three things only this school gives you (a class, a club, a professor) and one thing you would bring to its community. That list is your outline.';
  if (/leader|challenge|a time you|example|experience|curiosity|growth/.test(t)) return 'Pick one specific story. In three lines, jot down the situation, what you did, and what changed because of you. Then start writing.';
  if (/matters most|who are you|introduce|personal|pick six|values|choices/.test(t)) return 'Write down three moments that shaped what you care about. Pick the one you can tell most honestly; that is your essay.';
  return 'Read the prompt twice and write one sentence that answers it. That sentence becomes your outline.';
}

export function planFor(intent: Intent, d: Data, now: Date): Plan {
  const rows = schoolNextSteps(d, now, 5);
  const schoolOf = (appId: string | null) => rows.find((r) => r.appId === appId)?.school ?? null;
  const appDue = (appId: string | null) => rows.find((r) => r.appId === appId)?.dueAt ?? null;
  const first = rows.find((r) => r.next.length);
  // Same order as the milestone and To-do: nearest deadline, then the school order there.
  const order = (appId: string | null) => { const i = rows.findIndex((r) => r.appId === appId); return i < 0 ? 99 : i; };

  if (intent === 'essay') {
    const open = d.essays.filter((e) => !DONE_ESSAY.includes(e.status) && (!e.application_id || rows.some((r) => r.appId === e.application_id)))
      .map((e) => ({ e, due: e.deadline ?? appDue(e.application_id) }))
      .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || order(a.e.application_id) - order(b.e.application_id) || (/optional/i.test(a.e.title) ? 1 : 0) - (/optional/i.test(b.e.title) ? 1 : 0) || a.e.title.localeCompare(b.e.title, undefined, { numeric: true }));
    const top = open[0];
    if (!top) return { headline: 'Every essay is approved or submitted.', task: null, start: 'Lovely work. Read your submitted essays once more to remember your stories for interviews.', more: [{ title: 'Open Essays', href: '/essays' }] };
    const school = schoolOf(top.e.application_id);
    return {
      headline: school ? `Let's work on your ${school} application.` : "Let's work on an essay.",
      task: { title: top.e.title, school, dueAt: top.due, status: ESSAY_STATUS_LABEL[top.e.status as EssayStatus] ?? top.e.status, href: `/essays/${top.e.id}`, cta: top.e.status === 'not_started' ? 'Start writing' : 'Keep writing' },
      start: essayStarter(top.e.title, top.e.draft),
      more: open.slice(1, 4).map((o) => ({ title: o.e.title, href: `/essays/${o.e.id}`, meta: [schoolOf(o.e.application_id), o.due ? `due ${fmt(o.due)}` : null].filter(Boolean).join(', ') })),
    };
  }

  if (intent === 'resume') {
    const items = rows.flatMap((r) => r.next.filter((i) => /resume|\bcv\b/i.test(i.name)).map((i) => ({ r, i })));
    const top = items[0];
    return {
      headline: top ? `Let's get your resume ready for ${top.r.school}.` : 'Let’s sharpen your resume.',
      task: top ? { title: top.i.name, school: top.r.school, dueAt: top.r.dueAt, status: top.i.inProgress ? 'In progress' : 'Not started', href: `/applications?a=${top.r.appId}`, cta: 'Open the checklist' }
        : { title: 'Update your work experience', school: null, dueAt: null, status: null, href: '/profile?tab=work', cta: 'Open Your story' },
      start: 'Pick the three experiences most relevant to the programs you are applying to, and add one number to each: the size of the project, the growth, or how many people you led.',
      more: [{ title: 'Your work experience in Your story', href: '/profile?tab=work', meta: 'Keep the latest version here' }, ...items.slice(1, 3).map((x) => ({ title: `${x.i.name}`, href: `/applications?a=${x.r.appId}`, meta: x.r.school }))],
    };
  }

  if (intent === 'goals') {
    const goalEssays = d.essays.filter((e) => !DONE_ESSAY.includes(e.status) && /goal|aspiration|post-mba|career/i.test(e.title));
    return {
      headline: 'Let’s make your goals clear. Every essay leans on them.',
      task: { title: 'Career objectives in Your story', school: null, dueAt: null, status: null, href: '/profile?tab=goals', cta: 'Write my goals' },
      start: 'Write one sentence for the role you want right after your degree, and one for where you hope to be in ten years. Rough is perfect; you will reuse it in every goals essay.',
      more: goalEssays.slice(0, 3).map((e) => ({ title: e.title, href: `/essays/${e.id}`, meta: schoolOf(e.application_id) ?? undefined })),
    };
  }

  if (intent === 'research') {
    const withApp = new Set(d.applications.map((a) => a.school_id));
    const saved = d.schools.filter((s) => s.in_portfolio);
    const undecided = saved.filter((s) => !withApp.has(s.id));
    return {
      headline: undecided.length ? `You have ${undecided.length} saved ${undecided.length === 1 ? 'school' : 'schools'} without an application yet.` : 'Let’s look at your shortlist.',
      task: { title: undecided.length ? `Decide on ${undecided.slice(0, 3).map((s) => s.short_name || s.name).join(', ')}${undecided.length > 3 ? ' and more' : ''}` : 'Review your saved universities', school: null, dueAt: null, status: null, href: '/schools?view=saved', cta: 'Open saved universities' },
      start: 'For each saved school, check three things: the next round deadline, the tests it accepts, and one thing you genuinely love about it. Drop any school that fails two of them.',
      more: [{ title: 'Compare saved schools side by side', href: '/schools?view=compare' }, { title: 'Find more universities', href: '/schools?view=find' }],
    };
  }

  if (intent === 'form') {
    const items = rows.flatMap((r) => r.next.filter((i) => /application form|online application|personal (information|details)|biograph|data form/i.test(i.name)).map((i) => ({ r, i })));
    const r = items[0]?.r ?? first;
    return {
      headline: r ? `Let's work on your ${r.school} application form.` : 'No open applications yet.',
      task: r ? { title: items[0]?.i.name ?? `Online application form for ${r.school}`, school: r.school, dueAt: r.dueAt, status: `${r.done} of ${r.total} items ready`, href: `/applications?a=${r.appId}`, cta: 'Open the checklist' } : null,
      start: 'Start with the personal information and education sections. They are quick, they make the portal save your progress, and they show you every other section waiting for you.',
      more: rows.filter((x) => x !== r).slice(0, 3).map((x) => ({ title: `${x.school} application`, href: `/applications?a=${x.appId}`, meta: x.dueAt ? `due ${whenLabel(x.daysLeft ?? 0)}` : undefined })),
    };
  }

  if (intent === 'recommenders') {
    const names = new Map(d.recommenders.map((r) => [r.id, r.name]));
    const open = d.recommendations.filter((r) => r.status !== 'submitted' && rows.some((x) => x.appId === r.application_id))
      .sort((a, b) => (a.deadline ?? appDue(a.application_id) ?? '9999').localeCompare(b.deadline ?? appDue(b.application_id) ?? '9999'));
    const top = open[0];
    if (!top) {
      const recItem = rows.flatMap((r) => r.next.filter((i) => /recommend|reference|referee/i.test(i.name)).map((i) => ({ r, i })))[0];
      return {
        headline: recItem ? 'No recommenders are tracked yet.' : 'Every recommendation is submitted. Lovely.',
        task: recItem ? { title: `Add your recommenders for ${recItem.r.school}`, school: recItem.r.school, dueAt: recItem.r.dueAt, status: 'Not started', href: `/applications?a=${recItem.r.appId}`, cta: 'Add recommenders' } : null,
        start: 'Ask early: six weeks before the deadline is the polite minimum. Send each person a one-page brief with the deadline and two stories you hope they mention.',
        more: [],
      };
    }
    const who = names.get(top.recommender_id) ?? 'your recommender'; const school = schoolOf(top.application_id);
    return {
      headline: `Let's check in with ${who}.`,
      task: { title: `Follow up with ${who}${school ? ` for ${school}` : ''}`, school, dueAt: top.deadline ?? appDue(top.application_id), status: REC_STATUS_LABEL[top.status as RecStatus] ?? top.status, href: `/applications?a=${top.application_id}`, cta: 'Copy a kind reminder' },
      start: 'A short, warm note with the deadline and a thank-you is enough. A reminder about a week before the deadline is normal and appreciated.',
      more: open.slice(1, 4).map((r) => ({ title: `${names.get(r.recommender_id) ?? 'Recommender'}${schoolOf(r.application_id) ? `, ${schoolOf(r.application_id)}` : ''}`, href: `/applications?a=${r.application_id}`, meta: REC_STATUS_LABEL[r.status as RecStatus] ?? r.status })),
    };
  }

  if (intent === 'scholarships') {
    const saved = d.scholarships.filter((s) => s.status !== 'rejected');
    return {
      headline: saved.length ? `You have ${saved.length} saved ${saved.length === 1 ? 'scholarship' : 'scholarships'}.` : 'Let’s find funding that fits you.',
      task: { title: saved.length ? 'Compare your saved scholarships' : 'Browse scholarships that likely fit you', school: null, dueAt: null, status: null, href: '/scholarships', cta: 'Open scholarships' },
      start: 'Filter to Likely fits you, open the three with the clearest rules, and save the ones you qualify for. Note any that need their own essay or form.',
      more: saved.slice(0, 3).map((s) => ({ title: s.name, href: '/scholarships', meta: s.deadline ? `due ${fmt(s.deadline)}` : undefined })),
    };
  }

  // Not sure: the very next item on the nearest deadline.
  if (!first) return { headline: 'Let’s start by choosing schools.', task: { title: 'Save a few universities you like', school: null, dueAt: null, status: null, href: '/schools?view=find', cta: 'Find universities' }, start: 'Save three to five schools. You can start an application for each with one tap, and the checklist builds itself.', more: [] };
  const item = first.next[0];
  return {
    headline: `Let's do one small thing for ${first.school}.`,
    task: { title: item.name, school: first.school, dueAt: item.dueAt ?? first.dueAt, status: item.inProgress ? 'In progress' : 'Not started', href: `/applications?a=${first.appId}`, cta: 'Start this' },
    start: /essay/i.test(item.category) || /^essay/i.test(item.name) ? essayStarter(item.name) : 'This is the next open item on your nearest deadline. Small and near beats big and far: give it twenty minutes, then stop if you want to.',
    more: first.next.slice(1, 3).map((i) => ({ title: i.name, href: `/applications?a=${first.appId}`, meta: first.school })),
  };
}

/** The next milestone and the one after it, from the nearest open application. */
export function nextMilestone(d: Data, now: Date): { school: SchoolNext; first: string; then: string | null } | null {
  const r = schoolNextSteps(d, now, 2).find((x) => x.next.length);
  if (!r) return null;
  return { school: r, first: r.next[0].name, then: r.next[1]?.name ?? null };
}

export { daysLeft, fmt as fmtDay };
