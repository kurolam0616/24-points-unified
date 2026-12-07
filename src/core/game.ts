// Game state + controller — port of TSP game/game.py 1:1 (rules + 2026-08-19 scoring).
//
// Scoring (unchanged from TSP):
//   +2  first-try correct (solved, or correctly called unsolvable)
//   +1  correct after one mistake
//   +0  two mistakes -> the answer is revealed and the round auto-advances
//   streak bonus = streak length from the 2nd consecutive correct answer on
//   any mistake (including a false "no solution") resets the streak

import type { Card } from './cards.ts';
import { buildDeck } from './cards.ts';
import { ExpressionBuilder, type Op, type Paren } from './builder.ts';
import { evaluate, isTwentyFour } from './parser.ts';
import { hasSolution, solve } from './solver.ts';
import { mulberry32, shuffle, type Rng } from './rng.ts';
import { bonusStr } from './bonus.ts';

export const MAX_ROUNDS = 13;
export const SCORE_FIRST_TRY = 2;
export const SCORE_SECOND_TRY = 1;
export const MISTAKES_LIMIT = 2;
export const STREAK_BONUS_START = 2;

export const ADVANCE_FAST_MS = 700;
export const ADVANCE_REVEAL_MS = 2000;

export type MsgType = 'none' | 'success' | 'error' | 'info' | 'bonus';
export type HistType = 'c' | 'sn' | 'f';

export interface Message {
  key: string;
  fmt?: Record<string, string | number>;
  type: MsgType;
}

export interface HistoryEntry {
  round: number;
  expr: string;
  delta: number;
  type: HistType;
}

export class GameState {
  readonly deck: Card[];
  hand: Card[] = [];
  round = 0;
  mistakes = 0;
  score = 0;
  streak = 0;
  gameOver = false;
  history: HistoryEntry[] = [];

  constructor(rng: Rng, deck?: readonly Card[]) {
    if (deck) {
      this.deck = deck.slice();
    } else {
      this.deck = shuffle(buildDeck(), rng);
    }
    this.deal();
  }

  private deal(): void {
    this.hand = [];
    for (let i = 0; i < 4; i++) {
      const c = this.deck.pop();
      if (c) this.hand.push(c);
    }
    this.round++;
    this.mistakes = 0;
  }

  get remaining(): number {
    return this.deck.length;
  }

  nextRound(): void {
    if (this.deck.length === 0) this.gameOver = true;
    else this.deal();
  }

  /** [correct, skipped-as-unsolvable, failed] */
  getStats(): [number, number, number] {
    let c = 0;
    let sn = 0;
    let f = 0;
    for (const h of this.history) {
      if (h.type === 'c') c++;
      else if (h.type === 'sn') sn++;
      else f++;
    }
    return [c, sn, f];
  }
}

export class GameController {
  state: GameState;
  builder = new ExpressionBuilder();
  best: number;
  initialBest: number;
  locked = false;
  message: Message = { key: '', type: 'none' };
  revealSolution: string | null = null;
  advanceDelay = 0;
  lang: 'zh' | 'en' = 'zh';

  private rng: Rng;

  constructor(opts: { best?: number; seed?: number; deck?: readonly Card[] } = {}) {
    this.rng = mulberry32(opts.seed ?? (Date.now() >>> 0));
    this.state = new GameState(this.rng, opts.deck);
    this.best = opts.best ?? 0;
    this.initialBest = this.best;
  }

  get hand(): readonly Card[] {
    return this.state.hand;
  }

  // ── expression editing ──
  addCard(index: number): void {
    if (this.locked || this.state.gameOver) return;
    if (this.builder.usedCardIndices.has(index)) return;
    const card = this.state.hand[index];
    if (!card) return;
    this.builder.addCard(index, card);
  }

  addOperator(op: Op): void {
    if (this.locked || this.state.gameOver) return;
    this.builder.addOperator(op);
  }

  addParen(paren: Paren): void {
    if (this.locked || this.state.gameOver) return;
    this.builder.addParen(paren);
  }

  removeTokenAt(i: number): void {
    if (this.locked || this.state.gameOver) return;
    this.builder.removeAt(i);
  }

