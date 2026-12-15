'use client';
/* Scroll storytelling: one GSAP timeline, scrubbed by ScrollTrigger across a tall scroller.
   It drives the course progress (S.u), the camera framing (S.rig) and the story cards, so character
   movement, camera transitions and copy all stay on a single clock. */
import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { S, type CameraRig } from '@/lib/store';
import Loader from './Loader';

const Scene = dynamic(() => import('./Scene'), { ssr: false });

/* Camera shots, one list of keyframes per shot (one shot per game). Within a shot the framing eases between keyframes;
   between shots it cuts straight to the next game's angle (SHOT_CUTS in lib/course.ts). */
type Key = [number, Partial<CameraRig>];
const SHOTS: Key[][] = [
  [ // 01 stadium: the sprint
    [0, { ox: -7, oy: 2.6, oz: 10, lx: 3, ly: 1.1, fov: 38 }],
    [0.04, { ox: -2.6, oy: 1.3, oz: 6.2, lx: 2.6, ly: 1.0, fov: 42 }],
    [0.2, { ox: -3.6, oy: 1.0, oz: 7.4, lx: 4, ly: 1.2, fov: 44 }],
  ],
  [ // 02 aqua deck: run-up, catch and swing, wide on the gantry and pool
    [0.2, { ox: -6.5, oy: 2.4, oz: 12, lx: 6, ly: 2.6, fov: 46 }],
    [0.255, { ox: -3.0, oy: 2.6, oz: 15, lx: 3.4, ly: 3.0, fov: 46 }], // pulled back so the gantry posts frame the shot instead of blocking it
    [0.37, { ox: -2.2, oy: 2.2, oz: 12, lx: 2.8, ly: 1.4, fov: 46 }],
  ],
  [ // 03 the roll: cut to the far side of the pool, looking back as the panda flips toward the lens
    [0.37, { ox: 9.5, oy: 0.6, oz: 8.5, lx: -2.5, ly: 2.6, fov: 48 }],
    [0.45, { ox: 4.2, oy: 1.0, oz: 7.5, lx: -0.6, ly: 1.4, fov: 44 }],
    [0.53, { ox: -3.0, oy: 1.4, oz: 8.4, lx: 3.6, ly: 1.0, fov: 44 }],
  ],
  [ // 04 sweeper arena, then home to the finish
    [0.53, { ox: -2.4, oy: 3.4, oz: 11.5, lx: 3.6, ly: 0.2, fov: 46 }],
    [0.6, { ox: -1.6, oy: 2.2, oz: 10, lx: 2.2, ly: 0.6, fov: 46 }],
    [0.63, { ox: 0.4, oy: 1.5, oz: 8.6, lx: 0.4, ly: 0.9, fov: 44 }],
    [0.7, { ox: -3.2, oy: 1.5, oz: 8, lx: 4, ly: 1.1, fov: 42 }],
    [0.82, { ox: 5.2, oy: 1.5, oz: 7.6, lx: -0.4, ly: 1.9, fov: 38 }],
    [0.88, { ox: 6.4, oy: 1.2, oz: 9.4, lx: -0.6, ly: 2.4, fov: 40 }], // wide enough to watch the launch leave the frame
    [1, { ox: 6.4, oy: 1.2, oz: 9.4, lx: -0.6, ly: 2.4, fov: 40 }],
  ],
];

const CARDS = [
  { a: 0.05, b: 0.188, k: '01 · Sprint', h: 'Flat out from the blocks', p: 'Thirty metres of drive phase. Low, fast, every stride pushing the track behind.' },
  { a: 0.225, b: 0.36, k: '02 · Rope Swing', h: 'Catch it in the air', p: 'One last stride at the pool edge, hands find the rope, and the swing carries the run out over the water.' },
  { a: 0.36, b: 0.48, k: '03 · The Roll', h: 'Let go. Tuck. Roll.', p: 'Release at the top of the swing, a full forward roll in the air, and feet down on the far side.' },
  { a: 0.545, b: 0.68, k: '04 · The Sweeper', h: 'Jump the arm', p: 'A padded arm sweeps the lane at hip height. Time the jump, knees up, and it passes underneath.' },
];
const GAMES = [[0, 'Start'], [0.04, 'Sprint'], [0.24, 'Rope Swing'], [0.37, 'The Roll'], [0.49, 'Run'], [0.58, 'The Sweeper'], [0.66, 'Home Straight'], [0.8, 'Finish']] as const;

