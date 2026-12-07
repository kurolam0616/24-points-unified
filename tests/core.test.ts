// Logic-core tests. Run with: npm test   (node --test, native TS type-stripping)
import test from 'node:test';
import assert from 'node:assert/strict';

import { buildDeck, display, rankDisplay, type Card } from '../src/core/cards.ts';
import { ExpressionBuilder } from '../src/core/builder.ts';
import { evaluate, isTwentyFour } from '../src/core/parser.ts';
import { hasSolution, solve } from '../src/core/solver.ts';
import {
  ADVANCE_FAST_MS,
  ADVANCE_REVEAL_MS,
  MAX_ROUNDS,
  GameController,
} from '../src/core/game.ts';

const card = (rank: number, suit: 0 | 1 | 2 | 3 = 0): Card => ({ rank, suit });

/** Build a 52-card deck whose deal order is exactly `hands` (4 cards per round). */
function deckOf(hands: number[][]): Card[] {
  const deck: Card[] = new Array(52).fill(null).map(() => card(1));
  hands.forEach((hand, k) => {
    hand.forEach((rank, j) => {
      deck[51 - (4 * k + j)] = card(rank, (k % 4) as 0 | 1 | 2 | 3);
    });
  });
  return deck;
}

test('deck: 52 unique cards, A=1 … K=13', () => {
  const deck = buildDeck();
  assert.equal(deck.length, 52);
  assert.equal(new Set(deck.map(display)).size, 52);
  assert.equal(rankDisplay(1), 'A');
  assert.equal(rankDisplay(10), '10');
  assert.equal(rankDisplay(13), 'K');
  assert.deepEqual(
    deck.slice(0, 3).map((c) => c.rank),
    [1, 2, 3],
  );
});

test('parser: arithmetic, unicode and ASCII operators, all error cases -> null', () => {
  assert.equal(evaluate('3 × 8'), 24);
  assert.equal(evaluate('3 * 8'), 24);
  assert.equal(evaluate('(1 + 2) × 8'), 24);
  assert.equal(evaluate('2 − 5'), -3);
  assert.equal(evaluate('6 ÷ 2'), 3);
  assert.equal(evaluate('24'), 24);
  assert.equal(evaluate('1 ÷ 0'), null);
  assert.equal(evaluate('(1 + 2'), null);
  assert.equal(evaluate('1 + 2)'), null);
  assert.equal(evaluate('2 3'), null);
  assert.equal(evaluate('2 ^ 3'), null);
  assert.equal(evaluate(''), null);
});

test('parser: 24 detection uses the TSP epsilon', () => {
  assert.equal(isTwentyFour(24), true);
  assert.equal(isTwentyFour(24 + 1e-12), true);
  assert.equal(isTwentyFour(24.0001), false);
  assert.equal(isTwentyFour(null), false);
});

test('solver: known solvable and unsolvable hands', () => {
  assert.equal(hasSolution([1, 1, 1, 1]), false);
  assert.equal(hasSolution([1, 1, 1, 2]), false);
  assert.equal(hasSolution([1, 2, 3, 4]), true);
  assert.equal(hasSolution([13, 13, 13, 13]), false);
  for (const hand of [
    [1, 2, 3, 4],
    [5, 5, 5, 1],
    [13, 12, 11, 10],
    [7, 7, 3, 3],
    [1, 5, 5, 5],
    [8, 8, 3, 3],
    [6, 6, 6, 6],
    [1, 3, 4, 6],
  ]) {
    const expr = solve(hand);
    assert.notEqual(expr, null, `${hand.join(',')} should be solvable`);
    // The solver's own answer must evaluate to 24 under our parser.
    assert.equal(isTwentyFour(evaluate(expr!)), true, `${expr} should equal 24`);
  }
});

test('solver: returns null for a wrong-length hand', () => {
  assert.equal(solve([1, 2, 3]), null);
  assert.equal(solve([1, 2, 3, 4, 5]), null);
});

