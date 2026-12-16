/* Procedural PBR texture sets (albedo + roughness + normal), generated once on the client.
   No downloads: tileable fbm noise in a canvas, normals derived from the height field with a Sobel filter.
   Swap any set for scanned textures (Poly Haven / ambientCG) later without touching the scene code. */
import * as THREE from 'three';

type Set = { map: THREE.Texture; roughnessMap: THREE.Texture; normalMap: THREE.Texture };
const cache = new Map<string, Set>();

function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* tileable value noise, period p lattice cells */
function valueNoise(size: number, period: number, seed: number) {
  const r = rng(seed), lat = new Float32Array(period * period).map(() => r());
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fx = (x / size) * period, fy = (y / size) * period, x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = lat[(y0 % period) * period + (x0 % period)], b = lat[(y0 % period) * period + ((x0 + 1) % period)];
    const c = lat[((y0 + 1) % period) * period + (x0 % period)], d = lat[((y0 + 1) % period) * period + ((x0 + 1) % period)];
    out[y * size + x] = (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
  }
  return out;
}
function fbm(size: number, base: number, oct: number, seed: number) {
  const out = new Float32Array(size * size); let amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) { const n = valueNoise(size, base << o, seed + o * 101); for (let i = 0; i < out.length; i++) out[i] += n[i] * amp; tot += amp; amp *= 0.5; }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

function toTex(size: number, fill: (img: ImageData) => void, color: boolean, repeat: [number, number]) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!, img = g.createImageData(size, size); fill(img); g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8;
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}
function normalFrom(h: Float32Array, size: number, strength: number, repeat: [number, number]) {
  return toTex(size, img => {
    const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      const nx = -dx * strength, ny = -dy * strength, nz = 1, l = Math.hypot(nx, ny, nz), i = (y * size + x) * 4;
      img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
  }, false, repeat);
}
function build(key: string, size: number, repeat: [number, number], heightFn: () => Float32Array,
  colorAt: (h: number, i: number, x: number, y: number) => [number, number, number], roughAt: (h: number, i: number) => number, nStrength: number): Set {
  const hit = cache.get(key + repeat.join('x')); if (hit) return hit;
  const h = heightFn();
  const map = toTex(size, img => { for (let i = 0; i < size * size; i++) { const [r, g, b] = colorAt(h[i], i, i % size, (i / size) | 0); img.data.set([r, g, b, 255], i * 4); } }, true, repeat);
  const roughnessMap = toTex(size, img => { for (let i = 0; i < size * size; i++) { const v = roughAt(h[i], i) * 255; img.data.set([v, v, v, 255], i * 4); } }, false, repeat);
  const set = { map, roughnessMap, normalMap: normalFrom(h, size, nStrength, repeat) };
  cache.set(key + repeat.join('x'), set);
  return set;
}

const speck = (seed: number, size: number) => { const r = rng(seed); return new Float32Array(size * size).map(() => r()); };

