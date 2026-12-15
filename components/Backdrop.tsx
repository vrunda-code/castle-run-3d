'use client';
/* The FitPanda sky artwork (blue sky, hills, crest) as the scene's background: a screen-space backdrop that
   covers the canvas like CSS background-size: cover (cropped so the crest stays whole and clear of the cards),
   and re-fits on resize. It is an sRGB texture,
   so three.js draws it without tone mapping: the brand blues stay exactly as designed. */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { boot } from '@/lib/loading';
import { S } from '@/lib/store';

export const BACKDROP_URL = '/bg/fitpanda-sky.webp';
export const HAZE = '#3a64d8'; /* the artwork's horizon blue: distant objects fade into it */
/* the crest's span in the artwork, as fractions (printed by castle-gauntlet/assets/make-sky.cjs) */
const CREST = { x0: 0.537, x1: 0.724, top: 0.039 };

/* where the section cards start (mirrors .card in globals.css: right max(4vw,16px), width min(360px,86vw)) */
function cardLeft(w: number) { return w <= 800 ? w : w - Math.max(0.04 * w, 16) - Math.min(360, 0.86 * w) - 24; }

/* The artwork is one blue hue, so a 'color' blend (keeps its light and shade, takes the gradient's hue) turns it
   into a sunset without losing the clouds, hills or crest: deep violet overhead, magenta, then orange and gold at
   the horizon line (82% down the artwork), dusky plum below it. A soft-light glow then warms the horizon. */
const HORIZON = 0.825;
function paintSky(g: CanvasRenderingContext2D, img: HTMLImageElement, d: number) {
  const w = g.canvas.width, h = g.canvas.height;
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(img, 0, 0, w, h);
  if (d <= 0.001) return;
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#3a2a86'); grad.addColorStop(0.3, '#8e3f8c'); grad.addColorStop(0.58, '#e2654a');
  grad.addColorStop(HORIZON - 0.02, '#ffad55'); grad.addColorStop(HORIZON + 0.02, '#c8604f'); grad.addColorStop(1, '#4b2a55');
  g.globalCompositeOperation = 'color'; g.globalAlpha = Math.min(1, d * 1.1); g.fillStyle = grad; g.fillRect(0, 0, w, h);
  const glow = g.createRadialGradient(w * 0.5, h * HORIZON, 0, w * 0.5, h * HORIZON, w * 0.6);
  glow.addColorStop(0, 'rgba(255,190,110,0.9)'); glow.addColorStop(1, 'rgba(255,120,80,0)');
  g.globalCompositeOperation = 'soft-light'; g.globalAlpha = d; g.fillStyle = glow; g.fillRect(0, 0, w, h);
  /* the sky overhead darkens as the sun goes down */
  const top = g.createLinearGradient(0, 0, 0, h * HORIZON);
  top.addColorStop(0, 'rgba(20,12,50,0.55)'); top.addColorStop(1, 'rgba(20,12,50,0)');
  g.globalCompositeOperation = 'multiply'; g.globalAlpha = d; g.fillStyle = top; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
}

export default function Backdrop() {
  const src = useTexture(BACKDROP_URL);
  const img = src.image as HTMLImageElement;
  const { tex, g } = useMemo(() => {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!; paintSky(g, img, 0);
    return { tex: new THREE.CanvasTexture(c), g };
  }, [img]);
  const painted = useRef(0);
  useFrame(() => {
    if (Math.abs(S.dusk - painted.current) < 0.01) return; /* repaint in ~1% steps, not every frame */
    painted.current = S.dusk; paintSky(g, img, S.dusk); tex.needsUpdate = true;
  });
  const scene = useThree(s => s.scene), size = useThree(s => s.size);
  useEffect(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
    const ia = img.width / img.height, a = size.width / size.height;
    const clamp = (v: number, hi: number) => Math.min(Math.max(v, 0), hi);
    if (a < ia) {
      /* sides cropped: centred, but slid so the crest stays left of the section cards (phones: cards sit at
         the bottom, so the crest is simply centred) */
      const r = a / ia, cl = cardLeft(size.width) / size.width;
      const ox = size.width <= 800 ? (CREST.x0 + CREST.x1) / 2 - r / 2 : Math.max((1 - r) / 2, CREST.x1 - r * cl);
      tex.repeat.set(r, 1); tex.offset.set(clamp(ox, 1 - r), 0);
    } else {
      /* top and bottom cropped (ultra-wide): centred, but never cutting the top of the crest */
      const r = ia / a;
      tex.repeat.set(1, r); tex.offset.set(0, clamp(Math.max((1 - r) / 2, 1 - CREST.top + 0.01 - r), 1 - r));
    }
    tex.needsUpdate = true;
    const prev = scene.background; scene.background = tex;
    boot.done('sky');
    return () => { scene.background = prev; };
  }, [tex, img, scene, size.width, size.height]);
  return null;
}
