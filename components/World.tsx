'use client';
/* One connected arena: the running track and grass infield carry the whole run, from the starting blocks past the
   timber gantry and the pool, across the round foam pad where the sweeper turns, to the finish arch. Real geometry, PBR materials,
   and Rapier colliders for everything the athlete or the props touch. */
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useTexture, MeshReflectorMaterial } from '@react-three/drei';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { useFrame } from '@react-three/fiber';
import { POOL, SWEEP, FINISH_X, PIVOT, sweepAngle, START_X, BOX, PAGE_Y } from '@/lib/course';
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
  const blocks = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c9ccd4', metalness: 0.85, roughness: 0.3 }), []);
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
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[START_X + 0.3, 0.009, 0]} material={line}><planeGeometry args={[0.08, 6]} /></mesh>
      {/* starting blocks */}
      <group position={[START_X - 0.55, 0, 0]}>
        <mesh position={[0, 0.03, 0]} material={blocks} castShadow><boxGeometry args={[0.7, 0.04, 0.16]} /></mesh>
        {[[-0.2, 0.12], [0.18, -0.12]].map(([x, z]) => <mesh key={x} position={[x, 0.1, z]} rotation={[0, 0, 0.8]} castShadow><boxGeometry args={[0.04, 0.16, 0.13]} /><meshStandardMaterial color="#d36f33" roughness={0.5} /></mesh>)}
      </group>
      <FitPandaBox x={START_X - 3.6} />
      {/* the box jump: first obstacle, right under the rope gantry */}
      <FitPandaBox x={BOX.x0} w={BOX.w} h={BOX.h} d={BOX.d} />
      <Stands />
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
  return <mesh position={[FINISH_X, PAGE_Y + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat}><circleGeometry args={[0.9, 48]} /></mesh>;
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
      <LandingSpot />
    </group>
  );
}
