'use strict';

// DOM и състояние на играта. Чистата логика е в sudoku-core.js.
// ============================================================

const SAVE_KEY = 'sudoku-save';

let level = 'medium';
let puzzle = null;      // 9×9, 0 = празна (дадени клетки != 0)
let solution = null;    // 9×9 пълно решение
let board = null;       // 9×9 текущи стойности
let notes = null;       // 9×9 битмаски (bit v = кандидат v)
let mistakes = 0;
let selected = null;    // {r, c} или null
let notesMode = false;
let won = false;
let solutionMode = false; // показва решението вместо текущата игра (само за преглед)
let solutionUsed = false; // ако е гледано решението — резултатът не се записва
let undoStack = [];
let saveTimer = null;
let elapsed = 0;        // изтекли секунди (за класирането, Фаза 10)
let timerId = null;

const boardEl = document.getElementById('board');
const padEl = document.getElementById('pad');
const statusEl = document.getElementById('status-line');
const levelBadgeEl = document.getElementById('level-badge');
const btnNew = document.getElementById('btn-new');
const btnContinue = document.getElementById('btn-continue');
const btnUndo = document.getElementById('btn-undo');
const btnNotes = document.getElementById('btn-notes');
const btnSolution = document.getElementById('btn-solution');
const btnErase = document.getElementById('btn-erase');
const winOverlay = document.getElementById('win-overlay');
const winSummary = document.getElementById('win-summary');
const btnWinNew = document.getElementById('btn-win-new');
const levelModal = document.getElementById('level-modal');
const levelForm = document.getElementById('level-form');
const levelCancel = document.getElementById('level-cancel');
const hudTime = document.getElementById('hud-time');
const btnTop5 = document.getElementById('btn-top5');

const cellButtons = [];

function setStatus(message) {
  statusEl.textContent = message;
}

// --- Таймер (нужен за формулата за точки; лек counter без ограничение) ---

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return m + ':' + String(s).padStart(2, '0');
}

function renderTime() {
  hudTime.textContent = '⏱ ' + formatTime(elapsed);
}

function stopTimer() {
  if (timerId !== null) { clearInterval(timerId); timerId = null; }
}

function startTimer() {
  stopTimer();
  renderTime();
  timerId = setInterval(() => {
    elapsed++;
    renderTime();
  }, 1000);
}

function buildBoard() {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      if (c % 3 === 2 && c !== SIZE - 1) cell.classList.add('cell--box-r');
      if (r % 3 === 2 && r !== SIZE - 1) cell.classList.add('cell--box-b');
      cell.dataset.pos = String(r * SIZE + c);
      cell.addEventListener('click', () => selectCell(r, c));
      boardEl.appendChild(cell);
      cellButtons.push(cell);
    }
  }
}

function buildPad() {
  for (let v = 1; v <= 9; v++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn--secondary';
    btn.textContent = String(v);
    btn.addEventListener('click', () => inputDigit(v));
    padEl.appendChild(btn);
  }
}

function selectCell(r, c) {
  if (solutionMode) return; // в режим „Решение“ дъската е само за преглед
  selected = { r, c };
  render();
}

function pushUndo(r, c) {
  undoStack.push({ r, c, value: board[r][c], notes: notes[r][c] });
  if (undoStack.length > 200) undoStack.shift();
}

function inputDigit(v) {
  if (!puzzle || won || solutionMode) return;
  if (!selected) { setStatus('Първо избери клетка от дъската.'); return; }
  const { r, c } = selected;
  if (puzzle[r][c] !== 0) { setStatus('Това е дадена клетка — не се променя.'); return; }

  if (notesMode) {
    pushUndo(r, c);
    notes[r][c] ^= (1 << v);
    render();
    scheduleSave();
    return;
  }

  if (board[r][c] === v) return;
  pushUndo(r, c);
  board[r][c] = v;
  notes[r][c] = 0;
  if (v !== solution[r][c]) mistakes++;

  if (checkWin()) { onWin(); return; }
  render();
  scheduleSave();
}

function eraseCell() {
  if (!puzzle || won || solutionMode) return;
  if (!selected) { setStatus('Първо избери клетка от дъската.'); return; }
  const { r, c } = selected;
  if (puzzle[r][c] !== 0) { setStatus('Това е дадена клетка — не се променя.'); return; }
  if (board[r][c] === 0 && notes[r][c] === 0) return;

  pushUndo(r, c);
  board[r][c] = 0;
  notes[r][c] = 0;
  render();
  scheduleSave();
}

