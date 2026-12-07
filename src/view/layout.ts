// Layout — two arrangements of the same TSP screen furniture.
//
// landscape: the handheld's native 1280x720 frame, aspect-locked (the TSP build's
//            own composition: cards 176x248, expr panel 840x96, 8 operator keys).
// portrait:  a 720-wide frame whose HEIGHT follows the phone's aspect, so a
//            390x844 phone is filled rather than letterboxed. Rows are anchored
//            to the 1280-tall composition and the surplus is distributed
//            downwards, which is where the dead band used to be.
//
// Type sizes and touch targets were raised after measuring mm on a 6.1" panel
// (see /workspace/05-shots/24points/measure_layout.mjs): pills 15 -> 18/20,
// help 14/16 -> 15/20, operator keys 56 -> 68/104 tall.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Mode = 'landscape' | 'portrait';

export interface MenuLayout {
  titleY: number;
  subY: number;
  tagY: number;
  bestY: number;
  itemY: number;
  itemH: number;
  itemW: number;
  itemGap: number;
  titleSize: number;
  subSize: number;
  tagSize: number;
  itemSize: number;
}

export interface Layout {
  mode: Mode;
  w: number;
  h: number;
  scale: number;
  ox: number;
  oy: number;
  cx: number;
  right: number;
  bottom: number;
  title: { x: number; y: number; size: number };
  pills: { right: number; y: number; size: number; h: number };
  hand: { labelY: number; y: number; cardW: number; cardH: number; gap: number };
  expr: { labelY: number; panel: Rect; chipH: number };
  ops: Rect[];
  opsSize: number;
  actions: Rect[];
  actionsSize: number;
  msg: { x: number; y: number; size: number };
  /** 13 markers for the 13 rounds; null when the band is too thin to hold them. */
  progress: { y: number; size: number; gap: number } | null;
  histToggle: Rect;
  help: { x: number; y: number; size: number };
  historyPanel: Rect;
  menu: MenuLayout;
  gameOver: {
    panel: Rect;
    starY: number;
    titleY: number;
    scoreY: number;
    recordY: number;
    statsY: number;
    statW: number;
    statH: number;
    statGap: number;
    buttons: Rect[];
  };
}

function landscape(w: number, h: number): Layout {
  const s = Math.min(w / 1280, h / 720);
  const ox = (w - 1280 * s) / 2;
  const oy = (h - 720 * s) / 2;
  const R = (x: number, y: number, rw: number, rh: number): Rect => ({
    x: ox + x * s,
    y: oy + y * s,
    w: rw * s,
    h: rh * s,
  });
  const Y = (v: number): number => oy + v * s;
  const X = (v: number): number => ox + v * s;

  // 8 keys: ( ) + − × ÷ undo clear — pitch 104 / width 96 after the fit probe
  // reported '◀ 撤銷' needing 42 px in a 41 px box at 844x390.
  const ops: Rect[] = [];
  const pitch = 104;
  const opsX = (1280 - 8 * pitch) / 2;
  for (let i = 0; i < 8; i++) ops.push(R(opsX + i * pitch, 492, 96, 68));

  const actW = 300;
  const actX = (1280 - (actW * 2 + 30)) / 2;
  const actions = [R(actX, 574, actW, 66), R(actX + actW + 30, 574, actW, 66)];

  return {
    mode: 'landscape',
    w,
    h,
    scale: s,
    ox,
    oy,
    cx: X(640),
    right: X(1280),
    bottom: Y(720),
    title: { x: X(24), y: Y(20), size: 26 * s },
    pills: { right: X(1280 - 24), y: Y(16), size: 21 * s, h: 38 * s },
    hand: { labelY: Y(80), y: Y(92), cardW: 176 * s, cardH: 248 * s, gap: 26 * s },
    expr: { labelY: Y(352), panel: R(220, 352, 840, 100), chipH: 66 * s },
    ops,
    opsSize: 25 * s,
    actions,
    actionsSize: 25 * s,
    msg: { x: X(640), y: Y(654), size: 22 * s },
    progress: null,
    histToggle: R(14, 662, 250, 46),
    help: { x: X(1280 - 24), y: Y(718), size: 20 * s },
    historyPanel: R(260, 80, 760, 560),
    menu: {
      titleY: Y(170),
      subY: Y(228),
      tagY: Y(272),
      bestY: Y(300),
      itemY: Y(380),
      itemH: 60 * s,
      itemW: 380 * s,
      itemGap: 78 * s,
      titleSize: 88 * s,
      subSize: 30 * s,
      tagSize: 17 * s,
      itemSize: 26 * s,
    },
    gameOver: {
      panel: R(310, 96, 660, 552),
      starY: Y(152),
      titleY: Y(212),
      scoreY: Y(288),
      recordY: Y(352),
      statsY: Y(384),
      statW: 146 * s,
      statH: 62 * s,
      statGap: 158 * s,
      buttons: [R(450, 476, 380, 56), R(450, 548, 380, 56)],
    },
  };
}

