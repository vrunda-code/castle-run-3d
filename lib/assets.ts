import { asset } from './base';
/* Where the real character and its Mixamo animations go. Drop files into /public/models and reload:
   /models.json lists what is there and the scene swaps the placeholder mannequin for the rigged character.
   FBX straight from Mixamo works (no Blender needed); GLB/GLTF works too. See public/models/README.md. */

export const CLIP_NAMES = ['idle', 'set', 'sprint', 'run', 'jump', 'fall', 'hang', 'land', 'climb', 'mantle', 'slide', 'victory', 'flip', 'hurdle'] as const;
export type ClipName = (typeof CLIP_NAMES)[number];

/* which clip each course phase wants, in order of preference */
export const PHASE_CLIPS: Record<string, ClipName[]> = {
  set: ['set', 'idle'], sprint: ['sprint', 'run'], boxjump: ['jump', 'fall'], stick: ['land', 'idle'], jump: ['jump', 'fall'], swing: ['hang'], fly: ['flip', 'jump', 'fall'],
  land: ['land', 'idle'], run2: ['run', 'sprint'], hurdle: ['hurdle', 'jump', 'fall'], run3: ['run', 'sprint'], finish: ['run', 'sprint'], launch: ['jump', 'fall'], perch: ['idle', 'victory'],
};
/* how a clip's time is driven: by the gait cycle (scrub-exact), by the phase's progress, or by the clock */
export const CLIP_DRIVE: Record<ClipName, 'gait' | 'progress' | 'clock'> = {
  idle: 'clock', set: 'progress', sprint: 'gait', run: 'gait', jump: 'progress', fall: 'clock', hang: 'clock',
  land: 'progress', climb: 'gait', mantle: 'progress', slide: 'clock', victory: 'progress', flip: 'progress', hurdle: 'progress',
};

export type Manifest = { character: string | null; clips: Record<string, string> };
export async function fetchManifest(): Promise<Manifest> {
  try {
    const r = await fetch(asset('/models.json'), { cache: 'no-store' });
    if (r.ok) {
      const m: Manifest = await r.json();
      return { character: m.character && asset(m.character), clips: Object.fromEntries(Object.entries(m.clips).map(([k, v]) => [k, asset(v)])) };
    }
  } catch { /* offline */ }
  return { character: null, clips: {} };
}
