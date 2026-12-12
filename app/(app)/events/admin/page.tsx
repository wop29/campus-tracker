'use client';
import { T } from '@/components/t';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Copy, Download, Plus, Star } from 'lucide-react';
import { useLang } from '@/components/lang';
import { useToast } from '@/components/toast';
import { Button, Card, ErrorBox, Field, Input, Loading, Pill, Select, Textarea } from '@/components/ui';
import { EventStatusPill, useNow } from '@/components/events/bits';
import { supabaseBrowser } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import { EVENT_COLS, LEVELS, RESERVED_SLUGS, SOURCES, eventText, feedbackSummary, registrationsCsv, safeUrl, slugify, utcToZoned, zonedToUtc, type EventRow, type EventStatus, type Feedback, type Registration } from '@/lib/events';

const ZONES = [['Asia/Jakarta', 'WIB (Jakarta)'], ['Asia/Makassar', 'WITA (Makassar, Bali)'], ['Asia/Jayapura', 'WIT (Jayapura)'], ['America/New_York', 'New York'], ['Europe/London', 'London']] as const;
const AUDIENCE = [['sma', 'High school'], ['s1', 'University'], ['s2', "Master's+"], ['working', 'Working']] as const;

type Form = {
  id?: string; title_en: string; title_id: string; slug: string; summary_en: string; summary_id: string; description_en: string; description_id: string;
  speakers: string; start: string; end: string; timezone: string; capacity: string; audience: string[]; cover_url: string; join_url: string; recording_url: string;
  status: EventStatus; feedback_open: boolean;
};
const blank = (): Form => ({ title_en: '', title_id: '', slug: '', summary_en: '', summary_id: '', description_en: '', description_id: '', speakers: '', start: '', end: '', timezone: 'Asia/Jakarta', capacity: '', audience: [], cover_url: '', join_url: '', recording_url: '', status: 'draft', feedback_open: true });

