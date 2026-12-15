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

/* One continuous camera path, eased between keyframes. Between games it lifts high above the course and drops back
   down into the next one, so the scroll feels like dropping onto each game from above (the page opens up there too). */
const ABOVE = { ox: -1, oy: 21, oz: 5, lx: 3, ly: 0, fov: 50 };
const CAM: [number, Partial<CameraRig>][] = [
  [0, ABOVE],                                                        // open above the course
  [0.045, { ox: -2.6, oy: 1.3, oz: 6.2, lx: 2.6, ly: 1.0, fov: 42 }], // dropped down to the blocks
  [0.115, { ox: -3.6, oy: 1.0, oz: 7.4, lx: 4, ly: 1.2, fov: 44 }],
  [0.16, { ox: -1.2, oy: 1.6, oz: 8.4, lx: 2.6, ly: 1.5, fov: 44 }],  // on the box: panda left of centre, its card on the right
  [0.265, { ox: -1.2, oy: 1.6, oz: 8.4, lx: 2.6, ly: 1.5, fov: 44 }],
  [0.3, { ox: 3.4, oy: 2.6, oz: 13, lx: -0.6, ly: 2.6, fov: 46 }],    // wide on the rope and gantry
  [0.38, { ox: -0.6, oy: 1.6, oz: 11.5, lx: 2.6, ly: 1.4, fov: 46 }], // let go: follow the flip side-on
  [0.47, { ox: -3.0, oy: 1.4, oz: 8.4, lx: 3.6, ly: 1.0, fov: 44 }],
  [0.53, ABOVE],                                                      // up and over: the sweeper pad from above
  [0.585, { ox: -2.4, oy: 3.2, oz: 11, lx: 3.2, ly: 0.2, fov: 46 }],  // drop in, high enough to see the arm coming
  [0.63, { ox: 0.4, oy: 1.5, oz: 8.6, lx: 0.4, ly: 0.9, fov: 44 }],   // side-on as it passes under
  [0.725, ABOVE],                                                     // up and over the home straight
  [0.8, { ox: 5.2, oy: 1.5, oz: 7.6, lx: -0.4, ly: 1.9, fov: 38 }],   // drop in at the finish
  [0.88, { ox: 6.4, oy: 1.2, oz: 9.4, lx: -0.6, ly: 2.4, fov: 40 }],  // wide enough to watch the launch leave the frame
  [1, { ox: 6.4, oy: 1.2, oz: 9.4, lx: -0.6, ly: 2.4, fov: 40 }],
];

type Card = {
  a: number; b: number; k: string; h: string; p: string; pos?: 'tl';
  tag?: string; tags?: string[]; stats?: [string, number][]; foot?: [string, string];
};
const CARDS: Card[] = [
  { a: 0.05, b: 0.125, pos: 'tl', k: '01 · Sprint', h: 'Flat out from the blocks', p: 'A short, hard run-up. Low, fast, every stride pushing the track behind.' },
  { a: 0.165, b: 0.262, k: 'Game 02 / 05', tag: 'Power', h: 'Box Jump',
    p: 'Four hard strides, plant, and spring up onto the FitPanda box. Stick the landing, stand tall, then launch for the rope.',
    tags: ['Speed', 'Explosive legs', 'Timing'], stats: [['Strength', 0.4], ['Skill', 0.7], ['Cardio', 0.6]], foot: ['1.1 m', 'padded FitPanda box'] },
  { a: 0.285, b: 0.372, k: '03 · Rope Swing', h: 'Catch it in the air', p: 'Off the box, hands find the rope, and the swing carries the run out over the water.' },
  { a: 0.385, b: 0.48, k: '04 · The Roll', h: 'Let go. Tuck. Roll.', p: 'Release at the top of the swing, a full forward roll in the air, and feet down on the far side.' },
  { a: 0.575, b: 0.68, k: '05 · The Sweeper', h: 'Jump the arm', p: 'A padded arm sweeps the lane at hip height. Time the jump, knees up, and it passes underneath.' },
];
const GAMES = [[0, 'Start'], [0.045, 'Sprint'], [0.13, 'Box Jump'], [0.27, 'Rope Swing'], [0.38, 'The Roll'], [0.49, 'Run'], [0.58, 'The Sweeper'], [0.66, 'Home Straight'], [0.8, 'Finish']] as const;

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
    Object.assign(S.rig, CAM[0][1]); /* start the camera on the first keyframe (above the course) */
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
      for (let i = 1; i < CAM.length; i++) tl.to(S.rig, { ...CAM[i][1], duration: CAM[i][0] - CAM[i - 1][0], ease: 'power2.inOut' }, CAM[i - 1][0]);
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
        <article key={c.k} className={'card' + (c.pos === 'tl' ? ' card-tl' : '') + (c.stats ? ' card-game' : '')} ref={el => { cards.current[i] = el; }}>
          <div className="card-head"><b>{c.k}</b>{c.tag && <span className="card-tag">{c.tag}</span>}</div>
          <h2>{c.h}</h2><p>{c.p}</p>
          {c.tags && <ul className="card-tags">{c.tags.map(t => <li key={t}>{t}</li>)}</ul>}
          {c.stats && <dl className="card-stats">{c.stats.map(([n, v]) => (
            <div key={n}><dt>{n}</dt><dd><i style={{ transform: `scaleX(${v})` }} /></dd></div>
          ))}</dl>}
          {c.foot && <p className="card-foot"><strong>{c.foot[0]}</strong> {c.foot[1]}</p>}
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
