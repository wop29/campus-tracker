import type { SupabaseClient } from '@supabase/supabase-js';
import { buildEventNotes, EVENT_COLS, parseEventNotify, type EventRow, type Registration } from './events.ts';
import { parseOnboarding } from './onboarding.ts';
import type { Lang } from './i18n/index.ts';

/**
 * Adds the event notifications that should exist now to the bell. Runs when the app opens (at most every few
 * minutes); dedupe keys make each notification appear once, however often it runs.
 */
export async function syncEventNotifications(sb: SupabaseClient, lang: Lang, now = new Date()): Promise<number> {
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return 0;
  const [regs, evs, fb, prof] = await Promise.all([
    sb.from('event_registrations').select('event_id,age_band,parent_consent_at,seen_starts_at,cancelled_at').eq('user_id', u.user.id),
    sb.from('events').select(EVENT_COLS).neq('status', 'draft').gte('ends_at', new Date(now.getTime() - 21 * 86_400_000).toISOString()).limit(100),
    sb.from('event_feedback').select('event_id').eq('user_id', u.user.id),
    sb.from('applicant_profiles').select('settings').eq('user_id', u.user.id).maybeSingle(),
  ]);
  if (regs.error || evs.error) return 0;
  const events = (evs.data ?? []) as unknown as EventRow[];
  const byId = new Map(events.map((e) => [e.id, e]));
  const mineRegs = ((regs.data ?? []) as Pick<Registration, 'event_id' | 'age_band' | 'parent_consent_at' | 'seen_starts_at' | 'cancelled_at'>[]).filter((r) => byId.has(r.event_id));
  const fbSet = new Set(((fb.data ?? []) as { event_id: string }[]).map((f) => f.event_id));
  const settings = ((prof.data?.settings ?? {}) as Record<string, unknown>);
  // Recording links come through the checked function; only ask for finished events the student signed up for.
  const withRecording = new Set<string>();
  await Promise.all(mineRegs.filter((r) => !r.cancelled_at && Date.parse(byId.get(r.event_id)!.ends_at) <= now.getTime()).map(async (r) => {
    const { data } = await sb.rpc('event_links_for_me', { p_event: r.event_id });
    if (((data as { recording_url: string | null }[] | null) ?? [])[0]?.recording_url) withRecording.add(r.event_id);
  }));
  const registered = new Set(mineRegs.map((r) => r.event_id));
  const notes = buildEventNotes({
    now, lang, prefs: parseEventNotify(settings.event_notify), track: parseOnboarding(settings).track ?? null,
    mine: mineRegs.map((reg) => ({ event: byId.get(reg.event_id)!, reg, hasFeedback: fbSet.has(reg.event_id), hasRecording: withRecording.has(reg.event_id) })),
    others: events.filter((e) => !registered.has(e.id)),
  });
  if (!notes.length) return 0;
  const { error } = await sb.from('notifications').upsert(notes.map((n) => ({ ...n, user_id: u.user!.id })), { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true });
  return error ? 0 : notes.length;
}
