'use client';
/* The R3F canvas: the FitPanda sky artwork as backdrop, sun + soft environment lighting with shadows, the physics world, the athlete,
   and a camera rig that follows the GSAP-tweened framing values. */
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, AdaptiveDpr } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import World from './World';
import Rope from './Rope';
import Athlete from './Athlete';
import Backdrop, { HAZE } from './Backdrop';
import { S } from '@/lib/store';
import { sample, PAGE_Y, type Frame } from '@/lib/course';
import { boot } from '@/lib/loading';

const SUN = new THREE.Vector3(70, 42, 55).normalize();

function Course({ frame }: { frame: React.RefObject<Frame> }) {
  useFrame(() => { frame.current = sample(S.u, frame.current); }, -2);
  return null;
}

function Sun({ frame }: { frame: React.RefObject<Frame> }) {
  const light = useRef<THREE.DirectionalLight>(null!);
  useFrame(() => {
    const f = frame.current; if (!f) return;
    light.current.position.copy(f.root).addScaledVector(SUN, 40);
    light.current.target.position.copy(f.root);
    light.current.target.updateMatrixWorld();
  });
  return (
    <directionalLight ref={light} intensity={3.1} color="#fff1dc" castShadow
      shadow-mapSize={[2048, 2048]} shadow-bias={-0.0003} shadow-normalBias={0.025}
      shadow-camera-left={-16} shadow-camera-right={16} shadow-camera-top={16} shadow-camera-bottom={-16} shadow-camera-near={1} shadow-camera-far={110} />
  );
}

function CameraRig({ frame }: { frame: React.RefObject<Frame> }) {
  const cam = useThree(s => s.camera) as THREE.PerspectiveCamera;
  const size = useThree(s => s.size);
  const pos = useMemo(() => new THREE.Vector3(-7, 2.6, 10), []), look = useMemo(() => new THREE.Vector3(3, 1, 0), []);
  const tp = useMemo(() => new THREE.Vector3(), []), tl = useMemo(() => new THREE.Vector3(), []);
  const ofP = useMemo(() => new THREE.Vector3(), []), ofL = useMemo(() => new THREE.Vector3(), []);
  const first = useRef(true), scr = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dtRaw) => {
    const f = frame.current; if (!f) return;
    const r = S.rig, dt = Math.min(dtRaw, 0.05);
    /* after the win the camera rises with the panda (fully, by the time it reaches the final page), so the stadium
       drops away below like the page dropping */
    const up = f.phase === 'launch' || f.phase === 'perch' ? THREE.MathUtils.smoothstep(f.root.y, 1, PAGE_Y * 0.6) : 0;
    /* narrow screens (tablet portrait, phones): the wide-screen framing keeps the panda on the left third, which is
       off-screen on a phone. Blend to a centred framing: aim at the panda, pull back a little so the obstacle still
       fits across, and sit the panda slightly above centre so the info card along the bottom stays clear of it. */
    const cx = THREE.MathUtils.smoothstep(1.72 - cam.aspect, 0, 0.32); // centring: full at 4:3 (tablet), none at 16:9
    const c = THREE.MathUtils.smoothstep(1.5 - cam.aspect, 0, 0.8);     // pull back + raise: portrait only, full on a phone
    const pull = 1 + 0.45 * c, sx = r.lx * cx;
    tp.set(f.root.x + (r.ox - sx) * (1 - 0.25 * c), Math.max(0.35, f.root.y * (0.7 + 0.3 * up) + r.oy * pull - 0.25 * c), r.oz * pull);
    tl.set(f.root.x + r.lx - sx, f.root.y * (0.8 + 0.2 * up) + r.ly - 0.3 * c, 0);
    /* phones / portrait tablets, while a game card is up: like desktop, the panda moves to the left third and the card
       sits beside it on the right. Slide the camera sideways by the amount that puts the panda at about -0.52 NDC. */
    if (size.width <= 800) {
      let side = 0;
      for (const [a, b] of S.pins) side = Math.max(side, THREE.MathUtils.smoothstep(S.u, a - 0.006, a + 0.004) * (1 - THREE.MathUtils.smoothstep(S.u, b - 0.004, b + 0.006)));
      if (side > 0) {
        const d = Math.hypot(tp.x - tl.x, tp.y - tl.y, tp.z - tl.z) || 1;
        const halfW = d * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.aspect, dx = 0.52 * halfW * side;
        tp.x += dx; tl.x += dx;
      }
    }
    const k = S.reduced || first.current ? 1 : 1 - Math.exp(-dt * 4.2);
    first.current = false;
    /* smooth the framing (offsets from the panda), not the panda's motion: the camera travels exactly with the panda,
       so however fast the scroll, it never runs out of frame; only changes of angle and distance ease in */
    tp.sub(f.root); tl.sub(f.root); ofP.lerp(tp, k); ofL.lerp(tl, k);
    pos.copy(f.root).add(ofP); look.copy(f.root).add(ofL);
    cam.position.copy(pos); cam.lookAt(look);
    cam.updateMatrixWorld();
    scr.copy(f.root); scr.y += 1.9; scr.project(cam); const top = scr.y;
    scr.copy(f.root); scr.project(cam); const bot = scr.y; S.scr.h = Math.abs(top - bot) / 2; // panda's height, as a fraction of the screen
    scr.copy(f.root); scr.y += 1.0; scr.project(cam); S.scr.x = scr.x; S.scr.y = scr.y;
    if (Math.abs(cam.fov - r.fov) > 0.01) { cam.fov += (r.fov - cam.fov) * k; cam.updateProjectionMatrix(); }
  });
  return null;
}

