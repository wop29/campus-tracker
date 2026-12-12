'use client';
import Link from 'next/link';
import { use } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useT } from '@/components/lang';
import { PublicEvent } from '@/components/events/public-event';

export default function EventInApp({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const t = useT();
  return (
    <div className="space-y-4">
      <Link href="/events" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-accent"><ChevronLeft size={16} aria-hidden />{t('All events')}</Link>
      <PublicEvent slug={slug} inApp />
    </div>
  );
}
