'use client';
/* The FitPanda athlete, modelled on the crest: a stocky, muscular panda with a round head, round black ears and
   angled, determined eye patches; classic black-and-white coat (black legs, arms and shoulder band, white head,
   chest and belly) in short-fur PBR materials, orange FitPanda sweatbands on the wrists.
   Jointed like the course's pose rig (same pivots as before), so every procedural pose drives it unchanged. */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { poseFor, POSE_KEYS, type Pose } from '@/lib/poses';
import { SPIN_PIVOT, type Frame } from '@/lib/course';
import { furSet } from '@/lib/textures';

const D = Math.PI / 180;
export const PELVIS_H = 0.99;

type M = THREE.Material;
const Cap = ({ r, len, p = [0, 0, 0], s = [1, 1, 1], rot = [0, 0, 0], m }: { r: number; len: number; p?: number[]; s?: number[]; rot?: number[]; m: M }) => (
  <mesh position={p as [number, number, number]} scale={s as [number, number, number]} rotation={rot as [number, number, number]} material={m} castShadow receiveShadow>
    <capsuleGeometry args={[r, len, 10, 20]} />
  </mesh>
);
const Ball = ({ r, p = [0, 0, 0], s = [1, 1, 1], rot = [0, 0, 0], m, seg = 24 }: { r: number; p?: number[]; s?: number[]; rot?: number[]; m: M; seg?: number }) => (
  <mesh position={p as [number, number, number]} scale={s as [number, number, number]} rotation={rot as [number, number, number]} material={m} castShadow receiveShadow>
    <sphereGeometry args={[r, seg, Math.round(seg * 0.75)]} />
  </mesh>
);

