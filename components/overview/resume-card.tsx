'use client';
import { T } from '@/components/t';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Card, Textarea } from '@/components/ui';
import { useToast } from '@/components/toast';
import { supabaseBrowser } from '@/lib/supabase/client';
import { readSettingsRow } from '@/lib/settings-read';
import { saveSettingsPatch } from '@/lib/settings';
import { parseResumeNote, resumeCard, welcomeBack, type ActionEvent, type ResumeNote } from '@/lib/resume';
import type { OverviewData } from '@/lib/overview-data';
import { fmtDate } from '@/lib/utils';

/** "Pick up where you left off": last thing done, the student's own note to themselves, and one small next step. */
export function ResumeCardPanel({ data, now }: { data: OverviewData; now: Date }) {
  const [actions, setActions] = useState<ActionEvent[]>([]);
  const c = resumeCard(data, now, actions);
  const toast = useToast();
  const [note, setNote] = useState<ResumeNote | null>(null);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    const sb = supabaseBrowser();
    void readSettingsRow(sb).then(({ settings }) => { if (live) setNote(parseResumeNote((settings as Record<string, unknown> | null)?.resume_note)); });
    void sb.from('xp_events').select('kind,occurred_at,source_table,source_id').eq('source_table', 'application_requirements').order('occurred_at', { ascending: false }).limit(20)
      .then(({ data: rows }) => { if (live && rows) setActions(rows as ActionEvent[]); });
    return () => { live = false; };
  }, []);
  async function save(text: string) {
    setBusy(true);
    try {
      const v = text.trim() ? { text: text.trim().slice(0, 500), at: new Date().toISOString() } : null;
      await saveSettingsPatch(supabaseBrowser(), { resume_note: v });
      setNote(v); setEditing(false); toast(v ? 'Note saved for next time.' : 'Note cleared.', 'ok');
    } catch (e) { toast((e as Error).message, 'err'); } finally { setBusy(false); }
  }
  if (!c.last && !c.next && !note) return null;
  return (
    <Card className="mb-4 border-fun-blue-dark/40">
      <h2 className="text-base font-extrabold"><T>{"Pick up where you left off"}</T></h2>
      <p className="mt-0.5 text-sm text-secondary">{welcomeBack(c.awayDays)}</p>
      <dl className="mt-3 grid gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-xs font-extrabold uppercase tracking-wide text-secondary"><T>{"Last thing you did"}</T></dt>
          <dd className="mt-0.5 text-sm">{c.last ? <Link href={c.last.href} className="font-bold text-accent hover:underline"><T>{c.last.title}</T></Link> : 'Nothing yet'}{c.last && <span className="block text-xs text-secondary">{c.last.school}, {fmtDate(c.last.at)}</span>}</dd>
        </div>
        <div>
          <dt className="text-xs font-extrabold uppercase tracking-wide text-secondary"><T>{"Your note to yourself"}</T></dt>
          <dd className="mt-0.5 text-sm">
            {editing ? (
              <span className="flex flex-col gap-2">
                <Textarea aria-label="Note for next time" rows={3} maxLength={500} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="For example: intro of HBS essay 1 feels flat, try the story about the Jakarta pitch." />
                <span className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => void save(draft)}><T>{"Save note"}</T></Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setEditing(false)}><T>{"Cancel"}</T></Button></span>
              </span>
            ) : note ? (
              <><span className="whitespace-pre-wrap break-words">{note.text}</span><span className="block text-xs text-secondary"><T>{"Written"}</T>{" "}{fmtDate(note.at)}</span>
                <span className="mt-1 flex gap-3 text-xs font-bold"><button type="button" className="min-h-9 text-accent underline" onClick={() => { setDraft(note.text); setEditing(true); }}><T>{"Edit"}</T></button><button type="button" className="min-h-9 text-secondary underline" disabled={busy} onClick={() => void save('')}><T>{"Clear"}</T></button></span></>
            ) : (
              <button type="button" className="min-h-9 text-left font-bold text-accent underline" onClick={() => { setDraft(''); setEditing(true); }}><T>{"Leave a note for next time"}</T></button>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-extrabold uppercase tracking-wide text-secondary"><T>{"One small next step"}</T></dt>
          <dd className="mt-0.5 text-sm">{c.next ? <><Link href={c.next.href} className="font-bold text-accent hover:underline"><T>{c.next.title}</T></Link><span className="block text-xs text-secondary">{c.next.school}</span></> : 'Everything required is done. Nice.'}</dd>
        </div>
      </dl>
    </Card>
  );
}
