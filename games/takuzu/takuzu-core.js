'use strict';

// ============================================================
// Takuzu (binary sudoku) core logic — pure, DOM-free.
// Rules: every row/column has an equal count of 0 and 1;
// no three equal values side by side in a row or column.
// Puzzles are generated at runtime from a seed: a valid full
// grid is built first, then cells are removed while the
// solution stays unique (solver counts solutions up to 2).
// ============================================================

(function () {
  // Small, fast, seedable PRNG (mulberry32).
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

  function shuffle(list, rng) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function rowCount(grid, size) {
    const n = grid.length;
    const rows = new Array(size).fill(null).map(() => ({ filled: 0, ones: 0 }));
    const cols = new Array(size).fill(null).map(() => ({ filled: 0, ones: 0 }));
    for (let i = 0; i < n; i++) {
      const v = grid[i];
      if (v === -1) continue;
      const r = Math.floor(i / size);
      const c = i % size;
      rows[r].filled++;
      cols[c].filled++;
      if (v === 1) {
        rows[r].ones++;
        cols[c].ones++;
      }
    }
    return { rows, cols };
  }

  // Would placing v at i break a three-in-a-row window or a balance bound?
  // `state` holds running {rows, cols} counts for the line i belongs to.
  function placementOk(i, v, size, grid, state) {
    const half = size / 2;
    const r = Math.floor(i / size);
    const c = i % size;
    const row = state.rows[r];
    const col = state.cols[c];
    const nextOnes = row.ones + (v === 1 ? 1 : 0);
    const nextFilled = row.filled + 1;
    if (nextOnes > half || nextFilled - nextOnes > half) return false;
    const nextColOnes = col.ones + (v === 1 ? 1 : 0);
    const nextColFilled = col.filled + 1;
    if (nextColOnes > half || nextColFilled - nextColOnes > half) return false;
    // Three-in-a-row windows containing i (row and column), only over filled cells.
    // Row windows.
    for (let start = c - 2; start <= c; start++) {
      if (start < 0 || start + 2 >= size) continue;
      const a = grid[r * size + start];
      const b = grid[r * size + start + 1];
      const d = grid[r * size + start + 2];
      const av = start === c ? v : a;
      const bv = start + 1 === c ? v : b;
      const dv = start + 2 === c ? v : d;
      if (av === v && bv === v && dv === v) return false;
    }
    // Column windows.
    for (let start = r - 2; start <= r; start++) {
      if (start < 0 || start + 2 >= size) continue;
      const a = grid[start * size + c];
      const b = grid[(start + 1) * size + c];
      const d = grid[(start + 2) * size + c];
      const av = start === r ? v : a;
      const bv = start + 1 === r ? v : b;
      const dv = start + 2 === r ? v : d;
      if (av === v && bv === v && dv === v) return false;
    }
    return true;
  }

  // Full valid grid via backtracking (row-major), rng-ordered value choice.
  function generateFull(size, rng) {
    const n = size * size;
    const grid = new Array(n).fill(-1);
    const state = {
      rows: new Array(size).fill(null).map(() => ({ filled: 0, ones: 0 })),
      cols: new Array(size).fill(null).map(() => ({ filled: 0, ones: 0 })),
    };
    const half = size / 2;

    function place(i, v) {
      if (!placementOk(i, v, size, grid, state)) return false;
      grid[i] = v;
      const r = Math.floor(i / size);
      const c = i % size;
      state.rows[r].filled++;
      state.cols[c].filled++;
      if (v === 1) {
        state.rows[r].ones++;
        state.cols[c].ones++;
      }
      return true;
    }

    function unplace(i) {
      const v = grid[i];
      if (v === -1) return;
      grid[i] = -1;
      const r = Math.floor(i / size);
      const c = i % size;
      state.rows[r].filled--;
      state.cols[c].filled--;
      if (v === 1) {
        state.rows[r].ones--;
        state.cols[c].ones--;
      }
    }

    function rec(i) {
      if (i === n) {
        // Exact balance per line only checkable at the end.
        for (let r = 0; r < size; r++) if (state.rows[r].ones !== half) return false;
        for (let c = 0; c < size; c++) if (state.cols[c].ones !== half) return false;
        return true;
      }
      const order = rng() < 0.5 ? [0, 1] : [1, 0];
      for (let k = 0; k < 2; k++) {
        const v = order[k];
        if (place(i, v) && rec(i + 1)) return true;
        unplace(i);
      }
      return false;
    }

    if (!rec(0)) throw new Error('Takuzu: full grid generation failed');
    return grid;
  }

  // Count solutions of a partial grid, stopping at `limit`.
  function countSolutions(puzzleGrid, limit) {
    const n = puzzleGrid.length;
    const size = Math.round(Math.sqrt(n));
    const sol = puzzleGrid.slice();
    const state = rowCount(sol, size);
    const half = size / 2;
    let count = 0;

    function place(i, v) {
      // Balance bounds using current counts (state already includes givens).
      const r = Math.floor(i / size);
      const c = i % size;
      const row = state.rows[r];
      const col = state.cols[c];
      const nextOnes = row.ones + (v === 1 ? 1 : 0);
      const nextFilled = row.filled + 1;
      if (nextOnes > half || nextFilled - nextOnes > half) return false;
      const nextColOnes = col.ones + (v === 1 ? 1 : 0);
      const nextColFilled = col.filled + 1;
      if (nextColOnes > half || nextColFilled - nextColOnes > half) return false;
      for (let start = c - 2; start <= c; start++) {
        if (start < 0 || start + 2 >= size) continue;
        const a = start === c ? v : sol[r * size + start];
        const b = start + 1 === c ? v : sol[r * size + start + 1];
        const d = start + 2 === c ? v : sol[r * size + start + 2];
        if (a === v && b === v && d === v) return false;
      }
      for (let start = r - 2; start <= r; start++) {
        if (start < 0 || start + 2 >= size) continue;
        const a = start === r ? v : sol[start * size + c];
        const b = start + 1 === r ? v : sol[(start + 1) * size + c];
        const d = start + 2 === r ? v : sol[(start + 2) * size + c];
        if (a === v && b === v && d === v) return false;
      }
      sol[i] = v;
      row.filled++;
      col.filled++;
      if (v === 1) {
        row.ones++;
        col.ones++;
      }
      return true;
    }

    function unplace(i, v) {
      sol[i] = -1;
      const r = Math.floor(i / size);
      const c = i % size;
      state.rows[r].filled--;
      state.cols[c].filled--;
      if (v === 1) {
        state.rows[r].ones--;
        state.cols[c].ones--;
      }
    }

    function rec(i) {
      if (count >= limit) return;
      if (i === n) {
        for (let r = 0; r < size; r++) if (state.rows[r].ones !== half) return;
        for (let c = 0; c < size; c++) if (state.cols[c].ones !== half) return;
        count++;
        return;
      }
      if (sol[i] !== -1) {
        rec(i + 1);
        return;
      }
      for (let k = 0; k < 2 && count < limit; k++) {
        const v = k;
        if (place(i, v)) {
          rec(i + 1);
          unplace(i, v);
        }
      }
    }

    rec(0);
    return count;
  }

  function gridFromGivens(puzzle) {
    const n = puzzle.size * puzzle.size;
    const grid = new Array(n).fill(-1);
    puzzle.givens.forEach(function (i) {
      grid[i] = puzzle.solution[i];
    });
    return grid;
  }

  // Indices of cells that currently break a rule (three-in-a-row or line
  // balance). Empty cells are never flagged; balance violations flag every
  // filled cell of the offending line.
  function findConflicts(grid) {
    const n = grid.length;
    const size = Math.round(Math.sqrt(n));
    const half = size / 2;
    const bad = new Set();

    function lineCells(get, len) {
      const vals = [];
      for (let k = 0; k < len; k++) vals.push(get(k));
      return vals;
    }

    // Three-in-a-row (horizontal and vertical).
    for (let r = 0; r < size; r++) {
      for (let c = 0; c + 2 < size; c++) {
        const a = grid[r * size + c];
        const b = grid[r * size + c + 1];
        const d = grid[r * size + c + 2];
        if (a !== -1 && a === b && b === d) {
          bad.add(r * size + c);
          bad.add(r * size + c + 1);
          bad.add(r * size + c + 2);
        }
      }
    }
    for (let c = 0; c < size; c++) {
      for (let r = 0; r + 2 < size; r++) {
        const a = grid[r * size + c];
        const b = grid[(r + 1) * size + c];
        const d = grid[(r + 2) * size + c];
        if (a !== -1 && a === b && b === d) {
          bad.add(r * size + c);
          bad.add((r + 1) * size + c);
          bad.add((r + 2) * size + c);
        }
      }
    }

    // Line balance: ones > half or zeros > half.
    const counts = rowCount(grid, size);
    for (let r = 0; r < size; r++) {
      const zeros = counts.rows[r].filled - counts.rows[r].ones;
      if (counts.rows[r].ones > half || zeros > half) {
        for (let c = 0; c < size; c++) if (grid[r * size + c] !== -1) bad.add(r * size + c);
      }
    }
    for (let c = 0; c < size; c++) {
      const zeros = counts.cols[c].filled - counts.cols[c].ones;
      if (counts.cols[c].ones > half || zeros > half) {
        for (let r = 0; r < size; r++) if (grid[r * size + c] !== -1) bad.add(r * size + c);
      }
    }
    return Array.from(bad).sort(function (a, b) { return a - b; });
  }

  function isWin(grid) {
    for (let i = 0; i < grid.length; i++) if (grid[i] === -1) return false;
    return findConflicts(grid).length === 0;
  }

  function formatTime(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(s / 60);
    return m + ':' + String(s % 60).padStart(2, '0');
  }

  // Full puzzle: {size, seed, givens (sorted indices), solution}.
  function generatePuzzle(seed, size, givenTarget) {
    const rng = mulberry32(seed);
    const solution = generateFull(size, rng);
    const all = [];
    for (let i = 0; i < size * size; i++) all.push(i);
    shuffle(all, rng);
    const givens = new Set(all);
    for (let k = 0; k < all.length; k++) {
      if (givens.size <= givenTarget) break;
      const i = all[k];
      givens.delete(i);
      const trial = new Array(size * size).fill(-1);
      givens.forEach(function (j) { trial[j] = solution[j]; });
      // Keep the removal only while the solution stays unique.
      if (countSolutions(trial, 2) !== 1) givens.add(i);
    }
    return {
      size: size,
      seed: seed,
      givens: Array.from(givens).sort(function (a, b) { return a - b; }),
      solution: solution,
    };
  }

  window.TakuzuCore = {
    mulberry32: mulberry32,
    shuffle: shuffle,
    generatePuzzle: generatePuzzle,
    gridFromGivens: gridFromGivens,
    countSolutions: countSolutions,
    findConflicts: findConflicts,
    isWin: isWin,
    formatTime: formatTime,
  };
})();