/* polyurethane running track: red-brown granules */
export const trackSet = (repeat: [number, number]) => {
  const S = 512, gr = speck(7, S);
  return build('track', S, repeat, () => { const n = fbm(S, 8, 4, 3); return n.map((v, i) => v * 0.35 + gr[i] * 0.65); },
    (h, i) => { const k = 0.78 + h * 0.32 + (gr[i] > 0.93 ? 0.18 : gr[i] < 0.06 ? -0.2 : 0); return [176 * k, 66 * k, 46 * k]; },
    h => 0.78 + h * 0.18, 3.2);
};
export const grassSet = (repeat: [number, number]) => {
  const S = 512, bl = speck(11, S);
  return build('grass', S, repeat, () => { const n = fbm(S, 4, 5, 9); return n.map((v, i) => v * 0.5 + bl[i] * 0.5); },
    (h, i) => { const k = 0.65 + h * 0.5; const y = bl[i] > 0.85 ? 1.15 : 1; return [62 * k * y, 112 * k * y, 44 * k]; },
    () => 0.93, 2.4);
};
export const woodSet = (repeat: [number, number], tone: [number, number, number] = [150, 104, 64], contrast = 0.34, freq = 60) => {
  const S = 512;
  return build('wood' + tone.join() + contrast + freq, S, repeat, () => {
    const n = fbm(S, 4, 4, 21), out = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; out[i] = 0.5 + 0.5 * Math.sin((x / S) * freq + n[i] * 9); }
    return out;
  }, h => { const k = 1 - contrast / 2 + h * contrast; return [tone[0] * k, tone[1] * k, tone[2] * k]; }, h => 0.62 + h * 0.2, 1.6 * contrast / 0.34);
};
export const vinylSet = (repeat: [number, number], rgb: [number, number, number]) => {
  const S = 256;
  return build('vinyl' + rgb.join(), S, repeat, () => fbm(S, 32, 3, 31), h => { const k = 0.94 + h * 0.08; return [rgb[0] * k, rgb[1] * k, rgb[2] * k]; },
    h => 0.42 + h * 0.12, 0.9);
};
export const concreteSet = (repeat: [number, number]) => {
  const S = 512, p = speck(41, S);
  return build('concrete', S, repeat, () => { const n = fbm(S, 6, 5, 43); return n.map((v, i) => v * 0.8 + p[i] * 0.2); },
    (h, i) => { const k = 0.7 + h * 0.35 - (p[i] > 0.985 ? 0.25 : 0); return [168 * k, 166 * k, 160 * k]; }, h => 0.85 + h * 0.1, 1.8);
};
/* braided climbing rope: strands spiralling both ways and passing over and under each other (u = around, v = along).
   One tile is 4 strands around by 4 plaits along; the over/under gives deep grooves for the normal map. */
export const ropeSet = (repeat: [number, number]) => {
  const S = 256;
  return build('rope-braid', S, repeat, () => {
    const out = new Float32Array(S * S), K = 4;
    const fib = fbm(S, 64, 2, 91);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      const a = (u + v) * K, b = (u - v + 1) * K;             // the two strand families
      const fa = a - Math.floor(a), fb = b - Math.floor(b);
      const pa = Math.sin(Math.PI * fa), pb = Math.sin(Math.PI * fb); // round profile across each strand
      const over = (Math.floor(a) + Math.floor(b)) % 2 === 0;  // who is on top at this crossing
      const ha = pa * (over ? 1 : 0.72), hb = pb * (over ? 0.72 : 1);
      const i = y * S + x;
      /* fine twisted fibres along each strand */
      const twist = 0.5 + 0.5 * Math.sin((ha > hb ? fa : fb) * Math.PI * 14 + (ha > hb ? b : a) * 6);
      out[i] = Math.pow(Math.max(ha, hb), 0.7) * 0.82 + twist * 0.1 + fib[i] * 0.08;
    }
    return out;
  }, h => { const k = 0.42 + h * 0.62; return [182 * k, 148 * k, 102 * k]; }, h => 0.98 - h * 0.12, 6);
};
export function waterNormal() {
  const S = 512; const key = 'water';
  const hit = cache.get(key); if (hit) return hit.normalMap;
  const h = fbm(S, 6, 5, 61); const n = normalFrom(h, S, 6, [6, 3]);
  cache.set(key, { map: n, roughnessMap: n, normalMap: n });
  return n;
}
/* short fur: fine streaks running down the limb (stretched noise), very rough, strong normal for a velvety read */
export const furSet = (repeat: [number, number], rgb: [number, number, number]) => {
  const S = 256;
  return build('fur' + rgb.join(), S, repeat, () => {
    const a = fbm(S, 48, 3, 71), b = fbm(S, 12, 3, 73), out = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, j = ((y >> 2) * S + x) % (S * S); out[i] = a[i] * 0.35 + a[j] * 0.45 + b[i] * 0.2; }
    return out;
  }, h => { const k = 0.86 + h * 0.22; return [rgb[0] * k, rgb[1] * k, rgb[2] * k]; }, h => 0.82 + h * 0.14, 2.2);
};
