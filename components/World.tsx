'use client';
/* Three venues, one per stage of the run, so each game reads as its own event rather than one long track:
   0 the stadium (track, infield, stands) for the sprint; 1 the aqua deck (tiled deck, pool, gantry, rope) for the
   rope swing and the roll; 2 the sweeper arena (foam mat floor, the sweeper, padded walls, finish arch).
   Only the current venue is shown; the swap happens under the wipe at VENUE_CUTS. Real geometry, PBR materials,
   and Rapier colliders for everything the athlete or the props touch. */
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useTexture, MeshReflectorMaterial } from '@react-three/drei';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { useFrame } from '@react-three/fiber';
import { POOL, SWEEP, FINISH_X, PIVOT, sweepAngle, venueOf } from '@/lib/course';
import { S } from '@/lib/store';
import { trackSet, grassSet, woodSet, vinylSet, concreteSet, waterNormal } from '@/lib/textures';

const LEN = 140, X0 = -30;

function FitPandaBox({ x, y = 0, w = 1.6, h = 1.0, d = 1.2 }: { x: number; y?: number; w?: number; h?: number; d?: number }) {
  const emblem = useTexture('/brand/emblem.png');
  const m = useMemo(() => {
    emblem.colorSpace = THREE.SRGBColorSpace; emblem.anisotropy = 8;
    const side = new THREE.MeshPhysicalMaterial({ ...vinylSet([2, 1], [40, 54, 112]), roughness: 0.45, clearcoat: 0.25, clearcoatRoughness: 0.5 });
    const top = new THREE.MeshPhysicalMaterial({ ...vinylSet([2, 2], [211, 111, 51]), roughness: 0.5, clearcoat: 0.2 });
    return { side, top, logo: new THREE.MeshStandardMaterial({ map: emblem, transparent: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 }) };
  }, [emblem]);
  const ar = emblem.image ? (emblem.image as HTMLImageElement).height / (emblem.image as HTMLImageElement).width : 1.23, lw = h * 0.62;
  return (
    <RigidBody type="fixed" colliders={false} position={[x + w / 2, y, 0]}>
      <CuboidCollider args={[w / 2, h / 2, d / 2]} position={[0, h / 2, 0]} />
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow material={[m.side, m.side, m.top, m.side, m.side, m.side]}>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* foam edge piping */}
      {[-1, 1].map(s => <mesh key={s} position={[0, h, (d / 2) * s]} rotation={[0, 0, Math.PI / 2]} material={m.top} castShadow><capsuleGeometry args={[0.035, w - 0.07, 6, 12]} /></mesh>)}
      <mesh position={[0, h * 0.48, d / 2 + 0.002]} material={m.logo}><planeGeometry args={[lw, lw * ar]} /></mesh>
    </RigidBody>
  );
}

