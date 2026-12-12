import { T } from '@/components/t';
import Link from 'next/link';
import { ThemeLoader } from '@/components/theme/theme-loader';
import { Mascot } from '@/components/mascot';
import { PublicHeaderActions } from '@/components/events/public-header';

/** Public event pages: no sidebar, just the logo, the language switch and a way in. */
export default function PublicEventLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg">
      <ThemeLoader fromDb={false} />
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-display text-lg font-bold text-heading"><Mascot pose="wave" size={36} /><T>{"Campus Quest"}</T></Link>
        <PublicHeaderActions />
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-16">{children}</main>
    </div>
  );
}