test('builder: adjacency validation, TSP parity', () => {
  const b = new ExpressionBuilder();
  assert.deepEqual(b.validate(), { ok: false, err: 'no_number' });

  b.addCard(0, card(3));
  assert.deepEqual(b.validate(), { ok: false, err: 'need_3' });
  b.addOperator('×');
  b.addCard(1, card(8));
  // fewer than four numbers: the count error wins, exactly as in builder.py
  assert.deepEqual(b.validate(), { ok: false, err: 'need_2' });
  b.addOperator('×');
  b.addCard(2, card(2));
  assert.deepEqual(b.validate(), { ok: false, err: 'need_1' });
  b.addOperator('×');
  b.addCard(3, card(5));
  assert.deepEqual(b.validate(), { ok: true });
  assert.equal(evaluate(b.exprStr), 240);
  assert.equal(b.displayStr, '3♠ × 8♠ × 2♠ × 5♠');

  // two numbers in a row
  const b2 = new ExpressionBuilder();
  b2.addCard(0, card(1));
  b2.addCard(1, card(2));
  b2.addCard(2, card(3));
  b2.addCard(3, card(4));
  assert.deepEqual(b2.validate(), { ok: false, err: 'num_num' });

  // two operators in a row
  const b3 = new ExpressionBuilder();
  b3.addOperator('+');
  b3.addOperator('+');
  assert.deepEqual(b3.validate(), { ok: false, err: 'no_number' });
  b3.addCard(0, card(1));
  b3.addCard(1, card(1));
  b3.addCard(2, card(1));
  b3.addCard(3, card(1));
  assert.deepEqual(b3.validate(), { ok: false, err: 'op_op' });

  // unbalanced parens
  const b4 = new ExpressionBuilder();
  b4.addParen('(');
  for (let i = 0; i < 4; i++) {
    if (i > 0) b4.addOperator('+');
    b4.addCard(i, card(i + 1));
  }
  assert.deepEqual(b4.validate(), { ok: false, err: 'paren' });
  b4.addParen(')');
  assert.deepEqual(b4.validate(), { ok: true });
  assert.equal(evaluate(b4.exprStr), 10);

  // a closing paren straight after a number is the op_op shape, like builder.py
  const b5 = new ExpressionBuilder();
  b5.addParen('(');
  b5.addCard(0, card(1));
  b5.addParen(')');
  assert.deepEqual(b5.validate(), { ok: false, err: 'need_3' });
  b5.addCard(1, card(2));
  assert.deepEqual(b5.validate(), { ok: false, err: 'need_2' });
  b5.addOperator('+');
  b5.addCard(2, card(3));
  b5.addOperator('+');
  b5.addCard(3, card(4));
  assert.deepEqual(b5.validate(), { ok: false, err: 'op_op' });
});

test('builder: cards are released when removed, and clear() resets', () => {
  const b = new ExpressionBuilder();
  b.addCard(0, card(3));
  b.addCard(1, card(8));
  assert.equal(b.usedCardIndices.size, 2);
  b.removeLast();
  assert.equal(b.usedCardIndices.size, 1);
  b.removeAt(0);
  assert.equal(b.usedCardIndices.size, 0);
  b.addCard(0, card(1));
  b.clear();
  assert.equal(b.isEmpty, true);
  assert.equal(b.usedCardIndices.size, 0);
});

test('scoring: +2 first try, streak bonus from the 2nd, +1 after a mistake, 0 after two', () => {
  // Rounds: 1 correct (2), 2 correct (2+2 streak), 3 wrong-then-correct (1+3),
  // 4 two mistakes (0, reveal), 5 correct (2), 6 correct (2+2) ...
  const hands = [
    [3, 8, 1, 1], // 3*8*(1*1) = 24
    [4, 6, 1, 1], // 4*6*(1*1)
    [2, 12, 1, 1], // 2*12*(1*1)
    [1, 2, 3, 4],
    [5, 5, 1, 1], // hmm replaced below
    [6, 4, 1, 1],
    [8, 3, 1, 1],
    [12, 2, 1, 1],
    [2, 2, 6, 1], // 2*2*6*1 = 24
    [3, 3, 3, 1], // (3+3+3)... solvable? checked below by hasSolution
    [9, 8, 1, 1],
    [4, 3, 2, 1],
    [6, 2, 2, 2], // 6*2*2*2 = 48; (6*2)*(2*2)=48. use solver to pick
  ];
  const deck = deckOf(hands);
  const ctrl = new GameController({ deck, seed: 1 });

  // Round 1 — correct first try: +2, streak 1
  ctrl.addCard(0);
  ctrl.addOperator('×');
  ctrl.addCard(1);
  for (let i = 2; i < 4; i++) {
    ctrl.addOperator('×');
    ctrl.addCard(i);
  }
  ctrl.submit();
  assert.equal(ctrl.state.score, 2);
  assert.equal(ctrl.state.streak, 1);
  assert.equal(ctrl.advanceDelay, ADVANCE_FAST_MS);
  ctrl.advance();

  // Round 2 — correct first try: base 2 + streak 2 = 4  -> 6
  ctrl.addCard(0);
  ctrl.addOperator('×');
  ctrl.addCard(1);
  for (let i = 2; i < 4; i++) {
    ctrl.addOperator('×');
    ctrl.addCard(i);
  }
  ctrl.submit();
  assert.equal(ctrl.state.score, 6);
  assert.equal(ctrl.state.streak, 2);
  ctrl.advance();

  // Round 3 — one mistake, then correct: base 1, streak back to 1 (no bonus) -> 7
  ctrl.addCard(0);
  ctrl.addOperator('+');
  ctrl.addCard(1);
  for (let i = 2; i < 4; i++) {
    ctrl.addOperator('+');
    ctrl.addCard(i);
  }
  ctrl.submit(); // 2+12+1+1 = 16 -> wrong
  assert.equal(ctrl.state.mistakes, 1);
  assert.equal(ctrl.state.streak, 0);
  assert.equal(ctrl.message.key, 'wrong');
  ctrl.clear();
  ctrl.addCard(0);
  ctrl.addOperator('×');
  ctrl.addCard(1);
  for (let i = 2; i < 4; i++) {
    ctrl.addOperator('×');
    ctrl.addCard(i);
  }
  ctrl.submit();
  // a mistake resets the streak, so the base is +1 and there is no bonus yet
  assert.equal(ctrl.state.score, 7);
  assert.equal(ctrl.state.streak, 1);
  ctrl.advance();

  // Round 4 — two mistakes: +0, reveal, next round after the long delay
  ctrl.addCard(0);
  ctrl.addOperator('+');
  ctrl.addCard(1);
  for (let i = 2; i < 4; i++) {
    ctrl.addOperator('+');
    ctrl.addCard(i);
  }
  ctrl.submit(); // wrong #1
  ctrl.submit(); // wrong #2 -> reveal
  assert.equal(ctrl.state.score, 7);
  assert.equal(ctrl.message.key, 'reveal');
  assert.equal(ctrl.advanceDelay, ADVANCE_REVEAL_MS);
  assert.equal(ctrl.state.history.at(-1)?.type, 'f');
  ctrl.advance();
  assert.equal(ctrl.state.round, 5);
});

