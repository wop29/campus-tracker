/**
 * Events: pure helpers shared by the public event page, the in-app Events page, the organiser tools and the bell.
 * Times are stored in UTC and shown in WIB (the event's own zone) with the student's zone underneath when it differs.
 */
import type { Lang } from './i18n/index.ts';

export type EventStatus = 'draft' | 'published' | 'finished' | 'cancelled';
export type Speaker = { name: string; role?: string };
export type EventRow = {
  id: string; slug: string; title_en: string; title_id: string | null; summary_en: string | null; summary_id: string | null;
  description_en: string | null; description_id: string | null; speakers: Speaker[]; starts_at: string; ends_at: string;
  timezone: string; capacity: number | null; audience: string[]; cover_url: string | null; status: EventStatus; feedback_open: boolean;
  created_at: string; updated_at: string;
};
export type Registration = {
  id: string; event_id: string; user_id: string; full_name: string; school: string | null; level: string | null; city: string | null;
  source: string | null; age_band: 'under18' | '18plus'; parent_email: string | null; parent_token?: string; parent_consent_at: string | null;
  consent_at: string; attended: boolean; seen_starts_at: string | null; cancelled_at: string | null; created_at: string;
};
export type Feedback = { id: string; event_id: string; user_id: string; stars: number; most_useful: string | null; improve: string | null; next_topic: string | null; recommend: number | null; created_at: string };

export const EVENT_COLS = 'id,slug,title_en,title_id,summary_en,summary_id,description_en,description_id,speakers,starts_at,ends_at,timezone,capacity,audience,cover_url,status,feedback_open,created_at,updated_at';
export const LEVELS = [
  { key: 'sma', en: 'High school (SMA/SMK/MA)', id: 'SMA/SMK/MA' },
  { key: 's1', en: 'University (S1)', id: 'Kuliah (S1)' },
  { key: 's2', en: "Master's or above (S2/S3)", id: 'S2/S3' },
  { key: 'working', en: 'Working', id: 'Bekerja' },
  { key: 'other', en: 'Something else', id: 'Lainnya' },
] as const;
export const SOURCES = [
  { key: 'instagram', en: 'Instagram', id: 'Instagram' },
  { key: 'whatsapp', en: 'WhatsApp group', id: 'Grup WhatsApp' },
  { key: 'friend', en: 'A friend', id: 'Teman' },
  { key: 'school', en: 'My school or campus', id: 'Sekolah atau kampusku' },
  { key: 'linkedin', en: 'LinkedIn', id: 'LinkedIn' },
  { key: 'other', en: 'Somewhere else', id: 'Lainnya' },
] as const;

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

/** The event's text in the student's language, falling back to English when there is no Bahasa yet. */
export function eventText(e: Pick<EventRow, 'title_en' | 'title_id' | 'summary_en' | 'summary_id' | 'description_en' | 'description_id'>, lang: Lang) {
  const pick = (en: string | null, id: string | null) => (lang === 'id' && id?.trim() ? id : en) ?? '';
  return { title: pick(e.title_en, e.title_id), summary: pick(e.summary_en, e.summary_id), description: pick(e.description_en, e.description_id) };
}

export type When = 'live' | 'upcoming' | 'past' | 'cancelled';
export function whenOf(e: Pick<EventRow, 'starts_at' | 'ends_at' | 'status'>, now: Date): When {
  if (e.status === 'cancelled') return 'cancelled';
  const s = Date.parse(e.starts_at), end = Date.parse(e.ends_at), t = now.getTime();
  if (t >= s && t < end) return 'live';
  return t < s ? 'upcoming' : 'past';
}

/** Live now first, then upcoming soonest first, then past most recent first. Drafts never reach students. */
export function groupEvents<T extends Pick<EventRow, 'starts_at' | 'ends_at' | 'status'>>(events: T[], now: Date) {
  const out = { live: [] as T[], upcoming: [] as T[], past: [] as T[] };
  for (const e of events) {
    if (e.status === 'draft') continue;
    const w = whenOf(e, now);
    if (w === 'live') out.live.push(e); else if (w === 'upcoming' || w === 'cancelled' && Date.parse(e.starts_at) > now.getTime()) out.upcoming.push(e); else out.past.push(e);
  }
  out.upcoming.sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  out.past.sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
  return out;
}