function undo() {
  if (!puzzle || won || solutionMode) return;
  const prev = undoStack.pop();
  if (!prev) { setStatus('Няма какво да се отмени.'); return; }
  board[prev.r][prev.c] = prev.value;
  notes[prev.r][prev.c] = prev.notes;
  render();
  scheduleSave();
}

function checkWin() {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] === 0) return false;
    }
  }
  return computeConflicts(board, puzzle).size === 0;
}

function onWin() {
  won = true;
  stopTimer();
  winSummary.textContent =
    `Ниво: ${LEVEL_LABELS[level]} · Грешки: ${mistakes}`;
  winOverlay.hidden = false;
  btnWinNew.focus();
  scheduleSave();
  // Класиране: точки само при спечелена игра (Фаза 10).
  if (window.LGLeaderboard) {
    window.LGLeaderboard.winFlow({
      game: 'sudoku',
      level: level,
      stats: { seconds: elapsed, mistakes: mistakes },
      disqualified: solutionUsed
    });
  }
}

function render() {
  // В режим „Решение“ дъската показва solution; игровото състояние не се пипа.
  const showSolution = solutionMode && puzzle !== null;
  const conflicts = (!showSolution && puzzle) ? computeConflicts(board, puzzle) : new Set();

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const pos = r * SIZE + c;
      const cell = cellButtons[pos];
      const given = puzzle[r][c] !== 0;
      const value = given ? puzzle[r][c] : (showSolution ? solution[r][c] : board[r][c]);

      cell.classList.toggle('cell--given', given);
      cell.classList.toggle('cell--solution', showSolution && !given);
      cell.classList.toggle('cell--conflict', !showSolution && !given && conflicts.has(pos));
      cell.classList.toggle(
        'cell--selected',
        !showSolution && selected !== null && selected.r === r && selected.c === c
      );
      cell.classList.toggle(
        'cell--peer',
        !showSolution &&
        selected !== null &&
        !given &&
        (selected.r === r || selected.c === c || boxIndex(selected.r, selected.c) === boxIndex(r, c))
      );

      if (value !== 0) {
        cell.textContent = String(value);
      } else if (notes[r][c] !== 0) {
        cell.textContent = '';
        const box = document.createElement('span');
        box.className = 'notes';
        for (let v = 1; v <= 9; v++) {
          const s = document.createElement('span');
          s.textContent = (notes[r][c] & (1 << v)) ? String(v) : '';
          box.appendChild(s);
        }
        cell.appendChild(box);
      } else {
        cell.textContent = '';
      }

      cell.setAttribute('aria-label',
        `Ред ${r + 1}, колона ${c + 1}, ` +
        (value !== 0
          ? `цифра ${value}${given ? ', дадена' : (showSolution ? ', решение' : '')}`
          : 'празна'));
    }
  }
}

// --- Режим „Решение“ ---
// Показва пълната правилна дъска без да пипа игровото състояние:
// board/notes остават каквито са, а при повторно натискане render()
// връща изгледът автоматично към текущата позиция на играча.

function setSolutionMode(on) {
  if (on && !puzzle) {
    setStatus('Първо започни игра, за да покажеш решението.');
    return;
  }
  // Първо гледане на решението → предупреждение + трайна забрана за запис.
  if (on && !solutionUsed) {
    solutionUsed = true;
    if (window.LGLeaderboard) {
      window.LGLeaderboard.toast(
        'Внимание: използва решението — резултатът ти няма да бъде записан в класациите.',
        'warn');
    }
    saveNow();      // незабавен запис — solutionUsed да оцелее и след презареждане
  }
  solutionMode = on;
  if (on) selected = null;

  btnSolution.setAttribute('aria-pressed', String(on));
  btnSolution.classList.toggle('btn--primary', on);
  btnSolution.classList.toggle('btn--secondary', !on);

  // Блокиране на въвеждане, докато решението е видно
  padEl.querySelectorAll('button').forEach((b) => { b.disabled = on; });
  btnErase.disabled = on;
  btnUndo.disabled = on;

  if (puzzle) render(); // при първа игра дъската още не съществува
  setStatus(on
    ? 'Показано е правилното решение. Натисни „Решение“ отново, за да се върнеш към играта си.'
    : `Върна се към твоята игра. Ниво: ${LEVEL_LABELS[level]}.`);
}

btnSolution.addEventListener('click', () => setSolutionMode(!solutionMode));

// --- Запазване / възстановяване ---

function serialize() {
  return JSON.stringify({ level, puzzle, solution, board, notes, mistakes, won, elapsed, solutionUsed });
}

