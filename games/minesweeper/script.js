'use strict';

// ============================================================
// Мини (Minesweeper) — DOM слой. Чистата логика е в
// minesweeper-core.js (window.MinesweeperCore). Тук: рендер,
// вход (клик/десен клик/long-press/flag-mode/клавиатура), таймер,
// HUD и запазване (minesweeper-save).
// ============================================================

(function () {
  var SAVE_KEY = 'minesweeper-save';
  var SAVE_THROTTLE_MS = 400;
  var LONG_PRESS_MS = 450;

  var LEVELS = {
    easy: { name: 'Лесна', rows: 9, cols: 9, mines: 10 },
    medium: { name: 'Средна', rows: 16, cols: 16, mines: 40 },
    hard: { name: 'Трудна', rows: 16, cols: 30, mines: 99 },
  };

  var board = document.getElementById('board');
  var statusLine = document.getElementById('status-line');
  var badge = document.getElementById('level-badge');
  var hudMines = document.getElementById('hud-mines');
  var hudTime = document.getElementById('hud-time');
  var statLevel = document.getElementById('stat-level');
  var statOpened = document.getElementById('stat-opened');
  var statFlags = document.getElementById('stat-flags');
  var statTime = document.getElementById('stat-time');
  var endOverlay = document.getElementById('end-overlay');
  var endTitle = document.getElementById('end-title');
  var endSummary = document.getElementById('end-summary');
  var btnEndAgain = document.getElementById('btn-end-again');
  var btnEndChoose = document.getElementById('btn-end-choose');
  var modal = document.getElementById('level-modal');
  var levelForm = document.getElementById('level-form');
  var btnNew = document.getElementById('btn-new');
  var btnContinue = document.getElementById('btn-continue');
  var btnFlagMode = document.getElementById('btn-flagmode');
  var btnStart = document.getElementById('picker-start');
  var btnCancel = document.getElementById('picker-cancel');

  var C = window.MinesweeperCore;

  var level = 'medium';
  var game = null;
  var cells = [];          // button елементи по индекс
  var flagMode = false;
  var elapsed = 0;
  var timerId = null;
  var message = '';
  var saveTimer = null;
  var longPressTimer = null;
  var longPressFired = false;
  var boomIndex = -1;

  // --- Статус и статут ---
  function setMessage(msg) {
    message = msg;
    statusLine.textContent = msg;
  }

  function refreshHud() {
    var left = game ? game.mineCount - C.flagCount(game) : 0;
    hudMines.textContent = '💣 ' + left;
    hudTime.textContent = '⏱ ' + C.formatTime(elapsed);
    statLevel.textContent = game
      ? LEVELS[level].name + ' ' + game.cols + '×' + game.rows
      : '—';
    statOpened.textContent = game
      ? C.openedCount(game) + '/' + (game.rows * game.cols - game.mineCount)
      : '—';
    statFlags.textContent = game ? String(C.flagCount(game)) : '0';
    statTime.textContent = C.formatTime(elapsed);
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
      hudTime.textContent = '⏱ ' + C.formatTime(elapsed);
      statTime.textContent = C.formatTime(elapsed);
      scheduleSave();
    }, 1000);
  }

  // --- Запазване ---
  function saveNow() {
    if (!game || game.status === 'won' || game.status === 'lost') return;
    var data = C.serialize(game, elapsed);
    data.level = level; // serialize е чист за ядрото; нивото е DOM-контекст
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
      if (!data || !LEVELS[data.level] || !Array.isArray(data.cells)) return null;
      var conf = LEVELS[data.level];
      if (data.cells.length !== conf.rows * conf.cols) return null;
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
    board.style.setProperty('--mcols', String(game.cols));
    board.setAttribute('aria-label',
      'Мина карта ' + game.cols + ' колони по ' + game.rows + ' реда');
    for (var i = 0; i < game.rows * game.cols; i++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'mcell';
      b.dataset.index = String(i);
      b.addEventListener('click', onCellClick);
      b.addEventListener('contextmenu', onCellContext);
      b.addEventListener('pointerdown', onPointerDown);
      b.addEventListener('pointerup', clearLongPress);
      b.addEventListener('pointerleave', clearLongPress);
      b.addEventListener('pointercancel', clearLongPress);
      cells.push(b);
      board.appendChild(b);
    }
    refreshAllCells();
  }

  function refreshCell(i) {
    var b = cells[i];
    var r = Math.floor(i / game.cols);
    var c = i % game.cols;
    var v = game.cells[i];
    var cls = 'mcell';
    var text = '';
    var label = 'Ред ' + (r + 1) + ', колона ' + (c + 1) + ': ';

    if (v === C.OPENED) {
      cls += ' mcell--open';
      if (game.mines[i]) {
        cls += ' mcell--mine';
        if (i === boomIndex) cls += ' mcell--boom';
        text = '💣';
        label += 'мина';
      } else if (game.counts[i] > 0) {
        cls += ' n' + game.counts[i];
        text = String(game.counts[i]);
        label += 'отворено, ' + game.counts[i] + ' мини в съседство';
      } else {
        label += 'отворено, пусто';
      }
    } else if (v === C.FLAGGED) {
      if (game.status === 'lost' && game.mines && !game.mines[i]) {
        cls += ' mcell--wrongflag';
        text = '✖';
        label += 'грешен флаг';
      } else {
        cls += ' mcell--flag';
        text = '🚩';
        label += 'маркирано';
      }
    } else {
      label += 'скрито';
    }
    b.className = cls;
    b.textContent = text;
    b.setAttribute('aria-label', label);
  }

  function refreshAllCells() {
    for (var i = 0; i < cells.length; i++) refreshCell(i);
  }

  // --- Вход ---
  function onCellClick(ev) {
    if (longPressFired) {
      // След long-press файлът не трябва да трие/отваря полето.
      longPressFired = false;
      return;
    }
    var i = Number(ev.currentTarget.dataset.index);
    activate(i);
  }

  function onCellContext(ev) {
    // Десен клик = флаг (винаги, без Value на flag-mode). При long-press
    // флагът вече е сложен от таймера — тука само блокираме менюто.
    ev.preventDefault();
    if (longPressFired) return;
    var i = Number(ev.currentTarget.dataset.index);
    toggleFlag(i);
  }

  function onPointerDown(ev) {
    longPressFired = false;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    var i = Number(ev.currentTarget.dataset.index);
    clearTimeout(longPressTimer);
    longPressTimer = setTimeout(function () {
      longPressFired = true;
      toggleFlag(i);
    }, LONG_PRESS_MS);
  }

  function clearLongPress() {
    clearTimeout(longPressTimer);
  }

  function activate(i) {
    if (!game || game.status === 'won' || game.status === 'lost') return;
    if (flagMode) {
      toggleFlag(i);
      return;
    }
    var res = C.open(game, i);
    if (res.hitMine) {
      boomIndex = i;
      lose();
      return;
    }
    if (res.revealed.length > 0) {
      startTimer();
      if (game.status === 'won') {
        win();
        return;
      }
      scheduleSave();
    }
    refreshAllCells();
    refreshHud();
  }

  function toggleFlag(i) {
    if (!game || game.status === 'won' || game.status === 'lost') return;
    if (!C.toggleFlag(game, i)) return;
    if (game.status === 'ready') startTimer();
    refreshAllCells();
    refreshHud();
    scheduleSave();
  }

  function onBoardKeydown(ev) {
    var active = document.activeElement;
    var i = active && active.dataset ? Number(active.dataset.index) : -1;
    if (isNaN(i) || i < 0) return;
    if (ev.key === 'f' || ev.key === 'F') {
      toggleFlag(i);
      ev.preventDefault();
      return;
    }
    var cols = game.cols;
    var next = -1;
    switch (ev.key) {
      case 'ArrowRight': next = i + 1 < cells.length ? i + 1 : i; break;
      case 'ArrowLeft': next = i - 1 >= 0 ? i - 1 : i; break;
      case 'ArrowDown': next = i + cols < cells.length ? i + cols : i; break;
      case 'ArrowUp': next = i - cols >= 0 ? i - cols : i; break;
      default:
        return; // Enter/Space пушат_native click
    }
    ev.preventDefault();
    if (next !== i) cells[next].focus();
  }

  // --- Край на играта ---
  function endGame(title, summary) {
    stopTimer();
    clearSave();
    btnContinue.hidden = true;
    endTitle.textContent = title;
    endSummary.textContent = summary;
    refreshAllCells();
    refreshHud();
    endOverlay.hidden = false;
  }

  function win() {
    endGame('Победа! 🎉',
      'Ниво: ' + LEVELS[level].name + ' · ' + game.cols + '×' + game.rows +
      ' · Време: ' + C.formatTime(elapsed));
    setMessage('Картата е прочистена!');
    // Класиране: точки само при спечелена игра (Фаза 10); загубата не дава нищо.
    if (window.LGLeaderboard) {
      window.LGLeaderboard.winFlow({
        game: 'minesweeper',
        level: level,
        stats: { seconds: elapsed }
      });
    }
  }

  function lose() {
    endGame('Бум! 💥',
      'Ниво: ' + LEVELS[level].name + ' · Отворени полета: ' +
      C.openedCount(game) + ' · Време: ' + C.formatTime(elapsed));
    setMessage('Това беше мина. Опитай отново!');
  }

  // --- Стартиране и възстановяване ---
  function startLevel(lvl, seed) {
    level = lvl;
    var conf = LEVELS[lvl];
    game = C.createGame(conf.rows, conf.cols, conf.mines, seed);
    boomIndex = -1;
    elapsed = 0;
    stopTimer();
    endOverlay.hidden = true;
    badge.textContent = conf.cols + '×' + conf.rows;
    buildBoard();
    refreshHud();
    setMessage('Ниво ' + conf.name + '. Първият клик е винаги безопасен.');
    // Save-ът се пише чак при първи ход (дори без мини-конфигурация
    // „ready" състоянието се възстановява коректно).
    saveNow();
  }

  function restore(save) {
    level = save.level;
    var conf = LEVELS[level];
    game = C.deserialize(save);
    boomIndex = -1;
    elapsed = save.elapsed || 0;
    stopTimer();
    endOverlay.hidden = true;
    badge.textContent = conf.cols + '×' + conf.rows;
    buildBoard();
    refreshHud();
    setMessage('Продължаваме партия ' + conf.name + '.');
    startTimer();
  }

  function randomSeed() {
    return (Math.floor(Math.random() * 0x7fffffff) >>> 0);
  }

  function openModal() {
    modal.showModal();
  }

  function setFlagMode(on) {
    flagMode = on;
    btnFlagMode.setAttribute('aria-pressed', String(on));
    btnFlagMode.classList.toggle('btn--primary', on);
    btnFlagMode.classList.toggle('btn--secondary', !on);
  }

  // --- Събития ---
  board.addEventListener('keydown', onBoardKeydown);
  btnNew.addEventListener('click', openModal);
  btnContinue.addEventListener('click', function () {
    var save = loadSave();
    if (save) restore(save);
    else {
      btnContinue.hidden = true;
      setMessage('Няма запазена партия — започни нова.');
    }
  });
  btnFlagMode.addEventListener('click', function () {
    setFlagMode(!flagMode);
  });
  btnStart.addEventListener('click', function () {
    var lvl = levelForm.elements.level.value;
    modal.close();
    setFlagMode(false);
    startLevel(lvl, randomSeed());
  });
  btnCancel.addEventListener('click', function () {
    modal.close();
  });
  btnEndAgain.addEventListener('click', function () {
    startLevel(level, randomSeed());
  });
  btnEndChoose.addEventListener('click', function () {
    endOverlay.hidden = true;
    openModal();
  });
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') saveNow();
  });

  // Табло с най-добри резултати (🏆 Топ 5).
  if (window.LGLeaderboard) {
    window.LGLeaderboard.attachTop5Button(document.getElementById('btn-top5'), {
      game: 'minesweeper',
      getLevel: function () { return level; },
      levels: [
        { value: 'easy', label: 'Лесна 9×9' },
        { value: 'medium', label: 'Средна 16×16' },
        { value: 'hard', label: 'Трудна 30×16' }
      ]
    });
  }

  // Тестов хук за browser сцената (seed-вани състояния).
  window.MinesweeperGame = {
    start: function (lvl, seed) {
      if (modal.open) modal.close();
      startLevel(lvl, seed);
    },
    openModal: openModal,
    seedRestore: function (save) {
      restore(save);
    },
    // Само за тестване: текущото състояние на играта.
    state: function () {
      return game;
    },
  };

  // --- Начално състояние ---
  var save = loadSave();
  if (save) {
    btnContinue.hidden = false;
    setMessage('Има запазена партия — натисни „Продължи" или започни нова.');
  } else {
    openModal();
  }
})();