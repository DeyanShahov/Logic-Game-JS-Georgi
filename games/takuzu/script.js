'use strict';

// ============================================================
// Такзу (бинарно судоку) — DOM слой. Чистата логика е в
// takuzu-core.js (window.TakuzuCore). Тук: рендер, входен цикъл,
// живи конфликти, статистики, таймер и запазване (takuzu-save).
// ============================================================

(function () {
  var SAVE_KEY = 'takuzu-save';
  var SAVE_THROTTLE_MS = 400;

  var LEVELS = {
    easy: { name: 'Лесна', size: 6, target: 20 },
    medium: { name: 'Средна', size: 8, target: 32 },
    hard: { name: 'Трудна', size: 8, target: 28 },
  };

  var board = document.getElementById('board');
  var statusLine = document.getElementById('status-line');
  var badge = document.getElementById('puzzle-badge');
  var statLevel = document.getElementById('stat-level');
  var statFilled = document.getElementById('stat-filled');
  var statMoves = document.getElementById('stat-moves');
  var statTime = document.getElementById('stat-time');
  var winOverlay = document.getElementById('win-overlay');
  var winSummary = document.getElementById('win-summary');
  var btnWinNext = document.getElementById('btn-win-next');
  var btnWinChoose = document.getElementById('btn-win-choose');
  var modal = document.getElementById('puzzle-modal');
  var puzzleForm = document.getElementById('puzzle-form');
  var btnNew = document.getElementById('btn-new');
  var btnContinue = document.getElementById('btn-continue');
  var btnStart = document.getElementById('picker-start');
  var btnCancel = document.getElementById('picker-cancel');

  var level = 'medium';
  var puzzle = null;      // {size, seed, givens, solution}
  var grid = [];          // -1 празно, 0/1 стойност
  var givenSet = new Set();
  var conflictSet = new Set();
  var cells = [];         // button елементи по индекс
  var moves = 0;
  var elapsed = 0;
  var timerId = null;
  var message = '';
  var saveTimer = null;

  // --- Статус и статистики ---
  function setMessage(msg) {
    message = msg;
    refreshStatus();
  }

  function refreshStatus() {
    var text = message;
    if (conflictSet.size > 0) {
      text += ' Конфликтни полета: ' + conflictSet.size + '.';
    }
    statusLine.textContent = text;
  }

  function refreshStats() {
    var filled = 0;
    for (var i = 0; i < grid.length; i++) if (grid[i] !== -1) filled++;
    statLevel.textContent = puzzle ? LEVELS[level].name + ' ' + puzzle.size + '×' + puzzle.size : '—';
    statFilled.textContent = puzzle ? filled + '/' + grid.length : '—';
    statMoves.textContent = String(moves);
    statTime.textContent = TakuzuCore.formatTime(elapsed);
  }

  // --- Таймер (започва с първия ход, възстановява се от save-а) ---
  function stopTimer() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function startTimer() {
    if (timerId !== null) return;
    timerId = setInterval(function () {
      elapsed++;
      statTime.textContent = TakuzuCore.formatTime(elapsed);
      scheduleSave();
    }, 1000);
  }

  // --- Запазване ---
  function saveNow() {
    if (!puzzle) return;
    var data = {
      level: level,
      seed: puzzle.seed,
      size: puzzle.size,
      grid: grid,
      moves: moves,
      elapsed: elapsed,
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (e) { /* поверителен режим — играта продължава */ }
  }

  function scheduleSave() {
    if (saveTimer !== null) return;
    saveTimer = setTimeout(function () {
      saveTimer = null;
      saveNow();
    }, SAVE_THROTTLE_MS);
  }

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !LEVELS[data.level] || !Array.isArray(data.grid)) return null;
      if (data.grid.length !== data.size * data.size) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function clearSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (e) { /* играта продължава */ }
  }

  // --- Рендер на дъската ---
  function buildBoard() {
    board.innerHTML = '';
    cells = [];
    board.style.setProperty('--tsize', String(puzzle.size));
    board.setAttribute('aria-label', 'Мрежа ' + puzzle.size + '×' + puzzle.size + ' с 0 и 1');
    for (var i = 0; i < puzzle.size * puzzle.size; i++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tcell';
      b.dataset.index = String(i);
      b.addEventListener('click', onCellClick);
      cells.push(b);
      board.appendChild(b);
    }
    refreshAllCells();
  }

  function valueWord(v) {
    return v === -1 ? 'празно' : String(v);
  }

  function refreshCell(i) {
    var b = cells[i];
    var r = Math.floor(i / puzzle.size);
    var c = i % puzzle.size;
    var v = grid[i];
    var cls = 'tcell';
    if (givenSet.has(i)) cls += ' tcell--given';
    else if (v !== -1) cls += ' tcell--player';
    if (conflictSet.has(i)) cls += ' tcell--conflict';
    b.className = cls;
    b.textContent = v === -1 ? '' : String(v);
    var label = 'Ред ' + (r + 1) + ', колона ' + (c + 1) + ': ';
    if (givenSet.has(i)) label += 'дадено ';
    label += valueWord(v);
    if (conflictSet.has(i)) label += ', в конфликт';
    b.setAttribute('aria-label', label);
  }

  function refreshAllCells() {
    for (var i = 0; i < cells.length; i++) refreshCell(i);
  }

  function updateConflicts() {
    conflictSet = new Set(TakuzuCore.findConflicts(grid));
    refreshAllCells();
    refreshStatus();
  }

  // --- Вход ---
  function onCellClick(ev) {
    var i = Number(ev.currentTarget.dataset.index);
    cycleCell(i);
  }

  function cycleCell(i) {
    if (givenSet.has(i)) {
      setMessage('Това поле е дадено от генератора и не се пипа.');
      return;
    }
    grid[i] = grid[i] === -1 ? 0 : grid[i] === 0 ? 1 : -1;
    afterMove();
  }

  function setCell(i, v) {
    if (givenSet.has(i) || grid[i] === v) return;
    grid[i] = v;
    afterMove();
  }

  function afterMove() {
    moves++;
    startTimer();
    updateConflicts();
    refreshStats();
    if (TakuzuCore.isWin(grid)) {
      win();
      return;
    }
    scheduleSave();
  }

  function onBoardKeydown(ev) {
    var i = Number(document.activeElement && document.activeElement.dataset
      ? document.activeElement.dataset.index : -1);
    if (isNaN(i) || i < 0) return;
    var size = puzzle.size;
    var next = -1;
    switch (ev.key) {
      case 'ArrowRight': next = i + 1 < size * size ? i + 1 : i; break;
      case 'ArrowLeft': next = i - 1 >= 0 ? i - 1 : i; break;
      case 'ArrowDown': next = i + size < size * size ? i + size : i; break;
      case 'ArrowUp': next = i - size >= 0 ? i - size : i; break;
      case '0': setCell(i, 0); ev.preventDefault(); return;
      case '1': setCell(i, 1); ev.preventDefault(); return;
      case 'Backspace':
      case 'Delete':
        setCell(i, -1); ev.preventDefault(); return;
      default:
        return;
    }
    ev.preventDefault();
    if (next !== i) cells[next].focus();
  }

  // --- Победа ---
  function win() {
    stopTimer();
    clearSave();
    btnContinue.hidden = true;
    winSummary.textContent = 'Ниво: ' + LEVELS[level].name + ' · Мрежа ' + puzzle.size +
      '×' + puzzle.size + ' · Ходове: ' + moves + ' · Време: ' +
      TakuzuCore.formatTime(elapsed);
    winOverlay.hidden = false;
    setMessage('Пъзелът е решен!');
    // Класиране: точки само при спечелена игра (Фаза 10).
    if (window.LGLeaderboard) {
      window.LGLeaderboard.winFlow({
        game: 'takuzu',
        level: level,
        stats: { seconds: elapsed }
      });
    }
  }

  // --- Стартиране и възстановяване ---
  function startLevel(lvl, seed) {
    level = lvl;
    var conf = LEVELS[lvl];
    puzzle = TakuzuCore.generatePuzzle(seed, conf.size, conf.target);
    grid = TakuzuCore.gridFromGivens(puzzle);
    givenSet = new Set(puzzle.givens);
    moves = 0;
    elapsed = 0;
    stopTimer();
    winOverlay.hidden = true;
    badge.textContent = conf.size + '×' + conf.size;
    buildBoard();
    updateConflicts();
    refreshStats();
    setMessage('Пъзел ' + conf.name + ' ' + conf.size + '×' + conf.size +
      '. Натисни поле, за да го попълниш.');
    saveNow();
  }

  function restore(save) {
    level = save.level;
    var conf = LEVELS[level];
    puzzle = TakuzuCore.generatePuzzle(save.seed, conf.size, conf.target);
    grid = save.grid.slice();
    givenSet = new Set(puzzle.givens);
    moves = save.moves || 0;
    elapsed = save.elapsed || 0;
    winOverlay.hidden = true;
    badge.textContent = conf.size + '×' + conf.size;
    buildBoard();
    updateConflicts();
    refreshStats();
    setMessage('Продължаваме пъзел ' + conf.name + '.');
    startTimer();
  }

  function randomSeed() {
    return (Math.floor(Math.random() * 0x7fffffff) >>> 0);
  }

  function openModal() {
    modal.showModal();
  }

  // --- Събития ---
  board.addEventListener('keydown', onBoardKeydown);
  btnNew.addEventListener('click', openModal);
  btnContinue.addEventListener('click', function () {
    var save = loadSave();
    if (save) restore(save);
    else {
      btnContinue.hidden = true;
      setMessage('Няма запазен пъзъл — започни нов.');
    }
  });
  btnStart.addEventListener('click', function () {
    var lvl = puzzleForm.elements.level.value;
    modal.close();
    startLevel(lvl, randomSeed());
  });
  btnCancel.addEventListener('click', function () {
    modal.close();
  });
  btnWinNext.addEventListener('click', function () {
    startLevel(level, randomSeed());
  });
  btnWinChoose.addEventListener('click', function () {
    winOverlay.hidden = true;
    openModal();
  });
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') saveNow();
  });

  // Табло с най-добри резултати (🏆 Топ 5).
  if (window.LGLeaderboard) {
    window.LGLeaderboard.attachTop5Button(document.getElementById('btn-top5'), {
      game: 'takuzu',
      getLevel: function () { return level; },
      levels: [
        { value: 'easy', label: 'Лесна 6×6' },
        { value: 'medium', label: 'Средна 8×8' },
        { value: 'hard', label: 'Трудна 8×8' }
      ]
    });
  }

  // Тестов хук за browser сцената (seed-вани състояния).
  window.TakuzuGame = {
    start: function (lvl, seed) {
      if (modal.open) modal.close();
      startLevel(lvl, seed);
    },
    openModal: openModal,
    seedRestore: function (save) {
      restore(save);
    },
  };

  // --- Начално състояние ---
  var save = loadSave();
  if (save) {
    btnContinue.hidden = false;
    setMessage('Има запазен пъзъл — натисни „Продължи" или започни нов.');
  } else {
    openModal();
  }
})();