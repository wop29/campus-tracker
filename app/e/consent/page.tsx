'use client';
import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useLang } from '@/components/lang';
import { Button, Card, Field, Input } from '@/components/ui';
import { Mascot } from '@/components/mascot';
import { supabaseBrowser } from '@/lib/supabase/client';

type Done = { event_title: string; student_name: string; already: boolean };

/** The parent's page: what their child signed up for, what we keep, and one button to say yes. Works signed out. */
export default function ConsentPage() {
  const { t } = useLang();
  const [token, setToken] = useState<string | null>(null);
  const [name, setName] = useState(''); const [agree, setAgree] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => {
    const tk = new URLSearchParams(window.location.search).get('token');
    setToken(tk && /^[0-9a-f-]{36}$/i.test(tk) ? tk : '');
  }, []);

  async function yes(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!name.trim()) { setError(t('Please write your name.')); return; }
    if (!agree) { setError(t('Tick the box to say yes.')); return; }
    setBusy(true);
    const { data, error: err } = await supabaseBrowser().rpc('confirm_parent_consent', { p_token: token, p_parent_name: name.trim() });
    setBusy(false);
    const row = ((data as Done[] | null) ?? [])[0];
    if (err) setError(err.message); else if (!row) setError(t('This link is not valid any more. Ask your child to sign up again.')); else setDone(row);
  }

  if (token === null) return null;
  return (
    <Card className="mx-auto mt-6 max-w-lg space-y-4">
      <Mascot pose={done ? 'cheer' : 'wave'} size={110} className="mx-auto" />
      {done ? (
        <div className="space-y-2 text-center">
          <p className="flex items-center justify-center gap-2 font-display text-2xl font-bold text-heading"><CheckCircle2 className="text-success" aria-hidden />{t('Thank you!')}</p>
          <p className="text-sm text-secondary">{t('{name} can now join "{title}". We will send reminders before it starts.', { name: done.student_name, title: done.event_title })}</p>
        </div>
      ) : !token ? (
        <p className="text-center text-sm text-secondary">{t('This link is not valid any more. Ask your child to sign up again.')}</p>
      ) : (
        <form onSubmit={yes} className="space-y-4">
          <h1 className="text-center font-display text-2xl font-bold text-heading">{t('Your child signed up for a free Campus Quest event')}</h1>
          <div className="space-y-2 rounded-2xl bg-bg p-4 text-sm leading-relaxed">
            <p>{t('Campus Quest helps Indonesian students plan their studies abroad. Our events are free online sessions about choosing universities, scholarships and applications.')}</p>
            <p>{t('We keep your child’s name, school, city and email to run the event and send reminders. Sessions are recorded and shared with signed-in students. We never sell data, and you can ask us to delete it at any time.')}</p>
          </div>
          <Field label={t('Your name (parent or guardian)')}><Input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-accent)]" />
            <span>{t('I am this student’s parent or guardian, and I agree to them joining and to Campus Quest keeping their details as described above.')}</span>
          </label>
          {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? t('Please wait...') : t('Yes, I agree')}</Button>
        </form>
      )}
    </Card>
  );
}
