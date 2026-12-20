'use strict';

// DOM и състояние на играта. Чистата логика е в nonogram-core.js,
// данните за пъзълите — в puzzles.js.
// ============================================================

const SAVE_KEY = 'nonogram-save';
const LEVEL_LABELS = { easy: 'Лесна', medium: 'Средна', hard: 'Трудна' };

let level = 'medium';
let puzzleIndex = 0;
let puzzle = null;        // обект от NonogramPuzzles[level]
let size = 0;
let solution = null;      // N×N числа (0/1) — силуетът
let marks = null;         // N×N: 0 = празна, 1 = запълнена, 2 = X
let mistakes = 0;
let xMode = false;

const boardEl = document.getElementById('board');
const statusEl = document.getElementById('status-line');
const badgeEl = document.getElementById('puzzle-badge');
const btnNew = document.getElementById('btn-new');
const btnContinue = document.getElementById('btn-continue');
const btnCheck = document.getElementById('btn-check');
const btnXMode = document.getElementById('btn-xmode');
const statLevel = document.getElementById('stat-level');
const statMistakes = document.getElementById('stat-mistakes');
const statLeft = document.getElementById('stat-left');
const winOverlay = document.getElementById('win-overlay');
const winArt = document.getElementById('win-art');
const winSummary = document.getElementById('win-summary');
const btnWinNext = document.getElementById('btn-win-next');
const btnWinChoose = document.getElementById('btn-win-choose');
const puzzleModal = document.getElementById('puzzle-modal');
const puzzleForm = document.getElementById('puzzle-form');
const pickerEl = document.getElementById('puzzle-picker');
const pickerCancel = document.getElementById('picker-cancel');

let cellButtons = [];     // cellButtons[r][c] — <button> element
let saveTimer = null;
let longPressTimer = null;
let longPressFired = false;
let elapsed = 0;          // изтекли секунди (за класирането, Фаза 10)
let timerId = null;

// --- Таймер (нужен за формулата за точки; лек counter без ограничение) ---

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return m + ':' + String(s).padStart(2, '0');
}

function renderTime() {
  const el = document.getElementById('hud-time');
  if (el) el.textContent = '⏱ ' + formatTime(elapsed);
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

function setStatus(message) {
  statusEl.textContent = message;
}

// --- Изграждане на дъската (N+1 × N+1: подсказки + клетки) ---

function buildBoard() {
  while (boardEl.firstChild) boardEl.firstChild.remove();
  cellButtons = [];
  boardEl.style.setProperty('--n', String(size));

  const hints = NonogramCore.computeHints(solution);

  // Ъгловата клетка (празна)
  const corner = document.createElement('div');
  corner.className = 'hint hint--corner';
  corner.setAttribute('aria-hidden', 'true');
  boardEl.appendChild(corner);

  // Колонни подсказки (горен ред)
  hints.cols.forEach((colHints, c) => {
    const cell = document.createElement('div');
    cell.className = 'hint hint--col';
    if ((c + 1) % 5 === 0 && c !== size - 1) cell.classList.add('hint--sep-r');
    for (const v of colHints) {
      const span = document.createElement('span');
      span.textContent = String(v);
      cell.appendChild(span);
    }
    boardEl.appendChild(cell);
  });

  // Редове: редова подсказка + играчни клетки
  for (let r = 0; r < size; r++) {
    const rowHint = document.createElement('div');
    rowHint.className = 'hint hint--row';
    if ((r + 1) % 5 === 0 && r !== size - 1) rowHint.classList.add('hint--sep-b');
    for (const v of hints.rows[r]) {
      const span = document.createElement('span');
      span.textContent = String(v);
      rowHint.appendChild(span);
    }
    boardEl.appendChild(rowHint);

    const row = [];
    for (let c = 0; c < size; c++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      if ((c + 1) % 5 === 0 && c !== size - 1) cell.classList.add('cell--sep-r');
      if ((r + 1) % 5 === 0 && r !== size - 1) cell.classList.add('cell--sep-b');
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      cell.addEventListener('click', () => onCellClick(r, c));
      cell.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        toggleX(r, c);
      });
      cell.addEventListener('pointerdown', (event) => startLongPress(event, r, c));
      cell.addEventListener('pointerup', clearLongPress);
      cell.addEventListener('pointercancel', clearLongPress);
      cell.addEventListener('pointerleave', clearLongPress);
      boardEl.appendChild(cell);
      row.push(cell);
    }
    cellButtons.push(row);
  }
}

// --- Въвеждане ---

