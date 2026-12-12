'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LangToggle, useT } from '@/components/lang';
import { supabaseBrowser } from '@/lib/supabase/client';

export function PublicHeaderActions() {
  const t = useT();
  const path = usePathname();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => { void supabaseBrowser().auth.getUser().then(({ data }) => setSignedIn(!!data.user)); }, []);
  return (
    <div className="flex items-center gap-2">
      <LangToggle />
      {signedIn === false && <Link href={`/login?next=${encodeURIComponent(path)}`} className="min-h-11 rounded-xl px-3 py-2.5 text-sm font-bold text-accent hover:bg-surface">{t('Sign in')}</Link>}
      {signedIn && <Link href="/events" className="min-h-11 rounded-xl px-3 py-2.5 text-sm font-bold text-accent hover:bg-surface">{t('My events')}</Link>}
    </div>
  );
}
