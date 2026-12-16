'use client';
/* One connected arena: the running track and grass infield carry the whole run, from the starting blocks past the
   timber gantry and the pool, across the round foam pad where the sweeper turns, to the finish arch. Real geometry, PBR materials,
   and Rapier colliders for everything the athlete or the props touch. */
import { asset } from '@/lib/base';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useTexture, MeshReflectorMaterial } from '@react-three/drei';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { useFrame } from '@react-three/fiber';
import { POOL, SWEEP, FINISH_X, PIVOT, sweepAngle, START_X, BOX, PAGE_Y, LAUNCH_X, PH, sample, BLOCK_FEET, START_LINE_X } from '@/lib/course';
import { S } from '@/lib/store';
import { trackSet, grassSet, vinylSet, concreteSet, waterNormal } from '@/lib/textures';

const LEN = 140, X0 = -30;

function BoxMesh({ w, h, d }: { w: number; h: number; d: number }) {
  const emblem = useTexture(asset('/brand/emblem.png'));
  const m = useMemo(() => {
    emblem.colorSpace = THREE.SRGBColorSpace; emblem.anisotropy = 8;
    const side = new THREE.MeshPhysicalMaterial({ ...vinylSet([2, 1], [40, 54, 112]), roughness: 0.45, clearcoat: 0.25, clearcoatRoughness: 0.5 });
    const top = new THREE.MeshPhysicalMaterial({ ...vinylSet([2, 2], [211, 111, 51]), roughness: 0.5, clearcoat: 0.2 });
    return { side, top, logo: new THREE.MeshStandardMaterial({ map: emblem, transparent: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 }) };
  }, [emblem]);
  const ar = emblem.image ? (emblem.image as HTMLImageElement).height / (emblem.image as HTMLImageElement).width : 1.23, lw = h * 0.62;
  return (
    <group>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow material={[m.side, m.side, m.top, m.side, m.side, m.side]}>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* foam edge piping */}
      {[-1, 1].map(s => <mesh key={s} position={[0, h, (d / 2) * s]} rotation={[0, 0, Math.PI / 2]} material={m.top} castShadow><capsuleGeometry args={[0.035, w - 0.07, 6, 12]} /></mesh>)}
      <mesh position={[0, h * 0.48, d / 2 + 0.002]} material={m.logo}><planeGeometry args={[lw, lw * ar]} /></mesh>
    </group>
  );
}

function FitPandaBox({ x, y = 0, z = 0, w = 1.6, h = 1.0, d = 1.2, ry = 0 }: { x: number; y?: number; z?: number; w?: number; h?: number; d?: number; ry?: number }) {
  return (
    <RigidBody type="fixed" colliders={false} position={[x + w / 2, y, z]} rotation={[0, ry, 0]}>
      <CuboidCollider args={[w / 2, h / 2, d / 2]} position={[0, h / 2, 0]} />
      <BoxMesh w={w} h={h} d={d} />
    </RigidBody>
  );
}

/* A three-box pyramid standing in the lane just past the finish arch; the panda runs straight through it and the
   boxes burst apart, tumble and land on a face. Driven by scroll (each box's flight is a function of how far past
   the impact we've scrolled), so it rebuilds itself when scrolling back. */
const PYR_X = FINISH_X - 2.0, PW = 0.85, PH_ = 0.55, PD = 0.85; // square footprint, low
/* laid across the lane, parallel to the finish line: two long boxes side by side, one on top; logos face the runner */
const Y0 = -Math.PI / 2, Z1 = PW / 2 + 0.01;
const PYR = [
  /* start (x, y, z, yaw) -> rest (x, z, yaw, tipX, tipZ: whole turns only, so every box lands lying flat), arc, delay */
  { s: [PYR_X, 0, Z1, Y0 + 0.02], e: [PYR_X + 2.8, 2.8, Y0 + 0.7, 0, 0], arc: 0.9, delay: 0.04 },
  { s: [PYR_X, 0, -Z1, Y0 - 0.03], e: [PYR_X + 3.6, -2.4, Y0 - 0.8, Math.PI * 2, 0], arc: 1.0, delay: 0.06 },
  { s: [PYR_X, PH_, 0, Y0 + 0.05], e: [PYR_X + 5.4, -3.2, Y0 + 1.9, 0, Math.PI * 2], arc: 1.9, delay: 0 },
] as const;
const FLIGHT = 0.035; // scroll from impact to the boxes coming to rest

