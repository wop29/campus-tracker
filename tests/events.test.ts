import { test } from 'node:test';
import assert from 'node:assert/strict';
import { utcToZoned, zonedToUtc, buildEventNotes, countdown, DEFAULT_EVENT_NOTIFY, eventIcs, eventText, feedbackSummary, formatEventTime, groupEvents, registrationsCsv, safeUrl, slugify, whenOf, youtubeEmbed, type EventRow } from '../lib/events.ts';
import { langFromAcceptLanguage, translate } from '../lib/i18n/index.ts';

const now = new Date('2027-01-10T12:00:00Z');
const ev = (over: Partial<EventRow> = {}): EventRow => ({
  id: 'e1', slug: 'lpdp-101', title_en: 'LPDP 101', title_id: 'LPDP 101: Dasar-dasar', summary_en: 'How LPDP works', summary_id: null, description_en: null, description_id: null,
  speakers: [], starts_at: '2027-01-18T12:00:00Z', ends_at: '2027-01-18T13:30:00Z', timezone: 'Asia/Jakarta', capacity: null, audience: [], cover_url: null,
  status: 'published', feedback_open: true, created_at: '2027-01-05T00:00:00Z', updated_at: '2027-01-05T00:00:00Z', ...over,
});
const reg = { age_band: '18plus' as const, parent_consent_at: null, seen_starts_at: '2027-01-18T12:00:00Z', cancelled_at: null };

test('groups events into live, upcoming and past, hiding drafts', () => {
  const g = groupEvents([ev({ id: 'a' }), ev({ id: 'b', starts_at: '2027-01-10T11:30:00Z', ends_at: '2027-01-10T13:00:00Z' }), ev({ id: 'c', starts_at: '2027-01-01T12:00:00Z', ends_at: '2027-01-01T13:00:00Z' }), ev({ id: 'd', status: 'draft' })], now);
  assert.deepEqual([g.live.map((e) => e.id), g.upcoming.map((e) => e.id), g.past.map((e) => e.id)], [['b'], ['a'], ['c']]);
  assert.equal(whenOf(ev({ status: 'cancelled' }), now), 'cancelled');
});

test('shows WIB in the event zone, in both languages', () => {
  assert.match(formatEventTime('2027-01-18T12:00:00Z', '2027-01-18T13:30:00Z', 'Asia/Jakarta', 'id'), /Senin, 18 Januari 2027 · 19\.00.20\.30 WIB/);
  assert.match(formatEventTime('2027-01-18T12:00:00Z', '2027-01-18T13:30:00Z', 'Asia/Jakarta', 'en'), /Monday, 18 January 2027 · 7:00.PM.8:30.PM WIB/);
  assert.equal(countdown('2027-01-18T12:00:00Z', now, 'id'), '8 hari lagi');
  assert.equal(countdown('2027-01-10T15:00:00Z', now, 'en'), 'in 3 hours');
});

test('Bahasa text falls back to English when missing', () => {
  assert.equal(eventText(ev(), 'id').title, 'LPDP 101: Dasar-dasar');
  assert.equal(eventText(ev(), 'id').summary, 'How LPDP works');
});

test('bell: reminders a day and an hour before, once each', () => {
  const day = buildEventNotes({ now: new Date('2027-01-17T14:00:00Z'), lang: 'en', prefs: DEFAULT_EVENT_NOTIFY, mine: [{ event: ev(), reg, hasFeedback: false, hasRecording: false }], others: [] });
  assert.deepEqual(day.map((n) => n.dedupe_key), ['event:e1:day']);
  const hour = buildEventNotes({ now: new Date('2027-01-18T11:30:00Z'), lang: 'id', prefs: DEFAULT_EVENT_NOTIFY, mine: [{ event: ev(), reg, hasFeedback: false, hasRecording: false }], others: [] });
  assert.deepEqual(hour.map((n) => n.dedupe_key), ['event:e1:hour']);
  assert.match(hour[0].title, /mulai dalam 1 jam/);
});

