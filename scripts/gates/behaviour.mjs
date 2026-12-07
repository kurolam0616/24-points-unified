// Gate 3/3 — behavioural probes. Each one is a claim the review made; if a
// later change quietly undoes the fix, this gate fails.
//
//   1. confirm on the expression row is not a dead input
//   2. the mute state is visible (the top bar changes)
//   3. a touch device gets tap wording, not key names
//   4. the results card is armed for 350 ms before it accepts input
//
//   node scripts/gates/behaviour.mjs

import { chromium } from 'playwright';
import { join } from 'node:path';
import { projectRoot, startServer } from './serve.mjs';

const { base, close } = await startServer(join(projectRoot, 'dist'));
const browser = await chromium.launch();
const failures = [];

const startGame = async (page) => {
  await page.keyboard.press('Space');
  await page.waitForTimeout(220);
};

const handRects = (page) =>
  page.evaluate(() => {
    const l = globalThis.__24points.layout();
    const total = 4 * l.hand.cardW + 3 * l.hand.gap;
    const x0 = (l.w - total) / 2;
    return Array.from({ length: 4 }, (_, i) => ({
      x: x0 + i * (l.hand.cardW + l.hand.gap),
      y: l.hand.y,
      w: l.hand.cardW,
      h: l.hand.cardH,
    }));
  });

// ── 1 + 2: fine pointer, desktop frame ──
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`${base}/index.html?seed=7`, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(globalThis.__24points));
  await startGame(page);

  const hand = await handRects(page);
  await page.mouse.click(hand[0].x + hand[0].w / 2, hand[0].y + hand[0].h / 2);
  await page.waitForTimeout(80);
  await page.keyboard.press('ArrowDown'); // row 1 = expression tokens
  await page.waitForTimeout(60);

  const before = await page.evaluate(() => globalThis.__24points.state());
  await page.keyboard.press('Space'); // confirm on a token
  await page.waitForTimeout(120);
  const after = await page.evaluate(() => globalThis.__24points.state());
  if (!(before.expr.length === 1 && after.expr.length === 0)) {
    failures.push(`confirm on the expression row did nothing (tokens ${before.expr.length} -> ${after.expr.length})`);
  }

  const bar = { x: 0, y: 0, width: 1280, height: 60 };
  const off = await page.screenshot({ clip: bar });
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(150);
  const on = await page.screenshot({ clip: bar });
  if (Buffer.compare(off, on) === 0) failures.push('the mute state is invisible (top bar pixels identical)');
  const store = await page.evaluate(() => globalThis.__24points.store());
  if (!store.muted) failures.push('pressing M did not mute');

  await page.close();
}

// ── 3: a phone held sideways must get tap wording ──
{
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  await page.goto(`${base}/index.html?seed=7`, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(globalThis.__24points));
  await startGame(page);
  const hint = await page.evaluate(() => {
    const row = globalThis.__24points.fit().find((f) => f.id === 'help:game');
    return row ? row.text : '';
  });
  if (/Space|Enter|Backspace|Tab/.test(hint)) {
    failures.push(`a touch device is told about keyboard keys: "${hint}"`);
  }
  if (!/點|tap/i.test(hint)) failures.push(`the touch hint does not name tapping: "${hint}"`);
  await page.close();
}

// ── 4: the results card arms itself ──
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`${base}/index.html?seed=11`, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(globalThis.__24points));
  await startGame(page);

  const actions = await page.evaluate(() => Array.from(globalThis.__24points.layout().actions));
  const skip = actions[1];
  const clickSkip = async () =>
    page.mouse.click(Math.round(skip.x + skip.w / 2), Math.round(skip.y + skip.h / 2));

  for (let round = 1; round <= 13; round++) {
    let st = await page.evaluate(() => globalThis.__24points.state());
    let guard = 0;
    while (!st.locked && guard++ < 3) {
      await clickSkip();
      await page.waitForTimeout(90);
      st = await page.evaluate(() => globalThis.__24points.state());
    }
    if (st.locked) await page.waitForTimeout(st.advanceDelay + 30);
  }

  const over = await page.evaluate(() => globalThis.__24points.state());
  if (!over.gameOver) {
    failures.push('a full deck did not reach the results card');
  } else {
    await page.waitForTimeout(40);
    await page.keyboard.press('Space'); // too early on purpose
    await page.waitForTimeout(80);
    const still = await page.evaluate(() => globalThis.__24points.state());
    if (!still.gameOver) failures.push('a press in the first 350 ms skipped the results card');
    await page.waitForTimeout(420);
    await page.keyboard.press('Space');
    await page.waitForTimeout(160);
    const after = await page.evaluate(() => globalThis.__24points.state());
    if (after.gameOver || after.round !== 1) failures.push('the results card no longer restarts a game');
  }
  await page.close();
}

await browser.close();
close();

if (failures.length) {
  console.error(`\nBEHAVIOUR FAILED — ${failures.length} regression(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('BEHAVIOUR OK — no dead input, mute visible, device-correct hints, results card armed');
