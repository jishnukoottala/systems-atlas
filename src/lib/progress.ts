// Reader progress, compatible with the legacy site: one localStorage key, keyed by stable IDs.
// Never rename KEY; saved progress depends on it.
import { useSyncExternalStore } from 'react';

export const KEY = 'principal-system-design-curriculum:v1';
export type Status = 'not-started' | 'in-progress' | 'complete';
export type ThemePref = 'system' | 'light' | 'dark';
interface Store { version: 1; theme: ThemePref; topics: Record<string, { status: Exclude<Status, 'not-started'>; updatedAt: string }>; lastVisited: string | null }

const blank = (): Store => ({ version: 1, theme: 'system', topics: {}, lastVisited: null });
let memory: Store | null = null;
const listeners = new Set<() => void>();

function load(): Store {
  if (memory) return memory;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || 'null');
    memory = parsed && typeof parsed === 'object' ? { ...blank(), ...parsed } : blank();
  } catch { memory = blank(); }
  return memory!;
}
function save(next: Store) {
  memory = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: memory only */ }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
const SERVER = blank();

export const useStore = () => useSyncExternalStore(subscribe, load, () => SERVER);
export const statusOf = (s: Store, id: string): Status => s.topics[id]?.status ?? 'not-started';

export function setStatus(id: string, status: Status) {
  const s = { ...load(), topics: { ...load().topics } };
  if (status === 'not-started') delete s.topics[id];
  else s.topics[id] = { status, updatedAt: new Date().toISOString() };
  save(s);
}
export const visit = (id: string) => { if (load().lastVisited !== id) save({ ...load(), lastVisited: id }); };
export const setThemePref = (theme: ThemePref) => save({ ...load(), theme });
export const resetAll = () => save({ ...blank(), theme: load().theme });
export const exportJson = () => JSON.stringify(load(), null, 2);

/** Accepts only known IDs and statuses, so a hand-edited file cannot corrupt state. */
export function importJson(text: string, knownIds: string[]) {
  const data = JSON.parse(text);
  if (!data || typeof data.topics !== 'object') throw new Error('The file has no "topics" object.');
  const next = { ...blank(), theme: load().theme };
  let skipped = 0;
  for (const [id, t] of Object.entries<any>(data.topics)) {
    if (knownIds.includes(id) && t && (t.status === 'in-progress' || t.status === 'complete')) next.topics[id] = { status: t.status, updatedAt: String(t.updatedAt || '') };
    else skipped++;
  }
  if (knownIds.includes(data.lastVisited)) next.lastVisited = data.lastVisited;
  save(next);
  return { imported: Object.keys(next.topics).length, skipped };
}
