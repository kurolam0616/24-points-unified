// Canvas drawing primitives — the look of the TSP build, redrawn for Canvas 2D.
// Colours are the Flutter theme the handheld build uses (constants.py: class C).

import type { Rect } from './layout.ts';

export const C = {
  bg: '#1a1a2e',
  bg2: '#16213e',
  gold: '#ffd54f',
  green: '#43a047',
  greenLt: '#81c784',
  red: '#ef5350',
  blue: '#64b5f6',
  orange: '#ffb74d',
  fg: '#e0e0e0',
  dim: '#888888',
  cardBg: '#f5f5f5',
  cardText: '#1e1e28',
  redSuit: '#d32f2f',
  blackSuit: '#282837',
  panel: '#1e1e3c',
  panelLine: '#50506e',
  pill: '#282846',
  pillStreak: '#46321a',
  btn: '#242442',
  slot: '#26263e',
} as const;

export type Align = 'left' | 'center' | 'right';
export type Baseline = 'top' | 'middle' | 'bottom';

const FAMILY = '"NotoTC", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';

export function font(size: number, bold = false): string {
  return `${bold ? '700' : '400'} ${Math.max(8, Math.round(size))}px ${FAMILY}`;
}

export interface TextOpts {
  size: number;
  color: string;
  x: number;
  y: number;
  align?: Align;
  baseline?: Baseline;
  bold?: boolean;
  maxWidth?: number;
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  opts: TextOpts,
): { w: number; h: number } {
  ctx.font = font(opts.size, opts.bold);
  ctx.fillStyle = opts.color;
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = opts.baseline ?? 'top';
  if (opts.maxWidth !== undefined) ctx.fillText(text, opts.x, opts.y, opts.maxWidth);
  else ctx.fillText(text, opts.x, opts.y);
  const m = ctx.measureText(text);
  return { w: m.width, h: opts.size };
}

export function measure(ctx: CanvasRenderingContext2D, text: string, size: number, bold = false): number {
  ctx.font = font(size, bold);
  return ctx.measureText(text).width;
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  radius: number,
): void {
  const rad = Math.max(0, Math.min(radius, Math.min(r.w, r.h) / 2));
  ctx.beginPath();
  ctx.moveTo(r.x + rad, r.y);
  ctx.lineTo(r.x + r.w - rad, r.y);
  ctx.quadraticCurveTo(r.x + r.w, r.y, r.x + r.w, r.y + rad);
  ctx.lineTo(r.x + r.w, r.y + r.h - rad);
  ctx.quadraticCurveTo(r.x + r.w, r.y + r.h, r.x + r.w - rad, r.y + r.h);
  ctx.lineTo(r.x + rad, r.y + r.h);
  ctx.quadraticCurveTo(r.x, r.y + r.h, r.x, r.y + r.h - rad);
  ctx.lineTo(r.x, r.y + rad);
  ctx.quadraticCurveTo(r.x, r.y, r.x + rad, r.y);
  ctx.closePath();
}