function portrait(w: number, h: number): Layout {
  const refW = 720;
  // The composition has a fixed minimum height; on a 4:3 tablet the SCALE gives
  // way before the layout does, otherwise the strip and help row fall off the
  // bottom (measured: content floor 1169 px on a 1024-tall viewport).
  const minRefH = 1150;
  const s = Math.min(w / refW, h / minRefH);
  const availH = h / s; // how many reference units the screen is tall
  const ox = (w - refW * s) / 2;

  const cardW = 159;
  const cardH = Math.round((cardW * 248) / 176); // 224, same aspect as landscape
  const opsW = 158;
  const opsH = 112;
  const opsGap = 12;
  const actH = 132;
  const histH = 84;
  const stripH = 22;

  const opsY = 552;
  const minimal = opsY + opsH * 2 + 12 + actH + 40 + histH + 40 + stripH + 40;
  const gaps = 4;
  // Surplus height is spent on a little breathing room (capped at 44 ref px);
  // whatever is left over is centred, so the screen never ends in a dead band.
  const g = Math.max(0, Math.min(26, (availH - 40 - minimal) / gaps));

  const actY = opsY + opsH * 2 + 12 + g;
  const msgY = actY + actH + 22 + g * 0.4;
  const histY = msgY + 30 + g * 0.5;
  const stripY = histY + histH + 24 + g * 0.5;
  const helpY = stripY + stripH + 20 + g * 0.5;
  const contentBottom = helpY + 6;
  const oy = Math.max(0, (h - contentBottom * s) / 2);

  const R = (x: number, y: number, rw: number, rh: number): Rect => ({
    x: ox + x * s,
    y: oy + y * s,
    w: rw * s,
    h: rh * s,
  });
  const Y = (v: number): number => oy + v * s;
  const X = (v: number): number => ox + v * s;

  const ops: Rect[] = [];
  const opsX = (refW - (opsW * 4 + opsGap * 3)) / 2;
  for (let i = 0; i < 8; i++) {
    const r = Math.floor(i / 4);
    const c = i % 4;
    ops.push(R(opsX + c * (opsW + opsGap), opsY + r * (opsH + 12), opsW, opsH));
  }

  const actW = 324;
  const actX = (refW - (actW * 2 + 16)) / 2;
  const actions = [R(actX, actY, actW, actH), R(actX + actW + 16, actY, actW, actH)];

  return {
    mode: 'portrait',
    w,
    h,
    scale: s,
    ox,
    oy,
    cx: X(360),
    right: X(720),
    bottom: Y(contentBottom),
    title: { x: X(24), y: Y(26), size: 30 * s },
    pills: { right: X(720 - 24), y: Y(22), size: 22 * s, h: 40 * s },
    hand: { labelY: Y(104), y: Y(128), cardW: cardW * s, cardH: cardH * s, gap: 12 * s },
    expr: { labelY: Y(384), panel: R(24, 386, 672, 138), chipH: 92 * s },
    ops,
    opsSize: 30 * s,
    actions,
    actionsSize: 30 * s,
    msg: { x: X(360), y: Y(msgY), size: 24 * s },
    progress: { y: Y(stripY), size: 20 * s, gap: 9 * s },
    histToggle: R(210, histY, 300, histH),
    help: { x: X(360), y: Y(helpY), size: 21 * s },
    historyPanel: R(20, 150, 680, Math.min(980, availH - 300)),
    menu: {
      titleY: Y(430),
      subY: Y(510),
      tagY: Y(566),
      bestY: Y(630),
      itemY: Y(790),
      itemH: 104 * s,
      itemW: 560 * s,
      itemGap: 128 * s,
      titleSize: 96 * s,
      subSize: 38 * s,
      tagSize: 21 * s,
      itemSize: 34 * s,
    },
    gameOver: {
      panel: R(40, 300, 640, 760),
      starY: Y(380),
      titleY: Y(450),
      scoreY: Y(540),
      recordY: Y(620),
      statsY: Y(672),
      statW: 148 * s,
      statH: 92 * s,
      statGap: 158 * s,
      buttons: [R(100, 830, 520, 92), R(100, 938, 520, 92)],
    },
  };
}

export function computeLayout(w: number, h: number): Layout {
  return w >= h ? landscape(w, h) : portrait(w, h);
}
