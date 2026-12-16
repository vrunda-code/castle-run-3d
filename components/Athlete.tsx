'use client';
/* The athlete. Looks for the rigged character + Mixamo clips in /public/models; if found, plays them
   scrubbed by the course (gait-locked cycles, progress-locked one-shots, smooth crossfades). If not,
   renders the procedural FitPanda panda. Either way a kinematic Rapier capsule follows the body so it
   physically shoves the props it runs into. */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { S } from '@/lib/store';
import { RigidBody, CapsuleCollider, type RapierRigidBody } from '@react-three/rapier';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import Panda from './Panda';
import { SPIN_PIVOT, type Frame } from '@/lib/course';
import { CLIP_NAMES, CLIP_DRIVE, PHASE_CLIPS, fetchManifest, type ClipName } from '@/lib/assets';
import { boot } from '@/lib/loading';

type Loaded = { scene: THREE.Object3D; clips: Partial<Record<ClipName, THREE.AnimationClip>> };

async function loadAny(url: string, onProgress?: (f: number) => void): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }> {
  const prog = (e: ProgressEvent) => { if (onProgress && e.total) onProgress(e.loaded / e.total); };
  if (url.endsWith('.fbx')) { const o = await new FBXLoader().loadAsync(url, prog); return { scene: o, animations: o.animations }; }
  const g = await new GLTFLoader().loadAsync(url, prog); return { scene: g.scene, animations: g.animations };
}

/* Mixamo clips should be downloaded "In Place"; this also pins the hips' horizontal track as a safety net */
function inPlace(clip: THREE.AnimationClip) {
  const c = clip.clone();
  for (const tr of c.tracks) if (/hips\.position$/i.test(tr.name)) {
    const v = tr.values, x0 = v[0], z0 = v[2];
    for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
  }
  return c;
}

/* One load per page: the loader screen tracks its download, and a remount (StrictMode, HMR) reuses it */
let pending: Promise<Loaded | 'none'> | null = null;
function loadCharacter(): Promise<Loaded | 'none'> {
  return (pending ??= (async (): Promise<Loaded | 'none'> => {
    const man = await fetchManifest();
    if (!man.character) return 'none';
    const extra = CLIP_NAMES.filter(n => man.clips[n]);
    const total = 1 + extra.length * 0.15; /* the character file dominates; separate clips are small */
    let got = 0;
    const ch = await loadAny(man.character, f => boot.set('character', (f * 0.95) / total));
    got = 1;
    const clips: Loaded['clips'] = {};
    /* clips embedded in the character file under the game's names (the Blender-built athlete.glb ships all 12) */
    for (const a of ch.animations) if ((CLIP_NAMES as readonly string[]).includes(a.name)) clips[a.name as ClipName] = inPlace(a);
    /* separate files in /models/anims override embedded clips of the same name */
    await Promise.all(extra.map(async n => {
      const a = await loadAny(man.clips[n]); if (a.animations[0]) clips[n] = inPlace(a.animations[0]);
      got += 0.15; boot.set('character', (got * 0.95) / total);
    }));
    if (!Object.keys(clips).length && ch.animations[0]) clips.idle = inPlace(ch.animations[0]);
    return { scene: ch.scene, clips };
  })().catch(e => { console.warn('character load failed, using placeholder', e); return 'none' as const; }));
}

export function useCharacter() {
  const [data, setData] = useState<Loaded | null | 'none'>(null);
  useEffect(() => {
    let live = true;
    loadCharacter().then(d => { if (live) setData(d); });
    return () => { live = false; };
  }, []);
  return data;
}

/* The final-page pose, laid over the idle clip: left arm folded across the chest, right hand up in a thumbs up
   (fingers curled into a fist, thumb straight). Local bone rotations (XYZ euler, radians), blended in by frame.cheer. */
/* Rig axes (Mixamo-style, bones along +Y from the T-pose): Arm x lowers/raises, Arm z swings forward/back (mirrored
   left/right), ForeArm z bends the elbow forward. Tuned in the browser against hand and elbow positions. */
