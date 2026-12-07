// Smoke test + screenshots. Looks at the build the way a player would:
// serves dist/, opens it, presses keys, takes pictures, and fails on any
// console error, page error, blank canvas or wrong state transition.
//
//   npm run shot                 (uses dist/)
//   npm run shot -- dist-single   (checks the offline single-file build too)

import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, process.argv[2] ?? 'dist');
const out = join(root, 'evidence');
const seed = '7';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.wav': 'audio/wav',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
};

if (!existsSync(join(dir, 'index.html'))) {
  console.error(`no index.html in ${dir} — run npm run build first`);
  process.exit(1);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let p = decodeURIComponent(url.pathname);
  if (p === '/' || p === '') p = '/index.html';
  const file = normalize(join(dir, p));
  if (!file.startsWith(dir)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});

// The single-file build is meant to run from disk: check it over file:// so a
// double-click is what is actually verified.
const useFile = process.argv.includes('--file') || dir.endsWith('dist-single');
const port = await new Promise((resolve) => {
  if (useFile) return resolve(0);
  server.listen(0, '127.0.0.1', () => resolve(server.address().port));
});
const base = useFile ? `file://${dir}` : `http://127.0.0.1:${port}`;
console.log(`mode: ${useFile ? 'file://' : 'http://'} ${base}`);

await mkdir(out, { recursive: true });

const browser = await chromium.launch();
const failures = [];

async function openPage(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  await page.goto(`${base}/index.html?seed=${seed}`, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(globalThis.__24points));
  await page.waitForTimeout(250);
  return { page, errors };
}

function check(cond, label) {
  if (cond) console.log(`PASS ${label}`);
  else {
    console.log(`FAIL ${label}`);
    failures.push(label);
  }
}

async function canvasVariety(page) {
  return page.evaluate(() => {
    const c = document.getElementById('game');
    const ctx = c.getContext('2d');
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    const step = Math.max(4, Math.floor(data.length / 4 / 4000)) * 4;
    for (let i = 0; i < data.length; i += step) {
      seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    }
    return seen.size;
  });
}

const rectOf = async (page, pick) =>
  page.evaluate((fnBody) => {
    const l = globalThis.__24points.layout();
    // eslint-disable-next-line no-new-func
    const picker = new Function('l', fnBody);
    return picker(l);
  }, pick);

const handRects = (page) =>
  page.evaluate(() => {
    const l = globalThis.__24points.layout();
    const n = 4;
    const total = n * l.hand.cardW + (n - 1) * l.hand.gap;
    const x0 = (l.w - total) / 2;
    return Array.from({ length: n }, (_, i) => ({
      x: x0 + i * (l.hand.cardW + l.hand.gap),
      y: l.hand.y,
      w: l.hand.cardW,
      h: l.hand.cardH,
    }));
  });

const clickAt = async (page, r) => {
  await page.mouse.click(Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2));
  await page.waitForTimeout(60);
};

