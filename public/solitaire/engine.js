const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
const SPIDER_SUIT_COUNT = { spider: 1, 'spider-two': 2, 'spider-four': 4 };
const KLONDIKE_DRAW_COUNT = { klondike: 1, 'klondike-three': 3 };
const VARIANTS = new Set([...Object.keys(SPIDER_SUIT_COUNT), ...Object.keys(KLONDIKE_DRAW_COUNT), 'freecell', 'pyramid', 'golf', 'yukon']);

const top = pile => pile.cards.at(-1);
const isEmpty = pile => pile.cards.length === 0;
const faceUp = card => card.faceUp ? card : { ...card, faceUp: true };
const pileOfKind = (state, kind) => state.piles.find(pile => pile.kind === kind);
const pilesOfKind = (state, kind) => state.piles.filter(pile => pile.kind === kind);
const isRed = suit => suit === 'hearts' || suit === 'diamonds';
const descending = (below, above) => below.rank === above.rank + 1;
const alternating = (below, above) => descending(below, above) && isRed(below.suit) !== isRed(above.suit);
const suited = (below, above) => descending(below, above) && below.suit === above.suit;

function shuffledDeck(seed, spiderSuitCount) {
  const deck = [];
  const suits = spiderSuitCount ? SUITS.slice(0, spiderSuitCount) : SUITS;
  const copies = spiderSuitCount ? 8 / spiderSuitCount : 1;
  for (let copy = 0; copy < copies; copy += 1) {
    for (const suit of suits) {
      for (let rank = 1; rank <= 13; rank += 1) {
        deck.push({ id: `${suit}-${rank}-${copy}`, suit, rank, faceUp: false });
      }
    }
  }

  // Mulberry32 keeps numbered deals reproducible, including seed zero.
  let randomState = seed;
  for (let index = deck.length - 1; index > 0; index -= 1) {
    randomState = (randomState + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(randomState ^ (randomState >>> 15), randomState | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    const random = ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    const swap = Math.floor(random * (index + 1));
    [deck[index], deck[swap]] = [deck[swap], deck[index]];
  }
  return deck;
}

function makePile(kind, suffix, label, cards = []) {
  return { id: suffix === undefined ? kind : `${kind}-${suffix}`, label, kind, cards };
}

function numberedPiles(kind, label, count) {
  return Array.from({ length: count }, (_, i) => makePile(kind, i, `${label} ${i + 1}`));
}

function dealColumns(deck, sizes, exposed) {
  const columns = numberedPiles('tableau', 'Column', sizes.length);
  const tallest = Math.max(...sizes);
  for (let depth = 0; depth < tallest; depth += 1) {
    for (const [index, column] of columns.entries()) {
      if (depth >= sizes[index]) continue;
      const card = deck.pop();
      column.cards.push(depth >= sizes[index] - exposed[index] ? faceUp(card) : card);
    }
  }
  return columns;
}

function foundationsBySuit() {
  return SUITS.map(suit => ({
    ...makePile('foundation', suit, suit[0].toUpperCase() + suit.slice(1)),
    suit,
  }));
}

export function createDeal(variant, seed = 0) {
  if (!VARIANTS.has(variant)) throw new RangeError('Unknown solitaire variant.');
  if (!Number.isFinite(seed)) throw new TypeError('The deal seed must be a finite number.');
  seed >>>= 0;
  const spiderSuitCount = SPIDER_SUIT_COUNT[variant];
  const deck = shuffledDeck(seed, spiderSuitCount);
  let piles;
  if (spiderSuitCount) {
    const columns = dealColumns(deck, [6, 6, 6, 6, 5, 5, 5, 5, 5, 5], Array(10).fill(1));
    piles = [makePile('stock', undefined, 'Stock', deck), ...numberedPiles('foundation', 'Run', 8), ...columns];
  } else if (KLONDIKE_DRAW_COUNT[variant]) {
    const columns = dealColumns(deck, [1, 2, 3, 4, 5, 6, 7], Array(7).fill(1));
    piles = [makePile('stock', undefined, 'Stock', deck), makePile('waste', undefined, 'Waste'), ...foundationsBySuit(), ...columns];
  } else if (variant === 'freecell') {
    const columns = dealColumns(deck, [7, 7, 7, 7, 6, 6, 6, 6], Array(8).fill(7));
    piles = [...numberedPiles('cell', 'Free cell', 4), ...foundationsBySuit(), ...columns];
  } else if (variant === 'pyramid') {
    const pyramid = [];
    for (let row = 0; row < 7; row += 1) {
      for (let column = 0; column <= row; column += 1) {
        pyramid.push({
          ...makePile('pyramid', `${row}-${column}`, `Row ${row + 1}, card ${column + 1}`, [faceUp(deck.pop())]),
          row,
          column,
        });
      }
    }
    piles = [makePile('stock', undefined, 'Stock', deck), makePile('waste', undefined, 'Waste'), makePile('foundation', 0, 'Matched'), ...pyramid];
  } else if (variant === 'golf') {
    const columns = dealColumns(deck, Array(7).fill(5), Array(7).fill(5));
    const waste = makePile('waste', undefined, 'Waste', [faceUp(deck.pop())]);
    piles = [makePile('stock', undefined, 'Stock', deck), waste, ...columns];
  } else {
    const columns = dealColumns(deck, [1, 6, 7, 8, 9, 10, 11], [1, 5, 5, 5, 5, 5, 5]);
    piles = [...foundationsBySuit(), ...columns];
  }
  return { variant, seed, piles };
}

function isWon(state) {
  if (state.variant === 'pyramid') return pilesOfKind(state, 'pyramid').every(isEmpty);
  if (state.variant === 'golf') return pilesOfKind(state, 'tableau').every(isEmpty);
  return pilesOfKind(state, 'foundation').every(pile => pile.cards.length === 13);
}

function runFrom(cards, index, follows) {
  for (let i = index; i < cards.length; i += 1) {
    if (!cards[i].faceUp || (i > index && !follows(cards[i - 1], cards[i]))) return false;
  }
  return true;
}

function canUseStock(state) {
  const stock = pileOfKind(state, 'stock');
  if (!stock) return false;
  if (SPIDER_SUIT_COUNT[state.variant]) {
    return stock.cards.length >= 10 && pilesOfKind(state, 'tableau').every(pile => !isEmpty(pile));
  }
  return !isEmpty(stock) || (Boolean(KLONDIKE_DRAW_COUNT[state.variant]) && !isEmpty(pileOfKind(state, 'waste')));
}

function pyramidMoves(state) {
  const board = pilesOfKind(state, 'pyramid');
  const byId = new Map(board.map(pile => [pile.id, pile]));
  const available = board.filter(({ cards, row, column }) => cards.length !== 0 && (
    row === 6 || (isEmpty(byId.get(`pyramid-${row + 1}-${column}`)) &&
      isEmpty(byId.get(`pyramid-${row + 1}-${column + 1}`)))
  ));
  const waste = pileOfKind(state, 'waste');
  if (!isEmpty(waste)) available.push(waste);
  const moves = [];
  for (const from of available) {
    const index = from.cards.length - 1;
    if (top(from).rank === 13) {
      moves.push({ type: 'remove', from: from.id, index });
      continue;
    }
    for (const to of available) {
      if (from === to || top(from).rank + top(to).rank !== 13) continue;
      moves.push({ type: 'pair', from: from.id, index, to: to.id, targetIndex: to.cards.length - 1 });
    }
  }
  return moves;
}

function golfMoves(state) {
  const waste = pileOfKind(state, 'waste');
  const rank = top(waste)?.rank;
  if (rank === 13) return [];
  return pilesOfKind(state, 'tableau')
    .filter(pile => !isEmpty(pile) && Math.abs(top(pile).rank - rank) === 1)
    .map(pile => ({ type: 'move', from: pile.id, index: pile.cards.length - 1, to: waste.id }));
}

function canMoveTo(state, from, to, index, freeCells, emptyColumns) {
  const { variant } = state;
  const card = from.cards[index];
  const count = from.cards.length - index;
  if (from === to) return false;
  if (to.kind === 'foundation') {
    return !SPIDER_SUIT_COUNT[variant] && from.kind !== 'foundation' && count === 1 &&
      card.suit === to.suit && card.rank === (top(to)?.rank ?? 0) + 1;
  }
  if (to.kind === 'cell') return from.kind === 'tableau' && count === 1 && isEmpty(to);
  if (to.kind !== 'tableau') return false;
  if (SPIDER_SUIT_COUNT[variant]) return isEmpty(to) || descending(top(to), card);
  if (variant === 'freecell') {
    const spareColumns = emptyColumns - Number(isEmpty(to));
    return count <= (freeCells + 1) * 2 ** spareColumns && (isEmpty(to) || alternating(top(to), card));
  }
  return isEmpty(to) ? card.rank === 13 : alternating(top(to), card);
}

function tableauMoves(state) {
  const { variant, piles } = state;
  const spider = Boolean(SPIDER_SUIT_COUNT[variant]);
  const follows = spider ? suited : alternating;
  const freeCells = pilesOfKind(state, 'cell').filter(isEmpty).length;
  const emptyColumns = pilesOfKind(state, 'tableau').filter(isEmpty).length;
  const moves = [];

  for (const from of piles) {
    const lastIndex = from.cards.length - 1;
    if (lastIndex < 0) continue;
    const fromTableau = from.kind === 'tableau';
    const canLeave = fromTableau || from.kind === 'waste' || from.kind === 'cell' ||
      (from.kind === 'foundation' && Boolean(KLONDIKE_DRAW_COUNT[variant]));
    if (!canLeave) continue;
    for (let index = lastIndex; index >= (fromTableau ? 0 : lastIndex); index -= 1) {
      if (!from.cards[index].faceUp) break;
      if (variant !== 'yukon' && index < lastIndex && !follows(from.cards[index], from.cards[index + 1])) break;
      for (const to of piles) {
        if (canMoveTo(state, from, to, index, freeCells, emptyColumns)) {
          moves.push({ type: 'move', from: from.id, index, to: to.id });
        }
      }
    }
  }
  return moves;
}

export function legalMoves(state) {
  if (isWon(state)) return [];
  const { variant } = state;
  const moves = variant === 'pyramid' ? pyramidMoves(state) :
    variant === 'golf' ? golfMoves(state) : tableauMoves(state);
  if (canUseStock(state)) moves.push({ type: 'draw', from: pileOfKind(state, 'stock').id });
  return moves;
}

function reveal(pile) {
  if (!isEmpty(pile)) pile.cards[pile.cards.length - 1] = faceUp(top(pile));
}

function collectSpiderRuns(state, column) {
  const { cards } = column;
  while (cards.length >= 13) {
    const start = cards.length - 13;
    if (cards[start].rank !== 13 || !runFrom(cards, start, suited)) break;
    const foundation = pilesOfKind(state, 'foundation').find(isEmpty);
    foundation.cards.push(...cards.splice(start));
    reveal(column);
  }
}

function useStock(state, stock) {
  if (SPIDER_SUIT_COUNT[state.variant]) {
    const columns = pilesOfKind(state, 'tableau');
    for (const column of columns) column.cards.push(faceUp(stock.cards.pop()));
    for (const column of columns) collectSpiderRuns(state, column);
    return;
  }
  const waste = pileOfKind(state, 'waste');
  if (isEmpty(stock)) {
    stock.cards = waste.cards.splice(0).reverse().map(card => ({ ...card, faceUp: false }));
    return;
  }
  const count = Math.min(stock.cards.length, KLONDIKE_DRAW_COUNT[state.variant] ?? 1);
  for (let i = 0; i < count; i += 1) waste.cards.push(faceUp(stock.cards.pop()));
}

export function applyMove(state, move) {
  const validated = move && legalMoves(state).find(candidate =>
    candidate.type === move.type && candidate.from === move.from && candidate.index === move.index &&
    candidate.to === move.to && candidate.targetIndex === move.targetIndex
  );
  if (!validated) throw new Error('Illegal move.');
  const next = { ...state, piles: state.piles.map(pile => ({ ...pile, cards: [...pile.cards] })) };
  const from = next.piles.find(pile => pile.id === validated.from);
  if (validated.type === 'draw') {
    useStock(next, from);
  } else if (validated.type === 'move') {
    const to = next.piles.find(pile => pile.id === validated.to);
    to.cards.push(...from.cards.splice(validated.index));
    if (from.kind === 'tableau') reveal(from);
    if (SPIDER_SUIT_COUNT[state.variant]) {
      collectSpiderRuns(next, from);
      collectSpiderRuns(next, to);
    }
  } else {
    const removed = pileOfKind(next, 'foundation');
    removed.cards.push(...from.cards.splice(validated.index, 1));
    if (validated.type === 'pair') {
      const to = next.piles.find(pile => pile.id === validated.to);
      removed.cards.push(...to.cards.splice(validated.targetIndex, 1));
    }
  }
  return next;
}

export function gameStatus(state) {
  if (isWon(state)) return 'won';
  return legalMoves(state).length ? 'playing' : 'blocked';
}
