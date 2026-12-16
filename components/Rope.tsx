'use client';
/* A real physics rope: a chain of Rapier capsule bodies linked by spherical joints, hung from the gantry.
   When the athlete catches it, a joint is created between a kinematic "hands" body and the bottom link,
   so the rope is pulled through the swing by the athlete; on release the joint is removed and the rope
   swings back and settles on its own. The athlete's body also collides with the links on the way in.
   Drawn as one smooth braided tube through the links (no kinks at the joints), slowly twisting about its own axis,
   with a stopper knot and short tail at the bottom where the hands grip. */
import { createRef, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CapsuleCollider, useRapier, useSphericalJoint, interactionGroups, type RapierRigidBody } from '@react-three/rapier';
import { PIVOT, ROPE_LEN, type Frame } from '@/lib/course';
import { ropeSet } from '@/lib/textures';
import { S } from '@/lib/store';

const N = 12, SEG = (ROPE_LEN + 0.06) / N, RAD = 0.028, TUBE = 0.034, TUBE_SEG = 96, TUBE_RAD = 14;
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
  const grip = useRef<ReturnType<typeof world.createImpulseJoint> | null>(null);
  /* braid tile = 4 strands round; along the rope it repeats about every 9 cm */
  const mat = useMemo(() => {
    const set = ropeSet([1, Math.round(ROPE_LEN / 0.09)]);
    return new THREE.MeshStandardMaterial({ ...set, roughness: 1, normalScale: new THREE.Vector2(1.4, 1.4) });
  }, []);
  const knotMat = useMemo(() => { const set = ropeSet([2, 2]); return new THREE.MeshStandardMaterial({ ...set, roughness: 1 }); }, []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  /* the visible rope: a tube rebuilt each frame through the anchor and the bottom end of every link */
  const tube = useMemo(() => {
    const pts = Array.from({ length: N + 1 }, (_, i) => new THREE.Vector3(PIVOT.x, PIVOT.y - i * SEG, 0));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const geo = new THREE.TubeGeometry(curve, TUBE_SEG, TUBE, TUBE_RAD, false);
    return { pts, curve, geo };
  }, []);
  const q = useMemo(() => new THREE.Quaternion(), []), end = useMemo(() => new THREE.Vector3(), []);
  const twist = useRef(0);

  useEffect(() => () => { if (grip.current) { try { world.removeImpulseJoint(grip.current, true); } catch { /* world gone */ } grip.current = null; } }, [world]);

  useFrame((_, dt) => {
    /* follow the physics: anchor, then the bottom of each link */
    let ok = true;
    for (let i = 0; i < N; i++) {
      const b = links[i].current; if (!b) { ok = false; break; }
      const t = b.translation(), r = b.rotation();
      q.set(r.x, r.y, r.z, r.w); end.set(0, -SEG / 2, 0).applyQuaternion(q);
      tube.pts[i + 1].set(t.x + end.x, t.y + end.y, t.z + end.z);
    }
    if (ok) {
      const g = new THREE.TubeGeometry(tube.curve, TUBE_SEG, TUBE, TUBE_RAD, false);
      (tube.geo.attributes.position as THREE.BufferAttribute).copyArray(g.attributes.position.array as Float32Array).needsUpdate = true;
      (tube.geo.attributes.normal as THREE.BufferAttribute).copyArray(g.attributes.normal.array as Float32Array).needsUpdate = true;
      g.dispose(); tube.geo.computeBoundingSphere();
    }
    /* a hanging rope slowly turns about its own axis; the braid shows it */
    twist.current += Math.min(dt, 0.05);
    mat.map!.offset.x = mat.normalMap!.offset.x = mat.roughnessMap!.offset.x = Math.sin(twist.current * 0.45) * 0.35 + Math.sin(twist.current * 1.3) * 0.05;

    const f = frame.current, h = hands.current, last = links[N - 1].current;
    if (!f || !h || !last) return;
    const holding = f.phase === 'swing' && f.hands;
    if (holding) {
      /* hold the rope where the paws actually are */
      if (S.grip.ok) tmp.set(S.grip.x, S.grip.y, S.grip.z); else tmp.copy(f.hands!);
      h.setNextKinematicTranslation(tmp);
      if (!grip.current) {
        h.setTranslation(tmp, true);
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
          {i === N - 1 && (
            <group position={[0, -SEG / 2, 0]}>
              {/* stopper knot below the grip: a fat wrapped barrel, two turns, and a frayed tail with a whipped end */}
              <mesh position={[0, -0.09, 0]} scale={[1, 1.35, 1]} castShadow material={knotMat}><sphereGeometry args={[0.068, 20, 14]} /></mesh>
              {[-0.05, -0.13].map(y => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow material={knotMat}><torusGeometry args={[0.058, 0.024, 10, 24]} /></mesh>)}
              <mesh position={[0, -0.26, 0]} castShadow material={mat}><cylinderGeometry args={[TUBE * 0.95, TUBE * 0.8, 0.18, 12]} /></mesh>
              <mesh position={[0, -0.36, 0]} castShadow><cylinderGeometry args={[TUBE * 0.82, TUBE * 0.82, 0.03, 12]} /><meshStandardMaterial color="#1d2b5c" roughness={0.6} /></mesh>
            </group>
          )}
        </RigidBody>
      ))}
      <mesh geometry={tube.geo} material={mat} castShadow receiveShadow />
      {/* steel ferrule where the rope meets the swivel */}
      <mesh position={[PIVOT.x, PIVOT.y - 0.03, 0]} castShadow><cylinderGeometry args={[TUBE * 1.35, TUBE * 1.35, 0.1, 16]} /><meshStandardMaterial color="#9aa1ad" metalness={0.95} roughness={0.28} /></mesh>
      <Link a={anchor} b={links[0]} top />
      {links.slice(0, -1).map((r, i) => <Link key={i} a={r} b={links[i + 1]} />)}
    </group>
  );
}