export default function Panda({ frame }: { frame: React.RefObject<Frame> }) {
  const m = useMemo(() => ({
    white: new THREE.MeshPhysicalMaterial({ ...furSet([3, 3], [236, 233, 222]), sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color('#fff6e6') }),
    black: new THREE.MeshPhysicalMaterial({ ...furSet([3, 3], [30, 30, 36]), sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color('#5a6280') }),
    pad: new THREE.MeshStandardMaterial({ color: '#2b2a2e', roughness: 0.55 }),
    nose: new THREE.MeshPhysicalMaterial({ color: '#141417', roughness: 0.25, clearcoat: 0.8 }),
    eye: new THREE.MeshPhysicalMaterial({ color: '#f4f1e8', roughness: 0.2, clearcoat: 1 }),
    iris: new THREE.MeshPhysicalMaterial({ color: '#2a1a10', roughness: 0.1, clearcoat: 1 }),
    band: new THREE.MeshPhysicalMaterial({ color: '#d36f33', roughness: 0.7, sheen: 0.6, sheenColor: new THREE.Color('#ffb27a') }),
  }), []);

  const outer = useRef<THREE.Group>(null!), spin = useRef<THREE.Group>(null!), pelvis = useRef<THREE.Group>(null!), torso = useRef<THREE.Group>(null!), neck = useRef<THREE.Group>(null!);
  const shL = useRef<THREE.Group>(null!), shR = useRef<THREE.Group>(null!), elL = useRef<THREE.Group>(null!), elR = useRef<THREE.Group>(null!);
  const hipL = useRef<THREE.Group>(null!), hipR = useRef<THREE.Group>(null!), knL = useRef<THREE.Group>(null!), knR = useRef<THREE.Group>(null!);
  const cur = useRef<Pose | null>(null);

  useFrame((state, dt) => {
    const f = frame.current; if (!f) return;
    const target = poseFor(f, state.clock.elapsedTime);
    if (!cur.current) cur.current = { ...target };
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 16), P = cur.current;
    for (const key of POSE_KEYS) P[key] += (target[key] - P[key]) * k;
    outer.current.position.copy(f.root);
    outer.current.rotation.z = THREE.MathUtils.lerp(outer.current.rotation.z, f.tilt, k);
    spin.current.rotation.z = f.spin;
    pelvis.current.position.y = PELVIS_H + P.dy;
    torso.current.rotation.x = P.lean * D;
    neck.current.rotation.x = P.head * D;
    shL.current.rotation.x = -P.shL * D; shR.current.rotation.x = -P.shR * D;
    elL.current.rotation.x = -P.elL * D; elR.current.rotation.x = -P.elR * D;
    hipL.current.rotation.x = -P.hipL * D; hipR.current.rotation.x = -P.hipR * D;
    knL.current.rotation.x = P.kneeL * D; knR.current.rotation.x = P.kneeR * D;
  });

  /* +z is forward, +y up; the legs are black all the way up into the hips, as on a real panda */
  const leg = (side: 1 | -1, hip: React.RefObject<THREE.Group>, knee: React.RefObject<THREE.Group>) => (
    <group ref={hip} position={[0.11 * side, -0.04, 0]}>
      <Cap r={0.112} len={0.22} p={[0, -0.19, 0.01]} s={[1, 1, 1.08]} m={m.black} />
      <group ref={knee} position={[0, -0.45, 0]}>
        <Cap r={0.082} len={0.26} p={[0, -0.19, -0.012]} s={[1, 1, 1.12]} m={m.black} />
        <group position={[0, -0.43, 0]}>
          <Ball r={0.1} p={[0, -0.035, 0.06]} s={[0.95, 0.55, 1.45]} m={m.black} />
          <Ball r={0.06} p={[0, -0.078, 0.07]} s={[1.2, 0.3, 1.9]} m={m.pad} seg={16} />
          {[-0.04, 0, 0.04].map(x => <Ball key={x} r={0.026} p={[x, -0.05, 0.19]} s={[1, 0.8, 1]} m={m.black} seg={10} />)}
        </group>
      </group>
    </group>
  );
  const arm = (side: 1 | -1, sh: React.RefObject<THREE.Group>, el: React.RefObject<THREE.Group>) => (
    <group ref={sh} position={[0.235 * side, 0.46, 0]}>
      <Ball r={0.105} s={[1, 0.95, 1.05]} m={m.black} />
      <Cap r={0.085} len={0.18} p={[0, -0.15, 0.005]} s={[1, 1, 1.1]} m={m.black} />
      <group ref={el} position={[0, -0.3, 0]}>
        <Cap r={0.07} len={0.16} p={[0, -0.12, 0]} m={m.black} />
        <Cap r={0.074} len={0.03} p={[0, -0.21, 0]} m={m.band} />
        <Ball r={0.078} p={[0, -0.29, 0.012]} s={[0.92, 1.05, 1.05]} m={m.black} />
      </group>
    </group>
  );
  const eye = (side: 1 | -1) => (
    <group position={[0.062 * side, 0.205, 0.118]} rotation={[0, 0.32 * side, 0]}>
      {/* teardrop patch sloping down and out, like the crest */}
      <Ball r={0.05} s={[0.95, 0.62, 0.42]} rot={[0, 0, -0.5 * side]} m={m.black} seg={20} />
      <Ball r={0.015} p={[0.006 * side, 0.004, 0.017]} m={m.eye} seg={12} />
      <Ball r={0.0085} p={[0.003 * side, 0.004, 0.028]} m={m.iris} seg={10} />
      {/* a white brow cut over the inner corner gives the determined look */}
      <Ball r={0.03} p={[-0.012 * side, 0.031, 0.012]} s={[1.3, 0.38, 0.5]} rot={[0, 0, 0.42 * side]} m={m.white} seg={12} />
    </group>
  );

  return (
    <group ref={outer}>
      <group ref={spin} position={[0, SPIN_PIVOT, 0]}><group position={[0, -SPIN_PIVOT, 0]}>
      <group rotation={[0, Math.PI / 2, 0]}>
        <group ref={pelvis} position={[0, PELVIS_H, 0]}>
          <Ball r={0.2} p={[0, 0.02, -0.01]} s={[1.08, 0.8, 0.9]} m={m.white} />
          <Ball r={0.05} p={[0, 0.06, -0.19]} m={m.white} seg={14} />
          <group ref={torso} position={[0, 0.08, 0]}>
            <Ball r={0.2} p={[0, 0.12, 0.01]} s={[1.02, 1.05, 0.88]} m={m.white} />
            <Ball r={0.215} p={[0, 0.33, 0.01]} s={[1.22, 0.92, 0.88]} m={m.white} />
            {/* black shoulder band, wrapping over the shoulders and across the upper back */}
            <Cap r={0.13} len={0.32} p={[0, 0.43, -0.03]} s={[1, 1, 0.92]} rot={[0, 0, Math.PI / 2]} m={m.black} />
            <Ball r={0.2} p={[0, 0.36, -0.06]} s={[1.18, 0.72, 0.7]} m={m.black} />
            {arm(1, shL, elL)}{arm(-1, shR, elR)}
            <group ref={neck} position={[0, 0.52, 0.02]}>
              <Cap r={0.1} len={0.05} p={[0, 0.05, 0]} m={m.white} />
              <Ball r={0.158} p={[0, 0.2, 0.01]} s={[1.04, 0.95, 0.96]} m={m.white} seg={32} />
              {[1, -1].map(x => <Ball key={x} r={0.058} p={[0.115 * x, 0.325, -0.02]} s={[1, 1, 0.55]} m={m.black} seg={18} />)}
              <Ball r={0.085} p={[0, 0.145, 0.105]} s={[1, 0.78, 0.95]} m={m.white} />
              <Ball r={0.032} p={[0, 0.172, 0.185]} s={[1.25, 0.8, 0.85]} m={m.nose} seg={14} />
              <Ball r={0.03} p={[0, 0.112, 0.17]} s={[1.2, 0.18, 0.5]} m={m.pad} seg={10} />
              {eye(1)}{eye(-1)}
            </group>
          </group>
          {leg(1, hipL, knL)}{leg(-1, hipR, knR)}
        </group>
      </group>
      </group></group>
    </group>
  );
}