function Gantry() {
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ ...woodSet([1, 6]), roughness: 0.75 }), []);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a3d46', metalness: 0.85, roughness: 0.35 }), []);
  const h = PIVOT.y + 0.35, px = PIVOT.x;
  return (
    <group>
      {/* two posts well outside the lane, braced across the lane (z), so nothing blocks the side view */}
      {[-1, 1].map(s => (
        <group key={s}>
          <mesh position={[px, h / 2, 3.2 * s]} castShadow receiveShadow material={wood}><boxGeometry args={[0.3, h, 0.3]} /></mesh>
          <mesh position={[px, h - 0.9, 2.55 * s]} rotation={[0.78 * s, 0, 0]} castShadow material={wood}><boxGeometry args={[0.14, 1.9, 0.14]} /></mesh>
          <mesh position={[px, h * 0.32, 3.95 * s]} rotation={[-0.32 * s, 0, 0]} castShadow material={wood}><boxGeometry args={[0.16, h * 0.68, 0.16]} /></mesh>
          <mesh position={[px, 0.1, 3.5 * s]} castShadow receiveShadow material={steel}><boxGeometry args={[0.6, 0.2, 1.4]} /></mesh>
        </group>
      ))}
      <mesh position={[px, h + 0.14, 0]} castShadow material={wood}><boxGeometry args={[0.32, 0.3, 7.0]} /></mesh>
      <mesh position={[px, PIVOT.y + 0.16, 0]} castShadow material={steel}><torusGeometry args={[0.09, 0.025, 10, 24]} /></mesh>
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
  const lockup = useTexture('/brand/lockup.png');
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

function Stands() {
  const lockup = useTexture('/brand/lockup.png');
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

/* Shows its children only while the scroll is in this venue (or during the loader's warm-up) */
export function Venue({ id, children }: { id: number; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null!);
  useFrame(() => { g.current.visible = S.showAll || venueOf(S.u) === id; }, -1);
  return <group ref={g}>{children}</group>;
}

function Stadium() {
  const track = useMemo(() => new THREE.MeshStandardMaterial({ ...trackSet([LEN / 4, 6 / 4]), roughness: 0.85 }), []);
  const grass = useMemo(() => new THREE.MeshStandardMaterial({ ...grassSet([64, 32]) }), []);
  const line = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1 }), []);
  const blocks = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c9ccd4', metalness: 0.85, roughness: 0.3 }), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[40, -0.01, 0]} receiveShadow material={grass}><planeGeometry args={[400, 200]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[X0 + LEN / 2, 0.005, 0]} receiveShadow material={track}><planeGeometry args={[LEN, 6]} /></mesh>
      {[-3, -1.8, -0.6, 0.6, 1.8, 3].map(z => <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[X0 + LEN / 2, 0.008, z]} material={line}><planeGeometry args={[LEN, 0.05]} /></mesh>)}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.3, 0.009, 0]} material={line}><planeGeometry args={[0.08, 6]} /></mesh>
      {/* starting blocks */}
      <group position={[-0.55, 0, 0]}>
        <mesh position={[0, 0.03, 0]} material={blocks} castShadow><boxGeometry args={[0.7, 0.04, 0.16]} /></mesh>
        {[[-0.2, 0.12], [0.18, -0.12]].map(([x, z]) => <mesh key={x} position={[x, 0.1, z]} rotation={[0, 0, 0.8]} castShadow><boxGeometry args={[0.04, 0.16, 0.13]} /><meshStandardMaterial color="#d36f33" roughness={0.5} /></mesh>)}
      </group>
      <FitPandaBox x={-3.6} />
      <Stands />
    </group>
  );
}

/* the aqua deck: pale tiled deck with the pool cut out, a white back wall with the lockup, and a line of pennants */
function AquaDeck() {
  const lockup = useTexture('/brand/lockup.png');
  const deck = useMemo(() => new THREE.MeshStandardMaterial({ ...concreteSet([120, 60]), color: '#e6eef2', roughness: 0.55 }), []);
  const wall = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#f2f1ea', roughness: 0.6, clearcoat: 0.2 }), []);
  const stripe = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3852a4', roughness: 0.5 }), []);
  const geo = useMemo(() => {
    const sh = new THREE.Shape(); sh.moveTo(-160, -100); sh.lineTo(240, -100); sh.lineTo(240, 100); sh.lineTo(-160, 100); sh.closePath();
    const hole = new THREE.Path(); hole.moveTo(POOL.x0 - 0.2, -3.1); hole.lineTo(POOL.x0 - 0.2, 3.1); hole.lineTo(POOL.x1 + 0.2, 3.1); hole.lineTo(POOL.x1 + 0.2, -3.1); hole.closePath();
    sh.holes.push(hole); const g = new THREE.ShapeGeometry(sh);
    /* shape uvs are in metres: scale so the tile texture repeats about every 3 m */
    const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 400, uv.getY(i) / 200);
    return g;
  }, []);
  const ar = lockup.image ? (lockup.image as HTMLImageElement).height / (lockup.image as HTMLImageElement).width : 0.25;
  const flags = ['#d36f33', '#3852a4', '#ecc02a', '#f2f1ea'];
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow material={deck} geometry={geo} />
      {/* lane markers across the deck, leading to the pool */}
      {[-1.2, 1.2].map(z => <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[(POOL.x0 + 18) / 2, 0.004, z]}><planeGeometry args={[POOL.x0 - 18, 0.12]} /><meshStandardMaterial color="#3852a4" roughness={0.6} /></mesh>)}
      <group position={[38, 0, -11]}>
        <mesh position={[0, 1.4, 0]} castShadow receiveShadow material={wall}><boxGeometry args={[70, 2.8, 0.4]} /></mesh>
        <mesh position={[0, 0.25, 0.21]} material={stripe}><planeGeometry args={[70, 0.5]} /></mesh>
        {[-24, -8, 8, 24].map(x => <mesh key={x} position={[x, 1.6, 0.21]}><planeGeometry args={[4.4, 4.4 * ar]} /><meshStandardMaterial map={lockup} transparent roughness={0.5} /></mesh>)}
        {/* pennant line along the top of the wall */}
        {Array.from({ length: 46 }, (_, i) => (
          <mesh key={i} position={[-34 + i * 1.5, 3.25 - 0.12 * Math.sin((i % 6) / 6 * Math.PI), 0.3]} rotation={[0, 0, Math.PI]}>
            <circleGeometry args={[0.32, 3]} /><meshStandardMaterial color={flags[i % 4]} roughness={0.7} side={THREE.DoubleSide} />
          </mesh>
        ))}
        {[-35, 35].map(x => <mesh key={x} position={[x, 2.0, 0.3]} castShadow><cylinderGeometry args={[0.06, 0.06, 4, 10]} /><meshStandardMaterial color="#8c929e" metalness={0.9} roughness={0.3} /></mesh>)}
      </group>
      <Gantry />
      <Pool />
    </group>
  );
}

