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
import { sample, duskAt, type Frame } from '@/lib/course';
import { boot } from '@/lib/loading';

/* midday sun high and white; sunset sun low (long shadows) and orange */
const SUN_DAY = new THREE.Vector3(70, 42, 55).normalize(), SUN_SET = new THREE.Vector3(70, 11, 55).normalize();
const C = (h: string) => new THREE.Color(h);
const SUNSET = {
  sun: [C('#fff1dc'), C('#ff7b3a')], sunI: [3.1, 2.0],
  sky: [C('#d6e6ff'), C('#b183c9')], ground: [C('#556b3a'), C('#4a3046')], hemiI: [0.55, 0.5],
  haze: [C('#3a64d8'), C('#c0627a')], env: [1, 0.6],
};

function Course({ frame }: { frame: React.RefObject<Frame> }) {
  useFrame(() => { frame.current = sample(S.u, frame.current); S.dusk = duskAt(S.u); }, -2);
  return null;
}

function Sun({ frame }: { frame: React.RefObject<Frame> }) {
  const light = useRef<THREE.DirectionalLight>(null!);
  const dir = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const f = frame.current; if (!f) return;
    const d = S.dusk;
    light.current.color.lerpColors(SUNSET.sun[0], SUNSET.sun[1], d);
    light.current.intensity = THREE.MathUtils.lerp(SUNSET.sunI[0], SUNSET.sunI[1], d);
    dir.lerpVectors(SUN_DAY, SUN_SET, d).normalize();
    light.current.position.copy(f.root).addScaledVector(dir, 40);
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
  const pos = useMemo(() => new THREE.Vector3(-7, 2.6, 10), []), look = useMemo(() => new THREE.Vector3(3, 1, 0), []);
  const tp = useMemo(() => new THREE.Vector3(), []), tl = useMemo(() => new THREE.Vector3(), []);
  const first = useRef(true);
  useFrame((_, dtRaw) => {
    const f = frame.current; if (!f) return;
    const r = S.rig, dt = Math.min(dtRaw, 0.05);
    const ry = f.phase === 'launch' ? 0 : f.root.y; /* hold the shot while the panda launches out of the top of it */
    tp.set(f.root.x + r.ox, Math.max(0.35, ry * 0.7 + r.oy), r.oz);
    tl.set(f.root.x + r.lx, ry * 0.8 + r.ly, 0);
    const k = S.reduced || first.current ? 1 : 1 - Math.exp(-dt * 4.2);
    first.current = false;
    pos.lerp(tp, k); look.lerp(tl, k);
    cam.position.copy(pos); cam.lookAt(look);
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

/* the rest of the sunset grade: sky light, distance haze (fog + clear colour) and the environment reflections */
function Sunset() {
  const scene = useThree(s => s.scene);
  const hemi = useRef<THREE.HemisphereLight>(null!);
  const last = useRef(-1);
  useFrame(() => {
    const d = S.dusk; if (Math.abs(d - last.current) < 0.0005) return; last.current = d;
    hemi.current.color.lerpColors(SUNSET.sky[0], SUNSET.sky[1], d);
    hemi.current.groundColor.lerpColors(SUNSET.ground[0], SUNSET.ground[1], d);
    hemi.current.intensity = THREE.MathUtils.lerp(SUNSET.hemiI[0], SUNSET.hemiI[1], d);
    if (scene.fog) (scene.fog as THREE.Fog).color.lerpColors(SUNSET.haze[0], SUNSET.haze[1], d);
    scene.environmentIntensity = THREE.MathUtils.lerp(SUNSET.env[0], SUNSET.env[1], d);
  });
  return <hemisphereLight ref={hemi} args={['#d6e6ff', '#556b3a', 0.55]} />;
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
      <Sunset />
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
