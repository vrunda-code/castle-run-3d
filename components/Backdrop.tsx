'use client';
/* The FitPanda sky artwork (blue sky, hills, crest) as the scene's background: a screen-space backdrop that
   covers the canvas like CSS background-size: cover (cropped so the crest stays whole and clear of the cards),
   and re-fits on resize. It is an sRGB texture,
   so three.js draws it without tone mapping: the brand blues stay exactly as designed. */
import { asset } from '@/lib/base';
import { useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { boot } from '@/lib/loading';

export const BACKDROP_URL = asset('/bg/fitpanda-sky.webp');
export const HAZE = '#3a64d8'; /* the artwork's horizon blue: distant objects fade into it */
/* the crest's span in the artwork, as fractions (printed by castle-gauntlet/assets/make-sky.cjs) */
const CREST = { x0: 0.537, x1: 0.724, top: 0.039 };

/* where the section cards start (mirrors .card in globals.css: right max(4vw,16px), width min(360px,86vw)) */
function cardLeft(w: number) { return w <= 800 ? w : w - Math.max(0.04 * w, 16) - Math.min(360, 0.86 * w) - 24; }

export default function Backdrop() {
  const tex = useTexture(BACKDROP_URL);
  const scene = useThree(s => s.scene), size = useThree(s => s.size);
  useEffect(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
    const img = tex.image as HTMLImageElement, ia = img.width / img.height, a = size.width / size.height;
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
  }, [tex, scene, size.width, size.height]);
  return null;
}
