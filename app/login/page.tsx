'use client';
import { T } from '@/components/t';
import { useEffect, useState } from 'react';
import { APP_NAME } from '@/lib/constants';
import { useRouter } from 'next/navigation';
import { supabaseBrowser, supabaseConfigured } from '@/lib/supabase/client';
import { Button, Card, Field, Input } from '@/components/ui';
import { Mascot } from '@/components/mascot';
import { ThemeLoader } from '@/components/theme/theme-loader';
import { LangToggle, useT } from '@/components/lang';
import { Eye, EyeOff } from 'lucide-react';

/** Where to go after signing in: only a path on this site (an event page, say), never another site. */
function nextPath(): string {
  const n = new URLSearchParams(window.location.search).get('next');
  return n && /^\/(?!\/)[\w\-/?=&%.]*$/.test(n) ? n : '/';
}

export default function LoginPage() {
  const t = useT();
  const router = useRouter();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null); const [info, setInfo] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  // Google sign-in shows only once it is switched on in Supabase, so nobody hits a "provider is not enabled" page.
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('error')) setError(p.get('error') === 'confirmation_failed' ? t('That sign-in link did not work. Please try again.') : t('Google sign-in did not finish. Please try again.'));
    if (p.get('mode') === 'up') setMode('up');
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { external?: { google?: boolean } } | null) => setGoogle(!!j?.external?.google))
      .catch(() => setGoogle(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function withGoogle() {
    setError(null); setBusy(true);
    const { error } = await supabaseBrowser().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath())}`, queryParams: { prompt: 'select_account' } } });
    if (error) { setError(error.message); setBusy(false); }
  }
  if (!supabaseConfigured()) return <div className="mx-auto max-w-md p-10 text-sm"><T>{"Supabase is not configured. See README.md (Setup)."}</T></div>;
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null); setInfo(null); setBusy(true);
    const sb = supabaseBrowser();
    if (mode === 'up') {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath())}` } });
      if (error) setError(error.message);
      else if (!data.session) setInfo(t('Check your email to confirm your account, then sign in.'));
      else router.replace(nextPath());
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) setError(error.message); else router.replace(nextPath());
    }
    setBusy(false);
  }
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-8 p-4 md:flex-row md:gap-14">
      <LangToggle className="absolute right-4 top-4" />
      <ThemeLoader fromDb={false} />
      <div className="max-w-sm text-center md:text-left">
        <div className="flex justify-center md:justify-start"><Mascot pose="wave" size={150} alt={t('Mochi, the Campus Quest mascot, waving hello')} priority animate /></div>
        <p className="mt-3 text-3xl font-extrabold tracking-tight text-ink">{t('Your path to university, one small win at a time.')}</p>
        <p className="mt-2 text-sm text-secondary">{t('Track schools, essays and deadlines in one friendly place.')}</p>
      </div>
      <Card className="w-full max-w-sm space-y-4">
        <div><h1 className="text-xl font-extrabold">{APP_NAME}</h1><p className="text-sm text-secondary">{t(mode === 'in' ? 'Sign in to your account' : 'Create your account')}</p></div>
        {google && (
          <>
            <button type="button" onClick={() => void withGoogle()} disabled={busy}
              className="flex min-h-11 w-full items-center justify-center gap-3 rounded-xl border-2 border-b-4 border-border bg-surface px-4 py-2 text-sm font-bold text-ink transition hover:bg-bg disabled:opacity-60">
              <svg aria-hidden width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              {t('Continue with Google')}
            </button>
            <p className="flex items-center gap-3 text-xs font-bold uppercase tracking-wide text-secondary"><span className="h-px flex-1 bg-line" />{t('or use email')}<span className="h-px flex-1 bg-line" /></p>
          </>
        )}
        <form onSubmit={submit} className="space-y-3">
          <Field label={t('Email')}><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          <Field label={t('Password')} hint={mode === 'up' ? t('At least 8 characters') : undefined}><div className="relative"><Input type={showPw ? 'text' : 'password'} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} className="pr-12!" /><button type="button" onClick={(e) => { e.preventDefault(); setShowPw((v) => !v); }} aria-pressed={showPw} aria-label={showPw ? t('Hide password') : t('Show password')} title={showPw ? t('Hide password') : t('Show password')} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-secondary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-current">{showPw ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}</button></div></Field>
          {error && <p className="text-sm font-medium text-danger" role="alert">{error}</p>}
          {info && <p className="text-sm font-medium text-success">{info}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{t(busy ? 'Please wait...' : mode === 'in' ? 'Sign in' : 'Create account')}</Button>
        </form>
        <button className="text-sm font-bold text-accent underline" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setError(null); }}>{t(mode === 'in' ? 'Need an account? Sign up' : 'Have an account? Sign in')}</button>
      </Card>
    </div>
  );
}
