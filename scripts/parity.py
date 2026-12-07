#!/usr/bin/env python3
"""Emit ground truth from the TSP build for parity checking.

Uses the handheld build's own modules unmodified, so the multi-platform port is
checked against the shipped game rather than against a second reading of it.

  python3 scripts/parity.py > /tmp/parity.json
"""
import itertools
import json
import os
import sys

TSP_GAME = os.environ.get(
    "TSP_GAME_DIR",
    "/home/agent/games/Trimui Smart Pro/Ports/24Points/game",
)
sys.path.insert(0, TSP_GAME)

from solver import has_solution, solve  # noqa: E402
from parser import evaluate  # noqa: E402

EXPRESSIONS = [
    "3 × 8",
    "3 * 8",
    "(1 + 2) × 8",
    "2 − 5",
    "6 ÷ 2",
    "24",
    "1 ÷ 0",
    "(1 + 2",
    "1 + 2)",
    "2 3",
    "2 ^ 3",
    "",
    "((1×2)×3)×4",
    "(13−12)×(11+13)",
    "1 × (2 × (3 × 4))",
    "10 ÷ 4",
    "1 − 1 − 1 − 1",
    "((((1))))",
    "7 ÷ 0.5",
]


def main() -> None:
    hands = []
    # every multiset of four ranks (1820 of them) — the whole decision table
    for combo in itertools.combinations_with_replacement(range(1, 14), 4):
        hand = list(combo)
        hands.append({"hand": hand, "solvable": has_solution(hand), "expr": solve(hand)})
    exprs = [{"expr": e, "value": evaluate(e)} for e in EXPRESSIONS]
    json.dump({"hands": hands, "exprs": exprs}, sys.stdout)


if __name__ == "__main__":
    main()
