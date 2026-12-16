/* Procedural poses for the placeholder mannequin (used until the Mixamo character is dropped in).
   Angles in degrees, sagittal plane, forward = positive.
   lean: torso pitch. hip: thigh angle from vertical. knee: flex (shin folds back).
   sh: shoulder angle relative to the torso. el: elbow flex. dy: pelvis height offset in metres. */
import { LAUNCH_DIP, type Frame } from './course';

export type Pose = { lean: number; hipL: number; kneeL: number; hipR: number; kneeR: number; shL: number; elL: number; shR: number; elR: number; dy: number; head: number };
export const POSE_KEYS: (keyof Pose)[] = ['lean', 'hipL', 'kneeL', 'hipR', 'kneeR', 'shL', 'elL', 'shR', 'elR', 'dy', 'head'];

const sm = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mixP = (a: Pose, b: Pose, t: number): Pose => Object.fromEntries(POSE_KEYS.map(k => [k, a[k] + (b[k] - a[k]) * t])) as Pose;

const gaitLeg = (p: number, amp: number) => ({ hip: 8 + 46 * amp * Math.sin(p), knee: 14 + 105 * amp * Math.max(0, Math.cos(p - 0.4)) ** 2 });

export function sprint(ph: number, amp = 1.1, lean = 16): Pose {
  const L = gaitLeg(ph, amp), Rg = gaitLeg(ph + Math.PI, amp);
  return { lean, hipL: L.hip, kneeL: L.knee, hipR: Rg.hip, kneeR: Rg.knee,
    shL: lean - 58 * Math.sin(ph), elL: 88 + 16 * Math.sin(ph), shR: lean + 58 * Math.sin(ph), elR: 88 - 16 * Math.sin(ph),
    dy: -0.07 + 0.045 * Math.cos(2 * ph), head: -lean * 0.7 };
}
const SET: Pose = { lean: 64, hipL: 98, kneeL: 108, hipR: 38, kneeR: 118, shL: 64, elL: 0, shR: 64, elR: 0, dy: -0.36, head: -30 };
const TAKEOFF: Pose = { lean: 24, hipL: 88, kneeL: 92, hipR: -18, kneeR: 38, shL: 24 + 125, elL: 30, shR: 24 - 40, elR: 60, dy: 0, head: -15 };
const REACH: Pose = { lean: 6, hipL: 58, kneeL: 72, hipR: 22, kneeR: 48, shL: 172, elL: 8, shR: 170, elR: 10, dy: 0, head: -10 };
const HANGP: Pose = { lean: 0, hipL: 22, kneeL: 34, hipR: 8, kneeR: 48, shL: 176, elL: 6, shR: 176, elR: 8, dy: 0, head: 0 };
const TUCK: Pose = { lean: 18, hipL: 88, kneeL: 104, hipR: 78, kneeR: 98, shL: 80, elL: 40, shR: 70, elR: 45, dy: 0, head: -10 };
const REACHLAND: Pose = { lean: 22, hipL: 72, kneeL: 40, hipR: 64, kneeR: 46, shL: 70, elL: 20, shR: 64, elR: 24, dy: 0, head: -10 };
const CROUCH: Pose = { lean: 38, hipL: 78, kneeL: 104, hipR: 74, kneeR: 100, shL: 78, elL: 22, shR: 72, elR: 26, dy: -0.34, head: -20 };
const STAND: Pose = { lean: 4, hipL: 3, kneeL: 6, hipR: -3, kneeR: 8, shL: 6, elL: 14, shR: 4, elR: 16, dy: 0, head: 0 };
/* the flip: a tight ball, knees to chest, hands on the shins */
const BALL: Pose = { lean: 46, hipL: 122, kneeL: 132, hipR: 118, kneeR: 134, shL: 64, elL: 70, shR: 60, elR: 74, dy: 0.12, head: -34 };
/* the sweeper jump: knees tucked high to clear the arm, arms up and forward for lift and balance */
const HURDLEP: Pose = { lean: 20, hipL: 104, kneeL: 118, hipR: 92, kneeR: 124, shL: 120, elL: 30, shR: 104, elR: 36, dy: 0.08, head: -14 };
/* the box jump freeze: a wide split leap, front leg reaching for the box, back leg trailing, arms driving */
const LEAP: Pose = { lean: 16, hipL: 82, kneeL: 34, hipR: -44, kneeR: 58, shL: 118, elL: 24, shR: -34, elR: 40, dy: 0.04, head: -10 };
const WIN: Pose = { lean: -4, hipL: 2, kneeL: 4, hipR: -2, kneeR: 6, shL: 160, elL: 14, shR: 162, elR: 12, dy: 0, head: 8 };