/* the sweeper arena: blue foam mats with seams, an orange ring marking the arm's reach, a run-out lane to the finish,
   padded inflatable walls behind and FitPanda banner flags */
function SweeperArena() {
  const lockup = useTexture('/brand/lockup.png');
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ ...vinylSet([80, 40], [44, 62, 132]), roughness: 0.6, clearcoat: 0.15 }), []);
  const lane = useMemo(() => new THREE.MeshPhysicalMaterial({ ...vinylSet([40, 1], [236, 234, 224]), roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -1 }), []);
  const orange = useMemo(() => new THREE.MeshPhysicalMaterial({ ...vinylSet([2, 1], [211, 111, 51]), roughness: 0.5, clearcoat: 0.3 }), []);
  const white = useMemo(() => new THREE.MeshPhysicalMaterial({ ...vinylSet([2, 1], [240, 238, 230]), roughness: 0.55, clearcoat: 0.25 }), []);
  const ar = lockup.image ? (lockup.image as HTMLImageElement).height / (lockup.image as HTMLImageElement).width : 0.25;
  const reach = SWEEP.len + 0.42;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[60, -0.01, 0]} receiveShadow material={mat}><planeGeometry args={[400, 200]} /></mesh>
      {/* run-in and run-out lane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[64, 0.004, 0]} receiveShadow material={lane}><planeGeometry args={[40, 2.2]} /></mesh>
      {/* the arm's reach, painted on the mats */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[SWEEP.x, 0.006, SWEEP.post]}><ringGeometry args={[reach + 0.2, reach + 0.55, 96]} /><meshStandardMaterial color="#d36f33" roughness={0.6} polygonOffset polygonOffsetFactor={-2} /></mesh>
      {/* padded inflatable wall behind the arena */}
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} position={[38 + i * 4, 0.75, -14.5]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow material={i % 2 ? orange : white}>
          <capsuleGeometry args={[0.75, 2.4, 8, 20]} />
        </mesh>
      ))}
      {/* banner flags */}
      {[44, 56, 68, 80].map(x => (
        <group key={x} position={[x, 0, -12.6]}>
          <mesh position={[0, 2.6, 0]} castShadow><cylinderGeometry args={[0.05, 0.05, 5.2, 10]} /><meshStandardMaterial color="#8c929e" metalness={0.9} roughness={0.3} /></mesh>
          <mesh position={[0.95, 4.3, 0]}><planeGeometry args={[1.8, 1.4]} /><meshStandardMaterial color="#3852a4" roughness={0.6} side={THREE.DoubleSide} /></mesh>
          <mesh position={[0.95, 4.3, 0.01]}><planeGeometry args={[1.6, 1.6 * ar]} /><meshStandardMaterial map={lockup} transparent roughness={0.5} /></mesh>
        </group>
      ))}
      <Sweeper />
      <FinishArch />
    </group>
  );
}

export default function World() {
  return (
    <group>
      {/* ground physics, minus the pool basin (shared by every venue; it is invisible) */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[(POOL.x0 - X0) / 2, 0.5, 40]} position={[(POOL.x0 + X0) / 2, -0.5, 0]} />
        <CuboidCollider args={[(X0 + LEN - POOL.x1) / 2, 0.5, 40]} position={[(X0 + LEN + POOL.x1) / 2, -0.5, 0]} />
      </RigidBody>
      <Venue id={0}><Stadium /></Venue>
      <Venue id={1}><AquaDeck /></Venue>
      <Venue id={2}><SweeperArena /></Venue>
    </group>
  );
}
