// The whole screen state machine: title → game → game over, plus the two
// modals. Ported from TSP game/screens.py, with pointer/touch added on top of
// the same row/column navigation the handheld uses.
//
// Rows (identical to TSP):
//   0 hand cards   1 expression tokens   2 operators   3 actions   4 history

import { GameController, MAX_ROUNDS, type MsgType } from '../core/game.ts';
import { isRed, rankDisplay, suitChar } from '../core/cards.ts';
import { fmtScore, tr } from '../core/i18n.ts';
import type { Lang } from '../core/i18n.ts';
import type { Layout, Rect } from './layout.ts';
import { computeLayout } from './layout.ts';
import {
  C,
  drawBackground,
  drawButton,
  drawCard,
  drawChip,
  drawDim,
  drawFlashBorder,
  drawPill,
  drawSpeaker,
  inset,
  pillWidth,
  drawText,
  fillRound,
  measure,
} from './draw.ts';
import type { Sound } from '../platform/audio.ts';
import type { Store } from '../platform/storage.ts';
import type { Action, Tap } from '../platform/input.ts';

const OPS_ROW = ['(', ')', '+', '−', '×', '÷', 'undo', 'clear'] as const;
const ACTIONS = ['submit', 'no_sol'] as const;
const ROWS = 5;

const MSG_COLOR: Record<MsgType, string | null> = {
  none: null,
  success: C.greenLt,
  error: C.red,
  info: C.blue,
  bonus: C.gold,
};

export interface Fit {
  id: string;
  text: string;
  need: number;
  have: number;
  ok: boolean;
}

interface HitArea {
  r: Rect;
  act: () => void;
}