test('bell: new time, recording, feedback with one nudge, parent consent', () => {
  const after = new Date('2027-01-22T12:00:00Z');
  const n = buildEventNotes({ now: after, lang: 'en', prefs: DEFAULT_EVENT_NOTIFY, mine: [{ event: ev(), reg, hasFeedback: false, hasRecording: true }], others: [] });
  assert.deepEqual(n.map((x) => x.dedupe_key), ['event:e1:recording', 'event:e1:fb', 'event:e1:fb2']);
  const moved = buildEventNotes({ now, lang: 'en', prefs: DEFAULT_EVENT_NOTIFY, mine: [{ event: ev({ starts_at: '2027-01-19T12:00:00Z', ends_at: '2027-01-19T13:00:00Z' }), reg, hasFeedback: false, hasRecording: false }], others: [] });
  assert.equal(moved[0].dedupe_key, 'event:e1:time:2027-01-19T12:00:00Z');
  const kid = buildEventNotes({ now, lang: 'en', prefs: { ...DEFAULT_EVENT_NOTIFY, updates: false }, mine: [{ event: ev(), reg: { ...reg, age_band: 'under18' }, hasFeedback: false, hasRecording: false }], others: [] });
  assert.deepEqual(kid.map((x) => x.dedupe_key), ['event:e1:parent']);
  const quiet = buildEventNotes({ now: after, lang: 'en', prefs: { ...DEFAULT_EVENT_NOTIFY, recording: false, feedback: false }, mine: [{ event: ev(), reg, hasFeedback: false, hasRecording: true }], others: [] });
  assert.equal(quiet.length, 0);
});

test('bell: new events only if recent, upcoming and for the right track', () => {
  const others = [ev({ id: 'n1', audience: ['sma'] }), ev({ id: 'n2', audience: [] }), ev({ id: 'n3', created_at: '2026-11-01T00:00:00Z' })];
  const n = buildEventNotes({ now, lang: 'en', prefs: DEFAULT_EVENT_NOTIFY, mine: [], others, track: 'grad' });
  assert.deepEqual(n.map((x) => x.dedupe_key), ['event:n2:new']);
});

test('links: only https, YouTube turned into a privacy-friendly embed', () => {
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('http://zoom.us/j/1'), null);
  assert.equal(youtubeEmbed('https://youtu.be/dQw4w9WgXcQ'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(youtubeEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(youtubeEmbed('https://vimeo.com/1'), null);
  assert.equal(slugify('LPDP 101: Beasiswa & Esai!'), 'lpdp-101-beasiswa-esai');
});

test('calendar file and CSV export are safe', () => {
  const ics = eventIcs(ev(), 'LPDP 101, part 1', 'https://campusquest-id.vercel.app/e/lpdp-101');
  assert.match(ics, /DTSTART:20270118T120000Z/);
  assert.match(ics, /SUMMARY:LPDP 101\\, part 1/);
  const csv = registrationsCsv([{ id: 'r', event_id: 'e1', user_id: 'u', full_name: '=HYPERLINK("x")', school: 'SMAN 3', level: 'sma', city: 'Bandung', source: 'instagram', age_band: 'under18', parent_email: 'ibu@x.id', parent_consent_at: null, consent_at: '', attended: false, seen_starts_at: null, cancelled_at: null, created_at: '2027-01-02T00:00:00Z', email: 'budi@x.id' }]);
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  assert.match(csv, /"Waiting"/);
});

test('feedback summary: average stars and recommend score', () => {
  const s = feedbackSummary([{ stars: 5, recommend: 10 }, { stars: 4, recommend: 9 }, { stars: 2, recommend: 3 }]);
  assert.deepEqual([s.count, s.avgStars, s.recommendScore], [3, 3.7, 33]);
});

test('language: browser default and translation with fallback', () => {
  assert.equal(langFromAcceptLanguage('id-ID,id;q=0.9,en;q=0.8'), 'id');
  assert.equal(langFromAcceptLanguage('en-US,en;q=0.9'), 'en');
  assert.equal(translate('id', 'Find universities'), 'Cari kampus');
  assert.equal(translate('id', 'A line with no Bahasa yet'), 'A line with no Bahasa yet');
  assert.equal(translate('id', 'Hi, {name}! Welcome back.', { name: 'Budi' }), 'Hai, Budi! Selamat datang kembali.');
  assert.equal(translate('en', 'Find universities'), 'Find universities');
});

test('organiser times: typed in WIB, stored in UTC, and back', () => {
  assert.equal(zonedToUtc('2027-01-18T19:00', 'Asia/Jakarta'), '2027-01-18T12:00:00.000Z');
  assert.equal(zonedToUtc('2027-07-01T09:00', 'America/New_York'), '2027-07-01T13:00:00.000Z');
  assert.equal(utcToZoned('2027-01-18T12:00:00Z', 'Asia/Jakarta'), '2027-01-18T19:00');
});