function onCellClick(r, c) {
  if (longPressFired) { longPressFired = false; return; }
  if (!puzzle) return;

  if (xMode) {
    toggleX(r, c);
  } else {
    setMark(r, c, marks[r][c] === 1 ? 0 : 1);
  }
}

function toggleX(r, c) {
  if (!puzzle) return;
  setMark(r, c, marks[r][c] === 2 ? 0 : 2);
}

function startLongPress(event, r, c) {
  longPressFired = false;
  clearTimeout(longPressTimer);
  longPressTimer = setTimeout(() => {
    longPressFired = true;
    toggleX(r, c);
  }, 500);
}

function clearLongPress() {
  clearTimeout(longPressTimer);
}

// Задава маркировката; грешните запълвания се броят веднъж.
function setMark(r, c, mark) {
  if (marks[r][c] === mark) return;
  if (mark === 1 && solution[r][c] === 0) mistakes++;
  marks[r][c] = mark;
  render();
  scheduleSave();

  if (NonogramCore.checkWin(marks, solution)) onWin();
}

// --- Рендиране ---

function render() {
  const wrong = NonogramCore.wrongCells(marks, solution);
  let left = 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const cell = cellButtons[r][c];
      const mark = marks[r][c];
      const isWrong = wrong.has(r * size + c);

      cell.classList.toggle('cell--filled', mark === 1);
      cell.classList.toggle('cell--x', mark === 2);
      cell.classList.toggle('cell--wrong', isWrong);

      if (mark === 0) left++;
      cell.textContent = mark === 2 ? '✕' : '';
      cell.setAttribute('aria-label',
        `Ред ${r + 1}, колона ${c + 1}, ` +
        (mark === 1
          ? (isWrong ? 'запълнена, грешна' : 'запълнена')
          : mark === 2 ? 'маркирана X' : 'празна'));
    }
  }

  statMistakes.textContent = String(mistakes);
  statLeft.textContent = String(left);
}

// --- „Проверка“ ---

btnCheck.addEventListener('click', () => {
  if (!puzzle) { setStatus('Първо избери пъзъл.'); return; }
  const wrong = NonogramCore.wrongCells(marks, solution);
  if (wrong.size === 0) {
    setStatus('Няма грешни клетки. Продължавай нататък!');
  } else {
    setStatus('Грешни клетки: ' + wrong.size + ' (оцветени в червено).');
  }
});

// --- Режим X ---

btnXMode.addEventListener('click', () => {
  xMode = !xMode;
  btnXMode.setAttribute('aria-pressed', String(xMode));
  btnXMode.classList.toggle('btn--primary', xMode);
  btnXMode.classList.toggle('btn--secondary', !xMode);
  setStatus(xMode
    ? 'Режим X: включен — кликовете маркират „празно“.'
    : 'Режим X: изключен — кликовете запълват клетки.');
});

// --- Клавиатура ---

boardEl.addEventListener('keydown', (event) => {
  if (!puzzle) return;
  const active = document.activeElement;
  if (!active || !active.classList || !active.classList.contains('cell')) return;

  const r = Number(active.dataset.r);
  const c = Number(active.dataset.c);

  if (event.key === 'x' || event.key === 'X') {
    event.preventDefault();
    toggleX(r, c);
    return;
  }

  const moves = {
    ArrowUp: [-1, 0], ArrowDown: [1, 0],
    ArrowLeft: [0, -1], ArrowRight: [0, 1]
  };
  const move = moves[event.key];
  if (!move) return;

  event.preventDefault();
  const nr = Math.min(size - 1, Math.max(0, r + move[0]));
  const nc = Math.min(size - 1, Math.max(0, c + move[1]));
  cellButtons[nr][nc].focus();
});

// --- Победа ---

function renderWinArt() {
  while (winArt.firstChild) winArt.firstChild.remove();
  winArt.style.setProperty('--n', String(size));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const px = document.createElement('span');
      px.className = solution[r][c] === 1 ? 'win-art__on' : 'win-art__off';
      winArt.appendChild(px);
    }
  }
}

function onWin() {
  renderWinArt();
  stopTimer();
  winSummary.textContent =
    `Картинка: ${puzzle.name} · Ниво: ${LEVEL_LABELS[level]} · Грешки: ${mistakes}`;
  winOverlay.hidden = false;
  btnWinNext.focus();
  // Запаметената игра е приключена — махаме записът.
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* играта продължава */ }
  setStatus('Поздравления! Пъзълът е решен.');
  // Класиране: точки само при спечелена игра (Фаза 10).
  if (window.LGLeaderboard) {
    window.LGLeaderboard.winFlow({
      game: 'nonogram',
      level: level,
      stats: { seconds: elapsed, mistakes: mistakes }
    });
  }
}

