// Expression builder — port of TSP game/builder.py (ExpressionBuilder 1:1).
//
// Tokens are either a card (number with suit) or a string operator/paren.
// validate() enforces: at least one number, all four cards used, an operator
// between two numbers, balanced parens and no `-(`/`2(`-style adjacency errors.

import type { Card } from './cards.ts';
import { display, suitChar, value } from './cards.ts';

export const OPS = ['+', '−', '×', '÷'] as const;
export type Op = (typeof OPS)[number];
export type Paren = '(' | ')';

export interface NumToken {
  readonly kind: 'num';
  readonly cardIndex: number;
  readonly value: number;
  readonly display: string;
  readonly suit: string;
  readonly red: boolean;
}

export interface StrToken {
  readonly kind: 'str';
  readonly text: string;
}

export type Token = NumToken | StrToken;

export type ValidateError =
  | 'no_number'
  | 'need_1'
  | 'need_2'
  | 'need_3'
  | 'num_num'
  | 'op_op'
  | 'paren';

function isNum(t: Token): t is NumToken {
  return t.kind === 'num';
}

function isOp(t: Token): boolean {
  return t.kind === 'str' && (OPS as readonly string[]).includes(t.text);
}

export class ExpressionBuilder {
  private tokens: Token[] = [];
  private used = new Set<number>();

  get isEmpty(): boolean {
    return this.tokens.length === 0;
  }

  get length(): number {
    return this.tokens.length;
  }

  /** Snapshot for rendering (read-only). */
  get list(): readonly Token[] {
    return this.tokens;
  }

  get usedCardIndices(): ReadonlySet<number> {
    return this.used;
  }

  addCard(cardIndex: number, card: Card): void {
    this.tokens.push({
      kind: 'num',
      cardIndex,
      value: value(card),
      display: display(card),
      suit: suitChar(card.suit),
      red: card.suit === 1 || card.suit === 2,
    });
    this.used.add(cardIndex);
  }

  addOperator(op: Op): void {
    this.tokens.push({ kind: 'str', text: op });
  }

  addParen(paren: Paren): void {
    this.tokens.push({ kind: 'str', text: paren });
  }

  removeAt(i: number): void {
    if (i < 0 || i >= this.tokens.length) return;
    const t = this.tokens[i]!;
    if (isNum(t)) this.used.delete(t.cardIndex);
    this.tokens.splice(i, 1);
  }

  removeLast(): void {
    if (this.tokens.length) this.removeAt(this.tokens.length - 1);
  }

  clear(): void {
    this.tokens = [];
    this.used.clear();
  }

  /** Evaluator input: plain numbers + the unicode operators (parser understands both). */
  get exprStr(): string {
    return this.tokens.map((t) => (isNum(t) ? String(t.value) : t.text)).join(' ');
  }

  /** Display form, cards keep their suit: "A♠ + J♠ × K♣". */
  get displayStr(): string {
    return this.tokens.map((t) => (isNum(t) ? t.display : t.text)).join(' ');
  }

  validate(): { ok: true } | { ok: false; err: ValidateError } {
    const nums = this.tokens.filter(isNum).length;
    if (nums === 0) return { ok: false, err: 'no_number' };
    if (nums < 4) return { ok: false, err: `need_${4 - nums}` as ValidateError };

    for (let i = 0; i < this.tokens.length - 1; i++) {
      const a = this.tokens[i]!;
      const b = this.tokens[i + 1]!;
      if (isNum(a) && isNum(b)) return { ok: false, err: 'num_num' };
      if (isOp(a) && isOp(b)) return { ok: false, err: 'op_op' };
      const aClose = a.kind === 'str' && a.text === ')';
      const bOpen = b.kind === 'str' && b.text === '(';
      const aOpen = a.kind === 'str' && a.text === '(';
      if (aClose && (isNum(b) || bOpen)) return { ok: false, err: 'op_op' };
      if ((isNum(a) || aClose) && bOpen) return { ok: false, err: 'op_op' };
      if (aOpen && isOp(b)) return { ok: false, err: 'op_op' };
    }

    let depth = 0;
    for (const t of this.tokens) {
      if (t.kind === 'str') {
        if (t.text === '(') depth++;
        else if (t.text === ')') depth--;
      }
      if (depth < 0) return { ok: false, err: 'paren' };
    }
    if (depth !== 0) return { ok: false, err: 'paren' };
    return { ok: true };
  }
}
