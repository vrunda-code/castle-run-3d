'use client';
/* Boot screen. Server-rendered, so it covers the page from the first paint; the 3D scene loads and pre-renders
   underneath it (see lib/loading.ts). Scrolling is locked until the scene is ready, then the screen fades away. */
import { asset } from '@/lib/base';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { boot } from '@/lib/loading';

const SERVER = { progress: 0, label: 'Loading the athlete', ready: false };
const SAFETY_MS = 45000; /* never trap the visitor behind the loader if something hangs */

export default function Loader({ onReady }: { onReady?: () => void }) {
  const { progress, label, ready } = useSyncExternalStore(boot.subscribe, boot.get, () => SERVER);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    root.classList.add('is-loading');
    const t = setTimeout(() => boot.ready(), SAFETY_MS);
    return () => { clearTimeout(t); root.classList.remove('is-loading'); };
  }, []);

  useEffect(() => {
    if (!ready) return;
    document.documentElement.classList.remove('is-loading');
    onReady?.();
    const t = setTimeout(() => setGone(true), 900);
    return () => clearTimeout(t);
  }, [ready, onReady]);

  if (gone) return null;
  const pct = Math.round(progress * 100);
  return (
    <div className={`loader${ready ? ' done' : ''}`} role="status" aria-label={`Loading the Castle Run: ${label}`}>
      <div className="loader-in" aria-hidden="true">
        {/* the runner rides the head of the bar */}
        <div className="loader-runner" style={{ transform: `translateX(${progress * 100}%)` }}><img src={asset('/brand/runner.png')} alt="" width={700} height={440} /></div>
        <div className="loader-track"><div className="loader-fill" style={{ transform: `scaleX(${progress})` }} /></div>
        <div className="loader-text"><span>Setting up the course</span><b>{pct}%</b></div>
      </div>
    </div>
  );
}
