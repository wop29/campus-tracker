'use client';
import { useState } from 'react';
import { Star } from 'lucide-react';
import { useLang } from '@/components/lang';
import { Button, Field, Textarea, Input } from '@/components/ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { buzz } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import type { Feedback } from '@/lib/events';

/** One screen: stars first (enough on their own), then three short optional questions and the 0 to 10 question. */
export function FeedbackForm({ eventId, existing, onSaved }: { eventId: string; existing: Feedback | null; onSaved: (f: Feedback) => void }) {
  const { t } = useLang();
  const [stars, setStars] = useState(existing?.stars ?? 0);
  const [useful, setUseful] = useState(existing?.most_useful ?? '');
  const [improve, setImprove] = useState(existing?.improve ?? '');
  const [next, setNext] = useState(existing?.next_topic ?? '');
  const [rec, setRec] = useState<number | null>(existing?.recommend ?? null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const editable = !existing || Date.now() - Date.parse(existing.created_at) < 7 * 86_400_000;

  async function save(e?: React.FormEvent) {
    e?.preventDefault(); setError(null);
    if (!stars) { setError(t('Tap a star first.')); return; }
    setBusy(true);
    const sb = supabaseBrowser();
    const row = { event_id: eventId, stars, most_useful: useful.trim() || null, improve: improve.trim() || null, next_topic: next.trim() || null, recommend: rec };
    const res = existing
      ? await sb.from('event_feedback').update(row).eq('id', existing.id).select('*').single()
      : await sb.from('event_feedback').insert(row).select('*').single();
    setBusy(false);
    if (res.error) { setError(res.error.message); return; }
    buzz('success'); setSaved(true); onSaved(res.data as Feedback);
  }

  if (!editable) return <p className="text-sm text-secondary">{t('Thank you for your feedback. It can no longer be changed.')}</p>;
  return (
    <form onSubmit={save} className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-sm font-bold">{t('How was it overall?')}</legend>
        <div className="flex gap-1" role="radiogroup" aria-label={t('Stars')}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={t('{n} out of 5', { n })} onClick={() => setStars(n)}
              className="flex h-12 w-12 items-center justify-center rounded-xl hover:bg-bg">
              <Star size={30} className={cn('transition', n <= stars ? 'fill-fun-orange text-fun-orange' : 'text-border')} aria-hidden />
            </button>
          ))}
        </div>
      </fieldset>
      <Field label={t('What was most useful?')}><Textarea maxLength={2000} value={useful} onChange={(e) => setUseful(e.target.value)} /></Field>
      <Field label={t('What should we do better?')}><Textarea maxLength={2000} value={improve} onChange={(e) => setImprove(e.target.value)} /></Field>
      <Field label={t('What topic do you want next?')}><Input maxLength={500} value={next} onChange={(e) => setNext(e.target.value)} /></Field>
      <fieldset>
        <legend className="mb-2 text-sm font-bold">{t('How likely are you to recommend it to a friend?')}</legend>
        <div className="grid grid-cols-11 gap-1" role="radiogroup">
          {Array.from({ length: 11 }, (_, n) => (
            <button key={n} type="button" role="radio" aria-checked={rec === n} onClick={() => setRec(rec === n ? null : n)}
              className={cn('min-h-11 rounded-lg border-2 text-sm font-bold', rec === n ? 'border-fun-green-dark bg-fun-green text-on-fun' : 'border-border hover:bg-bg')}>{n}</button>
          ))}
        </div>
        <p className="mt-1 flex justify-between text-xs text-secondary"><span>{t('Not likely')}</span><span>{t('Very likely')}</span></p>
      </fieldset>
      {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
      {saved && <p role="status" className="text-sm font-bold text-success">{t('Thank you! This helps us make better events.')}</p>}
      <Button type="submit" disabled={busy}>{busy ? t('Please wait...') : existing ? t('Update my feedback') : t('Send feedback')}</Button>
    </form>
  );
}