const CHEER: Record<string, [number, number, number]> = {
  /* arms crossed, solved against the rig: forearms level across the chest, each hand just past the middle, right over left */
  LeftArm: [-1.513, 0.889, -1.061], LeftForeArm: [-0.339, 0.423, -0.633], LeftHand: [0, 0, 0],
  RightArm: [-1.761, -0.701, 1.065], RightForeArm: [-0.576, -0.189, 0.349], RightHand: [0, 0, 0],
  LeftHandIndex1: [0, 0, 1.4], LeftHandIndex2: [0, 0, 1.4], RightHandIndex1: [0, 0, -1.4], RightHandIndex2: [0, 0, -1.4], // fists
};
/* legs in the blocks (local bone rotations, solved against the rig for BLOCK_FEET) */
const BLOCKS: Record<string, [number, number, number]> = {
  LeftUpLeg: [1.521, 0.053, 0.007], LeftLeg: [1.688, 0.03, -0.014], LeftFoot: [-1.719, -0.062, -0.041],
  RightUpLeg: [2.257, -0.008, 0.025], RightLeg: [1.232, -0.022, 0.02], RightFoot: [-1.818, 0.035, 0.011],
};
const qT = new THREE.Quaternion(), eT = new THREE.Euler(), gp = new THREE.Vector3(), gt = new THREE.Vector3();