function PyramidBreak() {
  const refs = useRef<(THREE.Group | null)[]>([]);
  /* the scroll position where the panda's leading foot reaches the first box */
  const u0 = useMemo(() => { let a: number = PH.run3[0], b: number = PH.finish[1]; const f = sample(a);
    for (let i = 0; i < 30; i++) { const m = (a + b) / 2; sample(m, f); if (f.root.x < PYR_X - PD / 2 - 0.4) a = m; else b = m; } return a; }, []);
  useFrame(() => {
    PYR.forEach((b, i) => {
      const g = refs.current[i]; if (!g) return;
      const t = THREE.MathUtils.clamp(((S.u - u0) / FLIGHT - b.delay) / (1 - b.delay), 0, 1);
      const k = 1 - Math.pow(1 - t, 2.2);                       // fast off the hit, slowing into the landing
      const hop = b.arc * 4 * Math.min(t, 0.8) / 0.8 * (1 - Math.min(t, 0.8) / 0.8); // airborne, then sliding
      g.position.set(THREE.MathUtils.lerp(b.s[0], b.e[0], k), b.s[1] * (1 - Math.min(1, t / 0.8)) + hop, THREE.MathUtils.lerp(b.s[2], b.e[1], k));
      const r = Math.min(1, t / 0.8);
      g.rotation.set(b.e[3] * r, THREE.MathUtils.lerp(b.s[3], b.e[2], k), b.e[4] * r);
    });
  });
  return (
    <group>
      {PYR.map((b, i) => (
        <group key={i} ref={el => { refs.current[i] = el; }} position={[b.s[0], b.s[1], b.s[2]]}>
          {/* pivot about the box centre so it tumbles naturally */}
          <group position={[0, PH_ / 2, 0]}><group position={[0, -PH_ / 2, 0]}><BoxMesh w={PW} h={PH_} d={PD} /></group></group>
        </group>
      ))}
    </group>
  );
}

/* Rope rig: a painted steel suspension gantry like a competition ninja course. Two square hollow-section pillars on
   bolted base plates and concrete footings, a deep box beam across the top on bolted end plates, knee braces into the
   beam, raking struts both ways down to the ground, orange accent collars, and the rope hung from a clevis plate,
   shackle and swivel at the centre of the beam. Pillars stand outside the lane so the side view stays clear. */
function Bolts({ at, n = 4, s = 0.12, r = 0.018 }: { at: [number, number, number]; n?: number; s?: number; r?: number }) {
  return (
    <group position={at}>
      {Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + Math.PI / 4;
        return <mesh key={i} position={[Math.cos(a) * s, 0, Math.sin(a) * s]} castShadow><cylinderGeometry args={[r, r, 0.03, 6]} /><meshStandardMaterial color="#b9bec8" metalness={1} roughness={0.3} /></mesh>; })}
    </group>
  );
}