export class App {
  private layout: Layout;
  private mode: 'title' | 'game' = 'title';
  private titleFocus = 0;
  private ctrl: GameController | null = null;
  private row = 0;
  private col = 0;
  private advanceTimer = 0;
  private historyOpen = false;
  private goFocus = 0;
  private hitAreas: HitArea[] = [];
  private timeMs = 0;
  private lang: Lang;
  private quitNotice = false;
  private collecting = false;
  private readonly coarsePointer =
    typeof globalThis.matchMedia === 'function' &&
    globalThis.matchMedia('(pointer: coarse)').matches;
  private roundStartMs = 0;
  private goArmedAt = 0;
  private fits: Fit[] = [];

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly store: Store,
    private readonly sound: Sound,
    w: number,
    h: number,
    private readonly seed?: number,
  ) {
    this.layout = computeLayout(w, h);
    this.lang = store.value.lang;
    this.sound.setMuted(store.value.muted);
  }

  resize(w: number, h: number): void {
    this.layout = computeLayout(w, h);
  }

  /**
   * Layout gate: redraw once with collection on and return every label whose
   * real rendered width was compared against the box it lives in. Used by
   * /workspace/05-shots/24points/measure_fit.mjs for zh *and* en.
   */
  fit(): Fit[] {
    this.collecting = true;
    this.fits = [];
    this.draw();
    this.collecting = false;
    const out = this.fits;
    this.fits = [];
    return out;
  }

  private noteFit(id: string, text: string, size: number, have: number, bold = false): void {
    if (!this.collecting) return;
    const need = measure(this.ctx, text, size, bold);
    this.fits.push({ id, text, need: Math.round(need), have: Math.round(have), ok: need <= have });
  }

  /** Read-only snapshot for the smoke test and for debugging. */
  snapshot(): Record<string, unknown> {
    const ctrl = this.ctrl;
    return {
      mode: this.mode,
      row: this.row,
      col: this.col,
      lang: this.lang,
      historyOpen: this.historyOpen,
      locked: ctrl?.locked ?? false,
      advanceDelay: ctrl?.advanceDelay ?? 0,
      round: ctrl?.state.round ?? 0,
      remaining: ctrl?.state.remaining ?? 52,
      score: ctrl?.state.score ?? 0,
      mistakes: ctrl?.state.mistakes ?? 0,
      streak: ctrl?.state.streak ?? 0,
      gameOver: ctrl?.state.gameOver ?? false,
      hand: ctrl ? ctrl.hand.map((c) => c.rank) : [],
      expr: ctrl ? ctrl.builder.list.map((t) => (t.kind === 'num' ? t.value : t.text)) : [],
      message: ctrl?.message.key ?? '',
    };
  }

  get layoutRef(): Layout {
    return this.layout;
  }

  // ── input ──
  update(dtMs: number, actions: Action[], taps: Tap[]): void {
    this.timeMs += dtMs;

    if (this.mode === 'title') {
      for (const a of actions) this.handleTitle(a);
    } else {
      for (const a of actions) this.handleGame(a);
      this.tickAdvance(dtMs);
    }

    // Taps are resolved against the areas drawn on the previous frame.
    if (taps.length) this.dispatchTaps(taps);
  }

  private tickAdvance(dtMs: number): void {
    const ctrl = this.ctrl;
    if (!ctrl) return;
    if (ctrl.locked && ctrl.advanceDelay > 0) {
      this.advanceTimer += dtMs;
      if (this.advanceTimer >= ctrl.advanceDelay) {
        ctrl.advance();
        this.advanceTimer = 0;
        this.row = 0;
        this.col = 0;
        this.roundStartMs = this.timeMs;
        if (ctrl.state.gameOver) this.onGameOver();
      }
    }
  }

  private dispatchTaps(taps: Tap[]): void {
    // Areas were cleared at the start of update(); use the ones recorded last draw.
    for (const tap of taps) {
      for (let i = this.hitAreas.length - 1; i >= 0; i--) {
        const area = this.hitAreas[i]!;
        if (inside(area.r, tap)) {
          area.act();
          break;
        }
      }
    }
  }

  private setLastHitAreas(areas: HitArea[]): void {
    this.hitAreas = areas;
  }

  // ── title ──
  private handleTitle(a: Action): void {
    if (a === 'up' || a === 'down') {
      this.titleFocus = (this.titleFocus + 1) % 2;
      this.sound.play('menu_move');
      return;
    }
    if (a === 'pause') {
      this.toggleLang();
      return;
    }
    if (a === 'clear') return; // Esc on the title does nothing in the web build
    if (a === 'confirm' || a === 'submit') {
      this.sound.play('confirm');
      if (this.titleFocus === 0) this.startGame();
      else this.quit();
    }
  }

  private startGame(): void {
    this.ctrl = new GameController({
      best: this.store.value.bestScore,
      ...(this.seed !== undefined ? { seed: this.seed } : {}),
    });
    this.ctrl.lang = this.lang;
    this.mode = 'game';
    this.row = 0;
    this.col = 0;
    this.advanceTimer = 0;
    this.historyOpen = false;
    this.goFocus = 0;
    this.roundStartMs = this.timeMs;
  }

  private quit(): void {
    // "離開" is the TSP quit item. A browser tab usually cannot close itself;
    // the desktop shell and the installed PWA window can.
    try {
      globalThis.close();
    } catch {
      /* ignore */
    }
    setTimeout(() => {
      this.mode = 'title';
      this.ctrl = null;
      this.quitNotice = true;
    }, 120);
  }

  // ── game ──
  private handleGame(a: Action): void {
    const ctrl = this.ctrl;
    if (!ctrl) return;

    if (ctrl.state.gameOver) {
      this.handleGameOver(a);
      return;
    }
    if (a === 'mute') {
      this.toggleMute();
      return;
    }
    if (ctrl.locked) return;

    if (a === 'up' || a === 'down' || a === 'left' || a === 'right') {
      if (a === 'up') this.row = (this.row - 1 + ROWS) % ROWS;
      else if (a === 'down') this.row = (this.row + 1) % ROWS;
      else if (a === 'left') this.col -= 1;
      else this.col += 1;
      if (a === 'up' || a === 'down') this.col = 0;
      this.wrapCol();
      this.sound.play('menu_move');
      return;
    }
    if (a === 'pause') {
      this.toggleLang();
      return;
    }
    if (a === 'confirm') {
      this.activate();
      return;
    }
    if (a === 'back' || a === 'undo') {
      ctrl.undo();
      this.sound.play('cancel');
      return;
    }
    if (a === 'remove' || a === 'clear') {
      if (this.row === 1 && ctrl.builder.length > 0) {
        ctrl.removeTokenAt(this.col);
        this.wrapCol();
      } else {
        ctrl.clear();
      }
      this.sound.play('cancel');
      return;
    }
    if (a === 'submit') {
      ctrl.submit();
      this.playResultSound();
    }
  }

  /** Touch devices get tap words; mouse/keyboard get key names. */
  private hintKey(): 'help_touch' | 'help_kb' {
    if (this.coarsePointer) return 'help_touch';
    return 'help_kb';
  }

  private wrapCol(): void {
    const n = this.rowLen();
    this.col = n === 0 ? 0 : ((this.col % n) + n) % n;
  }

  private rowLen(): number {
    const ctrl = this.ctrl;
    if (!ctrl) return 0;
    if (this.row === 0) return ctrl.hand.length;
    if (this.row === 1) return ctrl.builder.length;
    if (this.row === 2) return OPS_ROW.length;
    if (this.row === 3) return ACTIONS.length;
    return 1;
  }

  private activate(): void {
    const ctrl = this.ctrl;
    if (!ctrl) return;
    if (this.row === 4) {
      this.historyOpen = !this.historyOpen;
      this.sound.play('menu_move');
      return;
    }
    if (this.row === 0) {
      if (this.col < ctrl.hand.length) {
        ctrl.addCard(this.col);
        this.sound.play('confirm');
      }
      return;
    }
    if (this.row === 1) {
      // TSP left A dead on this row. A visible no-response reads as a frozen
      // game, so confirm removes the focused token here — the same thing a tap
      // does, and what X/Esc already did.
      if (ctrl.builder.length > 0) {
        ctrl.removeTokenAt(this.col);
        this.wrapCol();
        this.sound.play('cancel');
      }
      return;
    }
    if (this.row === 2) {
      const op = OPS_ROW[this.col];
      if (op === 'undo') {
        ctrl.undo();
        this.sound.play('cancel');
      } else if (op === 'clear') {
        ctrl.clear();
        this.sound.play('cancel');
      } else if (op === '(' || op === ')') {
        ctrl.addParen(op);
        this.sound.play('confirm');
      } else {
        ctrl.addOperator(op as '+' | '−' | '×' | '÷');
        this.sound.play('confirm');
      }
      return;
    }
    if (ACTIONS[this.col] !== 'submit') ctrl.skip();
    else ctrl.submit();
    this.playResultSound();
  }

  private playResultSound(): void {
    const ctrl = this.ctrl;
    if (!ctrl) return;
    const st = ctrl.state;
    if (ctrl.locked) {
      if (st.mistakes >= 2) this.sound.play('reveal');
      else if (st.history.at(-1)?.type === 'sn') this.sound.play('no_sol');
      else this.sound.play('correct');
    } else {
      this.sound.play('wrong');
    }
  }

  private onGameOver(): void {
    const ctrl = this.ctrl;
    if (!ctrl) return;
    this.goArmedAt = this.timeMs + 350;
    const isNew = this.store.recordBest(ctrl.state.score);
    if (isNew) this.sound.play('new_best');
    else this.sound.play('game_over');
  }

  private handleGameOver(a: Action): void {
    if (this.timeMs < this.goArmedAt) return; // swallow the tail of the last press
    if (a === 'up' || a === 'down') {
      this.goFocus = (this.goFocus + 1) % 2;
      this.sound.play('menu_move');
      return;
    }
    if (a === 'confirm' || a === 'submit') {
      this.sound.play('confirm');
      if (this.goFocus === 0) this.startGame();
      else this.quit();
      return;
    }
    if (a === 'back') this.startGame();
  }

  private toggleLang(): void {
    this.lang = this.lang === 'zh' ? 'en' : 'zh';
    this.store.update({ lang: this.lang });
    if (this.ctrl) this.ctrl.lang = this.lang;
    this.sound.play('menu_move');
  }

  private toggleMute(): void {
    const muted = !this.store.value.muted;
    this.store.update({ muted });
    this.sound.setMuted(muted);
    this.sound.play(muted ? 'cancel' : 'confirm');
  }

  // ── draw ──
  draw(): void {
    this.hitAreas = [];
    const { w, h } = this.layout;
    drawBackground(this.ctx, w, h);
    if (this.mode === 'title') this.drawTitle();
    else this.drawGame();
  }

  private drawTitle(): void {
    const L = this.layout;
    const cx = L.cx;
    const m = L.menu;
    const areas: HitArea[] = [];

    drawText(this.ctx, `★ ${tr(this.lang, 'title')}`, {
      size: m.titleSize,
      color: C.gold,
      x: cx,
      y: m.titleY,
      align: 'center',
      baseline: 'middle',
      bold: true,
    });
    drawText(this.ctx, tr(this.lang, 'subtitle'), {
      size: m.subSize,
      color: C.red,
      x: cx,
      y: m.subY,
      align: 'center',
      baseline: 'middle',
      bold: true,
    });
    this.noteFit('tagline', tr(this.lang, 'tagline'), m.tagSize, L.w - 48);
    drawText(this.ctx, tr(this.lang, 'tagline'), {
      size: m.tagSize,
      color: '#a0a0b4',
      x: cx,
      y: m.tagY,
      align: 'center',
      baseline: 'middle',
      maxWidth: L.w - 48,
    });

    const best = this.store.value.bestScore;
    if (best > 0) {
      const label = tr(this.lang, 'best', { score: fmtScore(best) });
      const w = measure(this.ctx, label, m.itemSize * 0.7, true) + 44;
      const r: Rect = { x: cx - w / 2, y: m.bestY, w, h: m.itemH * 0.72 };
      fillRound(this.ctx, r, r.h / 2, '#3c3214', C.gold, 1);
      drawText(this.ctx, label, {
        size: m.itemSize * 0.7,
        color: C.gold,
        x: cx,
        y: r.y + r.h / 2,
        align: 'center',
        baseline: 'middle',
        bold: true,
      });
    }

    const items = [tr(this.lang, 'start'), tr(this.lang, 'quit')];
    items.forEach((label, i) => this.noteFit(`menu:${i}`, label, m.itemSize, m.itemW, true));
    items.forEach((label, i) => {
      const r: Rect = { x: cx - m.itemW / 2, y: m.itemY + i * m.itemGap, w: m.itemW, h: m.itemH };
      const focused = i === this.titleFocus;
      fillRound(this.ctx, r, 14, focused ? '#26264e' : C.btn, focused ? undefined : '#5a5a78', 1);
      if (focused) {
        drawFlashBorder(this.ctx, r, this.timeMs / 1000, 14, 4);
        drawText(this.ctx, '▶', {
          size: m.itemSize,
          color: C.gold,
          x: r.x + m.itemSize,
          y: r.y + r.h / 2,
          align: 'center',
          baseline: 'middle',
          bold: true,
        });
      }
      drawText(this.ctx, label, {
        size: m.itemSize,
        color: focused ? C.fg : C.dim,
        x: cx,
        y: r.y + r.h / 2,
        align: 'center',
        baseline: 'middle',
        bold: focused,
      });
      areas.push({
        r,
        act: () => {
          this.titleFocus = i;
          this.sound.play('confirm');
          if (i === 0) this.startGame();
        },
      });
    });

    const langLabel = `${tr(this.lang, 'lang_label')} ${this.lang === 'zh' ? '中文' : 'English'}`;
    const langSize = m.tagSize * 0.95;
    const langW = measure(this.ctx, langLabel, langSize) + 32;
    const langR: Rect = { x: cx - langW / 2, y: L.bottom - m.itemGap * 0.9, w: langW, h: langSize * 2.1 };
    fillRound(this.ctx, langR, langR.h / 2, C.pill, '#5a5a78', 1);
    drawText(this.ctx, langLabel, {
      size: langSize,
      color: '#9a9ab0',
      x: cx,
      y: langR.y + langR.h / 2,
      align: 'center',
      baseline: 'middle',
    });
    areas.push({ r: langR, act: () => this.toggleLang() });

    this.noteFit('help:title', tr(this.lang, this.hintKey()), m.tagSize * 0.9, L.w - 40);
    drawText(this.ctx, tr(this.lang, this.hintKey()), {
      size: m.tagSize * 0.9,
      color: '#78788c',
      x: cx,
      y: L.bottom - m.itemGap * 0.9 - langR.h - m.tagSize * 1.4,
      align: 'center',
      baseline: 'middle',
      maxWidth: L.w - 40,
    });

    if (this.quitNotice) {
      drawText(this.ctx, tr(this.lang, 'quit_hint'), {
        size: m.tagSize,
        color: C.orange,
        x: cx,
        y: m.itemY - m.tagSize * 1.6,
        align: 'center',
        baseline: 'middle',
      });
    }

    if (!this.store.isPersistent) {
      drawText(this.ctx, '⚠ storage unavailable — score not saved', {
        size: m.tagSize * 0.85,
        color: C.orange,
        x: cx,
        y: L.bottom - m.tagSize * 2.4,
        align: 'center',
        baseline: 'middle',
      });
    }

    this.setLastHitAreas(areas);
  }

  private drawGame(): void {
    const ctrl = this.ctrl;
    if (!ctrl) return;
    const L = this.layout;
    const ctx = this.ctx;
    const t = this.timeMs / 1000;
    const areas: HitArea[] = [];
    const st = ctrl.state;

    // ── top bar ──
    drawText(ctx, `★ ${tr(this.lang, 'title')}`, {
      size: L.title.size,
      color: C.gold,
      x: L.title.x,
      y: L.title.y,
      bold: true,
    });

    // Right-to-left: score, remaining, round, streak, then the two controls.
    // Each numeric field carries a minimum width so a 3rd digit cannot shove
    // the whole bar sideways — measured jitter, not a guess.
    const size = L.pills.size;
    const numMin = (measure(ctx, '0,000', size) + size * 1.4) | 0;
    type Def = { id: string; opts: { label: string; color: string; bg: string; bold?: boolean; minW?: number } };
    const defs: Def[] = [
      { id: 'score', opts: { label: tr(this.lang, 'score', { n: fmtScore(st.score) }), color: C.fg, bg: C.pill, minW: numMin } },
      { id: 'remaining', opts: { label: tr(this.lang, 'remaining', { n: st.remaining }), color: C.fg, bg: C.pill, minW: numMin * 0.8 } },
      { id: 'round', opts: { label: tr(this.lang, 'round', { r: st.round, max: MAX_ROUNDS }), color: C.fg, bg: C.pill, minW: numMin * 1.1 } },
    ];
    if (st.streak >= 2) {
      defs.unshift({ id: 'streak', opts: { label: tr(this.lang, 'streak', { n: st.streak }), color: C.orange, bg: C.pillStreak, bold: true } });
    }

    const titleW = measure(ctx, `★ ${tr(this.lang, 'title')}`, L.title.size, true);
    const ctrlW = L.pills.h * 1.15;
    const gap = size * 0.55;
    const available = L.pills.right - (L.title.x + titleW + size) - (ctrlW * 2 + gap * 2);
    const widthOf = (d: Def): number => pillWidth(ctx, { ...d.opts, size, h: L.pills.h });
    // Drop the least load-bearing pills until the row fits (portrait is narrow).
    while (defs.reduce((a, d) => a + widthOf(d) + gap, 0) > available && defs.length > 1) {
      const dropIdx = defs.findIndex((d) => d.id === 'remaining');
      if (dropIdx >= 0) defs.splice(dropIdx, 1);
      else break;
    }

    let px = L.pills.right;
    for (const d of defs) {
      const w = widthOf(d);
      px -= w;
      drawPill(ctx, px, L.pills.y, { ...d.opts, size, h: L.pills.h });
      px -= gap;
    }

    // Two icon controls: language and sound. Both stateful, both tappable.
    const muteRect: Rect = { x: px - ctrlW, y: L.pills.y, w: ctrlW, h: L.pills.h };
    fillRound(ctx, muteRect, L.pills.h / 2, this.store.value.muted ? '#3a2230' : C.pill);
    drawSpeaker(
      ctx,
      inset(muteRect, L.pills.h * 0.26),
      this.store.value.muted,
      this.store.value.muted ? C.red : C.fg,
      Math.max(1.2, L.pills.h * 0.06),
    );
    areas.push({ r: muteRect, act: () => this.toggleMute() });

    const langW = L.pills.h * 1.5;
    const langRect: Rect = { x: muteRect.x - gap - langW, y: L.pills.y, w: langW, h: L.pills.h };
    fillRound(ctx, langRect, L.pills.h / 2, C.pill);
    drawText(ctx, this.lang === 'zh' ? '中' : 'EN', {
      size: size * 0.92,
      color: C.fg,
      x: langRect.x + langRect.w / 2,
      y: langRect.y + langRect.h / 2,
      align: 'center',
      baseline: 'middle',
      bold: true,
    });
    areas.push({ r: langRect, act: () => this.toggleLang() });

    // ── hand ──
    const hud = L.hand;
    this.noteFit('hand-label', tr(this.lang, 'hand_label'), L.pills.size * 0.92, L.w - 40);
    drawText(ctx, tr(this.lang, 'hand_label'), {
      size: L.pills.size * 0.92,
      color: '#9696aa',
      x: L.cx,
      y: hud.labelY,
      align: 'center',
      baseline: 'bottom',
    });
    const totalW = ctrl.hand.length * hud.cardW + (ctrl.hand.length - 1) * hud.gap;
    const hx = (L.w - totalW) / 2;
    const dealAge = this.timeMs - this.roundStartMs;
    ctrl.hand.forEach((card, i) => {
      // stagger 1:5 so the four cards arrive left to right
      const p = Math.max(0, Math.min(1, (dealAge - i * 30) / 160));
      const ease = 1 - (1 - p) * (1 - p);
      const r: Rect = {
        x: hx + i * (hud.cardW + hud.gap),
        y: hud.y - (1 - ease) * hud.cardH * 0.12,
        w: hud.cardW,
        h: hud.cardH,
      };
      if (p < 1) {
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.65 * ease;
        drawCard(ctx, r, {
          rank: rankDisplay(card.rank),
          suit: suitChar(card.suit),
          red: isRed(card),
          used: ctrl.builder.usedCardIndices.has(i),
          focused: this.row === 0 && this.col === i && !ctrl.locked,
          t,
        });
        ctx.restore();
      } else {
        drawCard(ctx, r, {
          rank: rankDisplay(card.rank),
          suit: suitChar(card.suit),
          red: isRed(card),
          used: ctrl.builder.usedCardIndices.has(i),
          focused: this.row === 0 && this.col === i && !ctrl.locked,
          t,
        });
      }
      areas.push({
        r: { x: r.x, y: hud.y, w: r.w, h: r.h },
        act: () => {
          this.row = 0;
          this.col = i;
          this.activate();
        },
      });
    });

    // ── expression ──
    const ep = L.expr.panel;
    fillRound(ctx, ep, 12, '#1e1e3c', C.panelLine, 1);
    const tokens = ctrl.builder.list;
    if (tokens.length === 0) {
      drawText(ctx, tr(this.lang, this.coarsePointer ? 'expr_empty' : 'expr_empty_kb'), {
        size: L.pills.size,
        color: '#6e6e86',
        x: ep.x + ep.w / 2,
        y: ep.y + ep.h / 2,
        align: 'center',
        baseline: 'middle',
      });
    } else {
      // TSP shrinks the chips so the expression always stays on one line.
      const gap = Math.max(4, 8 * L.scale);
      const maxW = ep.w - 30;
      let chipW = L.expr.chipH * 1.07;
      if (tokens.length * chipW + (tokens.length - 1) * gap > maxW) {
        chipW = Math.max(44 * L.scale, (maxW - (tokens.length - 1) * gap) / tokens.length);
      }
      let x = ep.x + 15;
      const y = ep.y + ep.h / 2 - L.expr.chipH / 2;
      tokens.forEach((tok, i) => {
        const r: Rect = { x, y, w: chipW, h: L.expr.chipH };
        drawChip(ctx, r, {
          text: tok.kind === 'num' ? tok.display : tok.text,
          isNum: tok.kind === 'num',
          ...(tok.kind === 'num' ? { suit: tok.suit } : {}),
          focused: this.row === 1 && this.col === i && !ctrl.locked,
          t,
        });
        const index = i;
        areas.push({
          r,
          act: () => {
            this.row = 1;
            this.col = index;
            ctrl.removeTokenAt(index);
            this.wrapCol();
            this.sound.play('cancel');
          },
        });
        x += chipW + gap;
      });
    }

    // ── operators ──
    OPS_ROW.forEach((op, i) => {
      const r = L.ops[i]!;
      const label = op === 'undo' ? tr(this.lang, 'undo') : op === 'clear' ? tr(this.lang, 'clear') : op;
      this.noteFit(`op:${op}`, label, L.opsSize, r.w - 8, true);
      drawButton(ctx, r, {
        label,
        focused: this.row === 2 && this.col === i && !ctrl.locked,
        danger: op === 'undo' || op === 'clear',
        t,
        size: L.opsSize,
      });
      areas.push({
        r,
        act: () => {
          this.row = 2;
          this.col = i;
          this.activate();
        },
      });
    });

    // ── actions ──
    ACTIONS.forEach((act, i) => {
      const r = L.actions[i]!;
      const actLabel = act === 'submit' ? tr(this.lang, 'submit') : tr(this.lang, 'no_sol');
      this.noteFit(`action:${act}`, actLabel, L.actionsSize, r.w - 8, true);
      drawButton(ctx, r, {
        label: actLabel,
        focused: this.row === 3 && this.col === i && !ctrl.locked,
        primary: act === 'submit',
        t,
        size: L.actionsSize,
      });
      areas.push({
        r,
        act: () => {
          this.row = 3;
          this.col = i;
          this.activate();
        },
      });
    });

    // ── message ──
    if (ctrl.message.key) {
      const color = MSG_COLOR[ctrl.message.type];
      if (color) {
        const text = tr(this.lang, ctrl.message.key, ctrl.message.fmt);
        drawText(ctx, text, {
          size: L.msg.size,
          color,
          x: L.msg.x,
          y: L.msg.y,
          align: 'center',
          baseline: 'middle',
          bold: true,
          maxWidth: L.w - 40,
        });
      }
    }

    // A phone held sideways is the tightest target layout; say so once, quietly.
    if (this.coarsePointer && L.mode === 'landscape' && !st.gameOver) {
      drawText(ctx, tr(this.lang, 'rotate_hint'), {
        size: L.help.size * 0.92,
        color: C.orange,
        x: L.help.x,
        y: L.help.y - L.help.size * 1.5,
        align: 'right',
        baseline: 'bottom',
      });
    }

    // ── 13-round strip: what is done, what went wrong, where we are ──
    if (L.progress) {
      const dot = L.progress.size;
      const gap = L.progress.gap;
      const total = MAX_ROUNDS * dot + (MAX_ROUNDS - 1) * gap;
      const outcome = new Map<number, string>();
      for (const h of st.history) outcome.set(h.round, h.type);
      for (let i = 1; i <= MAX_ROUNDS; i++) {
        const x = L.cx - total / 2 + (i - 1) * (dot + gap);
        const r: Rect = { x, y: L.progress.y, w: dot, h: dot };
        const result = outcome.get(i);
        const isCurrent = i === st.round && !st.gameOver;
        if (result === 'f') fillRound(ctx, r, dot * 0.3, '#6b2430');
        else if (result) fillRound(ctx, r, dot * 0.3, C.gold);
        else fillRound(ctx, r, dot * 0.3, '#2c2c48');
        if (isCurrent) drawFlashBorder(ctx, r, t, dot * 0.3, Math.max(1.5, dot * 0.12));
      }
    }

    // ── history toggle + help ──
    const hr = L.histToggle;
    const histFocused = this.row === 4 && !ctrl.locked;
    fillRound(ctx, hr, 8, '#22223e', '#6e6e8c', 1);
    if (histFocused) drawFlashBorder(ctx, hr, t, 8, 2);
    this.noteFit('hist-toggle', tr(this.lang, this.historyOpen ? 'history_open' : 'history'), hr.h * 0.44, hr.w - 8, true);
    drawText(ctx, tr(this.lang, this.historyOpen ? 'history_open' : 'history'), {
      size: hr.h * 0.44,
      color: histFocused ? C.fg : C.dim,
      x: hr.x + hr.w / 2,
      y: hr.y + hr.h / 2,
      align: 'center',
      baseline: 'middle',
      bold: histFocused,
    });
    areas.push({
      r: hr,
      act: () => {
        this.row = 4;
        this.historyOpen = !this.historyOpen;
        this.sound.play('menu_move');
      },
    });

    const helpText = tr(this.lang, this.hintKey());
    this.noteFit('help:game', helpText, L.help.size, L.w - 40);
    drawText(ctx, helpText, {
      size: L.help.size,
      color: '#78788c',
      x: L.help.x,
      y: L.help.y,
      align: L.mode === 'portrait' || this.coarsePointer ? 'center' : 'right',
      baseline: 'bottom',
      maxWidth: L.w - 40,
    });

    if (this.historyOpen && !st.gameOver) this.drawHistory(areas);
    if (st.gameOver) this.drawGameOver(areas);

    this.setLastHitAreas(areas);
  }

  private drawHistory(areas: HitArea[]): void {
    const ctrl = this.ctrl;
    if (!ctrl) return;
    const L = this.layout;
    const ctx = this.ctx;
    const p = L.historyPanel;
    drawDim(ctx, L.w, L.h);
    fillRound(ctx, p, 14, '#181832', '#6e6e8c', 2);
    drawText(ctx, tr(this.lang, 'history_open'), {
      size: 20 * L.scale,
      color: C.gold,
      x: p.x + p.w / 2,
      y: p.y + 28 * L.scale,
      align: 'center',
      baseline: 'middle',
      bold: true,
    });
    const rows = ctrl.state.history.slice(-13).reverse();
    const lineH = (p.h - 120 * L.scale) / 13;
    if (rows.length === 0) {
      drawText(ctx, tr(this.lang, 'history_empty'), {
        size: 16 * L.scale,
        color: C.dim,
        x: p.x + p.w / 2,
        y: p.y + p.h / 2,
        align: 'center',
        baseline: 'middle',
      });
    }
    rows.forEach((entry, i) => {
      const color = entry.type === 'f' ? C.dim : C.greenLt;
      const mark = entry.type === 'c' ? '✓' : entry.type === 'sn' ? '◎' : '◆';
      const y = p.y + 60 * L.scale + i * lineH;
      drawText(ctx, `${mark} R${entry.round}  ${entry.expr || '—'}`, {
        size: 15 * L.scale,
        color,
        x: p.x + 30 * L.scale,
        y,
        baseline: 'top',
        maxWidth: p.w - 140 * L.scale,
      });
      if (entry.delta > 0) {
        drawText(ctx, `+${entry.delta}`, {
          size: 15 * L.scale,
          color,
          x: p.x + p.w - 30 * L.scale,
          y,
          align: 'right',
          baseline: 'top',
          bold: true,
        });
      }
    });
    const closeR: Rect = { x: p.x + p.w / 2 - 90 * L.scale, y: p.y + p.h - 48 * L.scale, w: 180 * L.scale, h: 34 * L.scale };
    fillRound(ctx, closeR, 8, C.btn, '#6e6e8c', 1);
    drawText(ctx, tr(this.lang, 'back_title'), {
      size: 15 * L.scale,
      color: C.dim,
      x: closeR.x + closeR.w / 2,
      y: closeR.y + closeR.h / 2,
      align: 'center',
      baseline: 'middle',
    });
    areas.push({
      r: closeR,
      act: () => {
        this.historyOpen = false;
      },
    });
  }

  private drawGameOver(areas: HitArea[]): void {
    const ctrl = this.ctrl;
    if (!ctrl) return;
    const L = this.layout;
    const ctx = this.ctx;
    const g = L.gameOver;
    const t = this.timeMs / 1000;
    const s = L.scale;
    drawDim(ctx, L.w, L.h);
    fillRound(ctx, g.panel, 18, '#14142a', C.gold, Math.max(1, 2 * s));

    drawText(ctx, '★', {
      size: 72 * s,
      color: C.gold,
      x: L.cx,
      y: g.starY,
      align: 'center',
      baseline: 'middle',
    });
    drawText(ctx, tr(this.lang, 'game_over_title'), {
      size: 34 * s,
      color: C.gold,
      x: L.cx,
      y: g.titleY,
      align: 'center',
      baseline: 'middle',
      bold: true,
      maxWidth: L.w - 40,
    });
    drawText(ctx, fmtScore(ctrl.state.score), {
      size: 96 * s,
      color: C.gold,
      x: L.cx,
      y: g.scoreY,
      align: 'center',
      baseline: 'middle',
      bold: true,
    });
    const isNew = ctrl.state.score > ctrl.initialBest;
    drawText(ctx, isNew ? tr(this.lang, 'new_record') : tr(this.lang, 'best_line', { best: ctrl.best }), {
      size: 20 * s,
      color: isNew ? C.gold : '#aaaaa8',
      x: L.cx,
      y: g.recordY,
      align: 'center',
      baseline: 'middle',
      bold: isNew,
    });

    const [correct, skipped, failed] = ctrl.state.getStats();
    const stats: [string, number][] = [
      [tr(this.lang, 'stat_correct'), correct],
      [tr(this.lang, 'stat_skip'), skipped],
      [tr(this.lang, 'stat_fail'), failed],
      [tr(this.lang, 'best_line', { best: ctrl.best }), ctrl.best],
    ];
    const totalW = stats.length * g.statGap;
    const x0 = (L.w - totalW) / 2;
    stats.forEach(([label, val], i) => {
      const r: Rect = { x: x0 + i * g.statGap + (g.statGap - g.statW) / 2, y: g.statsY, w: g.statW, h: g.statH };
      fillRound(ctx, r, 10, C.pill);
      this.noteFit(`stat:${i}`, label, 12 * s, g.statW - 6);
      drawText(ctx, String(val), {
        size: 22 * s,
        color: C.fg,
        x: r.x + r.w / 2,
        y: r.y + r.h * 0.32,
        align: 'center',
        baseline: 'middle',
        bold: true,
      });
      drawText(ctx, label, {
        size: 12 * s,
        color: C.dim,
        x: r.x + r.w / 2,
        y: r.y + r.h * 0.74,
        align: 'center',
        baseline: 'middle',
        maxWidth: r.w - 6,
      });
    });

    const labels = [tr(this.lang, 'restart'), tr(this.lang, 'back_title')];
    labels.forEach((label, i) => {
      const r = g.buttons[i]!;
      this.noteFit(`over:${i}`, label, 22 * s, r.w - 8, true);
      const sel = i === this.goFocus;
      fillRound(ctx, r, 14, i === 0 && sel ? C.green : C.btn, sel ? undefined : '#5a5a78', 1);
      if (sel) drawFlashBorder(ctx, r, t, 14, 4);
      drawText(ctx, label, {
        size: 22 * s,
        color: sel ? '#ffffff' : C.dim,
        x: r.x + r.w / 2,
        y: r.y + r.h / 2,
        align: 'center',
        baseline: 'middle',
        bold: sel,
      });
      areas.push({
        r,
        act: () => {
          this.goFocus = i;
          this.sound.play('confirm');
          if (i === 0) this.startGame();
          else this.quit();
        },
      });
    });
  }
}

function inside(r: Rect, p: Tap): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