function saveNow() {
  if (!puzzle) return;
  try { localStorage.setItem(SAVE_KEY, serialize()); } catch (e) { /* пълно хранилище — играта продължава */ }
}

function scheduleSave() {
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
}

function applySave(data) {
  level = data.level || 'medium';
  puzzle = data.puzzle;
  solution = data.solution;
  board = data.board;
  notes = data.notes;
  mistakes = data.mistakes || 0;
  won = !!data.won;
  elapsed = data.elapsed || 0;
  solutionUsed = !!data.solutionUsed;
  selected = null;
  undoStack = [];
  updateLevelBadge();
  render();
  winOverlay.hidden = !won;
  if (won) {
    stopTimer();
    winSummary.textContent = `Ниво: ${LEVEL_LABELS[level]} · Грешки: ${mistakes}`;
  } else {
    startTimer();
  }
  setStatus(`Играта е заредена. Ниво: ${LEVEL_LABELS[level]}.`);
}

function updateLevelBadge() {
  levelBadgeEl.textContent = LEVEL_LABELS[level] || '—';
  levelBadgeEl.className = 'badge badge--live';
}

function startNewGame(chosenLevel) {
  level = chosenLevel;
  setSolutionMode(false); // нова игра винаги започва от нормалния изглед
  setStatus('Генерирам дъска…');
  // Един кадър UI-то да покаже съобщението, преди синхронната генерация
  setTimeout(() => {
    const result = generatePuzzle(level);
    puzzle = result.puzzle;
    solution = result.solution;
    board = emptyBoard();
    notes = emptyBoard();
    mistakes = 0;
    selected = null;
    undoStack = [];
    won = false;
    solutionUsed = false; // нов пъзел — отново има право за класиране
    elapsed = 0;
    winOverlay.hidden = true;
    updateLevelBadge();
    render();
    startTimer();
    setStatus(`Ниво: ${LEVEL_LABELS[level]} — дъската е готова.`);
    saveNow();
  }, 30);
}

// --- Събития ---

btnNew.addEventListener('click', () => {
  if (levelModal.open) return;
  levelModal.showModal();
});

btnWinNew.addEventListener('click', () => {
  winOverlay.hidden = true;
  levelModal.showModal();
});

levelCancel.addEventListener('click', () => levelModal.close());

levelForm.addEventListener('submit', () => {
  const chosen = new FormData(levelForm).get('level') || 'medium';
  startNewGame(chosen);
});

btnContinue.addEventListener('click', () => {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) { setStatus('Няма запазена игра.'); return; }
    applySave(JSON.parse(raw));
  } catch (e) {
    setStatus('Запазената игра е повреждена.');
  }
});

btnUndo.addEventListener('click', undo);

btnNotes.addEventListener('click', () => {
  notesMode = !notesMode;
  btnNotes.setAttribute('aria-pressed', String(notesMode));
  btnNotes.classList.toggle('btn--primary', notesMode);
  btnNotes.classList.toggle('btn--secondary', !notesMode);
  setStatus(notesMode ? 'Молив: включен — цифрите се записват като бележки.' : 'Молив: изключен.');
});

btnErase.addEventListener('click', eraseCell);

document.addEventListener('keydown', (event) => {
  if (!puzzle || won || solutionMode) return;
  if (levelModal.open) return;

  if (event.key >= '1' && event.key <= '9') {
    inputDigit(Number(event.key));
    return;
  }
  if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
    eraseCell();
    return;
  }

  const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  const move = moves[event.key];
  if (move) {
    event.preventDefault();
    const from = selected || { r: 4, c: 4 };
    const r = Math.min(SIZE - 1, Math.max(0, from.r + move[0]));
    const c = Math.min(SIZE - 1, Math.max(0, from.c + move[1]));
    selectCell(r, c);
  }
});

// Запазване при затваряне/прекъсване на таб-а
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveNow();
});

// --- Старт ---

buildBoard();
buildPad();

// Табло с най-добри резултати (🏆 Топ 5).
if (window.LGLeaderboard) {
  window.LGLeaderboard.attachTop5Button(btnTop5, {
    game: 'sudoku',
    getLevel: function () { return level; },
    levels: [
      { value: 'easy', label: 'Лесна' },
      { value: 'medium', label: 'Средна' },
      { value: 'hard', label: 'Трудна' }
    ]
  });
}

(function init() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { saved = null; }

  if (saved && saved.puzzle && !saved.won) {
    btnContinue.hidden = false;
    setStatus('Има запазена игра — натисни „Продължи“ или започни нова.');
  } else {
    levelModal.showModal();
  }
})();