export default function Experience() {
  const scroller = useRef<HTMLDivElement>(null), hero = useRef<HTMLDivElement>(null), fin = useRef<HTMLDivElement>(null);
  const badge = useRef<HTMLImageElement>(null), finText = useRef<HTMLDivElement>(null), veil = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLElement | null)[]>([]), bar = useRef<HTMLDivElement>(null), label = useRef<HTMLSpanElement>(null);
  const [, setMode] = useState<'rigged' | 'placeholder' | null>(null);
  const onMode = useCallback((m: 'rigged' | 'placeholder') => setMode(m), []);
  /* the page height and scroll position settle once the loader lets go: re-measure the scroll triggers */
  const onReady = useCallback(() => { requestAnimationFrame(() => ScrollTrigger.refresh()); }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    S.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __S: typeof S }).__S = S; // dev-only handle for testing
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: scroller.current, start: 'top top', end: 'bottom bottom', scrub: S.reduced ? true : 0.7,
        },
        onUpdate: () => { /* runs on the scrubbed (smoothed) time, so the HUD matches what is on screen */
          if (bar.current) bar.current.style.transform = `scaleX(${S.u})`;
          if (label.current) { let g = GAMES[0][1] as string; for (const [p, n] of GAMES) if (S.u >= p) g = n; if (label.current.textContent !== g) label.current.textContent = g; }
        },
      });
      tl.to(S, { u: 1, duration: 1 }, 0);
      for (const shot of SHOTS) {
        if (shot[0][0] > 0) tl.set(S.rig, shot[0][1], shot[0][0]); /* the cut */
        for (let i = 1; i < shot.length; i++) tl.to(S.rig, { ...shot[i][1], duration: shot[i][0] - shot[i - 1][0], ease: 'power2.inOut' }, shot[i - 1][0]);
      }
      tl.to(hero.current, { autoAlpha: 0, y: -30, duration: 0.025, ease: 'power2.out' }, 0.005);
      CARDS.forEach((c, i) => {
        const el = cards.current[i]; if (!el) return;
        tl.fromTo(el, { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.012, ease: 'power2.out' }, c.a);
        tl.to(el, { autoAlpha: 0, y: -18, duration: 0.012, ease: 'power2.out' }, c.b - 0.012);
      });
      /* the badge drop: the panda has launched out of the top of frame; the FitPanda badge falls back down in its place.
         power2.in on the way down is constant acceleration (gravity), then a short rebound and settle as it lands. */
      const D = 0.93, FALL = 0.026, UP = 0.006, DOWN = 0.006;
      tl.fromTo(veil.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.03, ease: 'none' }, 0.915);
      tl.set(fin.current, { autoAlpha: 1 }, D);
      tl.fromTo(badge.current, { yPercent: 0, y: () => -innerHeight * 0.75, rotation: -24 },
        { y: 0, rotation: 7, duration: FALL, ease: 'power2.in' }, D);
      tl.to(badge.current, { y: () => -innerHeight * 0.035, rotation: -3, duration: UP, ease: 'power2.out' }, D + FALL);
      tl.to(badge.current, { y: 0, rotation: 0, duration: DOWN, ease: 'power2.in' }, D + FALL + UP);
      tl.fromTo(finText.current, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.02, ease: 'power2.out' }, D + FALL + 0.004);
    });
    return () => ctx.revert();
  }, []);

  return (
    <>
      <Loader onReady={onReady} />
      <div className="stage" aria-hidden="true"><Scene onMode={onMode} /></div>
      <header className="nav">
        <img src="/brand/lockup.png" alt="FitPanda" />
        <div className="hud"><span className="live"><i />Live</span><span ref={label}>Start</span></div>
      </header>
      <div className="prog"><div ref={bar} /></div>
      <div className="hero" ref={hero}>
        <p className="kicker">FitPanda presents</p>
        <h1>The Castle Run</h1>
        <p>One athlete. Every obstacle. Scroll to run it.</p>
      </div>
      {CARDS.map((c, i) => (
        <article key={c.k} className="card" ref={el => { cards.current[i] = el; }}>
          <b>{c.k}</b><h2>{c.h}</h2><p>{c.p}</p>
        </article>
      ))}
      <div className="veil" ref={veil} aria-hidden="true" />
      <div className="fin" ref={fin}>
        <img ref={badge} className="fin-badge" src="/brand/badge.png" alt="FitPanda" width={600} height={747} />
        <div ref={finText}>
          <h2>Got a game? Let&apos;s back it.</h2>
          <p>Tournaments, leagues, one-off events. If it gets people moving, we want to be there.</p>
          <a className="btn" href="#">Apply for sponsorship</a>
        </div>
      </div>
      <div ref={scroller} className="scroller" />
    </>
  );
}
