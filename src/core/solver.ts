// 24-point solver — port of TSP game/solver.py 1:1.
//
// 5 binary-tree shapes x 4 operators x 24 permutations, first hit wins.
// The iteration order is deliberately identical to the Python original so a
// revealed answer is the same string the TSP handheld shows for the same hand.

const OPS = ['+', '−', '×', '÷'] as const;

const EPS = 1e-9;

function apply(op: string, a: number, b: number): number | null {
  switch (op) {
    case '+':
      return a + b;
    case '−':
      return a - b;
    case '×':
      return a * b;
    case '÷':
      return b === 0 ? null : a / b;
    default:
      return null;
  }
}

function is24(v: number): boolean {
  return Math.abs(v - 24) < EPS;
}

function tryShapes(
  a: number,
  o1: string,
  b: number,
  o2: string,
  c: number,
  o3: string,
  d: number,
): string | null {
  // ((a o1 b) o2 c) o3 d
  const r1 = apply(o1, a, b);
  if (r1 !== null) {
    const r2 = apply(o2, r1, c);
    if (r2 !== null) {
      const r3 = apply(o3, r2, d);
      if (r3 !== null && is24(r3)) return `((${a}${o1}${b})${o2}${c})${o3}${d}`;
    }
  }
  // (a o1 (b o2 c)) o3 d
  const r4 = apply(o2, b, c);
  if (r4 !== null) {
    const r5 = apply(o1, a, r4);
    if (r5 !== null) {
      const r6 = apply(o3, r5, d);
      if (r6 !== null && is24(r6)) return `(${a}${o1}(${b}${o2}${c}))${o3}${d}`;
    }
  }
  // (a o1 b) o2 (c o3 d)
  const r7 = apply(o1, a, b);
  const r8 = apply(o3, c, d);
  if (r7 !== null && r8 !== null) {
    const r9 = apply(o2, r7, r8);
    if (r9 !== null && is24(r9)) return `(${a}${o1}${b})${o2}(${c}${o3}${d})`;
  }
  // a o1 ((b o2 c) o3 d)
  const r10 = apply(o2, b, c);
  if (r10 !== null) {
    const r11 = apply(o3, r10, d);
    if (r11 !== null) {
      const r12 = apply(o1, a, r11);
      if (r12 !== null && is24(r12)) return `${a}${o1}((${b}${o2}${c})${o3}${d})`;
    }
  }
  // a o1 (b o2 (c o3 d))
  const r13 = apply(o3, c, d);
  if (r13 !== null) {
    const r14 = apply(o2, b, r13);
    if (r14 !== null) {
      const r15 = apply(o1, a, r14);
      if (r15 !== null && is24(r15)) return `${a}${o1}(${b}${o2}(${c}${o3}${d}))`;
    }
  }
  return null;
}

/** Index permutations in itertools.permutations order (lexicographic). */
function* permutations(n: number): Generator<number[]> {
  const idx = Array.from({ length: n }, (_, i) => i);
  // Standard lexicographic permutation algorithm.
  yield idx.slice();
  while (true) {
    let i = n - 2;
    while (i >= 0 && idx[i]! >= idx[i + 1]!) i--;
    if (i < 0) return;
    let j = n - 1;
    while (idx[j]! <= idx[i]!) j--;
    [idx[i], idx[j]] = [idx[j]!, idx[i]!];
    // reverse tail
    for (let l = i + 1, r = n - 1; l < r; l++, r--) {
      [idx[l], idx[r]] = [idx[r]!, idx[l]!];
    }
    yield idx.slice();
  }
}

/** A 24-point expression for these four values as a display string, or null. */
export function solve(values: readonly number[]): string | null {
  if (values.length !== 4) return null;
  for (const perm of permutations(4)) {
    const a = values[perm[0]!]!;
    const b = values[perm[1]!]!;
    const c = values[perm[2]!]!;
    const d = values[perm[3]!]!;
    for (const o1 of OPS) {
      for (const o2 of OPS) {
        for (const o3 of OPS) {
          const r = tryShapes(a, o1, b, o2, c, o3, d);
          if (r !== null) return r;
        }
      }
    }
  }
  return null;
}

export function hasSolution(values: readonly number[]): boolean {
  return solve(values) !== null;
}