const ZONE_ABBR: Record<string, string> = { 'Asia/Jakarta': 'WIB', 'Asia/Makassar': 'WITA', 'Asia/Jayapura': 'WIT' };
export function zoneLabel(tz: string, at: Date): string {
  if (ZONE_ABBR[tz]) return ZONE_ABBR[tz];
  const part = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(at).find((p) => p.type === 'timeZoneName');
  return part?.value ?? tz;
}

/** "Sabtu, 18 Januari 2027 · 19.00–20.30 WIB" or "Saturday, 18 January 2027 · 7:00–8:30 PM WIB". */
export function formatEventTime(startIso: string, endIso: string, tz: string, lang: Lang): string {
  const s = new Date(startIso), e = new Date(endIso);
  const locale = lang === 'id' ? 'id-ID' : 'en-GB';
  const day = new Intl.DateTimeFormat(locale, { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(s);
  const time = (d: Date) => new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: lang !== 'id' }).format(d);
  return `${day} · ${time(s)}–${time(e)} ${zoneLabel(tz, s)}`;
}

/** The same start in the viewer's own zone, or null when it is the event's zone already. */
export function localTimeNote(startIso: string, eventTz: string, viewerTz: string, lang: Lang): string | null {
  const s = new Date(startIso);
  const off = (tz: string) => new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(s).find((p) => p.type === 'timeZoneName')?.value;
  if (!viewerTz || off(viewerTz) === off(eventTz)) return null;
  const f = new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', { timeZone: viewerTz, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: lang !== 'id', timeZoneName: 'short' }).format(s);
  return f;
}

/** "in 3 days", "in 5 hours", "starting now" for the countdown on cards. */
export function countdown(startIso: string, now: Date, lang: Lang): string {
  const ms = Date.parse(startIso) - now.getTime();
  if (ms <= 0) return lang === 'id' ? 'sedang berlangsung' : 'happening now';
  const d = Math.floor(ms / DAY), h = Math.floor((ms % DAY) / HOUR), m = Math.max(1, Math.round((ms % HOUR) / MIN));
  if (lang === 'id') return d >= 1 ? `${d} hari lagi` : h >= 1 ? `${h} jam lagi` : `${m} menit lagi`;
  return d >= 1 ? `in ${d} day${d === 1 ? '' : 's'}` : h >= 1 ? `in ${h} hour${h === 1 ? '' : 's'}` : `in ${m} minute${m === 1 ? '' : 's'}`;
}

const icsDate = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`);

/** An .ics file for Apple Calendar and Outlook. The join link is left out on purpose: it opens 30 minutes before. */
export function eventIcs(e: Pick<EventRow, 'id' | 'starts_at' | 'ends_at'>, title: string, pageUrl: string): string {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Campus Quest//Events//EN', 'BEGIN:VEVENT', `UID:${e.id}@campusquest`, `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(e.starts_at)}`, `DTEND:${icsDate(e.ends_at)}`, `SUMMARY:${icsText(title)}`, `DESCRIPTION:${icsText(`Join from your Campus Quest event page: ${pageUrl}`)}`, `URL:${pageUrl}`,
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(title)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
export function googleCalendarUrl(e: Pick<EventRow, 'starts_at' | 'ends_at'>, title: string, pageUrl: string): string {
  const p = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${icsDate(e.starts_at)}/${icsDate(e.ends_at)}`, details: `Join from your Campus Quest event page: ${pageUrl}` });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** Only https links, so a typo or a pasted script can never become a clickable link. */
export function safeUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try { const x = new URL(u.trim()); return x.protocol === 'https:' ? x.toString() : null; } catch { return null; }
}
/** A YouTube watch or share link turned into its embed link, so the recording plays on the page. */
export function youtubeEmbed(u: string | null | undefined): string | null {
  const s = safeUrl(u); if (!s) return null;
  const x = new URL(s);
  const id = x.hostname.endsWith('youtu.be') ? x.pathname.slice(1) : x.hostname.includes('youtube.com') ? (x.searchParams.get('v') ?? (x.pathname.startsWith('/live/') || x.pathname.startsWith('/embed/') ? x.pathname.split('/')[2] : null)) : null;
  return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}