  undo(): void {
    if (this.locked || this.state.gameOver) return;
    this.builder.removeLast();
  }

  clear(): void {
    if (this.locked || this.state.gameOver) return;
    this.builder.clear();
  }

  // ── scoring ──
  private correctDelta(): { base: number; bonus: number; delta: number } {
    this.state.streak += 1;
    const base = this.state.mistakes === 0 ? SCORE_FIRST_TRY : SCORE_SECOND_TRY;
    const bonus = this.state.streak >= STREAK_BONUS_START ? this.state.streak : 0;
    const delta = base + bonus;
    this.state.score += delta;
    return { base, bonus, delta };
  }

  private handleWrong(key: string, fmt?: Record<string, string | number>): void {
    this.state.mistakes += 1;
    this.state.streak = 0;
    if (this.state.mistakes >= MISTAKES_LIMIT) {
      const sol = this.revealSolution ?? solve(this.state.hand.map((c) => c.rank)) ?? '?';
      this.revealSolution = sol;
      this.state.history.push({ round: this.state.round, expr: sol, delta: 0, type: 'f' });
      this.setMessage('reveal', 'info', { sol });
      this.builder.clear();
      this.locked = true;
      this.advanceDelay = ADVANCE_REVEAL_MS;
    } else {
      const left = MISTAKES_LIMIT - this.state.mistakes;
      this.setMessage(key, 'error', { ...fmt, left });
    }
  }

  // ── actions ──
  submit(): void {
    if (this.state.gameOver || this.locked) return;
    const v = this.builder.validate();
    if (!v.ok) {
      this.setMessage(v.err, 'error');
      return;
    }
    const result = evaluate(this.builder.exprStr);
    if (result === null) {
      this.setMessage('format', 'error');
      return;
    }
    if (isTwentyFour(result)) {
      const { base, bonus, delta } = this.correctDelta();
      const pretty = this.builder.displayStr;
      this.state.history.push({ round: this.state.round, expr: pretty, delta, type: 'c' });
      this.setMessage('correct', 'success', { expr: pretty, base, bonus_str: bonusStr(this.lang, bonus) });
      this.builder.clear();
      this.locked = true;
      this.advanceDelay = ADVANCE_FAST_MS;
    } else {
      this.handleWrong('wrong', { result: round3(result) });
    }
  }

  /** Claim the hand is unsolvable. Truly unsolvable = correct; solvable = one mistake. */
  skip(): void {
    if (this.state.gameOver || this.locked) return;
    const values = this.state.hand.map((c) => c.rank);
    if (hasSolution(values)) {
      this.handleWrong('has_sol');
      return;
    }
    const { base, bonus, delta } = this.correctDelta();
    this.state.history.push({ round: this.state.round, expr: '', delta, type: 'sn' });
    this.setMessage('no_sol_ok', 'bonus', { base, bonus_str: bonusStr(this.lang, bonus) });
    this.builder.clear();
    this.locked = true;
    this.advanceDelay = ADVANCE_FAST_MS;
  }

  /** Called by the view once advanceDelay has elapsed (or by a test directly). */
  advance(): void {
    this.advanceDelay = 0;
    this.locked = false;
    this.revealSolution = null;
    if (this.state.gameOver) return;
    if (this.state.remaining === 0 || this.state.round >= MAX_ROUNDS) {
      this.state.gameOver = true;
      if (this.state.score > this.best) this.best = this.state.score;
      this.message = { key: '', type: 'none' };
      return;
    }
    this.state.nextRound();
  }

  restart(): void {
    this.state = new GameState(this.rng);
    this.builder.clear();
    this.locked = false;
    this.revealSolution = null;
    this.message = { key: '', type: 'none' };
    this.advanceDelay = 0;
  }

  private setMessage(key: string, type: MsgType, fmt?: Record<string, string | number>): void {
    this.message = { key, type, ...(fmt ? { fmt } : {}) };
  }

  /** True when this game beat the score the player walked in with. */
  get isNewRecord(): boolean {
    return this.state.gameOver && this.state.score > this.initialBest;
  }
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
