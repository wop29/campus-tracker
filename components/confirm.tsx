'use client';
import { T } from '@/components/t';
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { buzz } from '@/lib/haptics';

/**
 * A friendly confirmation dialog in place of the browser's grey window.confirm. Call askConfirm() anywhere; the host
 * mounted once in the app shell shows it. Resolves true on confirm, false on cancel, Escape or a click outside.
 */
export type ConfirmOptions = { title?: string; message: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean };
type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

let show: ((p: Pending) => void) | null = null;

export function askConfirm(opts: ConfirmOptions | string): Promise<boolean> {
  const o = typeof opts === 'string' ? { message: opts } : opts;
  // Before the host mounts (or outside the app shell) fall back to the browser dialog so nothing is ever skipped.
  if (!show) return Promise.resolve(typeof window !== 'undefined' ? window.confirm(o.message) : false);
  return new Promise((resolve) => show!({ ...o, resolve }));
}

export function ConfirmHost() {
  const [p, setP] = useState<Pending | null>(null);
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => { show = (x) => setP(x); return () => { show = null; }; }, []);
  useEffect(() => { if (p) window.setTimeout(() => ok.current?.focus(), 30); }, [p]);
  if (!p) return null;
  const done = (v: boolean) => { if (v && p.danger) buzz('warn'); p.resolve(v); setP(null); };
  return (
    <Modal open onClose={() => done(false)} title={p.title ?? (p.danger ? 'Are you sure?' : 'Please confirm')}>
      <div className="flex gap-3">
        {p.danger && <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-danger/10 text-danger" aria-hidden><AlertTriangle size={20} /></span>}
        <p className="text-sm text-ink"><T>{p.message}</T></p>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={() => done(false)} className="min-h-11"><T>{p.cancelLabel ?? 'Cancel'}</T></Button>
        <Button ref={ok} variant={p.danger ? 'danger' : 'primary'} onClick={() => done(true)} className="min-h-11"><T>{p.confirmLabel ?? (p.danger ? 'Yes, delete' : 'Confirm')}</T></Button>
      </div>
    </Modal>
  );
}
