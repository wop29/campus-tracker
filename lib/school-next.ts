/**
 * What to do next, school by school, plus the one nearest deadline. Used by To-do (top of the page) and Journey.
 * Pure, so it is tested on its own. Only real records count: nothing here is a score or a point.
 */
import { isSubmitted, reqDone } from './overview-logic.ts';
import type { OverviewData } from './overview-data.ts';

const CLOSED = ['withdrawn', 'rejected', 'admitted'];
const DAY = 86_400_000;

export type NextItem = { id: string; name: string; optional: boolean; category: string; dueAt: string | null; inProgress: boolean };
export type SchoolNext = {
  appId: string; school: string; fullName: string; round: string | null;
  dueAt: string | null; daysLeft: number | null; deadlineName: string | null;
  done: number; total: number; left: number;
  next: NextItem[];
};

/** Whole days from now to the deadline, counted on calendar days (due tomorrow = 1, earlier today = 0). */
export function daysLeft(dueAt: string, now: Date): number {
  const d = new Date(dueAt);
  const a = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const b = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((b - a) / DAY);
}

/**
 * One row per open application (not submitted, not closed), nearest deadline first, then schools with no deadline.
 * `next` is the first few open checklist items: required ones first, in the checklist's own order.
 */
export function schoolNextSteps(d: Pick<OverviewData, 'applications' | 'schools' | 'deadlines' | 'requirements'>, now: Date, perSchool = 3): SchoolNext[] {
  const schools = new Map(d.schools.map((s) => [s.id, s]));
  const out: SchoolNext[] = [];
  for (const a of d.applications) {
    if (isSubmitted(a) || CLOSED.includes(a.stage)) continue;
    const s = schools.get(a.school_id);
    // The deadline that matters: the primary one if set, otherwise the next one still ahead, otherwise the latest.
    const dls = d.deadlines.filter((x) => x.application_id === a.id).sort((x, y) => x.due_at.localeCompare(y.due_at));
    const ahead = dls.filter((x) => new Date(x.due_at).getTime() >= now.getTime() - DAY);
    const dl = dls.find((x) => x.is_primary && ahead.includes(x)) ?? ahead[0] ?? dls[dls.length - 1] ?? null;
    const reqs = d.requirements.filter((r) => r.application_id === a.id && r.name !== 'Submission confirmation');
    const required = reqs.filter((r) => r.mandatory);
    const open = reqs.filter((r) => !reqDone(r))
      .sort((x, y) => Number(y.mandatory) - Number(x.mandatory) || (x.sort_order ?? 0) - (y.sort_order ?? 0) || x.name.localeCompare(y.name));
    out.push({
      appId: a.id, school: s?.short_name || s?.name || a.program, fullName: s?.name || s?.short_name || a.program, round: a.round,
      dueAt: dl?.due_at ?? null, daysLeft: dl ? daysLeft(dl.due_at, now) : null, deadlineName: dl?.name ?? null,
      done: required.filter(reqDone).length, total: required.length, left: open.filter((r) => r.mandatory).length,
      // Each item is due by its own date when it has one, otherwise by the application deadline.
      next: open.slice(0, perSchool).map((r) => ({ id: r.id, name: r.name, optional: !r.mandatory, category: r.category, dueAt: r.due_date ?? dl?.due_at ?? null, inProgress: r.status === 'in_progress' })),
    });
  }
  return out.sort((x, y) => (x.dueAt ? 0 : 1) - (y.dueAt ? 0 : 1) || (x.dueAt ?? '').localeCompare(y.dueAt ?? '') || x.school.localeCompare(y.school));
}

/** "today", "tomorrow", "in 12 days", "3 days ago". */
export function whenLabel(days: number, lang: 'en' | 'id' = 'en'): string {
  if (lang === 'id') return days === 0 ? 'hari ini' : days === 1 ? 'besok' : days < 0 ? `${-days} hari yang lalu` : `${days} hari lagi`;
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 0) return `${-days} ${days === -1 ? 'day' : 'days'} ago`;
  return `in ${days} days`;
}

/** The headline for the top of To-do and Journey. */
export function nextDeadlineLine(rows: SchoolNext[], lang: 'en' | 'id' = 'en'): string {
  const id = lang === 'id';
  const n = rows.find((r) => r.daysLeft !== null && r.daysLeft >= 0);
  if (!n) {
    if (id) return rows.length ? 'Belum ada deadline. Pilih gelombang di setiap lamaran supaya deadline-nya muncul di sini.' : 'Tambahkan kampus untuk melihat deadline-mu di sini.';
    return rows.length ? 'No upcoming deadlines are set. Pick a round on each application to see them here.' : 'Add a school to see your deadlines here.';
  }
  const ready = id ? ' Semua item wajib sudah siap, jadi kamu bisa mengirim lamaran.' : ' Everything required is ready, so you can submit.';
  // Several schools due the same day are named together, so the line never picks one of them at random.
  const same = rows.filter((r) => r.daysLeft === n.daysLeft);
  if (same.length > 1) {
    const names = same.map((r) => r.school);
    const and = id ? ' dan ' : ' and ';
    const list = names.length === 2 ? names.join(and) : `${names.slice(0, -1).join(', ')}${and}${names[names.length - 1]}`;
    const open = same.reduce((t, r) => t + r.left, 0);
    if (id) return `Deadline terdekatmu: ${list}, ${whenLabel(n.daysLeft!, lang)}.${open ? ` Masih ada ${open} item wajib yang belum selesai di semuanya.` : ready}`;
    return `Your next deadlines are ${list}, ${names.length === 2 ? 'both' : 'all'} ${whenLabel(n.daysLeft!)}.${open ? ` ${open} required ${open === 1 ? 'item is' : 'items are'} still open across them.` : ready}`;
  }
  if (id) return `Deadline terdekatmu: ${n.school}${n.round ? ` (${n.round})` : ''}, ${whenLabel(n.daysLeft!, lang)}.${n.left ? ` Masih ada ${n.left} item wajib yang belum selesai.` : ready}`;
  const left = n.left ? ` ${n.left} required ${n.left === 1 ? 'item is' : 'items are'} still open.` : ready;
  return `Your next deadline is ${n.school}${n.round ? ` (${n.round})` : ''} ${whenLabel(n.daysLeft!)}.${left}`;
}

