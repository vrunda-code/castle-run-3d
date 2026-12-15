# FitPanda · The Castle Run 3D

Scroll-driven, real-time 3D version of the Castle Run. Next.js 16 · Three.js · React Three Fiber ·
drei · Rapier (physics) · GSAP ScrollTrigger.

```
npm install
npm run dev        # http://localhost:3100
```

## What is where

| File                       | Role                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| `lib/course.ts`            | The course script: scroll progress → athlete position, phase, rope angle. One C1 spline for horizontal speed, so there are no velocity jumps between obstacles. Obstacle dimensions live here. |
| `components/Experience.tsx`| GSAP timeline scrubbed by ScrollTrigger: course progress, camera keyframes, story cards, HUD. |
| `components/Scene.tsx`     | Canvas, sky, sun with soft shadows, environment lighting, camera rig, physics world.     |
| `components/World.tsx`     | Track, infield, FitPanda boxes, gantry, pool + pontoon, climbing wall, slide, foam blocks, stands, finish arch, with colliders. |
| `components/Rope.tsx`      | Physical rope: 12 jointed Rapier links; the athlete's hands join it during the swing.    |
| `components/Athlete.tsx`   | Loads the Mixamo character + clips (see `public/models/README.md`) and scrubs them; falls back to the placeholder mannequin. Kinematic body collider pushes props. |
| `components/Mannequin.tsx` | Placeholder athlete (real proportions, procedural poses) until the rigged model is added. |
| `lib/textures.ts`          | Procedural PBR texture sets (albedo / roughness / normal). Replace with scanned textures any time. |
| `app/api/models/route.ts`  | Lists files in `public/models` so the client loads exactly what exists.                  |

## Order of work

1. Character + environment quality (now: environment, physics, timeline; character waits on the Mixamo files).
2. Then tune the timeline per obstacle against the real clips (phase ranges in `lib/course.ts`, camera keys in `Experience.tsx`).
