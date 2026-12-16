'use client';
/* Scroll storytelling: one GSAP timeline, scrubbed by ScrollTrigger across a tall scroller.
   It drives the course progress (S.u), the camera framing (S.rig) and the story cards, so character
   movement, camera transitions and copy all stay on a single clock. */
import { asset } from '@/lib/base';
import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { S, type CameraRig } from '@/lib/store';
import Loader from './Loader';

const Scene = dynamic(() => import('./Scene'), { ssr: false });

/* One continuous camera path, eased between keyframes. The rope swing gets the drop: the camera lifts high over the
   pool while the panda swings out, then drops back down to side-on as it lets go into the flip. */
const CAM: [number, Partial<CameraRig>][] = [
  [0, { ox: -7, oy: 2.6, oz: 10, lx: 3, ly: 1.1, fov: 38 }],
  [0.045, { ox: -2.6, oy: 1.3, oz: 6.2, lx: 2.6, ly: 1.0, fov: 42 }],
  [0.12, { ox: -3.6, oy: 1.0, oz: 7.4, lx: 4, ly: 1.2, fov: 44 }],
  [0.15, { ox: -1.8, oy: 1.5, oz: 7.6, lx: 1.0, ly: 1.4, fov: 44 }],   // the box jump: panda mid-leap, its card beside it
  [0.185, { ox: -1.8, oy: 1.5, oz: 7.6, lx: 1.0, ly: 1.4, fov: 44 }],
  [0.215, { ox: 3.4, oy: 2.6, oz: 13, lx: -0.6, ly: 2.6, fov: 46 }],    // wide on the rope and gantry as it catches
  [0.29, { ox: -1.5, oy: 12.5, oz: 8, lx: 1.8, ly: -1.2, fov: 52 }],    // up above the pool: the swing seen from over it
  [0.35, { ox: -0.6, oy: 1.6, oz: 9.5, lx: 1.6, ly: 1.4, fov: 44 }],    // drop back down, side-on as it lets go
  [0.375, { ox: -0.4, oy: 1.1, oz: 6.2, lx: 1.0, ly: 1.3, fov: 38 }],   // zoom in tight on the roll, its card beside it
  [0.44, { ox: -0.4, oy: 1.0, oz: 6.2, lx: 1.0, ly: 1.2, fov: 38 }],
  [0.47, { ox: -3.0, oy: 1.4, oz: 8.4, lx: 3.6, ly: 1.0, fov: 44 }],
  [0.56, { ox: -2.4, oy: 3.2, oz: 11, lx: 3.2, ly: 0.2, fov: 46 }],    // high enough to see the sweeper arm coming
  [0.63, { ox: 0.4, oy: 1.5, oz: 8.6, lx: 0.4, ly: 0.9, fov: 44 }],    // side-on as it passes under
  [0.7, { ox: -3.2, oy: 1.5, oz: 8, lx: 4, ly: 1.1, fov: 42 }],
  [0.8, { ox: 5.2, oy: 1.5, oz: 7.6, lx: -0.4, ly: 1.9, fov: 38 }],
  [0.87, { ox: 5.2, oy: 1.5, oz: 7.6, lx: -0.4, ly: 1.9, fov: 38 }],
  [0.95, { ox: 0, oy: 0.75, oz: 10, lx: 0, ly: 0.75, fov: 40 }],    // the final page: panda centred, badge above, text below
  [1, { ox: 0, oy: 0.75, oz: 10, lx: 0, ly: 0.75, fov: 40 }],
];

type Card = {
  a: number; b: number; k: string; h: string; p: string; pos?: 'tl'; pin?: boolean; // pin: kept beside the panda on screen
  tag?: string; tags?: string[]; stats?: [string, number][]; foot?: [string, string];
};
const CARDS: Card[] = [
  { a: 0.05, b: 0.105, pos: 'tl', k: '01 · Sprint', h: 'Flat out from the blocks', p: 'A short, hard run-up. Low, fast, every stride pushing the track behind.' },
  { a: 0.128, b: 0.195, pin: true, k: 'Game 02 / 05', tag: 'Power', h: 'Box Jump',
    p: 'Four hard strides, plant, and spring up onto the FitPanda box. Land it, and launch straight off it for the rope.',
    tags: ['Speed', 'Explosive legs', 'Timing'], stats: [['Strength', 0.4], ['Skill', 0.7], ['Cardio', 0.6]], foot: ['1.1 m', 'padded FitPanda box'] },
  { a: 0.222, b: 0.338, pin: true, k: '03 · Rope Swing', h: 'Catch it in the air', p: 'Off the box, hands find the rope, and the swing carries the run out over the water.' },
  { a: 0.36, b: 0.455, pin: true, k: 'Game 04 / 05', tag: 'Agility', h: 'The Roll',
    p: 'Let go at the top of the swing, tuck tight, and turn one full forward roll in the air before the feet find the deck.',
    tags: ['Release timing', 'Air awareness', 'Core'], stats: [['Strength', 0.45], ['Skill', 0.9], ['Cardio', 0.35]], foot: ['360°', 'forward roll off the rope'] },
  { a: 0.585, b: 0.675, pin: true, k: '05 · The Sweeper', h: 'Jump the arm', p: 'A padded arm sweeps the lane at hip height. Time the jump, knees up, and it passes underneath.' },
];
const GAMES = [[0, 'Start'], [0.045, 'Sprint'], [0.1, 'Box Jump'], [0.185, 'Rope Swing'], [0.35, 'The Roll'], [0.49, 'Run'], [0.58, 'The Sweeper'], [0.66, 'Home Straight'], [0.8, 'Finish']] /* through the line, no stop */ as const;