/* Pre-render: once the athlete and the sky are in the scene, compile every material's shaders and upload textures
   (compileAsync), then let a few real frames draw (shadow maps, environment, first physics steps) before the loader lifts.
   Without this the first scroll stutters while the GPU compiles on demand. */
function Warmup() {
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene), camera = useThree(s => s.camera);
  const frames = useRef(-1);
  useEffect(() => {
    let started = false, live = true;
    const go = async () => {
      if (started || !boot.isDone('character') || !boot.isDone('sky')) return;
      started = true; boot.set('warmup', 0.15);
      try { await gl.compileAsync(scene, camera); } catch (e) { console.warn('shader warm-up failed', e); }
      if (!live) return;
      scene.traverse(o => { const m = (o as THREE.Mesh).material; if (!m) return;
        for (const mat of Array.isArray(m) ? m : [m]) for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) gl.initTexture(v as THREE.Texture); });
      boot.set('warmup', 0.7); frames.current = 0;
    };
    const off = boot.subscribe(go); go();
    return () => { live = false; off(); };
  }, [gl, scene, camera]);
  useFrame(() => {
    if (frames.current < 0 || boot.get().ready) return;
    frames.current++; boot.set('warmup', 0.7 + frames.current * 0.08);
    if (frames.current >= 4) boot.ready();
  });
  return null;
}

export default function Scene({ onMode }: { onMode?: (m: 'rigged' | 'placeholder') => void }) {
  const frame = useRef<Frame>(sample(0));
  return (
    <Canvas shadows={{ type: THREE.PCFSoftShadowMap }} dpr={[1, 1.75]} camera={{ fov: 38, near: 0.1, far: 700, position: [-7, 2.6, 10] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 0.95; }}>
      <AdaptiveDpr pixelated={false} />
      <color attach="background" args={[HAZE]} />
      <fog attach="fog" args={[HAZE, 70, 300]} />
      <Suspense fallback={null}><Backdrop /></Suspense>
      <hemisphereLight args={['#d6e6ff', '#556b3a', 0.55]} />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#dfe9ff" scale={[60, 30, 1]} position={[0, 30, -20]} rotation={[Math.PI / 2.4, 0, 0]} />
        <Lightformer form="rect" intensity={1.4} color="#fff0db" scale={[30, 12, 1]} position={[40, 12, 40]} rotation={[0, -Math.PI / 4, 0]} />
        <Lightformer form="rect" intensity={0.8} color="#9fc0e8" scale={[40, 10, 1]} position={[-40, 8, 10]} rotation={[0, Math.PI / 2, 0]} />
        <Lightformer form="ring" intensity={3} color="#fff6e6" scale={8} position={[70, 42, 55]} />
      </Environment>
      <Course frame={frame} />
      <Sun frame={frame} />
      <CameraRig frame={frame} />
      <Warmup />
      <Suspense fallback={null}>
        <Physics gravity={[0, -9.81, 0]} timeStep={1 / 60}>
          <World />
          <Rope frame={frame} />
          <Athlete frame={frame} onMode={onMode} />
        </Physics>
      </Suspense>
    </Canvas>
  );
}