/** Wall-clock time typed in the event's zone ("2027-01-18T19:00") to a UTC ISO string. */
export function zonedToUtc(local: string, tz: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) throw new Error('Use a date and time');
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const offset = (at: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - at;
  };
  const first = guess - offset(guess);
  return new Date(guess - offset(first)).toISOString();
}
/** A UTC ISO string as wall-clock time in the event's zone, for the organiser's form. */
export function utcToZoned(iso: string, tz: string): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
export const RESERVED_SLUGS = ['consent', 'admin', 'new'];

export function slugify(title: string): string {
  return title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'event';
}

// ---- Bell notifications ----------------------------------------------------------------------------------------------

export type EventNotifyPrefs = { reminders: boolean; updates: boolean; recording: boolean; feedback: boolean; newEvents: boolean };
export const DEFAULT_EVENT_NOTIFY: EventNotifyPrefs = { reminders: true, updates: true, recording: true, feedback: true, newEvents: true };
export function parseEventNotify(raw: unknown): EventNotifyPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(DEFAULT_EVENT_NOTIFY).map(([k, v]) => [k, typeof r[k] === 'boolean' ? r[k] : v])) as EventNotifyPrefs;
}

export type EventNote = { category: 'event'; title: string; body: string; link: string; dedupe_key: string };
export type NoteInput = {
  now: Date; lang: Lang; prefs: EventNotifyPrefs;
  mine: { event: EventRow; reg: Pick<Registration, 'age_band' | 'parent_consent_at' | 'seen_starts_at' | 'cancelled_at'>; hasFeedback: boolean; hasRecording: boolean }[];
  others: EventRow[]; // published events the student has not signed up for
  track?: 'grad' | 'undergrad' | null;
};

/**
 * Which event notifications should exist now. Each has a dedupe key, so running this on every visit adds each one once.
 * Only things to act on or not miss: no daily countdowns (those live on the Events page).
 */
export function buildEventNotes(input: NoteInput): EventNote[] {
  const { now, lang, prefs } = input;
  const t = now.getTime();
  const id = lang === 'id';
  const out: EventNote[] = [];
  for (const { event: e, reg, hasFeedback, hasRecording } of input.mine) {
    if (reg.cancelled_at || e.status === 'draft') continue;
    const { title } = eventText(e, lang);
    const link = `/events/${e.slug}`;
    const s = Date.parse(e.starts_at), end = Date.parse(e.ends_at);
    if (e.status === 'cancelled') {
      if (prefs.updates) out.push({ category: 'event', title: id ? `${title} dibatalkan` : `${title} is cancelled`, body: id ? 'Maaf, acara ini dibatalkan. Kami akan kabari kalau ada jadwal baru.' : 'Sorry, this event is cancelled. We will let you know if there is a new date.', link, dedupe_key: `event:${e.id}:cancelled` });
      continue;
    }
    if (reg.age_band === 'under18' && !reg.parent_consent_at && end > t)
      out.push({ category: 'event', title: id ? `Minta orang tuamu cek email untuk ${title}` : `Ask your parent to check their email for ${title}`, body: id ? 'Link untuk bergabung muncul setelah orang tua atau walimu setuju.' : 'Your join link appears once your parent or guardian says yes.', link, dedupe_key: `event:${e.id}:parent` });
    if (prefs.updates && reg.seen_starts_at && Date.parse(reg.seen_starts_at) !== s && end > t)
      out.push({ category: 'event', title: id ? `Jadwal baru: ${title}` : `New time: ${title}`, body: formatEventTime(e.starts_at, e.ends_at, e.timezone, lang), link, dedupe_key: `event:${e.id}:time:${e.starts_at}` });
    if (prefs.reminders && s > t && s - t <= DAY && s - t > HOUR)
      out.push({ category: 'event', title: id ? `${title} besok` : `${title} is tomorrow`, body: formatEventTime(e.starts_at, e.ends_at, e.timezone, lang), link, dedupe_key: `event:${e.id}:day` });
    if (prefs.reminders && s > t && s - t <= HOUR)
      out.push({ category: 'event', title: id ? `${title} mulai dalam 1 jam` : `${title} starts within the hour`, body: id ? 'Link untuk bergabung ada di halaman acara, 30 menit sebelum mulai.' : 'Your join link is on the event page, 30 minutes before the start.', link, dedupe_key: `event:${e.id}:hour` });
    if (prefs.recording && hasRecording && end <= t)
      out.push({ category: 'event', title: id ? `Rekaman ${title} sudah ada` : `The ${title} recording is up`, body: id ? 'Tonton kapan saja dari halaman acara.' : 'Watch it any time from the event page.', link, dedupe_key: `event:${e.id}:recording` });
    if (prefs.feedback && e.feedback_open && !hasFeedback && end <= t && t - end <= 14 * DAY) {
      out.push({ category: 'event', title: id ? `Bagaimana ${title}? 1 menit saja` : `How was ${title}? 1 minute`, body: id ? 'Ketuk bintang untuk membantu kami membuat acara yang lebih baik.' : 'Tap a star to help us make better events.', link: `${link}#feedback`, dedupe_key: `event:${e.id}:fb` });
      if (t - end >= 3 * DAY) out.push({ category: 'event', title: id ? `Masih ada 1 menit untuk ${title}?` : `Still have a minute for ${title}?`, body: id ? 'Masukanmu menentukan acara berikutnya.' : 'Your feedback shapes the next event.', link: `${link}#feedback`, dedupe_key: `event:${e.id}:fb2` });
    }
  }
  if (prefs.newEvents) for (const e of input.others) {
    if (e.status !== 'published' || Date.parse(e.starts_at) <= t || t - Date.parse(e.created_at) > 14 * DAY) continue;
    if (input.track && e.audience.length && !e.audience.some((a) => (input.track === 'grad' ? ['s1', 's2', 'working'] : ['sma']).includes(a))) continue;
    const { title } = eventText(e, lang);
    out.push({ category: 'event', title: id ? `Acara baru: ${title}` : `New event: ${title}`, body: formatEventTime(e.starts_at, e.ends_at, e.timezone, lang), link: `/e/${e.slug}`, dedupe_key: `event:${e.id}:new` });
  }
  return out;
}