function Gantry() {
  const mk = () => ({
    blue: new THREE.MeshPhysicalMaterial({ color: '#2847a8', metalness: 0.55, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    orange: new THREE.MeshPhysicalMaterial({ color: '#e0712f', metalness: 0.4, roughness: 0.4, clearcoat: 0.5 }),
    steel: new THREE.MeshStandardMaterial({ color: '#9aa1ad', metalness: 0.95, roughness: 0.28 }),
    dark: new THREE.MeshStandardMaterial({ color: '#2b2f38', metalness: 0.85, roughness: 0.4 }),
    concrete: new THREE.MeshStandardMaterial({ ...concreteSet([1, 1]), roughness: 0.9 }),
  });
  const far = useMemo(mk, []);
  const m = far;
  const px = PIVOT.x, Z = 3.2, P = 0.3;           // pillar line and section
  const beamH = 0.5, beamY = PIVOT.y + 0.42 + beamH / 2, top = beamY + beamH / 2;
  /* a strut between two points, as a rotated box */
  const strut = (m: typeof far, k: string, a: THREE.Vector3, b: THREE.Vector3, t = 0.14, occluder = false) => {
    const mid = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return <mesh key={k} userData={{ occluder }} position={mid} quaternion={q} castShadow receiveShadow material={m.blue}><boxGeometry args={[t, len, t]} /></mesh>;
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  return (
    <group>
      {[-1, 1].map(s => {
        const z = Z * s, m = far;
        return (
          <group key={s}>
            {/* footing, base plate, bolts */}
            <mesh position={[px, 0.06, z]} receiveShadow castShadow material={m.concrete}><boxGeometry args={[1.1, 0.14, 1.1]} /></mesh>
            <mesh position={[px, 0.145, z]} castShadow material={m.dark}><boxGeometry args={[0.62, 0.03, 0.62]} /></mesh>
            <Bolts at={[px, 0.17, z]} s={0.3} r={0.022} />
            {/* gusset plates at the foot */}
            {[0, Math.PI / 2].map(r => <mesh key={r} position={[px, 0.32, z]} rotation={[0, r, 0]} castShadow material={m.blue}><boxGeometry args={[0.6, 0.32, 0.02]} /></mesh>)}
            {/* pillar: square hollow section with a cap and an orange collar */}
            <mesh position={[px, (top - 0.02) / 2 + 0.08, z]} castShadow receiveShadow material={m.blue}><boxGeometry args={[P, top - 0.18, P]} /></mesh>
            <mesh position={[px, top + 0.02, z]} castShadow material={m.dark}><boxGeometry args={[P + 0.06, 0.04, P + 0.06]} /></mesh>
            <mesh position={[px, 2.2, z]} castShadow material={m.orange}><boxGeometry args={[P + 0.03, 0.14, P + 0.03]} /></mesh>
            <mesh position={[px, 0.62, z]} castShadow material={m.orange}><boxGeometry args={[P + 0.03, 0.06, P + 0.03]} /></mesh>
            {/* beam end plate, bolted to the pillar */}
            <mesh position={[px, beamY, z - 0.17 * s]} castShadow material={m.dark}><boxGeometry args={[0.5, beamH + 0.16, 0.03]} /></mesh>
            {[-1, 1].map(i => [-1, 1].map(j => <mesh key={i + '' + j} position={[px + 0.17 * i, beamY + 0.25 * j, z - 0.19 * s]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.02, 0.02, 0.03, 6]} /><meshStandardMaterial color="#b9bec8" metalness={1} roughness={0.3} /></mesh>))}
            {/* knee brace from pillar into the beam, with bolted plates at both ends */}
            {strut(m, 'k' + s, V(px, beamY - 1.5, z - 0.12 * s), V(px, beamY - 0.18, z - 1.25 * s), 0.12)}
            <mesh position={[px, beamY - beamH / 2 - 0.01, z - 1.25 * s]} castShadow material={m.dark}><boxGeometry args={[0.3, 0.02, 0.3]} /></mesh>
            {/* raking struts: outward (across the lane) and fore/aft (along it), landing on their own footings */}
            {strut(m, 'o' + s, V(px, top - 2.2, z + 0.12 * s), V(px, 0.12, z + 1.9 * s), 0.16)}
            {[-1, 1].map(f => strut(m, 'f' + s + f, V(px + 0.12 * f, top - 2.9, z), V(px + 1.7 * f, 0.12, z), 0.14))}
            {[V(px, 0.06, z + 1.95 * s), V(px - 1.75, 0.06, z), V(px + 1.75, 0.06, z)].map((p, i) => (
              <group key={'ft' + i}>
                <mesh position={p} receiveShadow castShadow material={m.concrete}><boxGeometry args={[0.5, 0.12, 0.5]} /></mesh>
                <mesh position={[p.x, 0.135, p.z]} castShadow material={m.dark}><boxGeometry args={[0.32, 0.03, 0.32]} /></mesh>
                <Bolts at={[p.x, 0.16, p.z]} s={0.11} r={0.015} />
              </group>
            ))}
          </group>
        );
      })}
      {/* the beam: a deep box section with top and bottom flanges and orange end bands */}
      <mesh position={[px, beamY, 0]} castShadow receiveShadow material={m.blue}><boxGeometry args={[0.36, beamH, Z * 2 - 0.34]} /></mesh>
      {[-1, 1].map(j => <mesh key={j} position={[px, beamY + (beamH / 2 + 0.012) * j, 0]} castShadow material={m.blue}><boxGeometry args={[0.46, 0.025, Z * 2 - 0.34]} /></mesh>)}
      {[-1, 1].map(s => <mesh key={'band' + s} position={[px, beamY, (Z - 0.6) * s]} castShadow material={m.orange}><boxGeometry args={[0.37, beamH + 0.01, 0.12]} /></mesh>)}
      {/* rope hardware: clevis plate, shackle, swivel */}
      <mesh position={[px, beamY - beamH / 2 - 0.02, 0]} castShadow material={m.dark}><boxGeometry args={[0.34, 0.03, 0.26]} /></mesh>
      <Bolts at={[px, beamY - beamH / 2 - 0.04, 0]} s={0.1} r={0.014} />
      {[-1, 1].map(s => <mesh key={'cl' + s} position={[px, beamY - beamH / 2 - 0.1, 0.045 * s]} castShadow material={m.steel}><boxGeometry args={[0.12, 0.14, 0.016]} /></mesh>)}
      <mesh position={[px, beamY - beamH / 2 - 0.15, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow material={m.steel}><cylinderGeometry args={[0.016, 0.016, 0.13, 10]} /></mesh>
      <mesh position={[px, PIVOT.y + 0.24, 0]} castShadow material={m.steel}><torusGeometry args={[0.07, 0.016, 10, 28]} /></mesh>
      <mesh position={[px, PIVOT.y + 0.12, 0]} castShadow material={m.steel}><cylinderGeometry args={[0.035, 0.045, 0.09, 16]} /></mesh>
      <mesh position={[px, PIVOT.y + 0.06, 0]} castShadow material={m.steel}><torusGeometry args={[0.04, 0.012, 8, 20]} /></mesh>
    </group>
  );
}

function Pool() {
  const tile = useMemo(() => new THREE.MeshStandardMaterial({ ...concreteSet([6, 2]), color: '#cfe6ee', roughness: 0.4 }), []);
  const nrm = useMemo(() => waterNormal(), []);
  useFrame((_, dt) => { nrm.offset.x += dt * 0.02; nrm.offset.y += dt * 0.012; });
  const w = POOL.x1 - POOL.x0, cx = (POOL.x0 + POOL.x1) / 2, depth = 1.6;
  const deck = useMemo(() => new THREE.MeshStandardMaterial({ ...concreteSet([1, 4]), roughness: 0.8 }), []);
  return (
    <group>
      {/* basin */}
      <mesh position={[cx, -depth, 0]} receiveShadow material={tile}><boxGeometry args={[w, 0.1, 6]} /></mesh>
      {[-1, 1].map(s => <mesh key={s} position={[cx, -depth / 2, 3 * s]} receiveShadow material={tile}><boxGeometry args={[w, depth, 0.1]} /></mesh>)}
      {[POOL.x0, POOL.x1].map(x => <mesh key={x} position={[x, -depth / 2, 0]} receiveShadow material={tile}><boxGeometry args={[0.1, depth, 6]} /></mesh>)}
      {/* coping */}
      {[POOL.x0, POOL.x1].map(x => <mesh key={'c' + x} position={[x, 0.03, 0]} receiveShadow castShadow material={deck}><boxGeometry args={[0.4, 0.08, 6.2]} /></mesh>)}
      <mesh position={[cx, POOL.y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, 6]} />
        <MeshReflectorMaterial resolution={512} mirror={0.75} mixBlur={6} mixStrength={2.2} blur={[300, 120]} depthScale={0}
          color="#2a6f86" metalness={0.2} roughness={0.12} normalMap={nrm} normalScale={new THREE.Vector2(0.35, 0.35)} transparent opacity={0.94} />
      </mesh>
    </group>
  );
}

/* The sweeper: a motor post behind the lane with a long foam-padded arm at hip height. Its heading follows the scroll
   (sweepAngle), so it swings in from ahead and passes under the athlete at the top of the jump. */
function Sweeper() {
  const arm = useRef<THREE.Group>(null!);
  const m = useMemo(() => ({
    foam: new THREE.MeshPhysicalMaterial({ ...vinylSet([3, 1], [240, 238, 230]), roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.6 }),
    orange: new THREE.MeshPhysicalMaterial({ ...vinylSet([1, 1], [211, 111, 51]), roughness: 0.5, clearcoat: 0.3 }),
    blue: new THREE.MeshPhysicalMaterial({ ...vinylSet([1, 1], [56, 82, 164]), roughness: 0.5, clearcoat: 0.3 }),
    steel: new THREE.MeshStandardMaterial({ color: '#8c929e', metalness: 0.9, roughness: 0.3 }),
    dark: new THREE.MeshStandardMaterial({ color: '#23262e', metalness: 0.6, roughness: 0.45 }),
  }), []);
  useFrame(() => { arm.current.rotation.y = sweepAngle(S.u); });
  const hub = 0.42, segs = 7, segL = SWEEP.len / segs;
  return (
    <group position={[SWEEP.x, 0, SWEEP.post]}>
      {/* base plate and motor housing */}
      <mesh position={[0, 0.06, 0]} receiveShadow castShadow material={m.steel}><cylinderGeometry args={[0.9, 1.0, 0.12, 40]} /></mesh>
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow material={m.blue}><cylinderGeometry args={[0.55, 0.62, 0.38, 32]} /></mesh>
      <mesh position={[0, 0.52, 0]} castShadow material={m.orange}><torusGeometry args={[0.5, 0.05, 10, 40]} /></mesh>
      <group ref={arm}>
        {/* rotating hub */}
        <mesh position={[0, SWEEP.y, 0]} castShadow material={m.dark}><cylinderGeometry args={[0.34, 0.34, 0.5, 28]} /></mesh>
        <mesh position={[0, SWEEP.y + 0.3, 0]} castShadow material={m.orange}><sphereGeometry args={[0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        {/* steel core with foam pads in alternating brand colours; the last pad is the bright end */}
        <mesh position={[hub + SWEEP.len / 2, SWEEP.y, 0]} rotation={[0, 0, Math.PI / 2]} castShadow material={m.steel}><cylinderGeometry args={[0.06, 0.06, SWEEP.len, 12]} /></mesh>
        {Array.from({ length: segs }, (_, i) => (
          <mesh key={i} position={[hub + segL * (i + 0.5), SWEEP.y, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow
            material={i === segs - 1 ? m.orange : i % 2 ? m.blue : m.foam}>
            <capsuleGeometry args={[SWEEP.r, segL - SWEEP.r * 2 - 0.02, 8, 24]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function FinishArch() {
  const lockup = useTexture(asset('/brand/lockup.png'));
  lockup.colorSpace = THREE.SRGBColorSpace;
  const ar = lockup.image ? (lockup.image as HTMLImageElement).height / (lockup.image as HTMLImageElement).width : 0.25;
  return (
    <group position={[FINISH_X - 2.5, 0, 0]}>
      {[-1, 1].map(s => <mesh key={s} position={[0, 2.4, 2.4 * s]} castShadow><boxGeometry args={[0.4, 4.8, 0.4]} /><meshPhysicalMaterial color="#3852a4" roughness={0.4} clearcoat={0.5} /></mesh>)}
      <mesh position={[0, 4.9, 0]} castShadow><boxGeometry args={[0.45, 1.0, 5.2]} /><meshPhysicalMaterial color="#26336f" roughness={0.45} clearcoat={0.4} /></mesh>
      <mesh position={[-0.235, 4.9, 0]} rotation={[0, -Math.PI / 2, 0]}><planeGeometry args={[3.2, 3.2 * ar]} /><meshStandardMaterial map={lockup} transparent roughness={0.5} /></mesh>
      <mesh position={[-0.02, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.25, 5]} /><meshStandardMaterial color="#f4f1e8" roughness={0.7} /></mesh>
    </group>
  );
}

/* stacked FitPanda boxes flanking the finish line: a pyramid on the far side, a low pair on the near side (kept low
   and set back so they never block the camera's view of the panda crossing the line) */
function FinishBoxes() {
  const x = FINISH_X - 2.5;
  return (
    <group>
      <FitPandaBox x={x - 2.6} z={-3.6} w={1.3} h={0.9} d={1.0} ry={0.04} />
      <FitPandaBox x={x - 1.1} z={-3.7} w={1.3} h={0.9} d={1.0} ry={-0.05} />
      <FitPandaBox x={x - 1.9} y={0.9} z={-3.65} w={1.2} h={0.8} d={0.95} ry={0.08} />
      <FitPandaBox x={x + 0.7} z={-3.5} w={1.1} h={0.7} d={0.9} ry={-0.12} />
      <FitPandaBox x={x + 2.2} z={-4.4} w={1.2} h={0.8} d={0.95} ry={0.22} />
      <FitPandaBox x={x - 2.2} z={3.9} w={1.1} h={0.6} d={0.9} ry={-0.1} />
      <FitPandaBox x={x + 0.9} z={4.0} w={1.1} h={0.6} d={0.9} ry={0.14} />
    </group>
  );
}

function Stands() {
  const lockup = useTexture(asset('/brand/lockup.png'));
  const seat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a3550', roughness: 0.6, metalness: 0.3 }), []);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8c929e', roughness: 0.35, metalness: 0.9 }), []);
  return (
    <group position={[0, 0, -16]}>
      {Array.from({ length: 6 }, (_, r) => <mesh key={r} position={[40, 0.4 + r * 0.55, -r * 0.8]} receiveShadow castShadow material={seat}><boxGeometry args={[110, 0.12, 0.7]} /></mesh>)}
      {Array.from({ length: 12 }, (_, i) => <mesh key={'p' + i} position={[-12 + i * 9.5, 1.6, -2]} material={steel} castShadow><boxGeometry args={[0.15, 3.4, 0.15]} /></mesh>)}
      {/* ad boards */}
      {Array.from({ length: 10 }, (_, i) => (
        <group key={'b' + i} position={[-10 + i * 11, 0.55, 3.2]}>
          <mesh receiveShadow castShadow><boxGeometry args={[10.4, 1.0, 0.12]} /><meshStandardMaterial color="#3852a4" roughness={0.5} /></mesh>
          <mesh position={[0, 0, 0.065]}><planeGeometry args={[3.6, 0.9]} /><meshStandardMaterial map={lockup} transparent roughness={0.5} /></mesh>
        </group>
      ))}
      {/* floodlight masts */}
      {[0, 45, 90].map(x => (
        <group key={'f' + x} position={[x, 0, -6]}>
          <mesh position={[0, 11, 0]} material={steel} castShadow><cylinderGeometry args={[0.18, 0.3, 22, 12]} /></mesh>
          <mesh position={[0, 22.2, 0.3]} castShadow><boxGeometry args={[3.2, 1.6, 0.4]} /><meshStandardMaterial color="#20232b" roughness={0.5} metalness={0.6} emissive="#fff2d6" emissiveIntensity={0.15} /></mesh>
        </group>
      ))}
    </group>
  );
}

function Stadium() {
  const track = useMemo(() => new THREE.MeshStandardMaterial({ ...trackSet([LEN / 4, 6 / 4]), roughness: 0.85 }), []);
  const grass = useMemo(() => new THREE.MeshStandardMaterial({ ...grassSet([0.16, 0.16]) }), []);
  /* infield with a cut-out where the pool basin is (shape uv = metres, so the texture tiles every ~6 m) */
  const grassGeo = useMemo(() => {
    const sh = new THREE.Shape(); sh.moveTo(-160, -100); sh.lineTo(240, -100); sh.lineTo(240, 100); sh.lineTo(-160, 100); sh.closePath();
    const hole = new THREE.Path(); hole.moveTo(POOL.x0 - 0.2, -3.1); hole.lineTo(POOL.x0 - 0.2, 3.1); hole.lineTo(POOL.x1 + 0.2, 3.1); hole.lineTo(POOL.x1 + 0.2, -3.1); hole.closePath();
    sh.holes.push(hole); return new THREE.ShapeGeometry(sh);
  }, []);
  const line = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1 }), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow material={grass} geometry={grassGeo} />
      {/* track, split around the pool */}
      {[[X0, POOL.x0 - 0.2], [POOL.x1 + 0.2, X0 + LEN]].map(([a, b]) => (
        <group key={a}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(a + b) / 2, 0.005, 0]} receiveShadow material={track}><planeGeometry args={[b - a, 6]} /></mesh>
          {[-3, -1.8, -0.6, 0.6, 1.8, 3].map(z => <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[(a + b) / 2, 0.008, z]} material={line}><planeGeometry args={[b - a, 0.05]} /></mesh>)}
        </group>
      ))}
      <StartBlocks />
      <FitPandaBox x={START_X - 3.6} />
      {/* the box jump: first obstacle, right under the rope gantry */}
      <FitPandaBox x={BOX.x0} w={BOX.w} h={BOX.h} d={BOX.d} />
      <Stands />
    </group>
  );
}

/* Sprint starting blocks, competition style: a low royal-blue steel spine rail with a notched adjustment rack, two
   independent footplate carriages clamped to it (orange locking pins), each with an angled plate faced in ribbed
   anti-slip rubber, a steel hinge and a rear strut; spiked end plates pin the rail to the track. The plates are placed
   from BLOCK_FEET so each sits flush under the panda's sole in the set position. A painted orange start line ahead. */
const SOLE = 0.06; // shoe sole below the ankle-to-ball line
function plate(f: { a: readonly [number, number]; t: readonly [number, number] }) {
  const dx = f.t[0] - f.a[0], dy = f.t[1] - f.a[1], len = Math.hypot(dx, dy), d = [dx / len, dy / len];
  const th = Math.atan2(-d[1], d[0]), n = [Math.sin(th), Math.cos(th)];  // n: plate normal, up and forward
  const p0 = [f.a[0] - n[0] * SOLE, f.a[1] - n[1] * SOLE];               // a point on the sole line
  const s0 = (0.02 - p0[1]) / d[1];                                      // where the sole line meets the track
  const foot = [p0[0] + d[0] * s0, 0.02], L = 0.22;
  return { th, n, foot, L, c: [foot[0] - d[0] * L / 2, foot[1] - d[1] * L / 2] };
}
function StartBlocks() {
  const emblem = useTexture(asset('/brand/emblem.png'));
  const m = useMemo(() => ({
    blue: new THREE.MeshPhysicalMaterial({ color: '#2847a8', metalness: 0.6, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    orange: new THREE.MeshPhysicalMaterial({ color: '#e0712f', metalness: 0.3, roughness: 0.4, clearcoat: 0.4 }),
    steel: new THREE.MeshStandardMaterial({ color: '#b4bac4', metalness: 1, roughness: 0.25 }),
    rubber: new THREE.MeshStandardMaterial({ ...vinylSet([2, 3], [34, 36, 44]), roughness: 0.92 }),
    line: new THREE.MeshStandardMaterial({ color: '#e0712f', roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -2 }),
    logo: new THREE.MeshStandardMaterial({ map: emblem, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }),
  }), [emblem]);
  const x0 = -0.78, x1 = 0.05, rl = x1 - x0, rx = (x0 + x1) / 2; // rail extent, relative to START_X
  return (
    <group position={[START_X, 0, 0]}>
      {/* spine rail with its notched rack and spiked end plates */}
      <mesh position={[rx, 0.022, 0]} castShadow receiveShadow material={m.blue}><boxGeometry args={[rl, 0.04, 0.1]} /></mesh>
      <mesh position={[rx, 0.044, 0]} castShadow material={m.steel}><boxGeometry args={[rl - 0.06, 0.006, 0.05]} /></mesh>
      {Array.from({ length: Math.floor((rl - 0.08) / 0.035) }, (_, i) => (
        <mesh key={i} position={[x0 + 0.05 + i * 0.035, 0.05, 0]} castShadow material={m.steel}><boxGeometry args={[0.012, 0.01, 0.05]} /></mesh>
      ))}
      {[x0, x1].map(x => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 0.006, 0]} castShadow receiveShadow material={m.steel}><boxGeometry args={[0.07, 0.012, 0.2]} /></mesh>
          {[-0.07, 0.07].map(z => <mesh key={z} position={[0, 0.016, z]} castShadow material={m.steel}><cylinderGeometry args={[0.011, 0.011, 0.012, 6]} /></mesh>)}
        </group>
      ))}
      {/* subtle branding: a small emblem on the rail's side, facing the camera */}
      <mesh position={[rx + 0.12, 0.022, 0.0505]} material={m.logo}><planeGeometry args={[0.032, 0.039]} /></mesh>
      <mesh position={[x1 - 0.01, 0.022, 0.0505]} material={m.orange}><planeGeometry args={[0.04, 0.03]} /></mesh>
      {(['front', 'rear'] as const).map(k => {
        const f = BLOCK_FEET[k], P = plate(f), z = f.z, side = Math.sign(z);
        const hingeX = P.foot[0], backX = P.foot[0] - Math.cos(P.th) * P.L, topY = Math.sin(P.th) * P.L;
        return (
          <group key={k}>
            {/* carriage clamped over the rail, arm out to the footplate, orange locking pin */}
            <mesh position={[hingeX - 0.06, 0.035, 0]} castShadow material={m.blue}><boxGeometry args={[0.14, 0.03, 0.13]} /></mesh>
            <mesh position={[hingeX - 0.06, 0.02, z / 2 + side * 0.03]} castShadow material={m.blue}><boxGeometry args={[0.12, 0.025, Math.abs(z) - 0.02]} /></mesh>
            <mesh position={[hingeX - 0.06, 0.062, -side * 0.045]} castShadow material={m.orange}><cylinderGeometry args={[0.012, 0.012, 0.03, 10]} /></mesh>
            <mesh position={[hingeX - 0.06, 0.08, -side * 0.045]} castShadow material={m.orange}><sphereGeometry args={[0.016, 12, 8]} /></mesh>
            {/* footplate frame (blue), its orange edge and the ribbed rubber face, tilted to the foot's angle */}
            <group position={[P.c[0], P.c[1], z]} rotation={[0, 0, -P.th]}>
              <mesh position={[0, -0.014, 0]} castShadow receiveShadow material={m.blue}><boxGeometry args={[P.L, 0.022, 0.15]} /></mesh>
              <mesh position={[0, -0.002, 0]} castShadow material={m.rubber}><boxGeometry args={[P.L - 0.02, 0.006, 0.13]} /></mesh>
              {Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[-P.L / 2 + 0.025 + i * 0.028, 0.003, 0]} castShadow material={m.rubber}><boxGeometry args={[0.01, 0.006, 0.12]} /></mesh>)}
              {[-1, 1].map(e => <mesh key={e} position={[0, -0.012, e * 0.078]} castShadow material={m.orange}><boxGeometry args={[P.L, 0.026, 0.008]} /></mesh>)}
            </group>
            {/* hinge at the foot of the plate, rear strut up to the top of it */}
            <mesh position={[hingeX - 0.01, 0.02, z]} rotation={[Math.PI / 2, 0, 0]} castShadow material={m.steel}><cylinderGeometry args={[0.014, 0.014, 0.17, 12]} /></mesh>
            {(() => { const a = new THREE.Vector3(backX - 0.04, 0.02, z), b = new THREE.Vector3(backX + 0.02, topY - 0.01, z);
              const mid = a.clone().add(b).multiplyScalar(0.5), dir = b.clone().sub(a), len = dir.length();
              return <mesh position={mid} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())} castShadow material={m.blue}><boxGeometry args={[0.03, len, 0.1]} /></mesh>; })()}
            <mesh position={[backX - 0.04, 0.012, z]} castShadow material={m.blue}><boxGeometry args={[0.05, 0.024, 0.13]} /></mesh>
            {[-0.04, 0.04].map(dz => <mesh key={dz} position={[backX - 0.04, 0.027, z + dz]} castShadow material={m.steel}><cylinderGeometry args={[0.009, 0.009, 0.008, 6]} /></mesh>)}
          </group>
        );
      })}
      {/* the start line: painted orange across the lane, just ahead of the hands */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[START_LINE_X, 0.01, 0]} material={m.line}><planeGeometry args={[0.07, 6]} /></mesh>
    </group>
  );
}

