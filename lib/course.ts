/* The course script: maps scroll progress u (0..1) to where the athlete is and what the body is doing.
   World units are metres. x runs along the course, y is up, z is across the lane (camera on +z).
   "root" is the athlete's feet-level reference point; the body is posed relative to it.

   Horizontal motion comes from ONE monotone cubic spline through keyframes, so speed is continuous
   across every phase boundary (no velocity jumps). Vertical motion and body orientation come from the
   phase: ground running, ballistic arcs, a pendulum on the rope, the flip off the rope, the sweeper jump.

   The course, in order: short sprint -> box jump (one continuous leap, legs split, its card up while it jumps) -> leap off the box for the rope -> swing over the pool -> let go into a forward flip-roll
   -> land and run -> jump the sweeper (a padded arm swinging across the lane) -> run home to the finish
   -> celebrate, then spring up: the camera rises with the panda so the stadium drops away, and the panda lands standing
   on the final page (perch) before the FitPanda badge drops in above it. */
import * as THREE from 'three';

export const PIVOT = new THREE.Vector3(36, 8.2, 0); // rope anchor on the gantry beam
export const ROPE_LEN = 4.8;                         // anchor to hands
export const HANG = 2.1;                             // hands to feet-level root, arms overhead
const R = ROPE_LEN + HANG;
export const TH_CATCH = -10 * (Math.PI / 180);
export const TH_RELEASE = 38 * (Math.PI / 180);

export const START_X = 12;                                     // starting line: a short run-up to the box
/* the FitPanda box: the athlete jumps up onto it, stops and stands tall, then leaps from it for the rope */
export const BOX = { x0: 29.2, w: 1.8, h: 1.1, d: 1.4 };
export const BOX_STAND = BOX.x0 + BOX.w / 2;                   // where the feet stop on top of the box
const BOX_TAKEOFF = 27.3;                                      // last stride before jumping up onto it
export const POOL = { x0: 36.8, x1: 46.5, y: -0.35 };
export const LAND_X = 48.2;                                    // touch-down after the flip
/* the sweeper: a padded arm on a motor post behind the lane, swinging across it at hip height */
export const SWEEP = { x: 60, post: -4.2, len: 7.8, y: 0.62, r: 0.24 }; // reach stops short of the ad boards
export const HURDLE = { x0: 58.3, x1: 61.9, apex: 1.32 };
/* the starting blocks: ankle and ball-of-foot of each foot in the set position (x relative to START_X, y up, z across).
   Front foot (left) at ~50 degrees, rear foot (right) steeper at ~60 degrees, the balls of both feet on the track. */
export const BLOCK_FEET = {
  front: { a: [-0.2, 0.155], t: [-0.113, 0.05], z: -0.15 },
  rear: { a: [-0.5, 0.175], t: [-0.43, 0.052], z: 0.15 },
} as const;
export const START_LINE_X = 0.52; // relative to START_X, just ahead of the hands
export const FINISH_X = 76;
export const LAUNCH_X = FINISH_X + 3; // runs through the line and springs up from just past it
export const LAUNCH_DIP = 0.08; // share of the launch phase spent crouching before the spring
export const PAGE_Y = 40;       // height of the final page the panda lands on, well above the stadium
const LAUNCH_APEX = PAGE_Y + 4;

const xC = PIVOT.x + R * Math.sin(TH_CATCH);
const xR = PIVOT.x + R * Math.sin(TH_RELEASE);
const yC = PIVOT.y - R * Math.cos(TH_CATCH);
const yR = PIVOT.y - R * Math.cos(TH_RELEASE);

/* phases, in scroll progress */
export const PH = {
  set: [0, 0.045], sprint: [0.045, 0.13], boxjump: [0.13, 0.165], stick: [0.165, 0.185], jump: [0.185, 0.215], swing: [0.215, 0.35], fly: [0.35, 0.46],
  land: [0.46, 0.49], run2: [0.49, 0.6], hurdle: [0.6, 0.66], run3: [0.66, 0.8], finish: [0.8, 0.87], launch: [0.87, 0.95], perch: [0.95, 1.0001],
} as const;
export type Phase = keyof typeof PH;


