'use client';
import { T } from '@/components/t';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { InkStamp } from '@/components/ink-stamp';
import { useOverviewData } from '@/components/overview/use-overview';
import { buildPassport, type PassportStamp } from '@/lib/passport';
import { cn } from '@/lib/utils';

// Ink colours. Text never relies on colour alone: every stamp also says what state it is in.
const INK: Record<PassportStamp['state'], string> = { preparing: '#9AA29A', close: '#5E9E4A', submitted: '#2E6B3A', admitted: '#B8860B' };
const PER_PAGE = 4; // stamps on one passport page

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');

function Stamp({ s }: { s: PassportStamp }) {
  const inked = s.state === 'submitted' || s.state === 'admitted';
  const status = s.state === 'admitted' ? 'Admitted' : s.state === 'submitted' ? `Sent ${fmt(s.submittedOn)}` : s.total ? `${s.done} of ${s.total} ready` : 'Just started';
  return (
    <Link href={`/applications?a=${s.appId}`} className="group flex flex-col items-center gap-1 rounded-2xl p-1 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
      <span className={cn('relative flex items-center justify-center rounded-full transition group-hover:scale-105', !inked && 'rounded-2xl border-2 border-dashed border-[#c9bfa4] p-1')}>
        <InkStamp stamp={s.stamp} size={inked ? 104 : 92} color={INK[s.state]} rotate={inked ? s.rotate : 0} press={inked}
          className={cn(!inked && 'opacity-50')} label={`${s.school}${s.city ? `, ${s.city}` : ''}: ${status}`} />
      </span>
      <span className="max-w-[130px] truncate text-sm font-extrabold text-[#2f3a2b]">{s.school}</span>
      <span className={cn('text-xs font-bold', inked ? 'text-[#2E6B3A]' : 'text-[#6b6a5e]')}>{status}</span>
    </Link>
  );
}

/** Journey's passport: one stamp per application, inked once it is sent. Drawn over the painted passport pages. */
export function Passport() {
  const { data, loading } = useOverviewData();
  const stamps = useMemo(() => (data ? buildPassport(data) : []), [data]);
  return <PassportView stamps={stamps} loading={loading && !data} />;
}

export function PassportView({ stamps, loading }: { stamps: PassportStamp[]; loading: boolean }) {
  const [spread, setSpread] = useState(0);
  const sent = stamps.filter((s) => s.state === 'submitted' || s.state === 'admitted').length;
  const pages: PassportStamp[][] = [];
  for (let i = 0; i < Math.max(stamps.length, 1); i += PER_PAGE) pages.push(stamps.slice(i, i + PER_PAGE));
  const spreads = Math.ceil(pages.length / 2);
  const left = pages[spread * 2] ?? [], right = pages[spread * 2 + 1] ?? [];

  return (
    <section aria-labelledby="passport-h" className="relative mb-6 overflow-hidden rounded-3xl border-2 bg-surface p-4 shadow-[0_3px_0_var(--color-border)] sm:p-5">
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative painted art */}
      <img src="/art/journey/plane.webp" alt="" aria-hidden className="plane-glide pointer-events-none absolute right-4 top-2 hidden w-40 sm:block" />
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 pr-0 sm:pr-44">
        <div>
          <h2 id="passport-h" className="font-display text-3xl font-bold text-heading"><T>{"Your passport"}</T></h2>
          <p className="text-sm text-secondary">
            {loading ? 'Opening your passport...' : stamps.length === 0 ? 'Start an application and its stamp appears here.' : `${stamps.length} ${stamps.length === 1 ? 'school' : 'schools'} · ${sent} stamped. A stamp is inked when you confirm you submitted.`}
          </p>
        </div>
      </div>

      {stamps.length === 0 && !loading ? (
        <div className="flex flex-col items-center gap-4 py-4 sm:flex-row sm:justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- decorative painted art */}
          <img src="/art/passport/cover.webp" alt="" aria-hidden className="w-28 -rotate-6 drop-shadow-md sm:w-32" />
          <div className="max-w-xs text-center sm:text-left">
            <p className="font-extrabold"><T>{"A fresh passport, waiting for its first page"}</T></p>
            <p className="mt-1 text-sm text-secondary"><T>{"Pick a university and start an application. Each one gets a stamp from its city."}</T></p>
            <Link href="/schools" className="mt-3 inline-flex min-h-11 items-center rounded-2xl border-2 border-b-4 border-fun-green-dark bg-fun-green px-4 text-sm font-extrabold text-on-fun"><T>{"Find universities"}</T></Link>
          </div>
        </div>
      ) : (
        <>
          {/* Wide screens: the open passport with two pages. */}
          <div className="relative hidden aspect-[1.6] w-full bg-contain bg-center bg-no-repeat sm:block" style={{ backgroundImage: 'url(/art/passport/open.webp)' }}>
            <div className="absolute inset-[9%_7%_9%_7%] grid grid-cols-2 gap-[7%]">
              {[left, right].map((pg, i) => (
                <div key={i} className="grid grid-cols-2 place-items-center content-center gap-y-2">
                  {pg.map((s) => <Stamp key={s.appId} s={s} />)}
                </div>
              ))}
            </div>
          </div>
          {/* Phones: one page at a time. */}
          <div className="relative mx-auto aspect-[0.72] w-full max-w-[340px] bg-contain bg-center bg-no-repeat sm:hidden" style={{ backgroundImage: 'url(/art/passport/page.webp)' }}>
            <div className="absolute inset-[12%_10%] grid grid-cols-2 place-items-center content-center gap-y-3">
              {(pages[spread] ?? []).map((s) => <Stamp key={s.appId} s={s} />)}
            </div>
          </div>
          {/* Page buttons: a spread holds two pages on wide screens, a phone shows one page at a time. */}
          {[{ total: spreads, cls: 'hidden sm:flex' }, { total: pages.length, cls: 'flex sm:hidden' }].map(({ total, cls }) => total > 1 && (
            <div key={cls} className={cn('mt-3 items-center justify-center gap-3', cls)}>
              <button type="button" onClick={() => setSpread((p) => Math.max(0, p - 1))} disabled={spread === 0} aria-label="Previous page"
                className="flex h-11 w-11 items-center justify-center rounded-full border-2 bg-bg disabled:opacity-40"><ChevronLeft size={18} aria-hidden /></button>
              <span className="text-xs font-bold text-secondary"><T>{"Page"}</T>{" "}{Math.min(spread, total - 1) + 1} of {total}</span>
              <button type="button" onClick={() => setSpread((p) => Math.min(total - 1, p + 1))} disabled={spread >= total - 1} aria-label="Next page"
                className="flex h-11 w-11 items-center justify-center rounded-full border-2 bg-bg disabled:opacity-40"><ChevronRight size={18} aria-hidden /></button>
            </div>
          ))}
          <p className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs font-bold text-secondary">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-dashed border-[#9AA29A]" aria-hidden /><T>{"Preparing"}</T></span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-[#2E6B3A]" aria-hidden /><T>{"Sent"}</T></span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-[#B8860B]" aria-hidden /><T>{"Admitted"}</T></span>
          </p>
        </>
      )}
    </section>
  );
}
