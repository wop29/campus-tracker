'use client';
import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Card } from '@/components/ui';
import { useLang } from '@/components/lang';
import { useToast } from '@/components/toast';
import { supabaseBrowser } from '@/lib/supabase/client';
import { readSettingsRow } from '@/lib/settings-read';
import { saveSettingsPatch } from '@/lib/settings';
import { DEFAULT_EVENT_NOTIFY, parseEventNotify, type EventNotifyPrefs } from '@/lib/events';

const ROWS: { key: keyof EventNotifyPrefs; label: string; hint: string }[] = [
  { key: 'reminders', label: 'Event reminders', hint: 'A day before and an hour before an event you signed up for.' },
  { key: 'updates', label: 'Event changes', hint: 'A new time, or an event being cancelled.' },
  { key: 'recording', label: 'Recordings', hint: 'When the recording of an event you signed up for is up.' },
  { key: 'feedback', label: 'Feedback requests', hint: 'The day after an event, with one reminder three days later.' },
  { key: 'newEvents', label: 'New events', hint: 'When an event for students like you is announced.' },
];

/** One switch per kind of event notification, saved to the account. */
export function EventNotifySection() {
  const { t } = useLang();
  const toast = useToast();
  const [prefs, setPrefs] = useState<EventNotifyPrefs>(DEFAULT_EVENT_NOTIFY);
  useEffect(() => { void readSettingsRow(supabaseBrowser()).then(({ settings }) => setPrefs(parseEventNotify((settings as Record<string, unknown> | null)?.event_notify))).catch(() => {}); }, []);
  const flip = async (k: keyof EventNotifyPrefs) => {
    const next = { ...prefs, [k]: !prefs[k] };
    setPrefs(next);
    try { await saveSettingsPatch(supabaseBrowser(), { event_notify: next }); toast(t('Saved')); }
    catch (e) { setPrefs(prefs); toast((e as Error).message, 'err'); }
  };
  return (
    <Card className="my-4">
      <h2 className="flex items-center gap-2 text-lg font-extrabold"><CalendarDays size={18} aria-hidden />{t('Event notifications')}</h2>
      <p className="text-sm text-secondary">{t('Choose what shows up in the bell about events.')}</p>
      <ul className="mt-3 divide-y-2 divide-border/60">
        {ROWS.map((r) => (
          <li key={r.key} className="flex min-h-14 items-center justify-between gap-3 py-2">
            <div><p className="text-sm font-bold">{t(r.label)}</p><p className="text-xs text-secondary">{t(r.hint)}</p></div>
            <button type="button" role="switch" aria-checked={prefs[r.key]} aria-label={t(r.label)} onClick={() => void flip(r.key)} className="relative flex h-11 w-14 shrink-0 items-center justify-center">
              <span className={`relative block h-7 w-12 rounded-full border-2 transition ${prefs[r.key] ? 'border-fun-green-dark bg-fun-green' : 'border-border bg-bg'}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-all ${prefs[r.key] ? 'left-[22px]' : 'left-0.5'}`} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