test('scoring: a false "no solution" is a mistake, a true one scores', () => {
  // Round 1 unsolvable, round 2 solvable.
  const deck = deckOf([
    [1, 1, 1, 1], // truly unsolvable
    [3, 8, 1, 1],
    ...Array.from({ length: 11 }, () => [3, 8, 1, 1]),
  ]);
  const ctrl = new GameController({ deck, seed: 2 });

  ctrl.skip(); // correct claim: +2, streak 1
  assert.equal(ctrl.state.score, 2);
  assert.equal(ctrl.state.history.at(-1)?.type, 'sn');
  assert.equal(ctrl.message.key, 'no_sol_ok');
  ctrl.advance();

  ctrl.skip(); // false claim on a solvable hand: mistake, streak reset
  assert.equal(ctrl.state.score, 2);
  assert.equal(ctrl.state.streak, 0);
  assert.equal(ctrl.state.mistakes, 1);
  assert.equal(ctrl.message.key, 'has_sol');
});

test('game over: 13 rounds, best score recorded', () => {
  const hands = Array.from({ length: MAX_ROUNDS }, () => [3, 8, 1, 1]);
  const ctrl = new GameController({ deck: deckOf(hands), seed: 3 });

  for (let r = 1; r <= MAX_ROUNDS; r++) {
    assert.equal(ctrl.state.round, r);
    ctrl.addCard(0);
    ctrl.addOperator('×');
    ctrl.addCard(1);
    for (let i = 2; i < 4; i++) {
      ctrl.addOperator('×');
      ctrl.addCard(i);
    }
    ctrl.submit();
    assert.equal(ctrl.message.type, 'success', `round ${r} should be accepted`);
    ctrl.advance();
  }

  assert.equal(ctrl.state.gameOver, true);
  assert.equal(ctrl.state.remaining, 0);
  // 2 + 4 + 5 + 6 + ... : base 2 each, streak bonus = streak from 2 onward
  // = 13*2 + sum(2..13) = 26 + 90 = 116
  assert.equal(ctrl.state.score, 116);
  assert.equal(ctrl.best, 116);
  assert.equal(ctrl.isNewRecord, true);
  assert.deepEqual(ctrl.state.getStats(), [13, 0, 0]);
});

test('lock: input is ignored while a round is transitioning', () => {
  const ctrl = new GameController({ deck: deckOf([[3, 8, 1, 1]]), seed: 4 });
  ctrl.addCard(0);
  ctrl.addOperator('×');
  ctrl.addCard(1);
  for (let i = 2; i < 4; i++) {
    ctrl.addOperator('×');
    ctrl.addCard(i);
  }
  ctrl.submit();
  assert.equal(ctrl.locked, true);
  const before = ctrl.builder.length;
  ctrl.addCard(0);
  ctrl.addOperator('+');
  ctrl.undo();
  ctrl.clear();
  assert.equal(ctrl.builder.length, before);
});