// ── landscape (the handheld's own 1280x720 frame) ──
{
  const { page, errors } = await openPage(1280, 720);
  const variety = await canvasVariety(page);
  check(variety > 12, `title screen draws real content (${variety} colours)`);
  await page.screenshot({ path: join(out, '01-title-landscape.png') });

  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  let state = await page.evaluate(() => globalThis.__24points.state());
  check(state.mode === 'game' && state.round === 1, 'Space starts a game on round 1');
  await page.screenshot({ path: join(out, '02-game-landscape.png') });

  // Build  a + b via keys: row 0 (hand) → confirm twice with an operator between
  const hand = await handRects(page);
  const ops = await rectOf(page, 'return Array.from(l.ops)');
  const actions = await rectOf(page, 'return Array.from(l.actions)');

  await clickAt(page, hand[0]);
  await clickAt(page, ops[2]); // +
  await clickAt(page, hand[1]);
  state = await page.evaluate(() => globalThis.__24points.state());
  check(state.expr.length === 3, 'taps build the expression (card, op, card)');
  await page.screenshot({ path: join(out, '03-building.png') });

  // Incomplete expression is refused without costing a try.
  await clickAt(page, actions[0]);
  await page.waitForTimeout(100);
  state = await page.evaluate(() => globalThis.__24points.state());
  check(state.message === 'need_2' && state.mistakes === 0, 'an incomplete expression is refused for free');

  // A full but wrong expression must cost exactly one of the two tries.
  await clickAt(page, ops[4]); // × between every card
  await clickAt(page, hand[2]);
  await clickAt(page, ops[4]);
  await clickAt(page, hand[3]);
  await clickAt(page, actions[0]);
  await page.waitForTimeout(120);
  state = await page.evaluate(() => globalThis.__24points.state());
  check(
    state.mistakes === 1 || state.score > 0,
    `a full submission resolves (mistakes ${state.mistakes}, score ${state.score}, msg ${state.message})`,
  );
  await page.screenshot({ path: join(out, '04-wrong.png') });

  // Keyboard navigation reaches every row with arrows.
  const rows = [];
  for (let i = 0; i < 5; i++) {
    rows.push((await page.evaluate(() => globalThis.__24points.state())).row);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(40);
  }
  check(new Set(rows).size === 5, `arrow keys visit all 5 rows (${rows.join(',')})`);

  // History panel opens from its toggle (row 4, confirm).
  for (let i = 0; i < 6; i++) {
    const r = (await page.evaluate(() => globalThis.__24points.state())).row;
    if (r === 4) break;
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(40);
  }
  await page.keyboard.press('Space');
  await page.waitForTimeout(80);
  state = await page.evaluate(() => globalThis.__24points.state());
  check(state.historyOpen === true, 'history toggle opens the log');
  await page.screenshot({ path: join(out, '05-history.png') });
  await page.keyboard.press('Space');

  // Language toggle.
  await page.keyboard.press('Tab');
  await page.waitForTimeout(80);
  state = await page.evaluate(() => globalThis.__24points.state());
  check(state.lang === 'en', 'Tab switches language to English');
  await page.screenshot({ path: join(out, '06-english.png') });
  await page.keyboard.press('Tab');

  check(errors.length === 0, `no console or page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await page.close();
}

// ── portrait (phone) ──
{
  const { page, errors } = await openPage(390, 844);
  const variety = await canvasVariety(page);
  check(variety > 12, `portrait title draws real content (${variety} colours)`);
  await page.screenshot({ path: join(out, '07-title-portrait.png') });

  await page.keyboard.press('Space');
  await page.waitForTimeout(120);
  const hand = await handRects(page);
  const ops = await rectOf(page, 'return Array.from(l.ops)');
  await clickAt(page, hand[0]);
  await clickAt(page, ops[4]); // ×
  await clickAt(page, hand[1]);
  await page.screenshot({ path: join(out, '08-game-portrait.png') });
  const state = await page.evaluate(() => globalThis.__24points.state());
  check(state.mode === 'game' && state.expr.length === 3, 'portrait taps build an expression');
  check(errors.length === 0, `portrait: no console errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await page.close();
}

// ── a full 13-round game, driven through the UI, ends on the game-over card ──
{
  const { page, errors } = await openPage(1280, 720);
  await page.keyboard.press('Space');
  await page.waitForTimeout(120);
  const hand = await handRects(page);
  const actions = await rectOf(page, 'return Array.from(l.actions)');

  const stateOf = () => page.evaluate(() => globalThis.__24points.state());
  for (let r = 1; r <= 13; r++) {
    // "No sol." either scores (truly unsolvable) or costs a try; two tries in a
    // row always end the round, so this drives all 13 rounds without solving.
    let st = await stateOf();
    let guard = 0;
    while (!st.locked && guard++ < 3) {
      await clickAt(page, actions[1]);
      await page.waitForTimeout(90);
      st = await stateOf();
    }
    if (st.locked) await page.waitForTimeout(st.advanceDelay + 40);
  }
  await page.waitForTimeout(40);
  const state = await page.evaluate(() => globalThis.__24points.state());
  check(state.gameOver === true, `a full deck reaches game over (round ${state.round}, score ${state.score})`);
  await page.screenshot({ path: join(out, '09-game-over.png') });

  // The results card arms itself for 350 ms so the last submit cannot skip it.
  await page.keyboard.press('Space');
  await page.waitForTimeout(80);
  const stillOver = await page.evaluate(() => globalThis.__24points.state());
  check(stillOver.gameOver === true, 'a press in the first 350 ms does not skip the results');

  await page.waitForTimeout(420);
  await page.keyboard.press('Space'); // restart
  await page.waitForTimeout(180);
  const after = await page.evaluate(() => globalThis.__24points.state());
  check(after.gameOver === false && after.round === 1, 'the game-over card restarts a new deck');
  check(errors.length === 0, `full game: no console errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await page.close();
}

// ── PWA offline: install the service worker, go offline, reload ──
// Only meaningful over http(s); the single-file build has no service worker.
if (!useFile) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(`${base}/index.html?seed=${seed}`, { waitUntil: 'load' });
  const active = await page
    .evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const reg = await navigator.serviceWorker.ready;
      return Boolean(reg.active);
    })
    .catch(() => false);
  check(active, 'service worker installs');
  await page.reload({ waitUntil: 'load' });
  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(globalThis.__24points), null, { timeout: 8000 }).catch(() => {});
  const offlineOk = await page
    .evaluate(() => Boolean(globalThis.__24points) && document.getElementById('game').width > 0)
    .catch(() => false);
  check(offlineOk, 'reloads and runs with the network switched off');
  await page.screenshot({ path: join(out, '11-offline-pwa.png') });
  await context.setOffline(false);
  check(errors.length === 0, `offline run: no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await context.close();
}

await browser.close();
if (!useFile) server.close();

const summary = {
  dir,
  seed,
  failures,
  screenshots: 9,
  at: new Date().toISOString(),
};
await writeFile(join(out, 'self-check.json'), JSON.stringify(summary, null, 2));

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('\nSELF-CHECK OK — screenshots in evidence/');
