/**
 * Essay autosave: which text to open with, and what to tell the student about it.
 *
 * Three places can hold writing: the last saved version (`draft`), the server autosave (`autosave_text`, written a
 * moment after typing stops) and a copy in this browser (written on every pause, for a closed tab or no internet).
 * The newest one wins, so nothing typed is lost, and "Save draft" still decides what becomes a version.
 */
export type ServerEssay = { draft: string; autosave_text?: string | null; autosave_at?: string | null; updated_at?: string | null };
export type LocalCopy = { text: string; at: string };
export type StartFrom = 'version' | 'server' | 'device';

export const localKey = (essayId: string) => `cq-essay-autosave:${essayId}`;

export function pickStartText(e: ServerEssay, local: LocalCopy | null): { text: string; from: StartFrom; at: string | null } {
  const server = e.autosave_text != null && e.autosave_text !== e.draft ? { text: e.autosave_text, at: e.autosave_at ?? null } : null;
  const t = (s: string | null | undefined) => (s ? Date.parse(s) : 0);
  const localUseful = local && local.text !== e.draft && local.text !== server?.text ? local : null;
  // A device copy only wins when it is newer than the server autosave and than the last version save.
  if (localUseful && t(localUseful.at) > Math.max(t(server?.at), server ? 0 : t(e.updated_at))) return { text: localUseful.text, from: 'device', at: localUseful.at };
  if (server) return { text: server.text, from: 'server', at: server.at };
  return { text: e.draft, from: 'version', at: null };
}

export type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'device';
/** The short line beside the word count. */
export function autosaveLabel(s: SaveState, at: Date | null, unversioned: boolean): string {
  if (s === 'pending' || s === 'saving') return 'Saving...';
  if (s === 'device') return 'Saved on this device. We will sync it when you are back online.';
  if (!unversioned) return 'All changes saved';
  if (at) return `Autosaved at ${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  return 'Autosaved';
}