export function fillRound(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  radius: number,
  fill: string,
  stroke?: string,
  lineWidth = 1,
): void {
  roundRect(ctx, r, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/** TSP flash_color: hue cycling at 0.55 cycles/second. */
export function flashColor(t: number): string {
  const hue = ((t * 0.55 * 360) % 360 + 360) % 360;
  return hsl(hue, 0.85, 0.62);
}

function hsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
  };
  const to = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`;
}

/** Colour-cycling border + soft glow, the handheld's "this is selected" cue. */
export function drawFlashBorder(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  t: number,
  radius = 0,
  width = 4,
): void {
  const color = flashColor(t);
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.shadowColor = color;
  ctx.shadowBlur = width * 3;
  roundRect(ctx, r, radius);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  roundRect(ctx, inset(r, width / 2), radius);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

export function inset(r: Rect, d: number): Rect {
  return { x: r.x + d, y: r.y + d, w: r.w - d * 2, h: r.h - d * 2 };
}

export function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, C.bg);
  g.addColorStop(1, C.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function drawDim(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.fillRect(0, 0, w, h);
}

export interface CardOpts {
  rank: string;
  suit: string;
  red: boolean;
  used?: boolean;
  focused?: boolean;
  t: number;
}

export function drawCard(ctx: CanvasRenderingContext2D, r: Rect, o: CardOpts): void {
  const k = r.w / 176; // TSP sizes were tuned for a 176-wide card
  fillRound(ctx, r, 12 * k, C.cardBg, '#78788c', Math.max(1, 2 * k));
  if (o.focused) drawFlashBorder(ctx, r, o.t, 12 * k, Math.max(2, 4 * k));
  const suitColor = o.red ? C.redSuit : C.blackSuit;
  drawText(ctx, o.rank, { size: 34 * k * 1.02, color: C.cardText, x: r.x + 12 * k, y: r.y + 8 * k, bold: true });
  drawText(ctx, o.suit, { size: 24 * k, color: suitColor, x: r.x + 12 * k, y: r.y + 48 * k });
  drawText(ctx, o.suit, {
    size: 88 * k,
    color: suitColor,
    x: r.x + r.w / 2,
    y: r.y + r.h / 2 + 10 * k,
    align: 'center',
    baseline: 'middle',
  });
  if (o.used) {
    ctx.save();
    roundRect(ctx, r, 12 * k);
    ctx.fillStyle = 'rgba(26,26,46,0.46)';
    ctx.fill();
    ctx.restore();
    drawText(ctx, '✓', {
      size: 40 * k,
      color: C.gold,
      x: r.x + r.w / 2,
      y: r.y + r.h / 2,
      align: 'center',
      baseline: 'middle',
      bold: true,
    });
  }
}

export interface ChipOpts {
  text: string;
  isNum: boolean;
  suit?: string;
  focused?: boolean;
  t: number;
}

export function drawChip(ctx: CanvasRenderingContext2D, r: Rect, o: ChipOpts): void {
  const k = Math.min(1.6, r.h / 60);
  if (o.isNum) {
    fillRound(ctx, r, 8 * k, C.cardBg, '#78788c', 1);
    if (o.focused) drawFlashBorder(ctx, r, o.t, 8 * k, Math.max(2, 3 * k));
    const color = o.suit === '♥' || o.suit === '♦' ? C.redSuit : C.cardText;
    drawText(ctx, o.text, {
      size: 24 * k,
      color,
      x: r.x + r.w / 2,
      y: r.y + r.h / 2,
      align: 'center',
      baseline: 'middle',
      bold: true,
      maxWidth: r.w - 6,
    });
  } else {
    fillRound(ctx, r, 8 * k, '#282846', '#5a5a78', 1);
    if (o.focused) drawFlashBorder(ctx, r, o.t, 8 * k, Math.max(2, 3 * k));
    drawText(ctx, o.text, {
      size: 24 * k,
      color: C.fg,
      x: r.x + r.w / 2,
      y: r.y + r.h / 2,
      align: 'center',
      baseline: 'middle',
      bold: true,
    });
  }
}

export interface ButtonOpts {
  label: string;
  focused?: boolean;
  primary?: boolean;
  danger?: boolean;
  t: number;
  size: number;
}

export function drawButton(ctx: CanvasRenderingContext2D, r: Rect, o: ButtonOpts): void {
  const k = r.h / 56;
  const fill = o.primary ? C.green : o.danger ? '#3c1e26' : C.btn;
  fillRound(ctx, r, 10 * k, fill, '#6e6e8c', 1);
  if (o.focused) drawFlashBorder(ctx, r, o.t, 10 * k, Math.max(2, 3 * k));
  drawText(ctx, o.label, {
    size: o.size,
    color: o.primary ? '#ffffff' : C.fg,
    x: r.x + r.w / 2,
    y: r.y + r.h / 2,
    align: 'center',
    baseline: 'middle',
    bold: true,
    maxWidth: r.w - 8,
  });
}

export interface PillOpts {
  label: string;
  size: number;
  color: string;
  bg: string;
  bold?: boolean;
  h: number;
  minW?: number;
}

/** Width a pill will occupy, so the top bar can be composed before it is drawn. */
export function pillWidth(ctx: CanvasRenderingContext2D, o: PillOpts): number {
  const padX = o.size * 0.7;
  return Math.max(o.minW ?? 0, measure(ctx, o.label, o.size, o.bold ?? false) + padX * 2);
}

/** Pill used by the top bar (round / remaining / score / streak). Returns its rect. */
export function drawPill(ctx: CanvasRenderingContext2D, x: number, y: number, o: PillOpts): Rect {
  const w = pillWidth(ctx, o);
  const r: Rect = { x, y, w, h: o.h };
  fillRound(ctx, r, r.h / 2, o.bg);
  drawText(ctx, o.label, {
    size: o.size,
    color: o.color,
    x: r.x + w / 2,
    y: r.y + r.h / 2,
    align: 'center',
    baseline: 'middle',
    bold: o.bold ?? false,
  });
  return r;
}

/** Speaker icon (font-free, so it renders on every platform and language). */
export function drawSpeaker(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  muted: boolean,
  color: string,
  lineWidth = 2,
): void {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const k = Math.min(r.w, r.h) / 2;
  const base = cx - k * 0.55;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // cone
  ctx.beginPath();
  ctx.moveTo(base, cy - k * 0.18);
  ctx.lineTo(base + k * 0.34, cy - k * 0.18);
  ctx.lineTo(cx - k * 0.06, cy - k * 0.62);
  ctx.lineTo(cx - k * 0.06, cy + k * 0.62);
  ctx.lineTo(base + k * 0.34, cy + k * 0.18);
  ctx.lineTo(base, cy + k * 0.18);
  ctx.closePath();
  ctx.fill();

  if (muted) {
    // a single slash across the cone
    ctx.beginPath();
    ctx.moveTo(base + k * 0.15, cy + k * 0.55);
    ctx.lineTo(cx + k * 0.62, cy - k * 0.55);
    ctx.stroke();
  } else {
    // two arcs
    for (const [rr, a0] of [
      [k * 0.62, -0.9],
      [k * 0.95, -1.05],
    ] as const) {
      ctx.beginPath();
      ctx.arc(cx - k * 0.06, cy, rr, a0, -a0);
      ctx.stroke();
    }
  }
  ctx.restore();
}
