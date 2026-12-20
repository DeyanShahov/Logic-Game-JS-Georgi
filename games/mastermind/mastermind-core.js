'use strict';

// ============================================================
// Mastermind core logic — pure, DOM-free.
// The secret code is N slots over a palette of C colours,
// repeats allowed (classic rules). Feedback per guess:
// exact = colour+position pegs; colorOnly = colour-only pegs,
// counted without double-booking a code slot.
// The code is generated from a seed, so saves stay small and
// restorable (only seed + guesses are stored).
// ============================================================

(function () {
  // Small, fast, seedable PRNG (mulberry32) — same as Takuzu/Minesweeper.
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Secret code: n values in [0, c), repeats allowed.
  function generateCode(seed, n, c) {
    const rng = mulberry32(seed);
    const code = new Array(n);
    for (let i = 0; i < n; i++) code[i] = Math.floor(rng() * c);
    return code;
  }

  // Classic Mastermind feedback.
  // exact  = positions where guess[i] === code[i].
  // colorOnly = for the remaining colours, min(count in guess, count in code)
  //             minus the exact matches — no slot is counted twice.
  function scoreGuess(code, guess) {
    let exact = 0;
    const restCode = [];
    const restGuess = [];
    for (let i = 0; i < code.length; i++) {
      if (guess[i] === code[i]) exact++;
      else {
        restCode.push(code[i]);
        restGuess.push(guess[i]);
      }
    }
    const pool = {};
    restCode.forEach(function (v) { pool[v] = (pool[v] || 0) + 1; });
    let colorOnly = 0;
    restGuess.forEach(function (v) {
      if (pool[v] > 0) {
        pool[v]--;
        colorOnly++;
      }
    });
    return { exact: exact, colorOnly: colorOnly };
  }

  function isWin(code, guess) {
    if (guess.length !== code.length) return false;
    for (let i = 0; i < code.length; i++) if (guess[i] !== code[i]) return false;
    return true;
  }

  // Save/restore: only seed + level + guesses + elapsed.
  function serialize(state, elapsed) {
    return {
      seed: state.seed >>> 0,
      level: state.level,
      positions: state.positions,
      colors: state.colors,
      guesses: state.guesses.map(function (g) { return g.slice(); }),
      elapsed: elapsed | 0,
    };
  }

  function deserialize(data) {
    if (!Array.isArray(data.guesses)) throw new Error('Mastermind: corrupt save');
    return {
      seed: data.seed >>> 0,
      level: data.level,
      positions: data.positions,
      colors: data.colors,
      guesses: data.guesses.map(function (g) { return g.slice(); }),
    };
  }

  function formatTime(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(s / 60);
    return m + ':' + String(s % 60).padStart(2, '0');
  }

  window.MastermindCore = {
    mulberry32: mulberry32,
    generateCode: generateCode,
    scoreGuess: scoreGuess,
    isWin: isWin,
    serialize: serialize,
    deserialize: deserialize,
    formatTime: formatTime,
  };
})();