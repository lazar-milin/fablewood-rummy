import assert from 'node:assert/strict';
import test from 'node:test';
import { applyMove, createDeal, gameStatus, legalMoves } from '../public/solitaire/engine.js';

const variants = [
  'klondike', 'klondike-three', 'spider', 'spider-two', 'spider-four',
  'freecell', 'pyramid', 'golf', 'yukon',
];

const pilesOf = (state, kind) => state.piles.filter(pile => pile.kind === kind);
const cardsOf = state => state.piles.flatMap(pile => pile.cards);
const byId = (state, id) => state.piles.find(pile => pile.id === id);
const lengths = (state, kind) => pilesOf(state, kind).map(pile => pile.cards.length);
const card = (rank, suit = 'spades', faceUp = true) => ({ id: `${suit}-${rank}`, rank, suit, faceUp });
const move = (from, index, to) => ({ type: 'move', from, index, to });
const draw = { type: 'draw', from: 'stock' };

function fixture(variant, contents) {
  const state = createDeal(variant, 1);
  for (const pile of state.piles) pile.cards = contents[pile.id] ?? [];
  return state;
}

test('each variant deals and preserves a seeded deck of unique cards', () => {
  for (const variant of variants) {
    let state = createDeal(variant, 12345);
    assert.deepEqual(state, createDeal(variant, 12345));
    assert.notDeepEqual(state.piles, createDeal(variant, 12346).piles);
    const count = variant.startsWith('spider') ? 104 : 52;
    const ids = cardsOf(state).map(card => card.id).sort();
    assert.equal(ids.length, count, variant);
    assert.equal(new Set(ids).size, count, variant);
    assert.equal(gameStatus(state), 'playing', variant);
    for (let turn = 0; turn < 20; turn += 1) {
      const moves = legalMoves(state);
      if (!moves.length) break;
      const original = structuredClone(state);
      const next = applyMove(state, moves[(turn * 7) % moves.length]);
      assert.deepEqual(state, original, variant);
      assert.deepEqual(cardsOf(next).map(card => card.id).sort(), ids, variant);
      state = next;
    }
  }
});

