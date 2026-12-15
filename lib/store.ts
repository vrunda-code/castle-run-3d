/* Shared, mutable frame state. GSAP writes it (scroll -> timeline), the R3F scene reads it every frame.
   Kept outside React state on purpose: per-frame values must not trigger re-renders. */
export type CameraRig = {
  ox: number; oy: number; oz: number; // camera offset from the athlete's root
  lx: number; ly: number;             // look-at offset from the athlete's root
  fov: number;
};

export const S = {
  u: 0, // course progress 0..1, scrubbed by ScrollTrigger
  rig: { ox: -7, oy: 2.6, oz: 10, lx: 3, ly: 1.1, fov: 38 } as CameraRig,
  reduced: false,
  scr: { x: 0, y: 0 }, // the athlete's chest projected to the screen (NDC, -1..1), for pinning cards beside it
};
