'use client';
import { T } from '@/components/t';
import { mochiReact } from '@/lib/mochi-bus';
import { askConfirm } from '@/components/confirm';
import { ReuseDraftPanel } from './ReuseDraftPanel';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/components/lang';
import { autosaveLabel, localKey, pickStartText, type LocalCopy, type SaveState, type StartFrom } from '@/lib/essay-autosave';
import Link from 'next/link';
import { ArrowLeft, ClipboardPaste, ExternalLink, Save } from 'lucide-react';
import { PROGRAM_COLS, parseProgram, type ProgramRow } from '@/lib/programs';
import { Badge, Button, Card, EmptyState, ErrorBox, Field, Input, Loading, Select, Textarea } from '@/components/ui';
import { useToast } from '@/components/toast';
import { supabaseBrowser } from '@/lib/supabase/client';
import { must, useQuery } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { countWords, wordLimitState } from '@/lib/logic/text';
import { ESSAY_STATUSES, ESSAY_STATUS_LABEL, draftChanged, essayDeadlineNote, essayFormSchema, essaySubtitle, statusAfterSave, fieldErrors, type EssayRow, type EssayStatus, type EssayVersionRow } from '@/lib/essays';
import { appDeadline, appLabel, errMsg, useSchoolsApps } from './data';
import { AiEvalPanel } from './AiEvalPanel';
import { StoryLinker } from './StoryLinker';
import { YourStoryPanel } from './YourStoryPanel';
import { VersionHistory } from './VersionHistory';
import { useUnsavedWarning } from './useUnsavedWarning';

