'use client';
/* A real physics rope: a chain of Rapier capsule bodies linked by spherical joints, hung from the gantry.
   When the athlete catches it, a joint is created between a kinematic "hands" body and the bottom link,
   so the rope is pulled through the swing by the athlete; on release the joint is removed and the rope
   swings back and settles on its own. The athlete's body also collides with the links on the way in. */
import { createRef, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CapsuleCollider, useRapier, useSphericalJoint, interactionGroups, type RapierRigidBody } from '@react-three/rapier';
import { PIVOT, ROPE_LEN, type Frame } from '@/lib/course';
import { ropeSet } from '@/lib/textures';

const N = 12, SEG = (ROPE_LEN + 0.06) / N, RAD = 0.028;
/* links never collide with each other (jointed neighbours overlap), only with the world and the athlete */
const ROPE_GROUPS = interactionGroups(2, [0]);
type BodyRef = React.RefObject<RapierRigidBody | null>;

function Link({ a, b, top }: { a: BodyRef; b: BodyRef; top?: boolean }) {
  useSphericalJoint(a as React.RefObject<RapierRigidBody>, b as React.RefObject<RapierRigidBody>, [[0, top ? 0 : -SEG / 2, 0], [0, SEG / 2, 0]]);
  return null;
}

export default function Rope({ frame }: { frame: React.RefObject<Frame> }) {
  const { world, rapier } = useRapier();
  const anchor = useRef<RapierRigidBody>(null), hands = useRef<RapierRigidBody>(null);
  const links = useMemo(() => Array.from({ length: N }, () => createRef<RapierRigidBody>()), []);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const grip = useRef<ReturnType<typeof world.createImpulseJoint> | null>(null);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ ...ropeSet([1, 3]), roughness: 0.95 }), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => () => { if (grip.current) { try { world.removeImpulseJoint(grip.current, true); } catch { /* world gone */ } grip.current = null; } }, [world]);

  useFrame(() => {
    const f = frame.current, h = hands.current, last = links[N - 1].current;
    if (!f || !h || !last) return;
    const holding = f.phase === 'swing' && f.hands;
    if (holding) {
      h.setNextKinematicTranslation(f.hands!);
      if (!grip.current) {
        h.setTranslation(f.hands!, true);
        grip.current = world.createImpulseJoint(rapier.JointData.spherical({ x: 0, y: 0, z: 0 }, { x: 0, y: -SEG / 2, z: 0 }), h, last, true);
      }
    } else {
      if (grip.current) { world.removeImpulseJoint(grip.current, true); grip.current = null; }
      tmp.set(PIVOT.x - 3, -20, 0); h.setNextKinematicTranslation(tmp); // park the hands body well away
    }
  });

  return (
    <group>
      <RigidBody ref={anchor} type="fixed" position={[PIVOT.x, PIVOT.y, 0]} colliders={false} />
      <RigidBody ref={hands} type="kinematicPosition" position={[PIVOT.x - 3, -20, 0]} colliders={false} />
      {links.map((r, i) => (
        <RigidBody key={i} ref={r} position={[PIVOT.x, PIVOT.y - (i + 0.5) * SEG, 0]} colliders={false}
          linearDamping={0.35} angularDamping={1.2} canSleep={false} mass={0.18} ccd>
          <CapsuleCollider args={[SEG / 2 - RAD, RAD]} friction={0.9} collisionGroups={ROPE_GROUPS} />
          <mesh ref={m => { meshes.current[i] = m; }} castShadow material={mat}>
            <cylinderGeometry args={[RAD, RAD, SEG + 0.03, 10]} />
          </mesh>
          {i === N - 1 && <mesh position={[0, -SEG / 2, 0]} castShadow material={mat}><sphereGeometry args={[RAD * 2.2, 12, 10]} /></mesh>}
        </RigidBody>
      ))}
      <Link a={anchor} b={links[0]} top />
      {links.slice(0, -1).map((r, i) => <Link key={i} a={r} b={links[i + 1]} />)}
    </group>
  );
}
