/* Lists the character and animation files present in /public/models, so the client can load exactly
   what exists (no blind requests, no 404 noise). Built once as a static /models.json (works on static hosting);
   restart the dev server after adding files. */
import { readdir } from 'node:fs/promises';
import path from 'node:path';

const EXT = ['.glb', '.gltf', '.fbx'];
export const dynamic = 'force-static';

async function list(dir: string) {
  try { return (await readdir(dir)).filter(f => EXT.includes(path.extname(f).toLowerCase())); } catch { return []; }
}

export async function GET() {
  const root = path.join(process.cwd(), 'public', 'models');
  const top = await list(root), anims = await list(path.join(root, 'anims'));
  const pick = (files: string[], base: string) => {
    for (const e of EXT) { const f = files.find(x => x.toLowerCase() === base + e); if (f) return f; }
    return null;
  };
  const ch = pick(top, 'athlete');
  const clips: Record<string, string> = {};
  for (const f of anims) clips[path.basename(f, path.extname(f)).toLowerCase()] = `/models/anims/${f}`;
  return Response.json({ character: ch ? `/models/${ch}` : null, clips });
}