export function EssayEditor({ essayId }: { essayId: string }) {
  const toast = useToast();
  const { schools, apps } = useSchoolsApps();
  const essayQ = useQuery<EssayRow | null>((sb) => sb.from('essays').select('*').eq('id', essayId).is('deleted_at', null).maybeSingle(), [essayId]);
  const versionsQ = useQuery<EssayVersionRow[]>((sb) => sb.from('essay_versions').select('*').eq('essay_id', essayId).order('version_number', { ascending: false }), [essayId]);
  const essay = essayQ.data;
  const [draft, setDraft] = useState<string | null>(null);
  // Arriving from "Link to an application" opens the details with the application picker.
  const [linkMode, setLinkMode] = useState(false);
  useEffect(() => { setLinkMode(new URLSearchParams(window.location.search).get('link') === '1'); }, []);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState<{ title: string; school_id: string; application_id: string; prompt: string; word_limit: string; deadline: string } | null>(null);
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});
  const [savingDetails, setSavingDetails] = useState(false);

  const tr = useT();
  // ---- Autosave -------------------------------------------------------------------------------------------------
  // Writing is kept on the server a moment after typing stops, and in this browser on every pause, so nothing is lost
  // if the tab closes or the internet drops. Only "Save draft" makes a version.
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [restored, setRestored] = useState<{ from: StartFrom; at: string | null } | null>(null);
  const serverText = useRef<string | null>(null);   // what the server holds now (autosave or last version)
  const serverAutosave = useRef(true);              // false until migration 040 exists: then this device only
  useEffect(() => {
    if (!essay || draft !== null) return;
    let local: LocalCopy | null = null;
    try { local = JSON.parse(window.localStorage.getItem(localKey(essay.id)) ?? 'null') as LocalCopy | null; } catch { /* private mode */ }
    const start = pickStartText(essay, local);
    serverAutosave.current = 'autosave_text' in essay;
    serverText.current = essay.autosave_text ?? essay.draft;
    setDraft(start.text);
    if (start.from !== 'version') setRestored({ from: start.from, at: start.at });
  }, [essay, draft]);
  const detailsInit = useRef(false);
  useEffect(() => {
    if (essay && !detailsInit.current) { detailsInit.current = true; setDetails({ title: essay.title, school_id: essay.school_id ?? '', application_id: essay.application_id ?? '', prompt: essay.prompt ?? '', word_limit: essay.word_limit?.toString() ?? '', deadline: essay.deadline ? essay.deadline.slice(0, 10) : '' }); }
  }, [essay]);

  const text = draft ?? '';
  const dirty = !!essay && draft !== null && draftChanged(essay.draft, text);

  const pushAutosave = useCallback(async (value: string) => {
    if (!essay) return;
    if (!serverAutosave.current) { setSaveState('device'); return; }
    setSaveState('saving');
    const { error } = await supabaseBrowser().from('essays').update({ autosave_text: value === essay.draft ? null : value, autosave_at: new Date().toISOString() }).eq('id', essay.id);
    if (error) { if (/autosave/i.test(error.message)) serverAutosave.current = false; setSaveState('device'); return; }
    serverText.current = value; setSavedAt(new Date()); setSaveState('saved');
    try { window.localStorage.removeItem(localKey(essay.id)); } catch { /* ignore */ }
  }, [essay]);
  useEffect(() => {
    if (!essay || draft === null) return;
    // Device copy straight away (cheap), server copy after 2 seconds without typing.
    try {
      if (text === essay.draft) window.localStorage.removeItem(localKey(essay.id));
      else window.localStorage.setItem(localKey(essay.id), JSON.stringify({ text, at: new Date().toISOString() }));
    } catch { /* storage full or private mode */ }
    if (text === serverText.current) return;
    setSaveState((s) => (s === 'device' ? 'device' : 'pending'));
    const id = setTimeout(() => void pushAutosave(text), 2000);
    return () => clearTimeout(id);
  }, [text, essay, draft, pushAutosave]);
  // Back online: send what was kept on this device.
  useEffect(() => {
    const on = () => { if (saveState === 'device' && serverAutosave.current) void pushAutosave(text); };
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }, [saveState, text, pushAutosave]);
  // Only warn on leaving when the latest writing has not reached the server yet.
  useUnsavedWarning(saveState === 'pending' || saveState === 'saving' || (saveState === 'device' && dirty));
  const words = countWords(text); const state = wordLimitState(words, essay?.word_limit);
  const versions = versionsQ.data ?? [];
  const reloadAll = async () => { await Promise.all([essayQ.reload(), versionsQ.reload()]); };

  async function saveDraft() {
    if (!essay || saving) return;
    if (!draftChanged(essay.draft, text)) { toast('No changes to save, so no new version was created.'); return; }
    setSaving(true);
    try {
      const nextStatus = statusAfterSave(essay.status, text);
      const row = await must(supabaseBrowser().from('essays').update({ draft: text, change_notes: notes.trim() || null, ...(nextStatus ? { status: nextStatus } : {}), ...(serverAutosave.current ? { autosave_text: null, autosave_at: null } : {}) }).eq('id', essay.id).select('id').maybeSingle());
      if (!row) throw new Error('The essay could not be updated. It may have been deleted.');
      serverText.current = text; setSaveState('idle'); setRestored(null);
      try { window.localStorage.removeItem(localKey(essay.id)); } catch { /* ignore */ }
      setNotes(''); mochiReact('saved'); toast(nextStatus ? `Draft saved. Nice start, this essay is now "${ESSAY_STATUS_LABEL[nextStatus]}".` : 'Draft saved as a new version'); await reloadAll();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setSaving(false); }
  }
  async function setStatus(s: EssayStatus) {
    if (!essay) return;
    try { await must(supabaseBrowser().from('essays').update({ status: s }).eq('id', essay.id)); toast(`Status: ${ESSAY_STATUS_LABEL[s]}`); await essayQ.reload(); } catch (e) { toast(errMsg(e), 'err'); }
  }
  async function restore(v: EssayVersionRow) {
    if (!essay) return;
    if (dirty) { toast('Save or discard your unsaved edits before restoring.', 'err'); return; }
    if (v.text === essay.draft) { toast(`Version ${v.version_number} already matches the current draft, so nothing was saved.`); return; }
    try {
      await must(supabaseBrowser().from('essays').update({ draft: v.text, change_notes: `Restored from version ${v.version_number}` }).eq('id', essay.id));
      setDraft(v.text); toast(`Version ${v.version_number} restored as a new version`); await reloadAll();
    } catch (e) { toast(errMsg(e), 'err'); }
  }
  // Details save themselves a second after the last change, once they are valid.
  const [detailsSavedAt, setDetailsSavedAt] = useState<Date | null>(null);
  const savedDetails = useRef<string | null>(null);
  useEffect(() => {
    if (!essay || !details) return;
    const key = JSON.stringify(details);
    if (savedDetails.current === null) { savedDetails.current = key; return; }
    if (key === savedDetails.current) return;
    const id = setTimeout(async () => {
      const p = essayFormSchema.safeParse(details); if (!p.success) { setDetailErrors(fieldErrors(p.error)); return; }
      setDetailErrors({}); setSavingDetails(true);
      try {
        const d = p.data;
        await must(supabaseBrowser().from('essays').update({ title: d.title, school_id: d.school_id ?? null, application_id: d.application_id ?? null, prompt: d.prompt || null, word_limit: d.word_limit ?? null }).eq('id', essay.id));
        savedDetails.current = key; setDetailsSavedAt(new Date());
      } catch (err) { toast(errMsg(err), 'err'); } finally { setSavingDetails(false); }
    }, 1000);
    return () => clearTimeout(id);
  }, [details, essay, toast]);
  // Where the prompt came from: the school's own wording, our complete summary, or text the student pasted.
  const [promptRef, setPromptRef] = useState<{ url: string | null; items: { prompt: string; official?: boolean }[] } | null>(null);
  useEffect(() => {
    if (!essay) return;
    let live = true;
    void (async () => {
      const sb = supabaseBrowser();
      let url: string | null = null, items: { prompt: string; official?: boolean }[] = [];
      if (essay.application_id) {
        const { data: app } = await sb.from('applications').select('program_requirement_id').eq('id', essay.application_id).maybeSingle();
        const prId = (app as { program_requirement_id?: string | null } | null)?.program_requirement_id;
        if (prId) {
          const { data: row } = await sb.from('program_requirements').select(PROGRAM_COLS).eq('id', prId).maybeSingle();
          const prog = parseProgram(row as unknown as ProgramRow);
          url = prog?.essays?.source_url ?? prog?.program_url ?? null;
          items = prog?.essays?.items ?? [];
        }
      }
      if (live) setPromptRef({ url, items });
    })();
    return () => { live = false; };
  }, [essay?.id, essay?.application_id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Follows the prompt box, so pasting the official wording turns the summary warning off straight away.
  const promptSource = useMemo(() => {
    if (!promptRef) return null;
    const current = (details?.prompt ?? essay?.prompt ?? '').trim();
    const hit = promptRef.items.find((i) => current.startsWith(i.prompt.trim()));
    return { kind: (hit ? (hit.official ? 'official' : 'summary') : 'yours') as 'official' | 'summary' | 'yours', url: promptRef.url };
  }, [promptRef, details?.prompt, essay?.prompt]);
  const openPromptEditor = () => {
    const d = document.getElementById('details') as HTMLDetailsElement | null;
    if (d) { d.open = true; setTimeout(() => { const ta = document.getElementById('essay-prompt') as HTMLTextAreaElement | null; ta?.focus(); ta?.select(); ta?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 50); }
  };
  const schoolApps = useMemo(() => apps.filter((a) => !details?.school_id || a.school_id === details.school_id), [apps, details?.school_id]);

  const linkedApp = essay ? apps.find((a) => a.id === essay.application_id) : undefined;
  const subtitle = essay ? essaySubtitle(schools.find((s) => s.id === essay.school_id)?.name, linkedApp ? { schoolName: linkedApp.schools?.name, program: linkedApp.program, intake: linkedApp.intake, round: linkedApp.round } : null) : '';

  if (essayQ.loading && !essay) return <Loading />;
  if (essayQ.error) return <ErrorBox message={essayQ.error} onRetry={essayQ.reload} />;
  if (!essay || !details) return <EmptyState title="Essay not found" hint="It may have been deleted." action={<Link className="text-accent underline" href="/essays"><T>{"Back to essays"}</T></Link>} />;

  const limitMsg = !essay.word_limit ? null : state === 'over' ? `${words - essay.word_limit} words over the limit` : state === 'near' ? `${essay.word_limit - words} words left, near the limit` : `${essay.word_limit - words} words left`;
  return (
    <div className="space-y-4">
      <Link href="/essays" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary"><ArrowLeft size={14} /> <T>{"All essays"}</T></Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-xl font-semibold">{details.title || essay.title}</h1>
          <p className="text-sm text-secondary"><T>{subtitle}</T></p></div>
        <label className="flex items-center gap-2 text-sm"><T>{"Status"}</T><Select aria-label="Essay status" className="w-44" value={essay.status} onChange={(e) => void setStatus(e.target.value as EssayStatus)}>{ESSAY_STATUSES.map((s) => <option key={s} value={s}>{ESSAY_STATUS_LABEL[s]}</option>)}</Select></label>
      </div>
      {(details.prompt || essay.prompt) ? (
        <Card className="space-y-2 bg-bg">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-extrabold uppercase tracking-wide text-secondary"><T>{"Prompt"}</T></p>
            {promptSource?.kind === 'official' && <Badge tone="success"><T>{"School's exact wording"}</T></Badge>}
            {promptSource?.kind === 'summary' && <Badge tone="warning"><T>{"Our summary of the prompt"}</T></Badge>}
            {promptSource?.kind === 'yours' && <Badge tone="neutral"><T>{"Prompt you saved"}</T></Badge>}
          </div>
          <p className="whitespace-pre-line text-sm leading-relaxed">{details.prompt || essay.prompt}</p>
          {promptSource?.kind === 'summary' && (
            <p className="rounded-xl border-2 border-warning/40 bg-surface p-3 text-sm">
              <T>{"This summary covers every part of the question, but the school may word it differently or add instructions. Read the official prompt before you write, and paste it here so you always answer the exact question."}</T>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {promptSource?.url && <a href={promptSource.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 bg-surface px-3 text-sm font-bold hover:bg-bg"><ExternalLink size={14} aria-hidden /><T>{"Open the official prompt"}</T></a>}
            {promptSource?.kind !== 'official' && <button type="button" onClick={openPromptEditor} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 bg-surface px-3 text-sm font-bold hover:bg-bg"><ClipboardPaste size={14} aria-hidden /><T>{"Paste the official prompt"}</T></button>}
          </div>
        </Card>
      ) : (
        <Card className="space-y-2 bg-bg">
          <p className="text-sm"><T>{"No prompt saved yet. Paste the school's exact prompt and its instructions, so you always write to the right question."}</T></p>
          <button type="button" onClick={openPromptEditor} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border-2 bg-surface px-3 text-sm font-bold hover:bg-bg"><ClipboardPaste size={14} aria-hidden /><T>{"Paste the prompt"}</T></button>
        </Card>
      )}

      <div className="grid gap-4 @4xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          <Card className="space-y-3">
            {restored && dirty && (
              <p role="status" className="rounded-xl bg-lavender p-3 text-sm">
                {restored.from === 'device' ? <T>{"We brought back writing you had not saved yet, kept on this device."}</T> : <T>{"We brought back your autosaved writing."}</T>}{' '}
                <T>{"Press Save draft when you want it as a version."}</T>
              </p>
            )}
            {!text.trim() && <div className="mb-3"><ReuseDraftPanel essay={{ id: essay.id, title: essay.title, prompt: essay.prompt }} onUse={(t) => setDraft(t)} /></div>}
            <label htmlFor="draft" className="sr-only"><T>{"Essay draft"}</T></label>
            <Textarea id="draft" className="min-h-[360px] leading-relaxed" value={text} onChange={(e) => setDraft(e.target.value)} placeholder="Start writing your draft here." />
            <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
              <span className={cn('font-medium', state === 'over' && 'text-danger', state === 'near' && 'text-warning')}>{words} word{words === 1 ? '' : 's'}{essay.word_limit ? ` / ${essay.word_limit}` : ''}</span>
              {limitMsg && <Badge tone={state === 'over' ? 'danger' : state === 'near' ? 'warning' : 'neutral'}>{limitMsg}</Badge>}
              <span className={cn('text-xs font-bold', saveState === 'device' ? 'text-warning' : 'text-secondary')}>{saveState === 'device' && !serverAutosave.current ? tr('Kept on this device until you press Save draft') : saveState === 'saved' && dirty && savedAt ? tr('Autosaved at {time}', { time: savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }) : tr(autosaveLabel(saveState, savedAt, dirty))}</span>
              {dirty && <Badge tone="neutral"><T>{"Not a version yet"}</T></Badge>}
            </div>
            <Field label="Change notes (optional)" hint="Your writing saves itself. Save draft also keeps this point as a version you can go back to."><Input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} /></Field>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void saveDraft()} disabled={saving}><Save size={14} /> {saving ? 'Saving...' : 'Save draft'}</Button>
              {dirty && <Button variant="ghost" onClick={async () => { if (await askConfirm({ message: 'Go back to your last saved version? Writing since then will be removed.', danger: true, confirmLabel: 'Go back' })) { setDraft(essay.draft); setRestored(null); } }}><T>{"Go back to last version"}</T></Button>}
            </div>
          </Card>
          <details id="details" open={linkMode || !essay.application_id ? true : undefined} className="rounded-lg border bg-surface p-4"><summary className="cursor-pointer text-sm font-semibold"><T>{"Essay details"}</T>{!essay.application_id && <span className="ml-2 text-xs font-bold text-accent"><T>{"Not linked to an application yet. Choose one below."}</T></span>}</summary>
            <form onSubmit={(e) => e.preventDefault()} className="mt-3 space-y-3" noValidate>
              <Field label="Title" error={detailErrors.title}><Input value={details.title} onChange={(e) => setDetails({ ...details, title: e.target.value })} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="School"><Select value={details.school_id} onChange={(e) => setDetails({ ...details, school_id: e.target.value, application_id: apps.find((a) => a.id === details.application_id)?.school_id === e.target.value ? details.application_id : '' })}><option value="">No school</option>{schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
                <Field label="Application"><Select value={details.application_id} onChange={(e) => { const a = apps.find((x) => x.id === e.target.value); setDetails({ ...details, application_id: e.target.value, school_id: a ? a.school_id : details.school_id }); }}><option value="">No application</option>{schoolApps.map((a) => <option key={a.id} value={a.id}>{appLabel(a)}</option>)}</Select></Field>
              </div>
              <Field label="Original prompt" error={detailErrors.prompt} hint="Paste the full prompt and the instructions around it, exactly as the school writes them."><Textarea id="essay-prompt" rows={8} value={details.prompt} onChange={(e) => setDetails({ ...details, prompt: e.target.value })} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Word limit" error={detailErrors.word_limit}><Input inputMode="numeric" value={details.word_limit} onChange={(e) => setDetails({ ...details, word_limit: e.target.value })} /></Field>
<div className="rounded-xl border-2 bg-bg p-3 text-sm">
            <p className="font-semibold"><T>{"Deadline"}</T></p>
            <p className="mt-0.5 text-secondary">{essayDeadlineNote(details.application_id ? appDeadline(apps.find((a) => a.id === details.application_id)) : undefined)}</p>
          </div>
              </div>
              <p className="text-xs font-bold text-secondary" aria-live="polite">{savingDetails ? <T>{"Saving..."}</T> : detailsSavedAt ? <T>{"Details saved automatically"}</T> : <T>{"Details save automatically as you type"}</T>}</p>
            </form>
          </details>
        </div>
        <div className="space-y-4">
          <AiEvalPanel essayId={essay.id} dirty={dirty} hasText={essay.draft.trim().length > 0} latest={versions[0] ?? null} onStored={() => void versionsQ.reload()} />
          <YourStoryPanel />
          <StoryLinker essayId={essay.id} prompt={essay.prompt} schoolId={essay.school_id} />
        </div>
      </div>

      <section aria-labelledby="vh"><h2 id="vh" className="mb-2 text-base font-semibold"><T>{"Version history"}</T></h2>
        {versionsQ.loading && !versionsQ.data ? <Loading /> : versionsQ.error ? <ErrorBox message={versionsQ.error} onRetry={versionsQ.reload} /> :
          <VersionHistory versions={versions} currentDraft={text} canRestore={!dirty} onRestore={restore} onChanged={() => { void versionsQ.reload(); void essayQ.reload(); }} essayId={essay.id} schoolLabel={linkedApp ? appLabel(linkedApp) : schools.find((x) => x.id === essay.school_id)?.short_name ?? schools.find((x) => x.id === essay.school_id)?.name} />}
      </section>
    </div>
  );
}
