// Bootstrap: one canvas, one loop, one App. Everything a platform differs in
// (window, storage, audio unlocking, pointer coordinates) is absorbed here.

import './style.css';
import { App } from './view/screens.ts';
import { Store } from './platform/storage.ts';
import { Sound } from './platform/audio.ts';
import { Input } from './platform/input.ts';

const canvas = document.getElementById('game') as HTMLCanvasElement | null;
if (!canvas) throw new Error('canvas #game missing');
const ctx = canvas.getContext('2d', { alpha: false });
if (!ctx) throw new Error('2d context unavailable');

const store = new Store();
const sound = new Sound();
sound.setMuted(store.value.muted);

const params = new URLSearchParams(globalThis.location?.search ?? '');
const seedRaw = params.get('seed');
const seed = seedRaw !== null && /^\d+$/.test(seedRaw) ? Number(seedRaw) : undefined;

let cssW = 0;
let cssH = 0;

function applySize(): void {
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 3);
  const vw = canvas!.clientWidth || globalThis.innerWidth;
  const vh = canvas!.clientHeight || globalThis.innerHeight;
  cssW = Math.max(320, Math.round(vw));
  cssH = Math.max(320, Math.round(vh));
  canvas!.width = Math.round(cssW * dpr);
  canvas!.height = Math.round(cssH * dpr);
  ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
}

applySize();
const app = new App(ctx, store, sound, cssW, cssH, seed);

const input = new Input(
  canvas,
  (clientX, clientY) => {
    const r = canvas.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    if (x < 0 || y < 0 || x > r.width || y > r.height) return null;
    return { x, y };
  },
  () => sound.unlock(),
);

const resize = (): void => {
  applySize();
  app.resize(cssW, cssH);
};
globalThis.addEventListener('resize', resize);
globalThis.addEventListener('orientationchange', () => setTimeout(resize, 120));

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(100, Math.max(0, now - last));
  last = now;
  input.pollGamepad();
  app.update(dt, input.drain(), input.drainTaps());
  app.draw();
  requestAnimationFrame(frame);
}

// Draw one frame immediately so the first paint is the title, not a blank box.
app.draw();
requestAnimationFrame(frame);

// PWA: cache everything on first load so the installed app runs offline.
// Not registered for file:// (the single-file build is offline by construction).
if ('serviceWorker' in navigator && globalThis.location?.protocol.startsWith('http')) {
  globalThis.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline support is a bonus, never a requirement to play */
    });
  });
}

// Small hook so the smoke test (and a curious player) can read state without
// scraping pixels. Read-only.
(globalThis as unknown as Record<string, unknown>).__24points = {
  version: 1,
  store: () => store.value,
  state: () => app.snapshot(),
  fit: () => app.fit(),
  layout: () => app.layoutRef,
};
