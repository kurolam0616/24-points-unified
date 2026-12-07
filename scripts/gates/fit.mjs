// Gate 2/3 — per-language, per-viewport, per-pointer-type label fit.
// Every fixed-width label is measured with the real font inside its real box,
// in Chinese and English, on a fine pointer (desktop) and a coarse one (phone).
//
//   node scripts/gates/fit.mjs

import { chromium } from 'playwright';
import { join } from 'node:path';
import { projectRoot, startServer } from './serve.mjs';

const viewports = [
  [1280, 720],
  [844, 390],
  [390, 844],
  [768, 1024],
];

const { base, close } = await startServer(join(projectRoot, 'dist'));
const browser = await chromium.launch();
const overflows = [];
let measured = 0;

for (const lang of ['zh', 'en']) {
  for (const coarse of [false, true]) {
    for (const [w, h] of viewports) {
      const context = await browser.newContext({
        viewport: { width: w, height: h },
        hasTouch: coarse,
        isMobile: coarse,
      });
      await context.addInitScript(
        ([l]) => {
          localStorage.setItem(
            '24points.save',
            JSON.stringify({ schemaVersion: 1, bestScore: 0, lang: l, muted: true }),
          );
        },
        [lang],
      );
      const page = await context.newPage();
      await page.goto(`${base}/index.html?seed=7`, { waitUntil: 'load' });
      await page.waitForFunction(() => Boolean(globalThis.__24points));
      await page.waitForTimeout(150);

      const title = await page.evaluate(() => globalThis.__24points.fit());
      await page.keyboard.press('Space');
      await page.waitForTimeout(200);
      const game = await page.evaluate(() => globalThis.__24points.fit());

      for (const row of [...title, ...game]) {
        measured++;
        if (!row.ok) {
          overflows.push({
            lang,
            pointer: coarse ? 'coarse' : 'fine',
            viewport: `${w}x${h}`,
            label: row.id,
            need: row.need,
            have: row.have,
            text: row.text,
          });
        }
      }
      await context.close();
    }
  }
}

await browser.close();
close();

console.log(`labels measured: ${measured}  (2 languages x 2 pointer types x 4 viewports x 2 screens)`);

if (overflows.length) {
  console.table(overflows.slice(0, 20));
  console.error(`\nFIT FAILED — ${overflows.length} label(s) do not fit their box`);
  process.exit(1);
}
console.log('FIT OK — every label fits in both languages, both pointer types, all viewports');
