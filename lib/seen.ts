// Remembers which roles this visitor has already seen, in their own browser only.
// New roles stay marked "New" for the whole visit, then count as seen on the next visit.
const KEY = "sa-seen-v1";      // roles seen on earlier visits (localStorage)
const SESSION = "sa-new-v1";   // what counts as new during this visit (sessionStorage)
const MAX = 8000;

export type SeenState = { newIds: Set<string>; firstVisit: boolean; lastVisit: string | null };

export function computeSeen(allIds: string[]): SeenState {
  try {
    const cached = sessionStorage.getItem(SESSION);
    if (cached) {
      const s = JSON.parse(cached);
      return { newIds: new Set(s.newIds), firstVisit: !!s.firstVisit, lastVisit: s.lastVisit ?? null };
    }
    const prev = JSON.parse(localStorage.getItem(KEY) || "null") as { ids: string[]; at: string } | null;
    const state: SeenState = prev
      ? { newIds: new Set(allIds.filter((id) => !new Set(prev.ids).has(id))), firstVisit: false, lastVisit: prev.at }
      : { newIds: new Set(), firstVisit: true, lastVisit: null };
    sessionStorage.setItem(SESSION, JSON.stringify({ newIds: [...state.newIds], firstVisit: state.firstVisit, lastVisit: state.lastVisit }));
    const merged = [...new Set([...(prev?.ids ?? []), ...allIds])].slice(-MAX);
    localStorage.setItem(KEY, JSON.stringify({ ids: merged, at: new Date().toISOString() }));
    return state;
  } catch {
    return { newIds: new Set(), firstVisit: true, lastVisit: null };
  }
}

/** Clears the "New" marks for this visit. */
export function markAllSeen() {
  try { sessionStorage.setItem(SESSION, JSON.stringify({ newIds: [], firstVisit: false, lastVisit: new Date().toISOString() })); } catch {}
}