btnWinNext.addEventListener('click', () => {
  winOverlay.hidden = true;
  const list = window.NonogramPuzzles[level];
  startPuzzle(level, (puzzleIndex + 1) % list.length);
});

btnWinChoose.addEventListener('click', () => {
  winOverlay.hidden = true;
  openModal();
});

// --- Старт на пъзъл ---

function startPuzzle(chosenLevel, index) {
  level = chosenLevel;
  const list = window.NonogramPuzzles[level];
  puzzle = list[index];
  puzzleIndex = index;
  size = puzzle.size;
  solution = NonogramCore.toNumbers(puzzle.grid);
  marks = Array.from({ length: size }, () => new Array(size).fill(0));
  mistakes = 0;
  elapsed = 0;
  xMode = false;
  btnXMode.setAttribute('aria-pressed', 'false');
  btnXMode.classList.remove('btn--primary');
  btnXMode.classList.add('btn--secondary');
  winOverlay.hidden = true;

  buildBoard();
  render();
  statLevel.textContent = LEVEL_LABELS[level];
  badgeEl.textContent = `Пъзъл ${index + 1}/${list.length} · ${LEVEL_LABELS[level]}`;
  badgeEl.className = 'badge badge--live';
  setStatus(`Ниво: ${LEVEL_LABELS[level]}. Запълни силуета по подсказките.`);
  startTimer();
  saveNow();
}

// --- Модал за избор ---

function renderPicker() {
  const chosen = puzzleForm.elements.level.value;
  while (pickerEl.firstChild) pickerEl.firstChild.remove();
  const list = window.NonogramPuzzles[chosen];
  list.forEach((p, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn--secondary picker__item';
    btn.textContent = String(i + 1);
    btn.setAttribute('aria-label', `Пъзъл ${i + 1}, размер ${p.size}×${p.size}`);
    btn.addEventListener('click', () => {
      puzzleModal.close();
      startPuzzle(chosen, i);
    });
    pickerEl.appendChild(btn);
  });
}

function openModal() {
  renderPicker();
  puzzleModal.showModal();
}

puzzleForm.addEventListener('change', (event) => {
  if (event.target.name === 'level') renderPicker();
});

pickerCancel.addEventListener('click', () => {
  puzzleModal.close();
  if (!puzzle) setStatus('Няма избран пъзъл — натисни „Нов пъзъл“, когато си готов.');
});

btnNew.addEventListener('click', openModal);

// --- Запазване / възстановяване ---

function serialize() {
  const flat = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) flat.push(marks[r][c]);
  return JSON.stringify({ puzzleId: puzzle.id, level, marks: flat, mistakes, elapsed });
}

function saveNow() {
  if (!puzzle) return;
  try { localStorage.setItem(SAVE_KEY, serialize()); } catch (e) { /* пълно хранилище */ }
}

function scheduleSave() {
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
}

function applySave(data) {
  const list = window.NonogramPuzzles[data.level];
  const index = list ? list.findIndex(p => p.id === data.puzzleId) : -1;
  if (index === -1 || !Array.isArray(data.marks)) {
    setStatus('Запазеният пъзъл е поврежден.');
    return;
  }
  startPuzzle(data.level, index);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) marks[r][c] = data.marks[r * size + c] || 0;
  }
  mistakes = data.mistakes || 0;
  elapsed = data.elapsed || 0;
  render();
  setStatus(`Пъзълът е зареден. Ниво: ${LEVEL_LABELS[level]}.`);
}

btnContinue.addEventListener('click', () => {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) { setStatus('Няма запазена игра.'); return; }
    applySave(JSON.parse(raw));
  } catch (e) {
    setStatus('Запазената игра е повреждена.');
  }
});

// Запазване при затваряне/прекъсване на таб-а
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveNow();
});

// --- Старт ---

// Табло с най-добри резултати (🏆 Топ 5).
if (window.LGLeaderboard) {
  window.LGLeaderboard.attachTop5Button(document.getElementById('btn-top5'), {
    game: 'nonogram',
    getLevel: function () { return level; },
    levels: [
      { value: 'easy', label: 'Лесна 5×5' },
      { value: 'medium', label: 'Средна 10×10' },
      { value: 'hard', label: 'Трудна 15×15' }
    ]
  });
}

(function init() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { saved = null; }

  if (saved && saved.puzzleId && !saved.won) {
    btnContinue.hidden = false;
    setStatus('Има запазен пъзъл — натисни „Продължи“ или започни нов.');
  } else {
    openModal();
  }
})();