/* Boot progress for the loader screen. Each piece the first frame needs reports in here:
   the athlete model (download progress), the sky artwork, and the GPU warm-up (shader compile + first frames).
   The loader reads it with useSyncExternalStore; the scene marks `ready` once everything has drawn at least once. */
export type Part = 'character' | 'sky' | 'warmup';

const WEIGHT: Record<Part, number> = { character: 0.8, sky: 0.08, warmup: 0.12 };
const LABEL: Record<Part, string> = { character: 'Loading the athlete', sky: 'Painting the sky', warmup: 'Warming up the track' };

const parts: Record<Part, number> = { character: 0, sky: 0, warmup: 0 };
let snap = { progress: 0, label: LABEL.character, ready: false };
const subs = new Set<() => void>();

function emit() {
  const progress = (Object.keys(parts) as Part[]).reduce((s, k) => s + parts[k] * WEIGHT[k], 0);
  const next = (Object.keys(parts) as Part[]).find(k => parts[k] < 1);
  snap = { progress: snap.ready ? 1 : progress, label: snap.ready ? 'Ready' : LABEL[next ?? 'warmup'], ready: snap.ready };
  subs.forEach(f => f());
}

export const boot = {
  set(part: Part, v: number) { const c = Math.min(Math.max(v, 0), 1); if (c <= parts[part]) return; parts[part] = c; emit(); },
  done(part: Part) { boot.set(part, 1); },
  isDone(part: Part) { return parts[part] >= 1; },
  ready() { if (snap.ready) return; (Object.keys(parts) as Part[]).forEach(k => (parts[k] = 1)); snap = { ...snap, ready: true }; emit(); },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  get: () => snap,
};
