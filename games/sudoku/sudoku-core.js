'use strict';

// ============================================================
// Судоку — чиста логика без DOM (генерация, solver, конфликти).
// Съзнателно разделена от script.js, за да е тестваема изолирано.
// ============================================================

const SIZE = 9;
const LEVEL_CLUES = { easy: 36, medium: 30, hard: 26 };
const LEVEL_LABELS = { easy: 'Лесна', medium: 'Средна', hard: 'Трудна' };

function boxIndex(r, c) {
  return Math.floor(r / 3) * 3 + Math.floor(c / 3);
}

function emptyBoard() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function shuffled(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Брои решенията до достигане на limit (за проверка на уникалност).
// MRV (минимум кандидати) за бързина; grid се възстановява след извикване.
function countSolutions(grid, limit = 2) {
  const rows = new Array(SIZE).fill(0);
  const cols = new Array(SIZE).fill(0);
  const boxes = new Array(SIZE).fill(0);
  const empties = [];

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = grid[r][c];
      if (v !== 0) {
        const b = 1 << v;
        rows[r] |= b; cols[c] |= b; boxes[boxIndex(r, c)] |= b;
      } else {
        empties.push(r * SIZE + c);
      }
    }
  }

  let count = 0;

  function solve() {
    if (count >= limit) return;

    // Избери празната клетка с най-малко кандидати
    let pick = -1, pickMask = 0, pickN = 10;
    for (const pos of empties) {
      if (grid[(pos / SIZE) | 0][pos % SIZE] !== 0) continue;
      const r = (pos / SIZE) | 0, c = pos % SIZE;
      const mask = 0b1111111110 & ~(rows[r] | cols[c] | boxes[boxIndex(r, c)]);
      let n = 0;
      for (let m = mask; m; m >>= 1) n += m & 1;
      if (n === 0) return; // мъртъв вход
      if (n < pickN) {
        pickN = n; pick = pos; pickMask = mask;
        if (n === 1) break;
      }
    }

    if (pick === -1) { count++; return; } // няма празни => пълно решение

    const r = (pick / SIZE) | 0, c = pick % SIZE;
    for (let v = 1; v <= SIZE; v++) {
      const b = 1 << v;
      if (!(pickMask & b)) continue;
      grid[r][c] = v; rows[r] |= b; cols[c] |= b; boxes[boxIndex(r, c)] |= b;
      solve();
      grid[r][c] = 0; rows[r] &= ~b; cols[c] &= ~b; boxes[boxIndex(r, c)] &= ~b;
      if (count >= limit) return;
    }
  }

  solve();
  return count;
}

// Пълна решена дъска чрез backtracking с разбъркани кандидати.
function generateSolved() {
  const g = emptyBoard();
  const rows = new Array(SIZE).fill(0);
  const cols = new Array(SIZE).fill(0);
  const boxes = new Array(SIZE).fill(0);

  function fill(pos) {
    if (pos === SIZE * SIZE) return true;
    const r = (pos / SIZE) | 0, c = pos % SIZE;
    for (const v of shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
      const b = 1 << v;
      if ((rows[r] | cols[c] | boxes[boxIndex(r, c)]) & b) continue;
      g[r][c] = v; rows[r] |= b; cols[c] |= b; boxes[boxIndex(r, c)] |= b;
      if (fill(pos + 1)) return true;
      g[r][c] = 0; rows[r] &= ~b; cols[c] &= ~b; boxes[boxIndex(r, c)] &= ~b;
    }
    return false;
  }

  fill(0);
  return g;
}

// Изкършване на клетки така, че решението да остане уникално.
function generatePuzzle(level) {
  const solution = generateSolved();
  const puzzle = solution.map(row => row.slice());
  const target = LEVEL_CLUES[level] || LEVEL_CLUES.medium;
  let clues = SIZE * SIZE;

  for (const pos of shuffled([...Array(SIZE * SIZE).keys()])) {
    if (clues <= target) break;
    const r = (pos / SIZE) | 0, c = pos % SIZE;
    const saved = puzzle[r][c];
    puzzle[r][c] = 0;
    if (countSolutions(puzzle.map(row => row.slice()), 2) === 1) {
      clues--;
    } else {
      puzzle[r][c] = saved;
    }
  }

  return { puzzle, solution };
}

// Конфликт = еднаква цифра в един ред/колона/3×3 блок.
// Връща SET от позиции на ВЪВДЕДЕНите клетки, които се дублират
// (дадените клетки не се маркират, но участват в преброяването).
function computeConflicts(board, puzzle) {
  const conflicts = new Set();
  const groups = [];

  for (let i = 0; i < SIZE; i++) {
    groups.push(Array.from({ length: SIZE }, (_, c) => i * SIZE + c));          // ред
    groups.push(Array.from({ length: SIZE }, (_, r) => r * SIZE + i));          // колона
  }
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const pos = [];
      for (let r = br * 3; r < br * 3 + 3; r++) {
        for (let c = bc * 3; c < bc * 3 + 3; c++) pos.push(r * SIZE + c);
      }
      groups.push(pos);
    }
  }

  for (const group of groups) {
    const byDigit = new Map();
    for (const pos of group) {
      const v = board[(pos / SIZE) | 0][pos % SIZE];
      if (v === 0) continue;
      if (!byDigit.has(v)) byDigit.set(v, []);
      byDigit.get(v).push(pos);
    }
    for (const [v, positions] of byDigit) {
      if (positions.length < 2) continue;
      for (const pos of positions) {
        const r = (pos / SIZE) | 0, c = pos % SIZE;
        if (puzzle[r][c] === 0) conflicts.add(pos);
      }
    }
  }
  return conflicts;
}

// Тестваеми чисти функции за външни проверки (тест страница, конзола)
window.SudokuCore = {
  generatePuzzle,
  generateSolved,
  countSolutions,
  computeConflicts,
  emptyBoard,
  boxIndex,
  LEVEL_CLUES,
  LEVEL_LABELS
};