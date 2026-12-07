// Safe expression parser — port of TSP game/parser.py 1:1.
// Tokenizer + recursive descent. No eval. Any error (division by zero,
// unbalanced parens, illegal char, trailing token) returns null.

const OP_MAP: Record<string, string> = {
  '+': '+',
  '−': '-',
  '-': '-',
  '×': '*',
  '*': '*',
  '÷': '/',
  '/': '/',
  '(': '(',
  ')': ')',
};

const NUM_CHAR = /[0-9.]/;

class FormatError extends Error {}

function tokenize(src: string): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (c === ' ') {
      i++;
      continue;
    }
    if (NUM_CHAR.test(c)) {
      let num = '';
      while (i < src.length && NUM_CHAR.test(src[i]!)) {
        num += src[i]!;
        i++;
      }
      out.push(num);
    } else if (c in OP_MAP) {
      out.push(OP_MAP[c]!);
      i++;
    } else {
      return null;
    }
  }
  return out;
}

/** Evaluate an expression; null on any error (TSP parity, incl. float parsing). */
export function evaluate(expr: string): number | null {
  const tokens = tokenize(expr);
  if (tokens === null) return null;
  const pos = { i: 0 };
  try {
    const result = parseExpr(pos, tokens);
    if (pos.i !== tokens.length) return null;
    if (!Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

function parseExpr(pos: { i: number }, t: string[]): number {
  let left = parseTerm(pos, t);
  while (pos.i < t.length && (t[pos.i] === '+' || t[pos.i] === '-')) {
    const op = t[pos.i]!;
    pos.i++;
    const right = parseTerm(pos, t);
    left = op === '+' ? left + right : left - right;
  }
  return left;
}

function parseTerm(pos: { i: number }, t: string[]): number {
  let left = parseFactor(pos, t);
  while (pos.i < t.length && (t[pos.i] === '*' || t[pos.i] === '/')) {
    const op = t[pos.i]!;
    pos.i++;
    const right = parseFactor(pos, t);
    if (op === '*') {
      left *= right;
    } else {
      if (Math.abs(right) < 1e-12) throw new FormatError('div0');
      left /= right;
    }
  }
  return left;
}

function parseFactor(pos: { i: number }, t: string[]): number {
  if (pos.i >= t.length) throw new FormatError('eof');
  const tok = t[pos.i]!;
  if (/^[0-9.]+$/.test(tok)) {
    pos.i++;
    return Number.parseFloat(tok);
  }
  if (tok === '(') {
    pos.i++;
    const v = parseExpr(pos, t);
    if (pos.i >= t.length || t[pos.i] !== ')') throw new FormatError('paren');
    pos.i++;
    return v;
  }
  throw new FormatError('unexpected');
}

export const TARGET = 24;
export const EPS = 1e-9;

export function isTwentyFour(v: number | null): boolean {
  return v !== null && Math.abs(v - TARGET) < EPS;
}
