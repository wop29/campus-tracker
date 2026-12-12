import type { Metadata } from 'next';
import { PublicEvent } from '@/components/events/public-event';

type Params = { params: Promise<{ slug: string }> };

/** Title and summary for link previews in WhatsApp and Instagram. Reads only what the public page shows. */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || !/^[a-z0-9-]{3,60}$/.test(slug)) return { title: 'Campus Quest event' };
  try {
    const r = await fetch(`${url}/rest/v1/events?slug=eq.${slug}&select=title_en,title_id,summary_en,summary_id`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, next: { revalidate: 300 } });
    const [e] = r.ok ? ((await r.json()) as { title_en: string; title_id: string | null; summary_en: string | null; summary_id: string | null }[]) : [];
    if (!e) return { title: 'Campus Quest event' };
    const title = e.title_id ? `${e.title_id} · Campus Quest` : `${e.title_en} · Campus Quest`;
    const description = e.summary_id || e.summary_en || 'Free online session from Campus Quest.';
    return { title, description, openGraph: { title, description, images: [{ url: '/og.png', width: 1200, height: 630 }] } };
  } catch { return { title: 'Campus Quest event' }; }
}

export default async function Page({ params }: Params) {
  const { slug } = await params;
  return <PublicEvent slug={slug} />;
}