/**
 * Practical advice for where the student is in time, from the nearest deadline. Plain and specific, general enough
 * to hold for most schools (each school's own rules still win).
 */
export function adviceForNow(days: number | null): { title: string; points: string[] } {
  if (days === null) return { title: 'Getting started', points: [
    'Pick a round on each application so your deadlines show up.',
    'Book your English test (and GMAT or GRE if your program needs one) early. Scores take one to three weeks to arrive.',
    'Write down two or three stories you are proud of. Most essays draw on the same few.',
  ] };
  if (days > 60) return { title: 'More than two months to go', points: [
    'Ask your recommenders now. Six weeks or more is the polite minimum.',
    'Book any test you still need, so a retake is still possible.',
    'Start a rough draft of your longest essay. Rough is the point.',
  ] };
  if (days > 30) return { title: 'One to two months to go', points: [
    'Send each recommender the deadline and a one-page brief about you.',
    'Finish a first draft of every essay, then let them rest a few days.',
    'Order official transcripts now. Registrars slow down near deadlines.',
  ] };
  if (days > 14) return { title: 'Two to four weeks to go', points: [
    'Revise essays against the exact question each one asks.',
    'Kindly check with your recommenders to see whether they have started.',
    'Fill in the online form: it always takes longer than it looks.',
  ] };
  if (days > 7) return { title: 'The last two weeks', points: [
    'Proofread everything out loud once.',
    'Check the application fee and whether a fee waiver applies.',
    'Make sure each recommender has submitted their letter or confirmed when they will send it.',
  ] };
  if (days >= 0) return { title: 'Deadline week', points: [
    'Aim to submit a day or two early. Portals get slow on the last day.',
    'The deadline is in the school\'s time zone, not yours.',
    'Save the confirmation email or page after you submit.',
  ] };
  return { title: 'A deadline has passed', points: [
    'If you submitted, mark it as submitted so your passport gets its stamp.',
    'If you missed it, check whether a later round is still open on the application.',
  ] };
}

/** The overall counts for the banner: open schools, required items done across them, days to the next deadline. */
export function overallCounts(rows: SchoolNext[]): { schools: number; done: number; total: number; nextDays: number | null } {
  const n = rows.find((r) => r.daysLeft !== null && r.daysLeft >= 0);
  return { schools: rows.length, done: rows.reduce((t, r) => t + r.done, 0), total: rows.reduce((t, r) => t + r.total, 0), nextDays: n?.daysLeft ?? null };
}

/**
 * Mochi's tip for the To-do page, from the student's own list: which schools to work on first and why.
 * Essays get named because they take the longest; otherwise the next item is named.
 */
export function mochiTip(rows: SchoolNext[], lang: 'en' | 'id' = 'en'): string {
  const id = lang === 'id';
  const open = rows.filter((r) => r.left > 0 && r.daysLeft !== null && r.daysLeft >= 0);
  if (!rows.length) return id ? 'Simpan beberapa kampus di Cari kampus, lalu mulai lamaran. Aku akan menyusun checklist-nya untukmu.' : 'Save a few schools in Find universities, then start an application. I will build the checklist for you.';
  if (!open.length) return id ? 'Semua item wajib sudah siap atau terkirim. Keren! Cek pemberi rekomendasimu, lalu istirahat sebentar.' : 'Everything required is ready or submitted. Lovely. Check your recommenders and enjoy a breather.';
  const first = open[0];
  const same = open.filter((r) => r.daysLeft === first.daysLeft).slice(0, 2);
  const names = same.map((r) => r.school).join(id ? ' dan ' : ' and ');
  const essays = same.some((r) => r.next.some((i) => /essay/i.test(i.category) || /^essay/i.test(i.name)));
  if (essays) return id ? `Kerjakan esai untuk ${names} dulu. Deadline-nya paling dekat, dan esai butuh waktu paling lama.` : `Tackle the essays for ${names} first. ${same.length > 1 ? 'They are' : 'It is'} due soonest and essays take the most time.`;
  const item = first.next[0];
  if (id) return item ? `Mulai dari "${item.name}" untuk ${first.school}. Langkah kecil untuk deadline terdekat bikin semuanya tetap tenang.` : `Lanjutkan ${names}: deadline-nya ${whenLabel(first.daysLeft!, lang)}.`;
  return item ? `Start with "${item.name}" for ${first.school}. Small steps on the nearest deadline keep everything calm.` : `Keep going on ${names}: it is due ${whenLabel(first.daysLeft!)}.`;
}
