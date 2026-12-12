'use client';
import { T } from '@/components/t';
import { useEffect, useState } from 'react';
import { Vibrate } from 'lucide-react';
import { Card } from '@/components/ui';
import { buzz, hapticsOn, hapticsSupported, setHaptics } from '@/lib/haptics';

/** Gentle vibration on meaningful moments. Only shown as working where the phone supports it. */
export function FeelSection() {
  const [on, setOn] = useState(true);
  const [supported, setSupported] = useState<boolean | null>(null);
  useEffect(() => { setOn(hapticsOn()); setSupported(hapticsSupported()); }, []);
  return (
    <Card className="my-4">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold"><Vibrate size={18} aria-hidden /> <T>{"Little vibrations"}</T></h2>
          <p className="text-sm text-secondary"><T>{"A tiny buzz when you tick an item, save, or submit."}</T>{" "}{supported === false ? 'This device or browser does not vibrate, so nothing will happen here.' : 'Only on phones that support it.'}</p>
        </div>
        <button type="button" role="switch" aria-checked={on} aria-label="Little vibrations" onClick={() => { const n = !on; setOn(n); setHaptics(n); if (n) buzz('success'); }}
          className="relative flex h-11 w-14 shrink-0 items-center justify-center">
          <span className={`relative block h-7 w-12 rounded-full border-2 transition ${on ? 'border-fun-green-dark bg-fun-green' : 'border-border bg-bg'}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
          </span>
        </button>
      </div>
    </Card>
  );
}
