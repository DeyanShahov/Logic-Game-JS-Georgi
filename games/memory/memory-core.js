/*
 * Memory & associations — pure game logic (no DOM).
 * Exported as window.MemoryCore so _coretest.html can unit-test it
 * and script.js can consume it in the browser.
 */
window.MemoryCore = (function () {
  'use strict';

  /**
   * Fisher–Yates shuffle on a copy; optional rng for deterministic tests.
   * @param {Array} list
   * @param {function(): number} [rng]
   * @returns {Array} new shuffled array
   */
  function shuffle(list, rng) {
    const r = typeof rng === 'function' ? rng : Math.random;
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /**
   * Build the deck: two cards per pair (sides 'a' and 'b'), shuffled.
   * Card shape: { pairId, side, kind, label }.
   * @param {{pairs: Array}} puzzle
   * @param {function(): number} [rng]
   * @returns {Array} shuffled deck
   */
  function buildDeck(puzzle, rng) {
    const cards = [];
    (puzzle.pairs || []).forEach(function (p) {
      cards.push({ pairId: p.id, side: 'a', kind: p.a.kind, label: p.a.label });
      cards.push({ pairId: p.id, side: 'b', kind: p.b.kind, label: p.b.label });
    });
    return shuffle(cards, rng);
  }

  /**
   * Two cards match when they belong to the same pair and are different sides.
   * @param {object|null} cardA
   * @param {object|null} cardB
   * @returns {boolean}
   */
  function isMatch(cardA, cardB) {
    return !!cardA && !!cardB &&
      cardA.pairId === cardB.pairId &&
      cardA.side !== cardB.side;
  }

  /**
   * Win condition: every pair has been matched.
   * @param {number} matchedCount
   * @param {number} totalPairs
   * @returns {boolean}
   */
  function checkWin(matchedCount, totalPairs) {
    return totalPairs > 0 && matchedCount === totalPairs;
  }

  /**
   * Seconds → "m:ss" string.
   * @param {number} totalSeconds
   * @returns {string}
   */
  function formatTime(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  }

  /**
   * Validate one puzzle against the collection rules.
   * Returns a list of problem strings (empty = valid).
   * @param {object} puzzle
   * @param {number} expectedPairs
   * @returns {string[]}
   */
  function validatePuzzle(puzzle, expectedPairs) {
    const problems = [];
    if (!puzzle || typeof puzzle !== 'object') {
      return ['празен пъзел'];
    }
    const pairs = puzzle.pairs || [];
    if (pairs.length !== expectedPairs) {
      problems.push('брой двойки ' + pairs.length + ', очаквани ' + expectedPairs);
    }
    const ids = new Set();
    const labels = new Set();
    pairs.forEach(function (p, i) {
      if (ids.has(p.id)) problems.push('дублиран pairId ' + p.id);
      ids.add(p.id);
      if (!p.a || !p.b || !p.a.label || !p.b.label) {
        problems.push('двойка ' + i + ' с липсващ етикет');
        return;
      }
      if (!p.why || !String(p.why).trim()) {
        problems.push('двойка ' + i + ' без обяснение');
      }
      [p.a.label, p.b.label].forEach(function (l) {
        if (labels.has(l)) problems.push('дублиран етикет „' + l + '"');
        labels.add(l);
      });
    });
    return problems;
  }

  return { shuffle: shuffle, buildDeck: buildDeck, isMatch: isMatch, checkWin: checkWin, formatTime: formatTime, validatePuzzle: validatePuzzle };
})();