/** Organiser tools: every event (drafts too), a form to create or edit one, and for each event who signed up and what they said. */
export default function EventsAdmin() {
  const { lang, t } = useLang();
  const toast = useToast();
  const now = useNow();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabaseBrowser();
    const a = await sb.rpc('is_admin');
    setAllowed(a.data === true);
    if (a.data !== true) return;
    const { data, error: e } = await sb.from('events').select(EVENT_COLS).order('starts_at', { ascending: false });
    if (e) setError(e.message); else setEvents((data ?? []) as unknown as EventRow[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const edit = async (e: EventRow) => {
    const { data } = await supabaseBrowser().from('event_links').select('join_url,recording_url').eq('event_id', e.id).maybeSingle();
    setForm({
      id: e.id, title_en: e.title_en, title_id: e.title_id ?? '', slug: e.slug, summary_en: e.summary_en ?? '', summary_id: e.summary_id ?? '', description_en: e.description_en ?? '', description_id: e.description_id ?? '',
      speakers: (e.speakers ?? []).map((s) => (s.role ? `${s.name}, ${s.role}` : s.name)).join('\n'), start: utcToZoned(e.starts_at, e.timezone), end: utcToZoned(e.ends_at, e.timezone), timezone: e.timezone,
      capacity: e.capacity ? String(e.capacity) : '', audience: e.audience ?? [], cover_url: e.cover_url ?? '', join_url: data?.join_url ?? '', recording_url: data?.recording_url ?? '', status: e.status, feedback_open: e.feedback_open,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (allowed === null) return <Loading />;
  if (!allowed) return <Card><p className="font-bold">{t('Organisers only')}</p><p className="mt-1 text-sm text-secondary">{t('Ask the app owner to add your account as an organiser.')}</p><Link href="/events" className="mt-3 inline-block text-sm font-bold text-accent underline">{t('Back to events')}</Link></Card>;

  return (
    <div className="space-y-6">
      <Link href="/events" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-accent"><ChevronLeft size={16} aria-hidden />{t('All events')}</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold text-heading">{t('Organiser tools')}</h1>
        {!form && <Button onClick={() => setForm(blank())}><Plus size={16} aria-hidden />{t('New event')}</Button>}
      </div>
      {error && <ErrorBox message={error} onRetry={() => void load()} />}
      {form && <EventForm form={form} setForm={setForm} onSaved={(msg) => { toast(msg); setForm(null); void load(); }} />}
      <ul className="space-y-3">
        {events.map((e) => (
          <li key={e.id}>
            <Card className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><EventStatusPill event={e} now={now} /><code className="text-xs text-secondary">/e/{e.slug}</code></div>
                  <h2 className="mt-1 font-display text-lg font-bold text-heading"><T>{eventText(e, lang).title}</T></h2>
                  <p className="text-xs text-secondary">{new Date(e.starts_at).toLocaleString(lang === 'id' ? 'id-ID' : 'en-GB', { timeZone: e.timezone, dateStyle: 'medium', timeStyle: 'short' })}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => { void navigator.clipboard.writeText(`${window.location.origin}/e/${e.slug}`).then(() => toast(t('Link copied'))); }}><Copy size={14} aria-hidden />{t('Copy link')}</Button>
                  <Button variant="secondary" size="sm" onClick={() => void edit(e)}>{t('Edit')}</Button>
                  <Button variant="secondary" size="sm" onClick={() => setOpenId(openId === e.id ? null : e.id)}>{openId === e.id ? t('Hide sign-ups') : t('Sign-ups and feedback')}</Button>
                </div>
              </div>
              {openId === e.id && <EventPeople event={e} />}
            </Card>
          </li>
        ))}
        {!events.length && <Card><p className="text-sm text-secondary">{t('No events yet. Create the first one above.')}</p></Card>}
      </ul>
    </div>
  );
}

function EventForm({ form, setForm, onSaved }: { form: Form; setForm: (f: Form | null) => void; onSaved: (msg: string) => void }) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const slug = (form.slug || slugify(form.title_en)).trim();
    if (!/^[a-z0-9][a-z0-9-]{2,59}$/.test(slug) || RESERVED_SLUGS.includes(slug)) { setError(t('The link name can use lowercase letters, numbers and dashes, 3 to 60 characters.')); return; }
    let starts: string, ends: string;
    try { starts = zonedToUtc(form.start, form.timezone); ends = zonedToUtc(form.end, form.timezone); } catch { setError(t('Add a start and end date and time.')); return; }
    if (Date.parse(ends) <= Date.parse(starts)) { setError(t('The end must be after the start.')); return; }
    for (const [k, v] of [['cover', form.cover_url], ['join', form.join_url], ['recording', form.recording_url]] as const) if (v.trim() && !safeUrl(v)) { setError(t('Links must start with https:// ({field})', { field: k })); return; }
    const speakers = form.speakers.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [name, ...rest] = l.split(','); return rest.length ? { name: name.trim(), role: rest.join(',').trim() } : { name: name.trim() }; });
    const row = { slug, title_en: form.title_en.trim(), title_id: form.title_id.trim() || null, summary_en: form.summary_en.trim() || null, summary_id: form.summary_id.trim() || null,
      description_en: form.description_en.trim() || null, description_id: form.description_id.trim() || null, speakers, starts_at: starts, ends_at: ends, timezone: form.timezone,
      capacity: form.capacity ? Math.max(1, Math.round(Number(form.capacity))) : null, audience: form.audience, cover_url: safeUrl(form.cover_url), status: form.status, feedback_open: form.feedback_open };
    setBusy(true);
    const sb = supabaseBrowser();
    const res = form.id ? await sb.from('events').update(row).eq('id', form.id).select('id').single() : await sb.from('events').insert(row).select('id').single();
    if (res.error) { setBusy(false); setError(/duplicate|unique/i.test(res.error.message) ? t('Another event already uses this link name.') : res.error.message); return; }
    const l = await sb.from('event_links').upsert({ event_id: res.data.id, join_url: safeUrl(form.join_url), recording_url: safeUrl(form.recording_url) });
    setBusy(false);
    if (l.error) { setError(l.error.message); return; }
    onSaved(form.id ? t('Event saved') : t('Event created'));
  }

  return (
    <Card className="space-y-4">
      <h2 className="font-display text-xl font-bold text-heading">{form.id ? t('Edit event') : t('New event')}</h2>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-3 @3xl:grid-cols-2">
          <Field label={t('Title (English)')}><Input required minLength={3} maxLength={140} value={form.title_en} onChange={(e) => setForm({ ...form, title_en: e.target.value, slug: form.id ? form.slug : slugify(e.target.value) })} /></Field>
          <Field label={t('Title (Bahasa Indonesia)')}><Input maxLength={140} value={form.title_id} onChange={(e) => set('title_id', e.target.value)} /></Field>
          <Field label={t('Link name')} hint={`campusquest-id.vercel.app/e/${form.slug || '...'}`}><Input value={form.slug} onChange={(e) => set('slug', e.target.value.toLowerCase())} /></Field>
          <Field label={t('Status')}><Select value={form.status} onChange={(e) => set('status', e.target.value as EventStatus)}>
            <option value="draft">{t('Draft (only organisers see it)')}</option><option value="published">{t('Published (open for sign-up)')}</option><option value="finished">{t('Finished')}</option><option value="cancelled">{t('Cancelled')}</option>
          </Select></Field>
          <Field label={t('Short summary (English)')}><Textarea maxLength={400} value={form.summary_en} onChange={(e) => set('summary_en', e.target.value)} /></Field>
          <Field label={t('Short summary (Bahasa)')}><Textarea maxLength={400} value={form.summary_id} onChange={(e) => set('summary_id', e.target.value)} /></Field>
          <Field label={t('What students will learn (English)')} hint={t('Leave a blank line between paragraphs.')}><Textarea className="min-h-40" maxLength={8000} value={form.description_en} onChange={(e) => set('description_en', e.target.value)} /></Field>
          <Field label={t('What students will learn (Bahasa)')}><Textarea className="min-h-40" maxLength={8000} value={form.description_id} onChange={(e) => set('description_id', e.target.value)} /></Field>
          <Field label={t('Start')}><Input type="datetime-local" required value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value, end: form.end || (e.target.value ? utcToZoned(new Date(Date.parse(zonedToUtc(e.target.value, form.timezone)) + 90 * 60_000).toISOString(), form.timezone) : '') })} /></Field>
          <Field label={t('End')}><Input type="datetime-local" required value={form.end} onChange={(e) => set('end', e.target.value)} /></Field>
          <Field label={t('Time zone')}><Select value={form.timezone} onChange={(e) => set('timezone', e.target.value)}>{ZONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
          <Field label={t('Seats (leave empty for no limit)')}><Input type="number" min={1} value={form.capacity} onChange={(e) => set('capacity', e.target.value)} /></Field>
          <Field label={t('Speakers')} hint={t('One per line: Name, role')}><Textarea value={form.speakers} onChange={(e) => set('speakers', e.target.value)} placeholder="Octavia, MBA Cornell Tech" /></Field>
          <fieldset><legend className="mb-1 text-xs font-bold text-secondary">{t('Who it is for (empty means everyone)')}</legend>
            <div className="flex flex-wrap gap-2">{AUDIENCE.map(([k, l]) => (
              <label key={k} className={cn('flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-2 px-3 text-sm font-bold', form.audience.includes(k) ? 'border-fun-green-dark bg-fun-green/20' : 'border-border')}>
                <input type="checkbox" className="sr-only" checked={form.audience.includes(k)} onChange={() => set('audience', form.audience.includes(k) ? form.audience.filter((x) => x !== k) : [...form.audience, k])} />{t(l)}
              </label>))}</div>
          </fieldset>
          <Field label={t('Join link (Zoom or Google Meet)')} hint={t('Only registered students see it, from 30 minutes before the start.')}><Input type="url" value={form.join_url} onChange={(e) => set('join_url', e.target.value)} placeholder="https://zoom.us/j/..." /></Field>
          <Field label={t('Recording link (unlisted YouTube)')} hint={t('Signed-in students see it after the event. Anyone with an unlisted link can watch it.')}><Input type="url" value={form.recording_url} onChange={(e) => set('recording_url', e.target.value)} placeholder="https://youtu.be/..." /></Field>
          <Field label={t('Cover image link (optional)')}><Input type="url" value={form.cover_url} onChange={(e) => set('cover_url', e.target.value)} placeholder="https://..." /></Field>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold"><input type="checkbox" className="h-5 w-5" checked={form.feedback_open} onChange={(e) => set('feedback_open', e.target.checked)} />{t('Ask for feedback after the event')}</label>
        </div>
        {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>{busy ? t('Saving') : t('Save event')}</Button><Button type="button" variant="secondary" onClick={() => setForm(null)}>{t('Cancel')}</Button></div>
      </form>
    </Card>
  );
}