/** CSV of registrations for the organiser, with every text quoted and formula-looking cells defused. */
export function registrationsCsv(rows: (Registration & { email?: string | null })[], lang: Lang = 'en'): string {
  const cell = (v: unknown) => { let s = v == null ? '' : String(v); if (/^[=+\-@]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const head = ['Name', 'Email', 'School', 'Level', 'City', 'Heard from', 'Age', 'Parent email', 'Parent agreed', 'Attended', 'Signed up', 'Cancelled'];
  const level = (k: string | null) => LEVELS.find((l) => l.key === k)?.[lang === 'id' ? 'id' : 'en'] ?? k;
  const src = (k: string | null) => SOURCES.find((l) => l.key === k)?.[lang === 'id' ? 'id' : 'en'] ?? k;
  const lines = rows.map((r) => [r.full_name, r.email ?? '', r.school, level(r.level), r.city, src(r.source), r.age_band === 'under18' ? 'Under 18' : '18+', r.parent_email, r.parent_consent_at ? 'Yes' : r.age_band === 'under18' ? 'Waiting' : '', r.attended ? 'Yes' : '', r.created_at.slice(0, 10), r.cancelled_at ? r.cancelled_at.slice(0, 10) : ''].map(cell).join(','));
  return [head.map(cell).join(','), ...lines].join('\r\n');
}

export function feedbackSummary(fb: Pick<Feedback, 'stars' | 'recommend'>[]) {
  const n = fb.length;
  const avg = n ? Math.round((fb.reduce((a, f) => a + f.stars, 0) / n) * 10) / 10 : null;
  const rec = fb.filter((f) => f.recommend != null) as { recommend: number }[];
  // Recommend score: share of 9-10 minus share of 0-6, the usual way.
  const nps = rec.length ? Math.round(((rec.filter((f) => f.recommend >= 9).length - rec.filter((f) => f.recommend <= 6).length) / rec.length) * 100) : null;
  const dist = [1, 2, 3, 4, 5].map((s) => fb.filter((f) => f.stars === s).length);
  return { count: n, avgStars: avg, recommendScore: nps, recommendCount: rec.length, starCounts: dist };
}
