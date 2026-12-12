'use client';
import { T } from '@/components/t';
import { useEffect, useState } from 'react';
import { Check, Copy, MessageCircle } from 'lucide-react';
import { useLang } from '@/components/lang';
import { Button, Field, Input, Select } from '@/components/ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { LEVELS, SOURCES, type EventRow, type Registration } from '@/lib/events';

type Props = { event: EventRow; onDone: (r: Registration) => void };

/**
 * The short sign-up: name, school and level, city, how they heard, and age band. Under 18 adds a parent's email.
 * Consent is its own tick box with plain words, never folded into the terms.
 */
export function SignupForm({ event, onDone }: Props) {
  const { lang, t } = useLang();
  const [name, setName] = useState(''); const [school, setSchool] = useState(''); const [level, setLevel] = useState('');
  const [city, setCity] = useState(''); const [source, setSource] = useState(''); const [age, setAge] = useState<'' | 'under18' | '18plus'>('');
  const [parent, setParent] = useState(''); const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);

  // Fill in what the student already told us, so returning students only confirm.
  useEffect(() => {
    void (async () => {
      const sb = supabaseBrowser();
      const { data: u } = await sb.auth.getUser();
      if (!u.user) return;
      const { data } = await sb.from('applicant_profiles').select('full_name,preferred_name,current_city').eq('user_id', u.user.id).maybeSingle();
      const meta = (u.user.user_metadata ?? {}) as Record<string, string>;
      setName((n) => n || (data?.full_name as string) || meta.full_name || meta.name || '');
      setCity((c) => c || (data?.current_city as string) || '');
    })();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!age) { setError(t('Pick your age group.')); return; }
    if (age === 'under18' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(parent.trim())) { setError(t("Add your parent or guardian's email.")); return; }
    if (!agree) { setError(t('Tick the box to agree before signing up.')); return; }
    setBusy(true);
    const sb = supabaseBrowser();
    const { data: u } = await sb.auth.getUser();
    if (!u.user) { setBusy(false); setError(t('Please sign in first.')); return; }
    const row = { event_id: event.id, user_id: u.user.id, full_name: name.trim(), school: school.trim() || null, level: level || null, city: city.trim() || null, source: source || null, age_band: age, parent_email: age === 'under18' ? parent.trim() : null };
    // A student who cancelled before signs up again on the same row.
    const { data: old } = await sb.from('event_registrations').select('id').eq('event_id', event.id).eq('user_id', u.user.id).maybeSingle();
    const res = old
      ? await sb.from('event_registrations').update({ ...row, cancelled_at: null }).eq('id', old.id).select('*').single()
      : await sb.from('event_registrations').insert(row).select('*').single();
    setBusy(false);
    if (res.error) { setError(/full/i.test(res.error.message) ? t('Sorry, this event is full.') : /not open/i.test(res.error.message) ? t('Sign-up for this event has closed.') : res.error.message); return; }
    const r = res.data as Registration;
    if (r.age_band === 'under18') void fetch('/api/events/parent-email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ registrationId: r.id, lang }) }).catch(() => {});
    onDone(r);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label={t('Your full name')}><Input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('School or university')}><Input maxLength={160} value={school} onChange={(e) => setSchool(e.target.value)} placeholder={t('e.g. SMAN 3 Bandung or ITB')} /></Field>
        <Field label={t('What are you doing now?')}>
          <Select value={level} onChange={(e) => setLevel(e.target.value)}><option value="">{t('Choose one')}</option>{LEVELS.map((l) => <option key={l.key} value={l.key}>{lang === 'id' ? l.id : l.en}</option>)}</Select>
        </Field>
        <Field label={t('City')}><Input maxLength={120} value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" /></Field>
        <Field label={t('How did you hear about this event?')}>
          <Select value={source} onChange={(e) => setSource(e.target.value)}><option value="">{t('Choose one')}</option>{SOURCES.map((s) => <option key={s.key} value={s.key}>{lang === 'id' ? s.id : s.en}</option>)}</Select>
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1 text-xs font-bold text-secondary">{t('How old are you?')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {([['under18', t('Under 18')], ['18plus', t('18 or older')]] as const).map(([k, label]) => (
            <label key={k} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border-2 px-3 text-sm font-bold ${age === k ? 'border-fun-green-dark bg-fun-green/20' : 'border-border'}`}>
              <input type="radio" name="age" value={k} checked={age === k} onChange={() => setAge(k)} className="sr-only" /><T>{label}</T>
            </label>
          ))}
        </div>
      </fieldset>
      {age === 'under18' && (
        <Field label={t("Parent or guardian's email")} hint={t('We send them a short email with one button to say yes. Your join link appears after that.')}>
          <Input type="email" required value={parent} onChange={(e) => setParent(e.target.value)} placeholder="nama@email.com" />
        </Field>
      )}
      <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-bg p-3 text-xs leading-relaxed">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-accent)]" />
        <span>{t('I agree that Campus Quest keeps these answers to run this event, send me reminders and improve future events. The session is recorded and the recording is shared with signed-in students. I can ask for my data to be deleted at any time.')}</span>
      </label>
      {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{busy ? t('Please wait...') : t('Sign up for this event')}</Button>
    </form>
  );
}

/** After an under-18 sign-up: the consent link to forward, in case the email does not arrive. */
export function ParentLink({ token, eventTitle }: { token: string; eventTitle: string }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const url = typeof window !== 'undefined' ? `${window.location.origin}/e/consent?token=${token}` : '';
  const msg = t('Hi, I signed up for "{title}" on Campus Quest. Could you tap this link to say yes? {url}', { title: eventTitle, url });
  return (
    <div className="rounded-2xl border-2 border-dashed border-fun-orange/60 bg-fun-orange/10 p-3 text-sm">
      <p className="font-bold">{t('One more step: your parent or guardian says yes')}</p>
      <p className="mt-1 text-secondary">{t('We emailed them. If it does not arrive, send them this link yourself.')}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => { void navigator.clipboard.writeText(msg).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); }}>
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}{copied ? t('Copied') : t('Copy message')}
        </Button>
        <a href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer" className="btn-3d inline-flex min-h-11 items-center gap-2 rounded-2xl border-2 border-b-4 border-fun-green-dark bg-fun-green px-3 text-sm font-bold text-on-fun">
          <MessageCircle size={14} aria-hidden />{t('Send on WhatsApp')}
        </a>
      </div>
    </div>
  );
}