function EventPeople({ event }: { event: EventRow }) {
  const { lang, t } = useLang();
  const [regs, setRegs] = useState<(Registration & { email: string | null })[] | null>(null);
  const [fb, setFb] = useState<Feedback[]>([]);
  const [tab, setTab] = useState<'people' | 'feedback'>('people');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabaseBrowser();
    const [r, m, f] = await Promise.all([
      sb.from('event_registrations').select('*').eq('event_id', event.id).order('created_at'),
      sb.rpc('event_registrant_emails', { p_event: event.id }),
      sb.from('event_feedback').select('*').eq('event_id', event.id).order('created_at', { ascending: false }),
    ]);
    if (r.error) { setError(r.error.message); return; }
    const emails = new Map(((m.data ?? []) as { user_id: string; email: string }[]).map((x) => [x.user_id, x.email]));
    setRegs(((r.data ?? []) as Registration[]).map((x) => ({ ...x, email: emails.get(x.user_id) ?? null })));
    setFb((f.data ?? []) as Feedback[]);
  }, [event.id]);
  useEffect(() => { void load(); }, [load]);

  const active = useMemo(() => (regs ?? []).filter((r) => !r.cancelled_at), [regs]);
  const count = (key: 'level' | 'source' | 'city') => {
    const m = new Map<string, number>();
    for (const r of active) { const k = (r[key] as string | null) || '—'; m.set(k, (m.get(k) ?? 0) + 1); }
    const label = (k: string) => key === 'level' ? LEVELS.find((l) => l.key === k)?.[lang] ?? k : key === 'source' ? SOURCES.find((s) => s.key === k)?.[lang] ?? k : k;
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${label(k)} ${n}`).join(' · ');
  };
  const toggle = async (r: Registration) => {
    const { error: e } = await supabaseBrowser().from('event_registrations').update({ attended: !r.attended }).eq('id', r.id);
    if (e) setError(e.message); else setRegs((rs) => rs && rs.map((x) => (x.id === r.id ? { ...x, attended: !r.attended } : x)));
  };
  const csv = () => {
    const blob = new Blob(['﻿' + registrationsCsv(regs ?? [], lang)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${event.slug}-sign-ups.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const sum = feedbackSummary(fb);

  if (error) return <ErrorBox message={error} onRetry={() => void load()} />;
  if (!regs) return <Loading />;
  return (
    <div className="space-y-3 border-t-2 pt-3">
      <div role="tablist" className="flex gap-2">
        {(['people', 'feedback'] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('min-h-11 rounded-xl px-3 text-sm font-bold', tab === k ? 'bg-lavender text-heading' : 'text-secondary hover:bg-bg')}>{k === 'people' ? t('Sign-ups ({n})', { n: active.length }) : t('Feedback ({n})', { n: fb.length })}</button>)}
      </div>
      {tab === 'people' && (
        <>
          <div className="grid gap-2 text-xs text-secondary @3xl:grid-cols-3">
            <p><span className="font-bold text-ink">{t('Level')}:</span> {count('level') || '—'}</p>
            <p><span className="font-bold text-ink">{t('Heard from')}:</span> {count('source') || '—'}</p>
            <p><span className="font-bold text-ink">{t('City')}:</span> {count('city') || '—'}</p>
          </div>
          <div className="flex flex-wrap gap-2"><Button variant="secondary" size="sm" onClick={csv} disabled={!regs.length}><Download size={14} aria-hidden />{t('Download CSV')}</Button>
            <Pill tone="neutral">{t('Attended: {n}', { n: active.filter((r) => r.attended).length })}</Pill>
            <Pill tone="orange">{t('Waiting for a parent: {n}', { n: active.filter((r) => r.age_band === 'under18' && !r.parent_consent_at).length })}</Pill></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs text-secondary"><tr><th className="py-2 pr-2">{t('Attended')}</th><th className="pr-2">{t('Name')}</th><th className="pr-2">{t('Email')}</th><th className="pr-2">{t('School')}</th><th className="pr-2">{t('City')}</th><th>{t('Age')}</th></tr></thead>
              <tbody>{regs.map((r) => (
                <tr key={r.id} className={cn('border-t', r.cancelled_at && 'opacity-50')}>
                  <td className="py-2 pr-2"><input type="checkbox" aria-label={t('{name} attended', { name: r.full_name })} className="h-5 w-5" checked={r.attended} onChange={() => void toggle(r)} disabled={!!r.cancelled_at} /></td>
                  <td className="pr-2 font-bold">{r.full_name}{r.cancelled_at && <span className="ml-1 text-xs font-normal text-secondary">({t('cancelled')})</span>}</td>
                  <td className="pr-2">{r.email}</td><td className="pr-2">{r.school}</td><td className="pr-2">{r.city}</td>
                  <td>{r.age_band === 'under18' ? (r.parent_consent_at ? t('Under 18, parent agreed') : t('Under 18, waiting')) : '18+'}</td>
                </tr>))}</tbody>
            </table>
          </div>
        </>
      )}
      {tab === 'feedback' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-3 text-sm">
            <Pill tone="yellow" icon={<Star size={12} aria-hidden />}>{sum.avgStars != null ? t('{n} average stars', { n: sum.avgStars }) : t('No ratings yet')}</Pill>
            {sum.recommendScore != null && <Pill tone="blue">{t('Recommend score {n} ({count} answers)', { n: sum.recommendScore, count: sum.recommendCount })}</Pill>}
            <span className="text-xs text-secondary">{sum.starCounts.map((c, i) => `${i + 1}★ ${c}`).join(' · ')}</span>
          </div>
          <ul className="space-y-2">{fb.map((f) => (
            <li key={f.id} className="rounded-2xl bg-bg p-3 text-sm">
              <p className="font-bold">{'★'.repeat(f.stars)}<span className="text-border">{'★'.repeat(5 - f.stars)}</span>{f.recommend != null && <span className="ml-2 text-xs font-normal text-secondary">{t('Recommend: {n}/10', { n: f.recommend })}</span>}</p>
              {f.most_useful && <p className="mt-1"><span className="font-bold">{t('Most useful')}:</span> {f.most_useful}</p>}
              {f.improve && <p className="mt-1"><span className="font-bold">{t('Do better')}:</span> {f.improve}</p>}
              {f.next_topic && <p className="mt-1"><span className="font-bold">{t('Next topic')}:</span> {f.next_topic}</p>}
            </li>))}</ul>
        </div>
      )}
    </div>
  );
}