/* x keyframes [u, x] -> monotone cubic (Fritsch-Carlson), C1 continuous */
const KX: [number, number][] = [
  [0, START_X], [0.045, START_X], [0.13, BOX_TAKEOFF], [0.165, BOX_STAND], [0.185, BOX_STAND], [0.215, xC], [0.35, xR], [0.46, LAND_X], [0.49, 49.6], [0.6, HURDLE.x0],
  [0.66, HURDLE.x1], [0.8, FINISH_X - 1], [0.87, LAUNCH_X], [1, LAUNCH_X],
];
const mono = (() => {
  const n = KX.length, xs = KX.map(k => k[0]), ys = KX.map(k => k[1]);
  const d = xs.slice(0, -1).map((_, i) => (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m = xs.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (u: number) => {
    if (u <= xs[0]) return ys[0];
    if (u >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (u > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (u - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
})();
export const courseX = mono;

/* The sweeper arm's heading (rotation about y) as a function of scroll. Locked to the course clock, so the arm crosses
   the lane exactly under the athlete at the top of the hurdle, whatever the scroll speed. It comes from ahead
   (+x side) toward the runner. At heading -PI/2 the arm points straight across the lane (+z). */
const U_CROSS = (PH.hurdle[0] + PH.hurdle[1]) / 2, SWEEP_RATE = 17.5; // radians per unit of scroll
export const sweepAngle = (u: number) => -Math.PI / 2 - SWEEP_RATE * (u - U_CROSS);

const qb = (a: number, c: number, b: number, t: number) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * c + t * t * b;
const local = (u: number, [a, b]: readonly [number, number]) => THREE.MathUtils.clamp((u - a) / (b - a), 0, 1);
const STRIDE = 3.7; // metres per full gait cycle (two steps)

export type Frame = {
  phase: Phase; t: number;           // phase and local progress 0..1
  root: THREE.Vector3; tilt: number; // tilt = rotation about z (pitch along the course)
  gait: number;                       // gait cycle angle in radians, from distance travelled
  th: number;                         // rope angle while hanging
  hands: THREE.Vector3 | null;        // where the hands hold the rope (for the physics joint)
  spin: number;                       // extra pitch about the body's centre (the flip), added to tilt, never smoothed
  ct: number;                         // clip progress 0..1 for progress-driven clips (usually = t; held during the box jump freeze)
  cheer: number;                      // 0..1 blend into the final-page pose (one arm folded, thumbs up)
  yaw: number;                        // turn about y: 0 = facing down the course, -PI/2 = facing the camera
  split: number;                      // 0..1 extra leg split (front thigh forward, back thigh back), for the box jump freeze
};
export const SPIN_PIVOT = 0.95;       // height of the body's centre above the root, the flip turns around it

export function sample(u: number, out?: Frame): Frame {
  const f: Frame = out ?? { phase: 'set', t: 0, root: new THREE.Vector3(), tilt: 0, gait: 0, th: 0, hands: null, spin: 0, ct: 0, split: 0, yaw: 0, cheer: 0 };
  let phase: Phase = 'perch';
  for (const k of Object.keys(PH) as Phase[]) { if (u < PH[k][1]) { phase = k; break; } }
  const t = local(u, PH[phase]), x = courseX(u);
  f.phase = phase; f.t = t; f.tilt = 0; f.th = 0; f.hands = null; f.spin = 0; f.ct = t; f.split = 0; f.yaw = 0; f.cheer = 0;
  f.gait = (x / STRIDE) * Math.PI * 2;
  let y = 0;
  switch (phase) {
    case 'boxjump': {
      const s = (x - BOX_TAKEOFF) / (BOX_STAND - BOX_TAKEOFF); y = qb(0, 2.6, BOX.h, s); // clears the edge by ~0.5 m
      /* no pause: the legs open into a split through the middle of the leap and close again for the landing */
      f.split = THREE.MathUtils.smoothstep(t, 0.15, 0.4) * (1 - THREE.MathUtils.smoothstep(t, 0.68, 0.9));
      break;
    }
    case 'stick': y = BOX.h; break; /* stopped on top of the box while its card is up */
    case 'jump': { const s = (x - BOX_STAND) / (xC - BOX_STAND); y = qb(BOX.h, 3.3, yC, s); break; }
    case 'swing': {
      const th = Math.asin(THREE.MathUtils.clamp((x - PIVOT.x) / R, -1, 1));
      f.th = th; f.tilt = th; y = PIVOT.y - R * Math.cos(th);
      f.hands = new THREE.Vector3(PIVOT.x + ROPE_LEN * Math.sin(th), PIVOT.y - ROPE_LEN * Math.cos(th), 0);
      break;
    }
    case 'fly': {
      /* let go at the top of the swing: a high arc with one full forward flip (head over heels, -z rotation),
         finished and upright before the feet touch down */
      const s = (x - xR) / (LAND_X - xR);
      y = qb(yR, 4.9, 0, s); f.tilt = TH_RELEASE * (1 - s) * (1 - s);
      f.spin = -Math.PI * 2 * THREE.MathUtils.smootherstep(s, 0.06, 0.84);
      break;
    }
    case 'launch': {
      /* a dip, a huge spring up (decelerating), over the top, then dropping (accelerating) onto the final page */
      const p = Math.max(0, (t - LAUNCH_DIP) / (1 - LAUNCH_DIP));
      if (p < 0.6) { const q = p / 0.6; y = LAUNCH_APEX * (1 - (1 - q) * (1 - q)); }
      else { const q = (p - 0.6) / 0.4; y = LAUNCH_APEX - (LAUNCH_APEX - PAGE_Y) * q * q; }
      break;
    }
    case 'perch': y = PAGE_Y; f.yaw = -Math.PI / 2 * THREE.MathUtils.smoothstep(t, 0.05, 0.4); f.cheer = THREE.MathUtils.smoothstep(t, 0.15, 0.5); break; /* turn to face us */
    case 'hurdle': {
      const s = (x - HURDLE.x0) / (HURDLE.x1 - HURDLE.x0); y = qb(0, HURDLE.apex * 2, 0, s); f.tilt = -0.12 * Math.sin(Math.PI * s);
      /* hurdler's split over the arm: front leg reaching, back leg trailing, open through the top of the jump */
      f.split = THREE.MathUtils.smoothstep(s, 0.12, 0.35) * (1 - THREE.MathUtils.smoothstep(s, 0.68, 0.9));
      break;
    }
    default: y = 0;
  }
  f.root.set(x, y, 0);
  return f;
}