export default function Experience() {
  const scroller = useRef<HTMLDivElement>(null), hero = useRef<HTMLDivElement>(null), fin = useRef<HTMLDivElement>(null);
  const badge = useRef<HTMLImageElement>(null), finText = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLElement | null)[]>([]), bar = useRef<HTMLDivElement>(null), label = useRef<HTMLSpanElement>(null);
  const [, setMode] = useState<'rigged' | 'placeholder' | null>(null);
  const onMode = useCallback((m: 'rigged' | 'placeholder') => setMode(m), []);
  /* the page height and scroll position settle once the loader lets go: re-measure the scroll triggers */
  const onReady = useCallback(() => { requestAnimationFrame(() => ScrollTrigger.refresh()); }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    S.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __S: typeof S }).__S = S; // dev-only handle for testing
    Object.assign(S.rig, CAM[0][1]);
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: scroller.current, start: 'top top', end: 'bottom bottom', scrub: S.reduced ? true : 0.45,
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
      /* the final page: the panda has landed on it (perch, from 0.95); then the FitPanda badge drops in above it,
         falling under gravity (power2.in), with a short rebound and settle, and the call to action fades in below */
      const D = 0.952, FALL = 0.02, UP = 0.005, DOWN = 0.005;
      tl.set(fin.current, { autoAlpha: 1 }, D);
      tl.fromTo(badge.current, { y: () => -innerHeight * 0.6, rotation: -24 },
        { y: 0, rotation: 7, duration: FALL, ease: 'power2.in' }, D);
      tl.to(badge.current, { y: () => -innerHeight * 0.03, rotation: -3, duration: UP, ease: 'power2.out' }, D + FALL);
      tl.to(badge.current, { y: 0, rotation: 0, duration: DOWN, ease: 'power2.in' }, D + FALL + UP);
      tl.fromTo(finText.current, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.018, ease: 'power2.out' }, D + FALL + 0.004);
    });
    /* pinned cards follow the panda: just right of it, vertically centred on its chest, kept on screen (desktop only) */
    const pin = () => {
      const narrow = innerWidth <= 800;
      CARDS.forEach((c, i) => {
        const el = cards.current[i]; if (!c.pin || !el || el.style.visibility === 'hidden') return;
        const px = (S.scr.x + 1) / 2 * innerWidth, py = (1 - S.scr.y) / 2 * innerHeight, w = el.offsetWidth, h = el.offsetHeight;
        /* right of the panda if it fits, otherwise on its left, so the card never sits on top of it */
        /* clear of the panda's body (about 0.4 x its on-screen height from its centre line, more when tumbling) plus a margin */
        if (narrow) {
          /* phone: the camera has moved the panda to the left third; the card fills the space to its right */
          const gap = Math.max(18, S.scr.h * innerHeight * 0.36) + 10;
          el.style.left = Math.min(Math.max(px + gap, innerWidth * 0.38), innerWidth - w - 8) + 'px';
          el.style.top = Math.min(Math.max(py - h * 0.5, 64), innerHeight - h - 12) + 'px';
          return;
        }
        const gap = Math.max(60, S.scr.h * innerHeight * 0.42) + 24, right = px + gap, left = px - gap - w;
        el.style.left = (right + w <= innerWidth - 16 || left < 16 ? Math.min(right, innerWidth - w - 16) : left) + 'px';
        el.style.top = Math.min(Math.max(py - h * 0.5, 86), innerHeight - h - 16) + 'px';
      });
    };
    S.pins = CARDS.filter(c => c.pin).map(c => [c.a, c.b]);
    gsap.ticker.add(pin);
    return () => { gsap.ticker.remove(pin); ctx.revert(); };
  }, []);

  return (
    <>
      <Loader onReady={onReady} />
      <div className="stage" aria-hidden="true"><Scene onMode={onMode} /></div>
      <header className="nav">
        <img src={asset('/brand/lockup.png')} alt="FitPanda" />
        <div className="hud"><span className="live"><i />Live</span><span ref={label}>Start</span></div>
      </header>
      <div className="prog"><div ref={bar} /></div>
      <div className="hero" ref={hero}>
        <p className="kicker">FitPanda presents</p>
        <h1>The Castle Run</h1>
        <p>One athlete. Every obstacle. Scroll to run it.</p>
      </div>
      {CARDS.map((c, i) => (
        <article key={c.k} className={'card' + (c.pos === 'tl' ? ' card-tl' : '') + (c.pin ? ' card-pin' : '') + (c.stats ? ' card-game' : '')} ref={el => { cards.current[i] = el; }}>
          <div className="card-head"><b>{c.k}</b>{c.tag && <span className="card-tag">{c.tag}</span>}</div>
          <h2>{c.h}</h2><p>{c.p}</p>
          {c.tags && <ul className="card-tags">{c.tags.map(t => <li key={t}>{t}</li>)}</ul>}
          {c.stats && <dl className="card-stats">{c.stats.map(([n, v]) => (
            <div key={n}><dt>{n}</dt><dd><i style={{ transform: `scaleX(${v})` }} /></dd></div>
          ))}</dl>}
          {c.foot && <p className="card-foot"><strong>{c.foot[0]}</strong> {c.foot[1]}</p>}
        </article>
      ))}
      <div className="fin" ref={fin}>
        <img ref={badge} className="fin-badge" src={asset('/brand/badge.png')} alt="FitPanda" width={600} height={747} />
        <div ref={finText} className="fin-text">
          <h2>Got a game? Let&apos;s back it.</h2>
          <p>Tournaments, leagues, one-off events. If it gets people moving, we want to be there.</p>
          <a className="btn" href="#">Apply for sponsorship</a>
        </div>
      </div>
      <div ref={scroller} className="scroller" />
    </>
  );
}
