// Layout — two hand-tuned arrangements of the same TSP screen furniture.
//
// landscape: the handheld's native 1280x720 arrangement, numbers carried over
//            from the TSP build (cards 176x248, expr panel 840x96, ops 84x56...)
// portrait:  a 720x1280 arrangement for phones, same pieces, bigger touch targets
//
// Both keep their reference frame centred in whatever window it is given, so a
// 390x844 phone and a 1280x720 handheld both show the whole board with equal
// margins instead of content stuck to the top.
//
// Nothing in here knows about the game state; it only returns rectangles.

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
  scale: number; // reference units -> device pixels
  ox: number;
  oy: number;
  cx: number; // horizontal centre of the reference frame
  right: number; // right edge of the reference frame
  bottom: number; // bottom edge of the reference frame
  title: { x: number; y: number; size: number };
  pills: { right: number; y: number; size: number };
  hand: { labelY: number; y: number; cardW: number; cardH: number; gap: number };
  expr: { labelY: number; panel: Rect; chipH: number };
  ops: Rect[]; // 8: ( ) + − × ÷ undo clear
  opsSize: number;
  actions: Rect[]; // 2: submit, no_sol
  actionsSize: number;
  msg: { x: number; y: number; size: number };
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

  const ops: Rect[] = [];
  const opsTotal = 8 * 92;
  const opsX = (1280 - opsTotal) / 2;
  for (let i = 0; i < 8; i++) ops.push(R(opsX + i * 92, 500, 84, 56));

  const actW = 300;
  const actX = (1280 - (actW * 2 + 30)) / 2;
  const actions = [R(actX, 590, actW, 62), R(actX + actW + 30, 590, actW, 62)];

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
    pills: { right: X(1280 - 24), y: Y(22), size: 15 * s },
    hand: { labelY: Y(80), y: Y(96), cardW: 176 * s, cardH: 248 * s, gap: 26 * s },
    expr: { labelY: Y(364), panel: R(220, 372, 840, 96), chipH: 60 * s },
    ops,
    opsSize: 24 * s,
    actions,
    actionsSize: 24 * s,
    msg: { x: X(640), y: Y(668), size: 18 * s },
    histToggle: R(14, 720 - 44, 220, 34),
    help: { x: X(1280 - 24), y: Y(720 - 10), size: 14 * s },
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
      tagSize: 16 * s,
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
  // 720x1280 reference frame.
  const s = Math.min(w / 720, h / 1280);
  const ox = (w - 720 * s) / 2;
  const oy = (h - 1280 * s) / 2;
  const R = (x: number, y: number, rw: number, rh: number): Rect => ({
    x: ox + x * s,
    y: oy + y * s,
    w: rw * s,
    h: rh * s,
  });
  const Y = (v: number): number => oy + v * s;
  const X = (v: number): number => ox + v * s;

  const ops: Rect[] = [];
  const opsW = 155;
  const opsH = 84;
  const opsGap = 12;
  const opsX = (720 - (opsW * 4 + opsGap * 3)) / 2;
  for (let i = 0; i < 8; i++) {
    const r = Math.floor(i / 4);
    const c = i % 4;
    ops.push(R(opsX + c * (opsW + opsGap), 590 + r * (opsH + 12), opsW, opsH));
  }

  const actW = 320;
  const actX = (720 - (actW * 2 + 16)) / 2;
  const actions = [R(actX, 790, actW, 104), R(actX + actW + 16, 790, actW, 104)];

  return {
    mode: 'portrait',
    w,
    h,
    scale: s,
    ox,
    oy,
    cx: X(360),
    right: X(720),
    bottom: Y(1280),
    title: { x: X(24), y: Y(30), size: 30 * s },
    pills: { right: X(720 - 24), y: Y(32), size: 17 * s },
    hand: { labelY: Y(96), y: Y(120), cardW: 159 * s, cardH: 260 * s, gap: 12 * s },
    expr: { labelY: Y(420), panel: R(24, 430, 672, 130), chipH: 76 * s },
    ops,
    opsSize: 30 * s,
    actions,
    actionsSize: 30 * s,
    msg: { x: X(360), y: Y(940), size: 22 * s },
    histToggle: R(210, 990, 300, 60),
    help: { x: X(360), y: Y(1080), size: 16 * s },
    historyPanel: R(20, 150, 680, 980),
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
      tagSize: 20 * s,
      itemSize: 34 * s,
    },
    gameOver: {
      panel: R(40, 330, 640, 700),
      starY: Y(408),
      titleY: Y(478),
      scoreY: Y(570),
      recordY: Y(646),
      statsY: Y(700),
      statW: 148 * s,
      statH: 92 * s,
      statGap: 158 * s,
      buttons: [R(100, 850, 520, 92), R(100, 958, 520, 92)],
    },
  };
}

export function computeLayout(w: number, h: number): Layout {
  return w >= h ? landscape(w, h) : portrait(w, h);
}
