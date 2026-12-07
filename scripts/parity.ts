// Parity check: the TypeScript port against the shipped TSP build (Python).
//
//   npm run test:parity
//
// Compares the whole decision table (all 1820 four-rank multisets): solvable or
// not, and the exact expression string the handheld would reveal.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { solve, hasSolution } from '../src/core/solver.ts';
import { evaluate } from '../src/core/parser.ts';

const here = dirname(fileURLToPath(import.meta.url));

interface Hand { hand: number[]; solvable: boolean; expr: string | null }
interface Expr { expr: string; value: number | null }
interface Truth { hands: Hand[]; exprs: Expr[] }

const run = spawnSync('python3', [join(here, 'parity.py')], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});

if (run.status !== 0) {
  console.error(run.stderr || 'parity.py failed');
  process.exit(1);
}

const truth = JSON.parse(run.stdout) as Truth;
let handMismatch = 0;
let exprMismatch = 0;

for (const row of truth.hands) {
  const tsSolvable = hasSolution(row.hand);
  const tsExpr = solve(row.hand);
  if (tsSolvable !== row.solvable || tsExpr !== row.expr) {
    handMismatch++;
    if (handMismatch <= 10) {
      console.error(
        `hand ${row.hand.join(',')}: python=${row.expr} ts=${tsExpr}`,
      );
    }
  }
}

for (const row of truth.exprs) {
  const ts = evaluate(row.expr);
  const same = ts === row.value || (ts !== null && row.value !== null && Math.abs(ts - row.value) < 1e-12);
  if (!same) {
    exprMismatch++;
    console.error(`expr ${JSON.stringify(row.expr)}: python=${row.value} ts=${ts}`);
  }
}

const total = truth.hands.length;
console.log(`hands compared : ${total}`);
console.log(`expr cases     : ${truth.exprs.length}`);
console.log(`hand mismatches: ${handMismatch}`);
console.log(`expr mismatches: ${exprMismatch}`);

if (handMismatch || exprMismatch) {
  console.error('PARITY FAILED');
  process.exit(1);
}
console.log('PARITY OK — identical to the TSP build');