function Rigged({ data, frame }: { data: Loaded; frame: React.RefObject<Frame> }) {
  const outer = useRef<THREE.Group>(null!), spin = useRef<THREE.Group>(null!);
  const { model, mixer, actions } = useMemo(() => {
    const model = data.scene;
    model.traverse(o => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
      const conv = (old: THREE.Material) => {
        const src = old as THREE.MeshPhongMaterial;
        if ((old as THREE.MeshStandardMaterial).isMeshStandardMaterial) return old;
        return new THREE.MeshStandardMaterial({ map: src.map ?? null, normalMap: src.normalMap ?? null, color: src.color ?? new THREE.Color('#fff'), roughness: 0.62, metalness: 0, transparent: src.transparent, alphaTest: src.alphaTest });
      };
      m.material = Array.isArray(m.material) ? m.material.map(conv) : conv(m.material);
    });
    const box = new THREE.Box3().setFromObject(model), h = box.max.y - box.min.y;
    if (h > 0) model.scale.multiplyScalar(1.8 / h);
    const mixer = new THREE.AnimationMixer(model);
    const actions: Partial<Record<ClipName, THREE.AnimationAction>> = {};
    for (const [n, clip] of Object.entries(data.clips) as [ClipName, THREE.AnimationClip][]) {
      const a = mixer.clipAction(clip); a.play(); a.paused = true; a.setEffectiveWeight(0); actions[n] = a;
    }
    return { model, mixer, actions };
  }, [data]);
  const paws = useMemo(() => ['LeftHand', 'RightHand', 'LeftHandIndex1', 'RightHandIndex1'].map(n => model.getObjectByName(n)).filter(Boolean) as THREE.Object3D[], [model]);
  const blockBones = useMemo(() => Object.keys(BLOCKS).map(n => [n, model.getObjectByName(n)] as const).filter(([, b]) => b), [model]);
  const cheerBones = useMemo(() => Object.keys(CHEER).map(n => [n, model.getObjectByName(n)] as const).filter(([, b]) => b), [model]);
  const legs = useMemo(() => ({ L: model.getObjectByName('LeftUpLeg') ?? model.getObjectByProperty('name', 'mixamorigLeftUpLeg'), R: model.getObjectByName('RightUpLeg') ?? model.getObjectByProperty('name', 'mixamorigRightUpLeg') }), [model]);
  const w = useRef<Partial<Record<ClipName, number>>>({}), clock = useRef<Partial<Record<ClipName, number>>>({});

  useFrame((_, dtRaw) => {
    const f = frame.current; if (!f) return;
    const dt = Math.min(dtRaw, 0.05), k = 1 - Math.exp(-dt * 10);
    outer.current.position.copy(f.root);
    outer.current.rotation.z = THREE.MathUtils.lerp(outer.current.rotation.z, f.tilt, k);
    outer.current.rotation.y = THREE.MathUtils.lerp(outer.current.rotation.y, f.yaw, k);
    spin.current.rotation.z = f.spin;
    const want = (PHASE_CLIPS[f.phase] ?? ['idle']).find(n => actions[n]) ?? (Object.keys(actions)[0] as ClipName | undefined);
    for (const [n, a] of Object.entries(actions) as [ClipName, THREE.AnimationAction][]) {
      const tw = n === want ? 1 : 0, cw = (w.current[n] ?? 0) + (tw - (w.current[n] ?? 0)) * k;
      w.current[n] = cw; a.setEffectiveWeight(cw);
      const d = a.getClip().duration, drive = CLIP_DRIVE[n];
      if (drive === 'gait') a.time = (((f.gait / (Math.PI * 2)) % 1) + 1) % 1 * d;
      else if (drive === 'progress') a.time = (n === want ? f.ct : 1) * d * 0.999;
      else { clock.current[n] = ((clock.current[n] ?? 0) + dt) % d; a.time = clock.current[n]!; }
    }
    mixer.update(0);
    /* box jump freeze: open the legs into a split on top of the clip (thighs swing in their sagittal plane) */
    /* feet in the blocks through "set"; released through the rise so the legs drive off the plates into the first stride */
    const inBlocks = f.phase === 'set' ? 1 - THREE.MathUtils.smoothstep(f.t, 0.55, 0.92) : 0;
    if (inBlocks > 0.001) for (const [n, b] of blockBones) { const e = BLOCKS[n]; qT.setFromEuler(eT.set(e[0], e[1], e[2])); b!.quaternion.slerp(qT, inBlocks); }
    if (f.cheer > 0.001) for (const [n, b] of cheerBones) { const e = CHEER[n]; qT.setFromEuler(eT.set(e[0], e[1], e[2])); b!.quaternion.slerp(qT, f.cheer); }
    if (f.split > 0.001) { if (legs.L) legs.L.rotation.x -= 1.05 * f.split; if (legs.R) legs.R.rotation.x += 0.85 * f.split; }
    /* publish the real grip point (centre of the closed paws) so the rope is held exactly there, not where the course
       math assumes the hands are */
    if (f.phase === 'swing' && paws.length) {
      outer.current.updateMatrixWorld(true);
      gp.set(0, 0, 0); for (const b of paws) gp.add(b.getWorldPosition(gt)); gp.divideScalar(paws.length);
      S.grip.x = gp.x; S.grip.y = gp.y; S.grip.z = gp.z; S.grip.ok = true;
    } else S.grip.ok = false;
  });

  return (
    <group ref={outer}>
      <group ref={spin} position={[0, SPIN_PIVOT, 0]}>
        <group position={[0, -SPIN_PIVOT, 0]} rotation={[0, Math.PI / 2, 0]}><primitive object={model} /></group>
      </group>
    </group>
  );
}

const PUSH: Frame['phase'][] = ['run2', 'run3', 'finish'];

export default function Athlete({ frame, onMode }: { frame: React.RefObject<Frame>; onMode?: (m: 'rigged' | 'placeholder') => void }) {
  const data = useCharacter();
  const body = useRef<RapierRigidBody>(null);
  const v = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => { if (data && onMode) onMode(data === 'none' ? 'placeholder' : 'rigged'); }, [data, onMode]);
  /* runs after the model (or the panda) has committed into the scene graph, so the warm-up compiles its materials */
  useEffect(() => { if (data) boot.done('character'); }, [data]);
  useFrame(() => {
    const f = frame.current, b = body.current; if (!f || !b) return;
    if (PUSH.includes(f.phase)) v.set(f.root.x - Math.sin(f.tilt) * 0.9, f.root.y + Math.cos(f.tilt) * 0.9, 0); else v.set(f.root.x, -30, 0);
    b.setNextKinematicTranslation(v);
  });
  return (
    <>
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[0, -30, 0]}>
        <CapsuleCollider args={[0.5, 0.26]} />
      </RigidBody>
      {data === null ? null : data === 'none' ? <Panda frame={frame} /> : <Rigged data={data} frame={frame} />}
    </>
  );
}
