// ============================================================
// 15-puzzle — DOM слой (todo #4)
// Тап/клавиатура, таймер, HUD, запис (fifteen-save).
// Победата вика LGLeaderboard.winFlow.
// ============================================================

(function () {
  'use strict';

  var SAVE_KEY = 'fifteen-save';
  var SAVE_THROTTLE_MS = 400;
  var C = window.FifteenCore;

  // Нивата: size = размер на дъската, moves = брой случайни плъзгания при
  // генериране (scramble от решено състояние → гарантирана решимост).
  var LEVELS = {
    easy: { name: 'Лесна 3×3', size: 3, moves: 30 },
    medium: { name: 'Средна 4×4', size: 4, moves: 80 },
    hard: { name: 'Трудна 4×4', size: 4, moves: 300 }
  };

  // --- DOM ---
  var boardEl = document.getElementById('board');
  var statusEl = document.getElementById('status-line');
  var badgeEl = document.getElementById('level-badge');
  var hudMoves = document.getElementById('hud-moves');
  var hudTime = document.getElementById('hud-time');
  var statLevel = document.getElementById('stat-level');
  var statMoves = document.getElementById('stat-moves');
  var statTime = document.getElementById('stat-time');
  var btnNew = document.getElementById('btn-new');
  var btnContinue = document.getElementById('btn-continue');
  var btnSolution = document.getElementById('btn-solution');
  var winOverlay = document.getElementById('win-overlay');
  var winSummary = document.getElementById('win-summary');
  var btnWinNext = document.getElementById('btn-win-next');
  var btnWinChoose = document.getElementById('btn-win-choose');
  var levelModal = document.getElementById('level-modal');
  var levelForm = document.getElementById('level-form');
  var pickerStart = document.getElementById('picker-start');
  var pickerCancel = document.getElementById('picker-cancel');
  var solutionModal = document.getElementById('solution-modal');
  var solutionList = document.getElementById('solution-list');
  var solutionClose = document.getElementById('solution-close');

  // --- Състояние на играта ---
  var level = 'medium';
  var state = null; // { seed, tiles, moves }
  var elapsed = 0;
  var timerId = null;
  var won = false;
  var solutionUsed = false;
  var saveTimer = null;

  function currentSize() { return LEVELS[level].size; }

  function setMessage(text) { statusEl.textContent = text; }

  // --- Таймер (стартва с първия ход; спира при победа) ---
  function startTimer() {
    if (timerId !== null || won) return;
    timerId = setInterval(function () {
      elapsed += 1;
      refreshTime();
    }, 1000);
  }

  function stopTimer() {
    if (timerId !== null) { clearInterval(timerId); timerId = null; }
  }

  function refreshTime() {
    var t = C.formatTime(elapsed);
    hudTime.textContent = '⏱ ' + t;
    statTime.textContent = t;
  }

  function refreshHud() {
    hudMoves.textContent = '🎯 ' + (state ? state.moves : '—');
    statMoves.textContent = String(state ? state.moves : 0);
    statLevel.textContent = state ? LEVELS[level].name : '—';
    refreshTime();
  }

  // --- Дъската ---
  function buildBoard() {
    var n = currentSize();
    boardEl.style.setProperty('--fsize', String(n));
    boardEl.setAttribute('aria-label', 'Пъзъл ' + n + ' на ' + n);
    boardEl.innerHTML = '';
    for (var i = 0; i < n * n; i++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile';
      b.dataset.index = String(i);
      b.addEventListener('click', onTileClick);
      boardEl.appendChild(b);
    }
  }

  function refreshTiles() {
    if (!state) return;
    var n = currentSize();
    var tiles = state.tiles;
    var cells = boardEl.children;
    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      var v = tiles[i];
      var r = Math.floor(i / n);
      var col = i % n;
      if (v === 0) {
        cell.className = 'tile tile--empty';
        cell.textContent = '';
        cell.setAttribute('aria-disabled', 'true');
        cell.setAttribute('aria-label', 'Празно поле, ред ' + (r + 1) + ', колона ' + (col + 1));
      } else {
        var movable = C.canSlide(tiles, i);
        cell.className = 'tile' + (movable ? ' tile--movable' : '');
        cell.removeAttribute('aria-disabled');
        cell.textContent = String(v);
        cell.setAttribute('aria-label',
          'Плочка ' + v + ', ред ' + (r + 1) + ', колона ' + (col + 1) +
          (movable ? ', може да плъзне' : ''));
      }
    }
  }

  function onTileClick(ev) {
    var i = Number(ev.currentTarget.dataset.index);
    activate(i);
  }

  // Ход: плъзгане на плочка в поле i към празното поле.
  function activate(i) {
    if (!state || won) return;
    if (!C.canSlide(state.tiles, i)) {
      setMessage('Тази плочка не е в ред или колона с празното поле — избери друга.');
      return;
    }
    var next = C.slide(state.tiles, i);
    if (!next) return;
    state.tiles = next;
    state.moves += 1;
    startTimer();
    refreshTiles();
    refreshHud();
    scheduleSave();
    if (C.isWin(state.tiles)) win();
  }

  // Клавиатура: стрелки движат фокуса между полетата.
  boardEl.addEventListener('keydown', function (ev) {
    var key = ev.key;
    if (key !== 'ArrowUp' && key !== 'ArrowDown' && key !== 'ArrowLeft' && key !== 'ArrowRight') return;
    var cells = boardEl.children;
    if (!cells.length) return;
    var n = currentSize();
    var focused = document.activeElement;
    var idx = -1;
    for (var i = 0; i < cells.length; i++) {
      if (cells[i] === focused) { idx = i; break; }
    }
    if (idx < 0) { cells[0].focus(); ev.preventDefault(); return; }
    var r = Math.floor(idx / n);
    var col = idx % n;
    var next = -1;
    if (key === 'ArrowUp' && r > 0) next = idx - n;
    if (key === 'ArrowDown' && r < n - 1) next = idx + n;
    if (key === 'ArrowLeft' && col > 0) next = idx - 1;
    if (key === 'ArrowRight' && col < n - 1) next = idx + 1;
    if (next >= 0) { cells[next].focus(); ev.preventDefault(); }
  });

  // --- Победа ---
  function win() {
    won = true;
    stopTimer();
    clearSave();
    btnContinue.hidden = true;
    winSummary.textContent = 'Ниво: ' + LEVELS[level].name +
      ' · Ходове: ' + state.moves +
      ' · Време: ' + C.formatTime(elapsed);
    winOverlay.hidden = false;
    btnWinNext.focus();
    // Класиране: точки само при спечелена игра.
    if (window.LGLeaderboard) {
      window.LGLeaderboard.winFlow({
        game: 'fifteen',
        level: level,
        stats: { seconds: elapsed },
        disqualified: solutionUsed
      });
    }
  }

  // --- Старт на ново ниво ---
  function startLevel(lvl, seed) {
    if (!LEVELS[lvl]) lvl = 'medium';
    level = lvl;
    var cfg = LEVELS[lvl];
    var size = cfg.size;

    var res = C.scramble(seed >>> 0, size, cfg.moves);
    // Safety net за 3×3: BFS е евтин и потвърждава решимостта.
    // За 4×4 решимостта е гарантирана по конструкция (random walk от
    // решено състояние), а IDA* върху случайно разбъркано състояние може
    // да е бавен — затова guard-ът тук не се прилага.
    var guard = 0;
    while (size <= 3 && C.solve(res.tiles, size) === null && guard < 10) {
      guard += 1;
      res = C.scramble((res.seedUsed + guard) >>> 0, size, cfg.moves);
    }

    state = { seed: res.seedUsed >>> 0, tiles: res.tiles, moves: 0 };
    elapsed = 0;
    won = false;
    solutionUsed = false;
    stopTimer();
    winOverlay.hidden = true;
    badgeEl.textContent = size + '×' + size;
    setMessage('Нов пъзъл (' + cfg.name + '). Плъзгай плочките към празното поле.');
    buildBoard();
    refreshTiles();
    refreshHud();
    saveNow();
  }

  // --- Запис/четене на напредък ---
  function saveNow() {
    if (!state || won) return;
    try {
      var data = C.serialize(state, elapsed);
      data.level = level;
      data.solutionUsed = solutionUsed;
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (e) { /* localStorage може да е блокиран — играта продължава */ }
  }

  function scheduleSave() {
    if (saveTimer !== null) return;
    saveTimer = setTimeout(function () {
      saveTimer = null;
      saveNow();
    }, SAVE_THROTTLE_MS);
  }

  function clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* игнорирай */ }
  }

  function loadSave() {
    var raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return null; }
    if (!raw) return null;
    var data = null;
    try { data = JSON.parse(raw); } catch (e) { data = null; }
    if (!data || typeof data !== 'object') { clearSave(); return null; }
    if (!LEVELS[data.level]) { clearSave(); return null; }
    var size = LEVELS[data.level].size;
    if (!Array.isArray(data.tiles) || !C.validateTiles(data.tiles, size)) {
      clearSave();
      return null;
    }
    if (typeof data.seed !== 'number' || !isFinite(data.seed)) { clearSave(); return null; }
    return data;
  }

  // --- Продължаване на записана игра ---
  function restore(save) {
    level = save.level;
    var size = LEVELS[level].size;
    var st = C.deserialize(save, size);
    if (!st) { clearSave(); setMessage('Запазеното състояние е невалидно — започни отначало.'); openModal(); return; }
    state = st;
    elapsed = Math.max(0, save.elapsed | 0);
    solutionUsed = !!save.solutionUsed;
    won = C.isWin(state.tiles);
    if (won) { clearSave(); startLevel(level, Date.now()); return; }
    stopTimer();
    winOverlay.hidden = true;
    badgeEl.textContent = size + '×' + size;
    setMessage('Продължаване на запазен пъзъл (' + LEVELS[level].name + ').');
    buildBoard();
    refreshTiles();
    refreshHud();
    if (state.moves > 0) startTimer();
  }

  // --- Модал за избор на ниво ---
  function openModal() {
    if (typeof levelModal.showModal === 'function') levelModal.showModal();
    else levelModal.setAttribute('open', '');
  }

  function closeModal() {
    if (typeof levelModal.close === 'function') levelModal.close();
    else levelModal.removeAttribute('open');
  }

  // --- Решение (BFS за 3×3, IDA* за 4×4) ---
  function showSolution() {
    if (!state) { setMessage('Първи започни пъзъл, за да видиш решение.'); return; }
    if (won) { setMessage('Пъзелът вече е решен — няма нужда от решение.'); return; }
    var sol = C.solve(state.tiles, currentSize());
    if (!sol || !sol.length) {
      setMessage('Решението не можа да бъде намерено.');
      return;
    }
    solutionList.innerHTML = '';
    for (var i = 0; i < sol.length; i++) {
      var li = document.createElement('li');
      li.textContent = 'Плочка ' + sol[i];
      solutionList.appendChild(li);
    }
    if (!solutionUsed) {
      solutionUsed = true;
      if (window.LGLeaderboard) {
        window.LGLeaderboard.toast(
          'Внимание: използва решението — резултатът ти няма да бъде записан в класациите.',
          'warn');
      }
      saveNow();
    }
    if (typeof solutionModal.showModal === 'function') solutionModal.showModal();
    else solutionModal.setAttribute('open', '');
  }

  // --- Сбития ---
  btnNew.addEventListener('click', openModal);

  btnContinue.addEventListener('click', function () {
    var save = loadSave();
    if (!save) {
      setMessage('Няма запазен напредък — избери ниво.');
      openModal();
      return;
    }
    restore(save);
  });

  pickerStart.addEventListener('click', function () {
    var checked = levelForm.querySelector('input[name="level"]:checked');
    var lvl = checked ? checked.value : 'medium';
    closeModal();
    startLevel(lvl, Date.now());
  });

  pickerCancel.addEventListener('click', closeModal);

  btnWinNext.addEventListener('click', function () {
    winOverlay.hidden = true;
    startLevel(level, Date.now());
  });

  btnWinChoose.addEventListener('click', function () {
    winOverlay.hidden = true;
    openModal();
  });

  btnSolution.addEventListener('click', showSolution);

  solutionClose.addEventListener('click', function () {
    if (typeof solutionModal.close === 'function') solutionModal.close();
    else solutionModal.removeAttribute('open');
  });

  // Пази при затваряне на страницата/минимизиране на таба.
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') saveNow();
  });

  // Табло с най-добри резултати (🏆 Топ 5).
  if (window.LGLeaderboard) {
    window.LGLeaderboard.attachTop5Button(document.getElementById('btn-top5'), {
      game: 'fifteen',
      getLevel: function () { return level; },
      levels: [
        { value: 'easy', label: 'Лесна 3×3' },
        { value: 'medium', label: 'Средна 4×4' },
        { value: 'hard', label: 'Трудна 4×4' }
      ]
    });
  }

  // --- Стартиране: продължи записана игра или покажи избора на ниво ---
  var save = loadSave();
  if (save && !C.isWin(save.tiles)) {
    btnContinue.hidden = false;
    setMessage('Има запазен пъзъл — натисни „Продължи“ или „Нов пъзъл“.');
  } else {
    openModal();
  }

  // Тестов хук (за _coretest/браузър сценарии).
  window.FifteenGame = {
    start: startLevel,
    openModal: openModal,
    seedRestore: function (saveData) { restore(saveData); },
    getState: function () { return state; },
    getLevel: function () { return level; },
    showSolution: showSolution,
    isSolutionOpen: function () { return solutionModal.open; },
    solutionCount: function () { return solutionList.children.length; },
    isWon: function () { return won; }
  };
})();