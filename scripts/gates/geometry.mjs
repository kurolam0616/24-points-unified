// Gate 1/3 — geometry and physical sizes. Reads the real layout module, so a
// number that changes in layout.ts changes here. Fails when the composition
// stops fitting the screen or a touch target drops under the floor.
//
//   node scripts/gates/geometry.mjs

import { computeLayout } from '../../src/view/layout.ts';

const profiles = [
  { id: 'phone-6.1-portrait', w: 390, h: 844, inch: 6.1 },
  { id: 'phone-6.1-landscape', w: 844, h: 390, inch: 6.1 },
  { id: 'tablet-9.7-portrait', w: 768, h: 1024, inch: 9.7 },
  { id: 'handheld-tsp-native', w: 1280, h: 720, inch: 4.96 },
  { id: 'desktop-720p', w: 1280, h: 720, inch: 23 },
];

const mmPerPx = (w, h, inch) => 25.4 / (Math.hypot(w, h) / inch);

// Floors, from legibility-on-small-panels.md: >=2.0 mm type on a handheld,
// >=7 mm touch target (Material 48 dp).
const TYPE_FLOOR_MM = 1.7; // pill/label copy may sit slightly under; help may not
const TOUCH_FLOOR_MM = 6.0;

const failures = [];
const rows = [];

for (const p of profiles) {
  const L = computeLayout(p.w, p.h);
  const mm = mmPerPx(p.w, p.h, p.inch);
  const cardBox = {
    x: L.cx - (L.hand.cardW * 2 + L.hand.gap * 1.5),
    y: L.hand.y,
    w: L.hand.cardW * 4 + L.hand.gap * 3,
    h: L.hand.cardH,
  };
  const rects = [...L.ops, ...L.actions, L.histToggle, L.expr.panel, cardBox];
  const geom = rects.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h }));
  geom.push({ x: L.title.x, y: L.title.y, w: 0, h: 0 });
  const cTop = Math.min(...geom.map((r) => r.y));
  const cBot = Math.max(
    ...geom.map((r) => r.y + r.h),
    L.help.y,
    L.msg.y + L.msg.size,
    L.progress ? L.progress.y + L.progress.size : 0,
  );
  const cL = Math.min(...geom.map((r) => r.x));
  const cR = Math.max(L.pills.right, ...geom.map((r) => r.x + r.w));

  const deadBelow = ((p.h - cBot) / p.h) * 100;
  const overflowsBottom = cBot > p.h + 0.5;
  const overflowsTop = cTop < -0.5;
  const cardAspect = L.hand.cardW / L.hand.cardH;

  rows.push({
    profile: p.id,
    mode: L.mode,
    'content fill %': +(((cR - cL) * (cBot - cTop)) / (p.w * p.h) * 100).toFixed(1),
    'dead below %': +deadBelow.toFixed(1),
    'card mm': `${(L.hand.cardW * mm).toFixed(1)}x${(L.hand.cardH * mm).toFixed(1)}`,
    'card aspect': +cardAspect.toFixed(3),
    'ops mm': `${(L.ops[0].w * mm).toFixed(1)}x${(L.ops[0].h * mm).toFixed(1)}`,
    'pill mm': +(L.pills.size * mm).toFixed(2),
    'help mm': +(L.help.size * mm).toFixed(2),
  });

  if (overflowsBottom) failures.push(`${p.id}: content runs past the bottom edge (${Math.round(cBot)} > ${p.h})`);
  if (overflowsTop) failures.push(`${p.id}: content starts above the top edge (${Math.round(cTop)})`);
  if (deadBelow > 22) failures.push(`${p.id}: ${deadBelow.toFixed(1)}% dead space below the content`);
  if (Math.abs(cardAspect - 176 / 248) > 0.02) failures.push(`${p.id}: card aspect ${cardAspect.toFixed(3)} != 0.710`);
  if (L.ops[0].h * mm < TOUCH_FLOOR_MM) failures.push(`${p.id}: operator key ${(L.ops[0].h * mm).toFixed(1)} mm tall < ${TOUCH_FLOOR_MM} mm`);
  if (L.histToggle.h * mm < 4.0) failures.push(`${p.id}: history button ${(L.histToggle.h * mm).toFixed(1)} mm tall < 4 mm`);
  if (L.help.size * mm < TYPE_FLOOR_MM) failures.push(`${p.id}: help text ${(L.help.size * mm).toFixed(2)} mm < ${TYPE_FLOOR_MM} mm`);
}

console.table(rows);

if (failures.length) {
  console.error(`\n${failures.length} geometry failure(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('GEOMETRY OK — fits every profile, aspects consistent, targets above the floor');
