'use strict';

// ============================================================
// Minesweeper core logic — pure, DOM-free.
// Classic rules: a number on an opened cell counts the mines in
// its 8 neighbours; zero cells flood-fill; opening a mine loses.
// Mines are placed lazily on the FIRST click (deferred placement):
// the 3x3 zone around the first cell is always mine-free, so the
// opening move is guaranteed safe. Layout is deterministic from
// (seed, firstClick), which is all a save needs to rebuild it.
// ============================================================

(function () {
  // Small, fast, seedable PRNG (mulberry32) — same as TakuzuCore.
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

  // Cell states.
  var CLOSED = 0;
  var OPENED = 1;
  var FLAGGED = 2;

  // game: {rows, cols, mineCount, seed, firstClick, mines (bool[]|null),
  //        counts (number[]|null), cells (CLOSED|OPENED|FLAGGED)[],
  //        status: 'ready'|'playing'|'won'|'lost', revealedMines: bool}
  function createGame(rows, cols, mineCount, seed) {
    const n = rows * cols;
    if (!(rows > 0 && cols > 0)) throw new Error('Minesweeper: bad board size');
    if (!(mineCount >= 1 && mineCount < n - 8)) {
      // -8 keeps room for a full 3x3 safe zone around any first click.
      throw new Error('Minesweeper: bad mine count');
    }
    return {
      rows: rows,
      cols: cols,
      mineCount: mineCount,
      seed: seed >>> 0,
      firstClick: -1,
      mines: null,
      counts: null,
      cells: new Array(n).fill(CLOSED),
      status: 'ready',
      revealedMines: false,
    };
  }

  function neighborsIdx(game, i) {
    const r = Math.floor(i / game.cols);
    const c = i % game.cols;
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const rr = r + dr;
        const cc = c + dc;
        if (rr < 0 || rr >= game.rows || cc < 0 || cc >= game.cols) continue;
        out.push(rr * game.cols + cc);
      }
    }
    return out;
  }

  // Deferred placement: mines go in on the first click, never inside the
  // 3x3 zone around it. Deterministic from (seed, firstIndex).
  function placeMines(game, firstIndex) {
    const n = game.rows * game.cols;
    const rng = mulberry32(game.seed);
    const safe = new Set(neighborsIdx(game, firstIndex));
    safe.add(firstIndex);
    let candidates = [];
    for (let i = 0; i < n; i++) if (!safe.has(i)) candidates.push(i);
    if (candidates.length < game.mineCount) {
      // Extremely small board fallback: safe zone shrinks to the cell itself.
      candidates = [];
      for (let i = 0; i < n; i++) if (i !== firstIndex) candidates.push(i);
    }
    shuffle(candidates, rng);
    const mines = new Array(n).fill(false);
    for (let k = 0; k < game.mineCount; k++) mines[candidates[k]] = true;
    const counts = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      if (!mines[i]) continue;
      neighborsIdx(game, i).forEach(function (j) { counts[j]++; });
    }
    game.mines = mines;
    game.counts = counts;
    game.firstClick = firstIndex;
  }

  // Open one cell (flood-fills through zero regions). Flagged cells are
  // never auto-opened (classic behaviour). Returns what happened.
  function open(game, i) {
    if (game.status === 'won' || game.status === 'lost') {
      return { revealed: [], hitMine: false };
    }
    if (game.cells[i] !== CLOSED) return { revealed: [], hitMine: false };
    if (!game.mines) placeMines(game, i);
    if (game.mines[i]) {
      game.cells[i] = OPENED;
      game.status = 'lost';
      game.revealedMines = true;
      return { revealed: [i], hitMine: true };
    }
    const revealed = [];
    const stack = [i];
    while (stack.length) {
      const j = stack.pop();
      if (game.cells[j] !== CLOSED) continue;
      game.cells[j] = OPENED;
      revealed.push(j);
      if (game.counts[j] === 0) {
        neighborsIdx(game, j).forEach(function (k) {
          if (game.cells[k] === CLOSED) stack.push(k);
        });
      }
    }
    game.status = 'playing';
    if (isWin(game)) game.status = 'won';
    return { revealed: revealed, hitMine: false };
  }

  // Toggle a flag on a closed/flagged cell. Allowed before the first click
  // too (mines are not placed yet; a flag only marks the cell).
  function toggleFlag(game, i) {
    if (game.status === 'won' || game.status === 'lost') return false;
    if (game.cells[i] === CLOSED) {
      game.cells[i] = FLAGGED;
      return true;
    }
    if (game.cells[i] === FLAGGED) {
      game.cells[i] = CLOSED;
      return true;
    }
    return false; // opened cells cannot be flagged
  }

  // Win = every non-mine cell is opened (flags on safe cells block the win
  // until removed — classic rule).
  function isWin(game) {
    if (!game.mines) return false;
    for (let i = 0; i < game.cells.length; i++) {
      if (!game.mines[i] && game.cells[i] !== OPENED) return false;
    }
    return true;
  }

  function flagCount(game) {
    let n = 0;
    for (let i = 0; i < game.cells.length; i++) {
      if (game.cells[i] === FLAGGED) n++;
    }
    return n;
  }

  function openedCount(game) {
    let n = 0;
    for (let i = 0; i < game.cells.length; i++) {
      if (game.cells[i] === OPENED) n++;
    }
    return n;
  }

  // Save/restore. Only 'playing' states are saved (won/lost clear the save).
  // Mines are NOT stored — they are rebuilt from (seed, firstClick).
  function serialize(game, elapsed) {
    return {
      rows: game.rows,
      cols: game.cols,
      mineCount: game.mineCount,
      seed: game.seed,
      firstClick: game.firstClick,
      cells: game.cells.slice(),
      elapsed: elapsed | 0,
    };
  }

  function deserialize(data) {
    const game = createGame(data.rows, data.cols, data.mineCount, data.seed);
    if (data.firstClick >= 0) placeMines(game, data.firstClick);
    if (!data.cells || data.cells.length !== game.rows * game.cols) {
      throw new Error('Minesweeper: corrupt save');
    }
    game.cells = data.cells.slice();
    game.status = 'playing';
    return game;
  }

  function formatTime(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(s / 60);
    return m + ':' + String(s % 60).padStart(2, '0');
  }

  window.MinesweeperCore = {
    CLOSED: CLOSED,
    OPENED: OPENED,
    FLAGGED: FLAGGED,
    mulberry32: mulberry32,
    createGame: createGame,
    placeMines: placeMines,
    neighborsIdx: neighborsIdx,
    open: open,
    toggleFlag: toggleFlag,
    isWin: isWin,
    flagCount: flagCount,
    openedCount: openedCount,
    serialize: serialize,
    deserialize: deserialize,
    formatTime: formatTime,
  };
})();