test('each variant starts with its conventional deal shape', () => {
  const klondike = createDeal('klondike', 1);
  assert.deepEqual(lengths(klondike, 'tableau'), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(lengths(klondike, 'stock'), [24]);
  assert.equal(cardsOf(klondike).filter(card => card.faceUp).length, 7);
  const spider = createDeal('spider', 1);
  assert.deepEqual(lengths(spider, 'tableau'), [6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
  assert.deepEqual(lengths(spider, 'stock'), [50]);
  assert.equal(cardsOf(spider).filter(card => card.faceUp).length, 10);
  assert.deepEqual([...new Set(cardsOf(spider).map(card => card.suit))], ['spades']);
  assert.equal(new Set(cardsOf(createDeal('spider-two', 1)).map(card => card.suit)).size, 2);

  assert.equal(new Set(cardsOf(createDeal('spider-four', 1)).map(card => card.suit)).size, 4);

  const freecell = createDeal('freecell', 1);
  assert.deepEqual(lengths(freecell, 'tableau'), [7, 7, 7, 7, 6, 6, 6, 6]);
  assert.deepEqual(lengths(freecell, 'cell'), [0, 0, 0, 0]);
  assert.ok(cardsOf(freecell).every(card => card.faceUp));

  const pyramid = createDeal('pyramid', 1);
  const levels = Array.from({ length: 7 }, (_, row) => pilesOf(pyramid, 'pyramid').filter(pile => pile.row === row));
  for (const [row, piles] of levels.entries()) {
    assert.deepEqual(piles.map(pile => pile.column), Array.from({ length: row + 1 }, (_, column) => column));
  }
  assert.deepEqual(lengths(pyramid, 'stock'), [24]);

  const golf = createDeal('golf', 1);
  assert.deepEqual(lengths(golf, 'tableau'), [5, 5, 5, 5, 5, 5, 5]);
  assert.deepEqual(lengths(golf, 'stock'), [16]);
  assert.deepEqual(lengths(golf, 'waste'), [1]);

  const yukon = createDeal('yukon', 1);
  assert.deepEqual(lengths(yukon, 'tableau'), [1, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual(pilesOf(yukon, 'tableau').map(pile => pile.cards.filter(card => card.faceUp).length), [1, 5, 5, 5, 5, 5, 5]);
  assert.deepEqual(lengths(yukon, 'stock'), []);
});

test('Klondike moves alternating descending runs, exposing the next card', () => {
  const state = fixture('klondike', {
    'tableau-0': [card(2, 'diamonds', false), card(8, 'hearts'), card(7)],
    'tableau-1': [card(9)],
    'tableau-2': [card(9, 'diamonds')],
  });
  const valid = move('tableau-0', 1, 'tableau-1');
  assert.ok(legalMoves(state).some(candidate => JSON.stringify(candidate) === JSON.stringify(valid)));
  assert.throws(() => applyMove(state, move('tableau-0', 1, 'tableau-2')), /illegal move/i);
  assert.throws(() => applyMove(state, move('tableau-0', 1, 'tableau-3')), /illegal move/i);
  const next = applyMove(state, valid);
  assert.deepEqual(byId(next, 'tableau-0').cards, [card(2, 'diamonds')]);
  assert.deepEqual(byId(next, 'tableau-1').cards.map(card => card.rank), [9, 8, 7]);
});

test('Klondike Draw Three exposes the third waste card and recycles in draw order', () => {
  const state = fixture('klondike-three', {
    stock: [1, 2, 3, 4].map(rank => card(rank, 'spades', false)),
  });
  const dealt = applyMove(state, draw);
  assert.deepEqual(byId(dealt, 'waste').cards.map(card => card.rank), [4, 3, 2]);
  assert.throws(() => applyMove(dealt, move('waste', 0, 'foundation-spades')), /illegal move/i);
  const pass = applyMove(dealt, draw);
  assert.deepEqual(byId(pass, 'waste').cards.map(card => card.rank), [4, 3, 2, 1]);
  const recycled = applyMove(pass, draw);
  assert.deepEqual(byId(recycled, 'stock').cards, byId(state, 'stock').cards);
  const ace = applyMove(pass, move('waste', 3, 'foundation-spades'));
  assert.deepEqual(byId(ace, 'foundation-spades').cards, [card(1)]);
  assert.equal(byId(ace, 'waste').cards.at(-1).rank, 2);
});

test('Spider permits placing on a different suit, but lifts only same-suit runs', () => {
  const state = fixture('spider-two', {
    'tableau-0': [card(8, 'hearts'), card(7)],
    'tableau-1': [card(9)],
    'tableau-2': [card(6, 'hearts')],
  });
  assert.throws(() => applyMove(state, move('tableau-0', 0, 'tableau-1')), /illegal move/i);
  const next = applyMove(state, move('tableau-2', 0, 'tableau-0'));
  assert.equal(byId(next, 'tableau-0').cards.length, 3);
});

test('Spider clears a completed suited run and deals complete rows only to full tableaux', () => {
  const state = fixture('spider', {
    'tableau-0': [card(1)],
    'tableau-1': [card(2, 'hearts', false), ...Array.from({ length: 12 }, (_, i) => card(13 - i))],
    stock: Array.from({ length: 10 }, (_, i) => card(i + 1, 'hearts', false)),
  });
  assert.throws(() => applyMove(state, draw), /illegal move/i);
  const next = applyMove(state, move('tableau-0', 0, 'tableau-1'));
  assert.deepEqual(byId(next, 'tableau-1').cards, [card(2, 'hearts')]);
  assert.equal(byId(next, 'foundation-0').cards.length, 13);
  const fresh = createDeal('spider', 202);
  const deals = applyMove(fresh, draw);
  assert.deepEqual(lengths(deals, 'stock'), [40]);
  assert.equal(pilesOf(deals, 'tableau').filter((pile, i) => pile.cards.length === pilesOf(fresh, 'tableau')[i].cards.length + 1).length, 10);
});

test('FreeCell counts open cells and temporary columns when moving a run', () => {
  const state = fixture('freecell', {
    'tableau-0': [card(8), card(7, 'hearts'), card(6)],
    'tableau-1': [card(9, 'hearts')],
    'tableau-3': [card(10)], 'tableau-4': [card(11)], 'tableau-5': [card(12)],
    'tableau-6': [card(13)], 'tableau-7': [card(9, 'clubs')],
    'cell-1': [card(4)], 'cell-2': [card(5)], 'cell-3': [card(3)],
  });
  assert.throws(() => applyMove(state, move('tableau-0', 0, 'tableau-2')), /illegal move/i);
  assert.throws(() => applyMove(state, move('tableau-0', 0, 'cell-0')), /illegal move/i);
  const next = applyMove(state, move('tableau-0', 0, 'tableau-1'));
  assert.deepEqual(byId(next, 'tableau-1').cards.map(card => card.rank), [9, 8, 7, 6]);
  assert.deepEqual(byId(applyMove(state, move('tableau-0', 2, 'cell-0')), 'cell-0').cards, [card(6)]);
});

test('Pyramid opens covered cards only after both blockers are removed', () => {
  const state = fixture('pyramid', {
    'pyramid-5-0': [card(13)],
    'pyramid-6-0': [card(3)],
    'pyramid-6-1': [card(10, 'hearts')],
  });
  const remove = { type: 'remove', from: 'pyramid-5-0', index: 0 };
  assert.throws(() => applyMove(state, remove), /illegal move/i);
  const pair = { type: 'pair', from: 'pyramid-6-0', index: 0, to: 'pyramid-6-1', targetIndex: 0 };
  const next = applyMove(state, pair);
  const final = applyMove(next, remove);
  assert.equal(gameStatus(final), 'won');
  assert.deepEqual(legalMoves(final), []);
  assert.equal(byId(final, 'foundation-0').cards.length, 3);
});

test('Pyramid can match the exposed waste card and does not recycle its stock', () => {
  const state = fixture('pyramid', {
    'pyramid-6-0': [card(1)],
    'pyramid-6-1': [card(2)],
    stock: [card(12, 'hearts', false)],
  });
  const dealt = applyMove(state, draw);
  const pair = { type: 'pair', from: 'waste', index: 0, to: 'pyramid-6-0', targetIndex: 0 };
  assert.equal(gameStatus(dealt), 'playing');
  assert.throws(() => applyMove(dealt, draw), /illegal move/i);
  assert.equal(gameStatus(applyMove(dealt, pair)), 'blocked');
});

test('Golf ends a run at the King and accepts an adjacent rank in either direction', () => {
  const state = fixture('golf', {
    waste: [card(12)],
    'tableau-0': [card(13)],
    'tableau-1': [card(12, 'hearts')],
    'tableau-2': [card(11)],
    'tableau-3': [card(1)],
  });
  const lower = applyMove(state, move('tableau-2', 0, 'waste'));
  assert.equal(byId(lower, 'waste').cards.at(-1).rank, 11);
  const higher = applyMove(state, move('tableau-0', 0, 'waste'));
  assert.equal(gameStatus(higher), 'blocked');
  assert.throws(() => applyMove(higher, move('tableau-1', 0, 'waste')), /illegal move/i);
  assert.throws(() => applyMove(higher, move('tableau-3', 0, 'waste')), /illegal move/i);
});

test('Yukon can move an unordered face-up tail and can only fill spaces with kings', () => {
  const state = fixture('yukon', {
    'tableau-0': [card(2, 'clubs', false), card(8, 'hearts'), card(13)],
    'tableau-1': [card(9)],
  });
  assert.throws(() => applyMove(state, move('tableau-0', 0, 'tableau-1')), /illegal move/i);
  assert.throws(() => applyMove(state, move('tableau-0', 1, 'tableau-2')), /illegal move/i);
  assert.doesNotThrow(() => applyMove(state, move('tableau-0', 2, 'tableau-2')));
  const next = applyMove(state, move('tableau-0', 1, 'tableau-1'));
  assert.deepEqual(byId(next, 'tableau-0').cards, [card(2, 'clubs')]);
  assert.deepEqual(byId(next, 'tableau-1').cards.map(card => card.rank), [9, 8, 13]);
});
test('winning moves end their deal even if stock actions would otherwise be available', () => {
  const golf = fixture('golf', {
    'tableau-0': [card(4)],
    waste: [card(3)],
    stock: [card(5, 'spades', false)],
  });
  const cleared = applyMove(golf, move('tableau-0', 0, 'waste'));
  assert.equal(gameStatus(cleared), 'won');
  assert.deepEqual(legalMoves(cleared), []);
  assert.throws(() => applyMove(cleared, draw), /illegal move/i);

  for (const variant of ['klondike', 'klondike-three', 'freecell', 'yukon']) {
    const contents = { 'tableau-0': [card(13)] };
    for (const suit of ['spades', 'hearts', 'clubs', 'diamonds']) {
      contents[`foundation-${suit}`] = Array.from({ length: suit === 'spades' ? 12 : 13 }, (_, i) => card(i + 1, suit));
    }
    const final = applyMove(fixture(variant, contents), move('tableau-0', 0, 'foundation-spades'));
    assert.equal(gameStatus(final), 'won', variant);
    assert.deepEqual(legalMoves(final), [], variant);
  }
});