export function poseFor(f: Frame, time: number): Pose {
  const { phase, t, gait } = f;
  switch (phase) {
    case 'set': return SET;
    case 'sprint': { const a = sm(0, 0.18, t); return mixP(SET, sprint(gait, 1.12, 18 - 4 * sm(0.3, 1, t)), a); }
    case 'boxjump': {
      if (t < 0.15) return mixP(sprint(gait, 1.0, 14), TAKEOFF, sm(0, 0.15, t));
      if (t < 0.7) return mixP(TAKEOFF, LEAP, sm(0.12, 0.4, t));
      return mixP(LEAP, CROUCH, sm(0.7, 1, t));
    }
    case 'stick': return CROUCH; /* touch down on the box and load straight into the leap for the rope */
    case 'jump': return t < 0.2 ? mixP(CROUCH, TAKEOFF, sm(0, 0.2, t)) : mixP(TAKEOFF, REACH, sm(0.35, 0.8, t));
    case 'swing': { const legs = Math.sin(f.th * 2.2) * 14; return { ...HANGP, hipL: HANGP.hipL + 14 + legs, hipR: HANGP.hipR + 10 + legs }; }
    case 'fly': {
      /* open from the hang, roll into a ball for the flip, open up again to spot the landing */
      if (t < 0.18) return mixP(HANGP, BALL, sm(0, 0.18, t));
      return mixP(BALL, REACHLAND, sm(0.7, 0.95, t));
    }
    case 'land': return mixP(CROUCH, STAND, sm(0.2, 1, t));
    case 'run2': return sprint(gait, 1.0, 14);
    case 'hurdle': {
      if (t < 0.22) return mixP(sprint(gait, 1.0, 14), TAKEOFF, sm(0, 0.22, t));
      if (t < 0.5) return mixP(TAKEOFF, LEAP, sm(0.22, 0.4, t));
      return mixP(LEAP, REACHLAND, sm(0.65, 0.95, t));
    }
    case 'run3': return sprint(gait, 1.0 - 0.4 * sm(0.75, 1, t), 14);
    case 'finish': return sprint(gait, 1.0 - 0.5 * sm(0.5, 1, t), 14 - 6 * sm(0.5, 1, t)); /* run through the line, easing off */
    case 'launch': {
      /* out of the run: sink, then explode upward, arms driving overhead, legs trailing */
      if (t < LAUNCH_DIP) return mixP(STAND, CROUCH, sm(0, LAUNCH_DIP, t));
      const up = { ...REACH, hipL: 8, kneeL: 20, hipR: -6, kneeR: 28 };
      if (t < 0.6) return mixP(TAKEOFF, up, sm(LAUNCH_DIP, LAUNCH_DIP + 0.08, t));
      if (t < 0.92) return mixP(up, REACHLAND, sm(0.6, 0.85, t));
      return mixP(REACHLAND, CROUCH, sm(0.92, 1, t));
    }
    case 'perch': return mixP(CROUCH, WIN, sm(0.05, 0.4, t)); /* landed on the page: up into the victory pose */
  }
  return STAND;
}
