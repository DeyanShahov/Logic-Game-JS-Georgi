'use strict';

// ============================================================
// Неограма — чиста логика без DOM (подсказки, solver за
// проверка на уникалност, проверки за грешки и победа).
// Съзнателно разделена от script.js, за да е тестваема
// изолирано (_coretest.html).
// ============================================================

// Нормализира grid от низове ('0'/'1') към масив от масиви числа.
function toNumbers(grid) {
  return grid.map(row => row.split('').map(Number));
}

// Последователности от единици (runs) в масив от клетки.
// Празъчен ред/колона връща [0], за да има винаги подсказка.
function runs(cells) {
  const out = [];
  let run = 0;
  for (const v of cells) {
    if (v === 1) run++;
    else if (run > 0) { out.push(run); run = 0; }
  }
  if (run > 0) out.push(run);
  return out.length ? out : [0];
}

// Подсказки за целия grid: { rows: [[...]], cols: [[...]] }.
function computeHints(numbersGrid) {
  const n = numbersGrid.length;
  const rows = numbersGrid.map(runs);
  const cols = [];
  for (let c = 0; c < n; c++) {
    cols.push(runs(numbersGrid.map(row => row[c])));
  }
  return { rows, cols };
}

// Всички редове (bitmask) с ширина size, съвпадащи с дадените
// подсказки за реда. Подсказката [0] дава точно един вариант: 0.
function enumerateRows(hints, size) {
  const results = [];
  if (hints.length === 1 && hints[0] === 0) return [0];

  const k = hints.length;
  const total = hints.reduce((a, b) => a + b, 0);

  // Дължина на опашката: колко клетки са нужни най-много от тук
  // нататък (блокове + задължителни празнини между тях).
  const suffix = new Array(k + 1).fill(0);
  for (let i = k - 1; i >= 0; i--) {
    suffix[i] = suffix[i + 1] + hints[i] + (i < k - 1 ? 1 : 0);
  }

  function place(i, pos, mask) {
    if (i === k) { results.push(mask); return; }
    // Клетки, нужни след блок i: неговата празнина + опашката suffix[i+1].
    const needed = suffix[i + 1] + (i < k - 1 ? 1 : 0);
    for (let start = pos; start + hints[i] + needed <= size; start++) {
      place(i + 1, start + hints[i] + 1, mask | blockMask(start, hints[i]));
    }
  }

  place(0, 0, 0);
  return results;
}

function blockMask(start, len) {
  let m = 0;
  for (let i = 0; i < len; i++) m |= 1 << (start + i);
  return m;
}

// Брои решенията на nonogram-а до достигане на limit.
// DFS по редове; колоновите състояния (текуща дължина на run +
// завършени run-ове) се следят инкрементално с рязане на клони.
function countSolutions(rowHints, colHints, size, limit = 2) {
  const rowOptions = rowHints.map(h => enumerateRows(h, size));
  // Ако някога ред няма възможен вариант — нула решения.
  if (rowOptions.some(opts => opts.length === 0)) return 0;

  let count = 0;

  function dfs(row, curRun, done) {
    if (count >= limit) return;

    if (row === size) {
      // Финализиране на колоните: отворените run-ове трябва да
      // съвпадат с следващата подсказка, всички трябва да са пълни.
      for (let c = 0; c < size; c++) {
        // Празна колона (подсказка [0]): трябва да остане наистина празна.
        if (colHints[c].length === 1 && colHints[c][0] === 0) {
          if (curRun[c] > 0 || done[c] > 0) return;
          continue;
        }
        let run = curRun[c];
        let d = done[c];
        if (run > 0) {
          if (d >= colHints[c].length || run !== colHints[c][d]) return;
          d++;
        }
        if (d !== colHints[c].length) return;
      }
      count++;
      return;
    }

    for (const mask of rowOptions[row]) {
      const nr = curRun.slice();
      const nd = done.slice();
      let ok = true;

      for (let c = 0; c < size; c++) {
        if ((mask >> c) & 1) {
          // Запълнена клетка: run-ът не може да надхвърли текущата
          // колонова подсказка, нито да започва след всички них.
          if (nd[c] >= colHints[c].length) { ok = false; break; }
          if (nr[c] + 1 > colHints[c][nd[c]]) { ok = false; break; }
          nr[c]++;
        } else if (nr[c] > 0) {
          // Празна клетка затваря отворения run: трябва да е точен.
          if (nr[c] !== colHints[c][nd[c]]) { ok = false; break; }
          nd[c]++;
          nr[c] = 0;
        }
      }

      if (ok) dfs(row + 1, nr, nd);
      if (count >= limit) return;
    }
  }

  dfs(0, new Array(size).fill(0), new Array(size).fill(0));
  return count;
}

// Валидация на пъзъл по неговия grid (низ от '0'/'1'):
// { valid, count } — valid == (count === 1).
function validatePuzzle(grid) {
  const numbers = toNumbers(grid);
  const hints = computeHints(numbers);
  const count = countSolutions(hints.rows, hints.cols, numbers.length, 2);
  return { valid: count === 1, count };
}

// Грешни клетки: играч е запълнил (mark === 1), но решението е 0.
// Връща Set от позиции r * size + c. X маркировките не се смятат.
function wrongCells(marks, solution) {
  const size = solution.length;
  const wrong = new Set();
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (marks[r][c] === 1 && solution[r][c] === 0) wrong.add(r * size + c);
    }
  }
  return wrong;
}

// Победа: всички клетки са маркирани (1 или 2) и няма грешни
// запълвания. (При пълна мрежа без грешки силуетът е възстановен.)
function checkWin(marks, solution) {
  const size = solution.length;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (marks[r][c] === 0) return false;
    }
  }
  return wrongCells(marks, solution).size === 0;
}

// Тестваеми чисти функции за външни проверки (тест страница, конзола)
window.NonogramCore = {
  toNumbers,
  computeHints,
  enumerateRows,
  countSolutions,
  validatePuzzle,
  wrongCells,
  checkWin
};