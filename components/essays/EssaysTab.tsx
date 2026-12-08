'use client';
import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, Copy, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorBox, Input, Loading, Select } from '@/components/ui';
import { useToast } from '@/components/toast';
import { supabaseBrowser } from '@/lib/supabase/client';
import { must, useQuery } from '@/lib/hooks';
import { fmtDate } from '@/lib/utils';
import { countWords, wordLimitState } from '@/lib/logic/text';
import { ESSAY_STATUSES, ESSAY_STATUS_LABEL, type EssayRow } from '@/lib/essays';
import { appLabel, errMsg, isOrphaned, schoolProgramText, syncStoryUsage, useRefreshOnFocus, useSchoolsApps } from './data';
import { EssayFormModal } from './EssayFormModal';
import { useRouter } from 'next/navigation';

export function EssaysTab() {
  const toast = useToast(); const router = useRouter();
  const { schools, apps, loaded, error: refErr, reload: reloadRefs } = useSchoolsApps();
  const { data, error, loading, reload } = useQuery<EssayRow[]>((sb) => sb.from('essays').select('*').is('deleted_at', null).order('updated_at', { ascending: false }), []);
  const [f, setF] = useState({ q: '', school: '', app: '', status: '' });
  // Essays follow the application list: refresh when you come back from another page or tab.
  useRefreshOnFocus(() => { reloadRefs(); void reload(); });
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [dup, setDup] = useState<EssayRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // Essays with no application get their own group at the bottom, with a way to link them.
  const NOT_LINKED = 'Not linked to an application';
  const groupOf = (e: { school_id: string | null; application_id: string | null }) => (e.application_id && apps.some((a) => a.id === e.application_id) ? schoolProgramText(e.school_id, e.application_id, schools, apps) : NOT_LINKED);
  // Grouped by school and application, then in essay order (Essay 1, 2, 3), so each application reads top to bottom.
  const rows = useMemo(() => (data ?? []).filter((e) => !isOrphaned(e.application_id, apps, loaded) && (!f.school || e.school_id === f.school) && (!f.app || e.application_id === f.app) && (!f.status || e.status === f.status) && (!f.q || e.title.toLowerCase().includes(f.q.toLowerCase())))
    .sort((a, b) => (groupOf(a) === NOT_LINKED ? 1 : 0) - (groupOf(b) === NOT_LINKED ? 1 : 0) || groupOf(a).localeCompare(groupOf(b))
      || (Number(a.title.match(/^Essay\s+(\d+)/i)?.[1] ?? 99) - Number(b.title.match(/^Essay\s+(\d+)/i)?.[1] ?? 99)) || a.title.localeCompare(b.title)), [data, f, apps, loaded, schools]);

  async function remove(e: EssayRow) {
    setBusyId(e.id);
    try {
      const sb = supabaseBrowser();
      const links = await must(sb.from('essay_stories').select('story_id').eq('essay_id', e.id)) as { story_id: string }[];
      await must(sb.from('essays').update({ deleted_at: new Date().toISOString() }).eq('id', e.id));
      await syncStoryUsage(sb, links.map((l) => l.story_id));
      toast('Essay deleted. Its version history is kept.'); await reload();
    } catch (err) { toast(errMsg(err), 'err'); } finally { setBusyId(null); }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <Input className="max-w-[220px]" placeholder="Search title" aria-label="Search essays" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <Select className="max-w-[200px]" aria-label="Filter by school" value={f.school} onChange={(e) => setF({ ...f, school: e.target.value, app: '' })}><option value="">All schools</option>{schools.filter((s) => apps.some((a) => a.school_id === s.id) || (data ?? []).some((e) => e.school_id === s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
        <Select className="max-w-[240px]" aria-label="Filter by application" value={f.app} onChange={(e) => setF({ ...f, app: e.target.value })}><option value="">All applications</option>{apps.filter((a) => !f.school || a.school_id === f.school).map((a) => <option key={a.id} value={a.id}>{appLabel(a)}</option>)}</Select>
        <Select className="max-w-[170px]" aria-label="Filter by status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">All statuses</option>{ESSAY_STATUSES.map((s) => <option key={s} value={s}>{ESSAY_STATUS_LABEL[s]}</option>)}</Select>
        <Button className="ml-auto" onClick={() => setCreating(true)}><Plus size={14} /> New essay</Button>
      </div>
      {refErr && <ErrorBox message={`Could not load schools or applications: ${refErr}`} />}
      {loading ? <Loading /> : error ? <ErrorBox message={error} onRetry={reload} /> : !data?.length ? (
        <EmptyState art="no-essays" title="No essays yet. No pressure." hint="Add a school and its essay prompts load here by themselves. Or start one now: messy first drafts are welcome, and every save is kept." action={<Button onClick={() => setCreating(true)}>New essay</Button>} />
      ) : !rows.length ? <EmptyState title="No essays match these filters" /> : (
        <div className="overflow-x-auto rounded-lg border bg-surface">
          <table className="w-full text-sm">
            <thead className="border-b bg-bg text-left text-xs text-secondary"><tr><th className="min-w-[220px] p-2">Essay</th><th className="min-w-[200px] p-2">School and program</th><th className="p-2">Status</th><th className="p-2">Words</th><th className="p-2">Deadline</th><th className="p-2 text-right">Actions</th></tr></thead>
            <tbody>{rows.map((e, i) => {
              const w = countWords(e.draft); const st = wordLimitState(w, e.word_limit);
              const group = groupOf(e);
              const first = i === 0 || groupOf(rows[i - 1]) !== group;
              const inGroup = rows.filter((x) => groupOf(x) === group);
              const done = inGroup.filter((x) => x.status === 'approved' || x.status === 'submitted').length;
              const shut = collapsed.has(group);
              return (
                <Fragment key={e.id}>
                {first && (
                  <tr className="border-b bg-bg">
                    <td colSpan={7} className="p-0">
                      <button type="button" aria-expanded={!shut} onClick={() => setCollapsed((c) => { const n = new Set(c); if (n.has(group)) n.delete(group); else n.add(group); return n; })}
                        className="flex w-full items-center gap-2 p-2 text-left text-sm font-bold text-ink">
                        {shut ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                        <span className="min-w-0 flex-1">{group}</span>
                        <span className="text-xs font-medium text-secondary">{inGroup.length} {inGroup.length === 1 ? 'essay' : 'essays'}, {done} done{inGroup[0].deadline ? `, due ${fmtDate(inGroup[0].deadline)}` : ''}</span>
                      </button>
                    </td>
                  </tr>
                )}
                {!shut && (
                <tr className="border-b last:border-0">
                  <td className="whitespace-normal break-words p-2"><Link href={`/essays/${e.id}`} className="font-medium text-accent hover:underline">{e.title}</Link>{group === NOT_LINKED && <Link href={`/essays/${e.id}?link=1`} className="ml-2 text-xs font-bold text-accent underline">Link to an application</Link>}</td>
                  <td className="whitespace-normal break-words p-2">{group}</td>
                  <td className="p-2"><Badge tone={e.status === 'approved' || e.status === 'submitted' ? 'success' : 'neutral'}>{ESSAY_STATUS_LABEL[e.status]}</Badge></td>
                  <td className="p-2"><span className={st === 'over' ? 'text-danger' : st === 'near' ? 'text-warning' : ''}>{w}{e.word_limit ? ` / ${e.word_limit}` : ''}</span></td>
                  <td className="p-2">{fmtDate(e.deadline)}</td>
                  <td className="p-2"><div className="flex justify-end gap-1">
                    <Button size="sm" variant="secondary" onClick={() => setDup(e)} aria-label={`Duplicate ${e.title} for another school`}><Copy size={12} /> Duplicate</Button>
                    <Button size="sm" variant="ghost" disabled={busyId === e.id} aria-label={`Delete ${e.title}`} onClick={() => { if (window.confirm(`Delete "${e.title}"? It is hidden but its versions are kept.`)) void remove(e); }}><Trash2 size={12} /></Button>
                  </div></td>
                </tr>
                )}
                </Fragment>
              );
            })}</tbody>
          </table>
        </div>
      )}
      {creating && <EssayFormModal open onClose={() => setCreating(false)} schools={schools} apps={apps} onDone={(id) => { setCreating(false); router.push(`/essays/${id}`); }} />}
      {dup && <EssayFormModal open onClose={() => setDup(null)} schools={schools} apps={apps} source={dup} onDone={(id) => { setDup(null); router.push(`/essays/${id}`); }} />}
    </div>
  );
}
