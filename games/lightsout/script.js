'use strict';

// ============================================================
// Lights Out — DOM слой. Чистата логика е в
// lightsout-core.js (window.LightsOutCore). Тук: рендер на
// лампи, вход (тап/клавиатура), таймер, HUD и запазване
// (lightsout-save). Победата викат LGLeaderboard.winFlow.
// ============================================================

(function () {
  var SAVE_KEY = 'lightsout-save';
  var SAVE_THROTTLE_MS = 400;

  var LEVELS = {
    easy: { name: 'Лесна', size: 3, k: 4 },
    medium: { name: 'Средна', size: 4, k: 6 },
    hard: { name: 'Трудна', size: 5, k: 10 },
  };

  var boardEl = document.getElementById('board');
  var statusLine = document.getElementById('status-line');
  var badge = document.getElementById('level-badge');
  var hudMoves = document.getElementById('hud-moves');
  var hudTime = document.getElementById('hud-time');
  var statLevel = document.getElementById('stat-level');
  var statMoves = document.getElementById('stat-moves');
  var statTime = document.getElementById('stat-time');
  var winOverlay = document.getElementById('win-overlay');
  var winSummary = document.getElementById('win-summary');
  var btnWinNext = document.getElementById('btn-win-next');
  var btnWinChoose = document.getElementById('btn-win-choose');
  var modal = document.getElementById('level-modal');
  var levelForm = document.getElementById('level-form');
  var btnNew = document.getElementById('btn-new');
  var btnContinue = document.getElementById('btn-continue');
  var btnStart = document.getElementById('picker-start');
  var btnCancel = document.getElementById('picker-cancel');
  var btnSolution = document.getElementById('btn-solution');
  var solutionModal = document.getElementById('solution-modal');
  var solutionList = document.getElementById('solution-list');
  var btnSolutionClose = document.getElementById('solution-close');

  var C = window.LightsOutCore;

  var level = 'medium';
  var state = null;      // {seed, board, moves}
  var masks = null;      // маски на натисканията за текущия размер
  var lamps = [];        // button елементи по индекс
  var elapsed = 0;
  var timerId = null;
  var saveTimer = null;
  var won = false;
  var solutionUsed = false; // ако е гледано решението — резултатът не се записва

  // --- Статус и статут ---
  function setMessage(msg) {
    statusLine.textContent = msg;
  }

  function refreshHud() {
    hudMoves.textContent = '🎯 ' + (state ? state.moves : 0);
    hudTime.textContent = '⏱ ' + C.formatTime(elapsed);
    statLevel.textContent = state
      ? LEVELS[level].name + ' ' + LEVELS[level].size + '×' + LEVELS[level].size
      : '—';
    statMoves.textContent = state ? String(state.moves) : '0';
    statTime.textContent = C.formatTime(elapsed);
  }

  // --- Таймер (започва с първия натиск, възстановява се от save-а) ---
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
    if (!state || won) return;
    var data = C.serialize(state, elapsed);
    data.level = level; // serialize е чист за ядрото; нивото е DOM-контекст
    data.solutionUsed = solutionUsed; // забраната за запис да важи и след презареждане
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
      if (!data || !LEVELS[data.level]) return null;
      var n = LEVELS[data.level].size * LEVELS[data.level].size;
      if (typeof data.board !== 'number' || !isFinite(data.board)) return null;
      if (data.board < 0 || data.board >= Math.pow(2, n)) return null;
      if (Math.floor(data.board) !== data.board) return null;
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
    var size = LEVELS[level].size;
    boardEl.innerHTML = '';
    lamps = [];
    boardEl.style.setProperty('--lsize', String(size));
    boardEl.setAttribute('aria-label',
      'Мрежа от лампи ' + size + ' на ' + size);
    for (var i = 0; i < size * size; i++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lamp';
      b.dataset.index = String(i);
      b.addEventListener('click', onLampClick);
      lamps.push(b);
      boardEl.appendChild(b);
    }
    refreshAllLamps();
  }

  function refreshLamp(i) {
    var b = lamps[i];
    var size = LEVELS[level].size;
    var r = Math.floor(i / size);
    var c = i % size;
    var on = (state.board & (1 << i)) !== 0;
    b.classList.toggle('lamp--on', on);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label',
      'Ред ' + (r + 1) + ', колона ' + (c + 1) + ': ' +
      (on ? 'запалена' : 'гасена'));
  }

  function refreshAllLamps() {
    for (var i = 0; i < lamps.length; i++) refreshLamp(i);
  }

  // --- Вход ---
  function onLampClick(ev) {
    var i = Number(ev.currentTarget.dataset.index);
    activate(i);
  }

  function activate(i) {
    if (!state || won) return;
    state.board = C.press(state.board, masks[i]);
    state.moves++;
    startTimer();
    // Опресняваме ВСИЧКИ лампи: натискът обръща и съседите, а не само
    // кликнатата — refreshLamp(i) би оставил съседите визуално остарели.
    refreshAllLamps();
    refreshHud();
    if (C.isWin(state.board)) {
      win();
      return;
    }
    scheduleSave();
  }

  function onBoardKeydown(ev) {
    var active = document.activeElement;
    var i = active && active.dataset ? Number(active.dataset.index) : -1;
    if (isNaN(i) || i < 0) return;
    var size = LEVELS[level].size;
    var next = -1;
    switch (ev.key) {
      case 'ArrowRight': next = i + 1 < lamps.length ? i + 1 : i; break;
      case 'ArrowLeft': next = i - 1 >= 0 ? i - 1 : i; break;
      case 'ArrowDown': next = i + size < lamps.length ? i + size : i; break;
      case 'ArrowUp': next = i - size >= 0 ? i - size : i; break;
      default:
        return; // Enter/Space пушат_native click
    }
    ev.preventDefault();
    if (next !== i) lamps[next].focus();
  }

  // --- Край на играта (победа) ---
  function win() {
    won = true;
    stopTimer();
    clearSave();
    btnContinue.hidden = true;
    refreshAllLamps(); // дъската зад оуърлея е напълно гасена
    winSummary.textContent =
      'Ниво: ' + LEVELS[level].name + ' ' + LEVELS[level].size + '×' + LEVELS[level].size +
      ' · Ходове: ' + state.moves +
      ' · Време: ' + C.formatTime(elapsed);
    setMessage('Всички лампи са гасени!');
    refreshHud();
    winOverlay.hidden = false;
    // Класиране: точки само при спечелена игра (Фаза 10).
    if (window.LGLeaderboard) {
      window.LGLeaderboard.winFlow({
        game: 'lightsout',
        level: level,
        stats: { seconds: elapsed },
        disqualified: solutionUsed
      });
    }
  }

  // --- Стартиране и възстановяване ---
  function startLevel(lvl, seed) {
    level = lvl;
    var conf = LEVELS[lvl];
    var res = C.scramble(seed, conf.size, conf.k);
    // Safety net: независима проверка за решимост с GF(2) решателя.
    // Scramble-ът от напълно гаснато състояние вече гарантира решимост, но това
    // е евтина втора защита — ако генерирането някога се промени, пъзелът пак
    // остава решим (при нужда се генерира нов от следващия seed).
    var guard = 0;
    while (C.solve(res.board, conf.size) === null && guard < 10) {
      guard++;
      res = C.scramble((seed + guard) >>> 0, conf.size, conf.k);
    }
    state = { seed: res.seedUsed, board: res.board, moves: 0 };
    masks = C.makeMasks(conf.size);
    elapsed = 0;
    won = false;
    solutionUsed = false; // нов пъзел — отново има право за класиране
    stopTimer();
    winOverlay.hidden = true;
    badge.textContent = conf.size + '×' + conf.size;
    buildBoard();
    refreshHud();
    setMessage('Ниво ' + conf.name + '. Гаси всички лампи.');
    saveNow();
  }

  function restore(save) {
    level = save.level;
    var conf = LEVELS[level];
    state = C.deserialize(save);
    masks = C.makeMasks(conf.size);
    elapsed = save.elapsed || 0;
    won = false;
    solutionUsed = !!save.solutionUsed;
    stopTimer();
    winOverlay.hidden = true;
    badge.textContent = conf.size + '×' + conf.size;
    buildBoard();
    refreshHud();
    setMessage('Продължаваме пъзела ' + conf.name + '.');
    startTimer();
  }

  function randomSeed() {
    return (Math.floor(Math.random() * 0x7fffffff) >>> 0);
  }

  function openModal() {
    modal.showModal();
  }

  // --- „Решение" (показва реда на натисканията като координати) ---
  // Read-only преглед: не пипа игровото състояние, таймера или хода.
  function showSolution() {
    if (!state) {
      setMessage('Първо започни игра, за да покажеш решението.');
      return;
    }
    if (C.isWin(state.board)) {
      setMessage('Пъзелът вече е решен — всички лампи са гасени.');
      return;
    }
    var size = LEVELS[level].size;
    var sol = C.solve(state.board, size);
    if (sol === null) {
      // Не би трябвало да се случва (генерирането гарантира решимост).
      setMessage('Това състояние е нерешимо — започни нов пъзъл.');
      return;
    }
    solutionList.innerHTML = '';
    // Подреден по индекс (редове отляво надясно); редът на натискане не е съществен.
    sol.slice().sort(function (a, b) { return a - b; }).forEach(function (i) {
      var li = document.createElement('li');
      var r = Math.floor(i / size) + 1;
      var c = (i % size) + 1;
      li.textContent = 'Ред ' + r + ', колона ' + c;
      solutionList.appendChild(li);
    });
    // Първо гледане на решението → предупреждение + трайна забрана за запис.
    if (!solutionUsed) {
      solutionUsed = true;
      if (window.LGLeaderboard) {
        window.LGLeaderboard.toast(
          'Внимание: използва решението — резултатът ти няма да бъде записан в класациите.',
          'warn');
      }
      saveNow(); // solutionUsed да оцелее и след презареждане
    }
    solutionModal.showModal();
  }

  // --- Събития ---
  boardEl.addEventListener('keydown', onBoardKeydown);
  btnNew.addEventListener('click', openModal);
  btnContinue.addEventListener('click', function () {
    var save = loadSave();
    if (save) restore(save);
    else {
      btnContinue.hidden = true;
      setMessage('Няма запазен пъзел — започни нов.');
    }
  });
  btnStart.addEventListener('click', function () {
    var lvl = levelForm.elements.level.value;
    modal.close();
    startLevel(lvl, randomSeed());
  });
  btnCancel.addEventListener('click', function () {
    modal.close();
  });
  // Бутонът е превключвател: отваря, ако е затворен; затваря, ако е отворен.
  btnSolution.addEventListener('click', function () {
    if (solutionModal.open) solutionModal.close();
    else showSolution();
  });
  btnSolutionClose.addEventListener('click', function () {
    solutionModal.close();
  });
  // Клик върху фона (иза диалога) също го затваря — улеснява скриването.
  solutionModal.addEventListener('click', function (e) {
    if (e.target === solutionModal) solutionModal.close();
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
      game: 'lightsout',
      getLevel: function () { return level; },
      levels: [
        { value: 'easy', label: 'Лесна 3×3' },
        { value: 'medium', label: 'Средна 4×4' },
        { value: 'hard', label: 'Трудна 5×5' }
      ]
    });
  }

  // Тестов хук за browser сцената (seed-вани състояния).
  window.LightsOutGame = {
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
      return state;
    },
    showSolution: showSolution,
    solutionOpen: function () {
      return solutionModal.open;
    },
    solutionItems: function () {
      return Array.prototype.map.call(solutionList.children, function (li) {
        return li.textContent;
      });
    },
  };

  // --- Начално състояние ---
  var save = loadSave();
  if (save) {
    btnContinue.hidden = false;
    setMessage('Има запазен пъзел — натисни „Продължи“ или започни нов.');
  } else {
    openModal();
  }
})();