/* the sweeper's round pad: a disc of blue foam mats laid over the track and infield where the arm turns, with an
   orange ring painted at the edge of its reach; the lane carries on across it as a white strip */
function SweeperPad() {
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ ...vinylSet([8, 8], [44, 62, 132]), roughness: 0.6, clearcoat: 0.15, polygonOffset: true, polygonOffsetFactor: -2 }), []);
  const lane = useMemo(() => new THREE.MeshPhysicalMaterial({ ...vinylSet([10, 1], [236, 234, 224]), roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -3 }), []);
  const reach = SWEEP.len + 0.42, r = reach + 0.6;
  /* the lane strip, clipped to the disc: the chord where z = 0 crosses it */
  const half = Math.sqrt(r * r - SWEEP.post * SWEEP.post);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[SWEEP.x, 0.012, SWEEP.post]} receiveShadow material={mat}><circleGeometry args={[r, 96]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[SWEEP.x, 0.016, 0]} receiveShadow material={lane}><planeGeometry args={[half * 2, 2.2]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[SWEEP.x, 0.02, SWEEP.post]}>
        <ringGeometry args={[reach + 0.15, reach + 0.5, 128]} />
        <meshStandardMaterial color="#d36f33" roughness={0.6} polygonOffset polygonOffsetFactor={-4} />
      </mesh>
      <Sweeper />
    </group>
  );
}

/* where the panda lands on the final page, high above the stadium: a soft shadow under its feet so it reads as standing */
function LandingSpot() {
  const mat = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(8,12,40,.55)'); r.addColorStop(0.55, 'rgba(8,12,40,.22)'); r.addColorStop(1, 'rgba(8,12,40,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0 });
  }, []);
  useFrame(() => { mat.opacity = THREE.MathUtils.smoothstep(S.u, 0.935, 0.95); });
  return <mesh position={[LAUNCH_X, PAGE_Y + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat}><circleGeometry args={[0.9, 48]} /></mesh>;
}

export default function World() {
  return (
    <group>
      {/* ground physics, minus the pool basin */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[(POOL.x0 - X0) / 2, 0.5, 40]} position={[(POOL.x0 + X0) / 2, -0.5, 0]} />
        <CuboidCollider args={[(X0 + LEN - POOL.x1) / 2, 0.5, 40]} position={[(X0 + LEN + POOL.x1) / 2, -0.5, 0]} />
      </RigidBody>
      <Stadium />
      <Gantry />
      <Pool />
      <SweeperPad />
      <FinishArch />
      <FinishBoxes />
      <PyramidBreak />
      <LandingSpot />
    </group>
  );
}
