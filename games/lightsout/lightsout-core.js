'use strict';

// ============================================================
// Lights Out core logic — pure, DOM-free.
// The board is a bitmask: bit i = лампа на индекс i (row-major,
// N² ≤ 25 бита → един JS number). Натиск по лампа i обръща нейната
// маска: board ^= mask[i]. Пъзелите се генерират чрез scramble от
// напълно гасеното състояние с K случайни РАЗЛИЧНИ натиска —
// решимостта е гарантирана по конструкция (натискът е инволюция
// и редът не е съществен), без solver.
// ============================================================

(function () {
  // Small, fast, seedable PRNG (mulberry32) — same as Takuzu/Minesweeper/Mastermind.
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

  // Маски на натисканията: бит i + ортоголните съседи на i.
  function makeMasks(size) {
    const masks = new Array(size * size);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const i = r * size + c;
        let m = 1 << i;
        if (r > 0) m |= 1 << (i - size);
        if (r < size - 1) m |= 1 << (i + size);
        if (c > 0) m |= 1 << (i - 1);
        if (c < size - 1) m |= 1 << (i + 1);
        masks[i] = m;
      }
    }
    return masks;
  }

  // Натиск по лампа: обръща лампата и съседите ѝ.
  function press(board, mask) {
    return board ^ mask;
  }

  // Scramble от гасено състояние с K случайни РАЗЛИЧНИ натиска.
  // Връща { board, presses, seedUsed }. Ако резултатът отново е
  // напълно гасен (възможно при subset от ядрото на матрицата на
  // натисканията), опитва се следващият seed (до 10 опита) —
  // пъзълът никога не е тривиално решен.
  function scramble(seed, size, k) {
    const n = size * size;
    k = Math.max(1, Math.min(k, n));
    const masks = makeMasks(size);
    for (let attempt = 0; attempt < 10; attempt++) {
      const usedSeed = (seed + attempt) >>> 0;
      const rng = mulberry32(usedSeed);
      // Fisher–Yates partial shuffle: избери k distintas клетки.
      const pool = [];
      for (let i = 0; i < n; i++) pool.push(i);
      for (let i = 0; i < k; i++) {
        const j = i + Math.floor(rng() * (n - i));
        const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      const presses = pool.slice(0, k);
      let board = 0;
      presses.forEach(function (i) { board ^= masks[i]; });
      if (board !== 0) {
        return { board: board, presses: presses, seedUsed: usedSeed };
      }
    }
    // Изключително малковероятен fallback: детерминистичена нетривиална дъска.
    return { board: masks[0], presses: [0], seedUsed: seed >>> 0 };
  }

  function isWin(board) {
    return board === 0;
  }

  // ============================================================
  // Независим решател (Гаусова елиминация над GF(2)).
  // Решава A·x = b, където A[i][j] = 1 само ако натиск по лампа j
  // обръща лампа i. Матрицата A е симетрична и ред i = mask[i]
  // (защото „съсед" е симетрична връзка), b = board.
  // Връща масив от индекси на лампи за натиск (едно решение) или
  // null, ако дъската е нерешима. Това е независимо доказателство
  // за решимостта — използва се за проверка на генерираните пъзели
  // и за функцията „Покажи решението".
  // ============================================================
  function solve(board, size) {
    const n = size * size;
    const masks = makeMasks(size);
    const coefMask = (1 << n) - 1;      // битове 0..n-1 = коефициентите
    // Ред i: коефициенти = mask[i], rhs = бит i на board.
    const rows = new Array(n);
    for (let i = 0; i < n; i++) {
      rows[i] = masks[i] | (((board >> i) & 1) << n);
    }
    // Превод до редуцирана стъпаловидна форма (RREF).
    const pivotCols = [];
    let pr = 0;
    for (let col = 0; col < n && pr < n; col++) {
      let found = -1;
      for (let r = pr; r < n; r++) {
        if ((rows[r] >> col) & 1) { found = r; break; }
      }
      if (found === -1) continue;       // свободна променлива
      const tmp = rows[pr]; rows[pr] = rows[found]; rows[found] = tmp;
      for (let r = 0; r < n; r++) {
        if (r !== pr && ((rows[r] >> col) & 1)) rows[r] ^= rows[pr];
      }
      pivotCols.push(col);
      pr++;
    }
    // Несъвместимост: ред с нулеви коефициенти и rhs=1 → нерешима.
    for (let r = 0; r < n; r++) {
      if ((rows[r] & coefMask) === 0 && ((rows[r] >> n) & 1) === 1) return null;
    }
    // Частно решение: свободните променливи = 0; x[pivotCol] = rhs на реда.
    const presses = [];
    for (let idx = 0; idx < pivotCols.length; idx++) {
      if ((rows[idx] >> n) & 1) presses.push(pivotCols[idx]);
    }
    return presses;
  }

  function isSolvable(board, size) {
    return solve(board, size) !== null;
  }

  // Save/restore: seed + board + moves + elapsed (ниво се добавя от DOM-а).
  function serialize(state, elapsed) {
    return {
      seed: state.seed >>> 0,
      board: state.board >>> 0,
      moves: state.moves | 0,
      elapsed: elapsed | 0,
    };
  }

  function deserialize(data) {
    if (typeof data.board !== 'number' || !isFinite(data.board)) {
      throw new Error('Lights Out: corrupt save');
    }
    return {
      seed: data.seed >>> 0,
      board: data.board >>> 0,
      moves: data.moves | 0,
    };
  }

  function formatTime(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(s / 60);
    return m + ':' + String(s % 60).padStart(2, '0');
  }

  window.LightsOutCore = {
    mulberry32: mulberry32,
    makeMasks: makeMasks,
    press: press,
    scramble: scramble,
    solve: solve,
    isSolvable: isSolvable,
    isWin: isWin,
    serialize: serialize,
    deserialize: deserialize,
    formatTime: formatTime,
  };
})();