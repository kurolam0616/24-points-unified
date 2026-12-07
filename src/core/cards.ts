// Cards — port of TSP game/cards.py (52-card deck, rank value == face value).

export const SUITS = ['♠', '♥', '♦', '♣'] as const;
export type SuitIndex = 0 | 1 | 2 | 3;

const RANK_DISPLAY: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

export interface Card {
  readonly suit: SuitIndex;
  readonly rank: number; // 1..13
}

export function rankDisplay(rank: number): string {
  return RANK_DISPLAY[rank] ?? String(rank);
}

export function suitChar(suit: SuitIndex): string {
  return SUITS[suit];
}

export function isRed(card: Card): boolean {
  return card.suit === 1 || card.suit === 2;
}

/** Rank value as used in arithmetic: A=1 … K=13 (TSP parity). */
export function value(card: Card): number {
  return card.rank;
}

/** "A♠", "10♥" — display string used in expressions and history. */
export function display(card: Card): string {
  return `${rankDisplay(card.rank)}${suitChar(card.suit)}`;
}

/** Full 52-card deck, unshuffled (suit-major, TSP parity). */
export function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (let s = 0 as SuitIndex; s < 4; s = (s + 1) as SuitIndex) {
    for (let r = 1; r <= 13; r++) deck.push({ suit: s, rank: r });
  }
  return deck;
}
