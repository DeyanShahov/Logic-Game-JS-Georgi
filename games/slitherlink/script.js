'use strict';

// ============================================================
// Слитерлинк — DOM слой. Чистата логика е в slitherlink-core.js
// (window.SlitherlinkCore). Тук: рендер на клетки и ребра, вход
// (циклично смяна на състояние на ребро), тоналитети за
// удовлетвореност, таймер, запазване (slitherlink-save) и анти-чиз
// флаг. Победата викат LGLeaderboard.winFlow.
// ============================================================

(function () {
  var SAVE_KEY = 'slitherlink-save';
  var SAVE_THROTTLE_MS = 400;

  var LEVELS = {
    easy: { name: 'Лесна', size: 5 },
    medium: { name: 'Средна', size: 7 },
    hard: { name: 'Трудна', size: 9 }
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
  var solutionPreview = document.getElementById('solution-preview');
  var btnSolutionClose = document.getElementById('solution-close');

  var C = window.SlitherlinkCore;

  var level = 'medium';
  var state = null;        // {seed, edges[] (0/1/2), moves}
  var puzzle = null;       // от SlitherlinkCore.generatePuzzle
  var cellEls = [];        // клетъчен DOM по индекс на клетка
  var edgeBtns = [];       // edge DOM по индекс на ребро
  var elapsed = 0;
  var timerId = null;
  var saveTimer = null;
  var won = false;
  var solutionUsed = false;

  // --- Помощни ---
  function setMessage(msg) {
    statusLine.textContent = msg;
  }

  function edgeStateName(v) {
    return v === 1 ? 'линия' : (v === 2 ? 'отметнато ×' : 'празно');
  }

  // Център на ребро в координати на решетка (за клавиатурна навигация)
  function edgeCenter(e) {
    var info = C.edgeInfo(e, puzzle.rows, puzzle.cols);
    if (info.dir === 'h') return { x: info.c + 0.5, y: info.r };
    return { x: info.c, y: info.r + 0.5 };
  }

  // Брой линии около клетка i (по текущото състояние)
  function cellLineCount(i) {
    var ce = C.cellEdges(i, puzzle.rows, puzzle.cols);
    var n = 0;
    for (var j = 0; j < 4; j++) if (state.edges[ce[j]] === 1) n++;
    return n;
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

  // Тоналитети: удовлетворено (==) → акцент; над (>) → warning
  function refreshTones() {
    for (var i = 0; i < cellEls.length; i++) {
      var el = cellEls[i];
      if (!el) continue;
      var clue = puzzle.clues[i];
      el.classList.remove('sl-cell--sat', 'sl-cell--over');
      if (clue < 0) continue; // празна клетка — без тон
      var n = cellLineCount(i);
      if (n === clue) el.classList.add('sl-cell--sat');
      else if (n > clue) el.classList.add('sl-cell--over');
    }
  }

  function refreshEdge(e) {
    var b = edgeBtns[e];
    if (!b) return;
    var v = state.edges[e];
    var info = C.edgeInfo(e, puzzle.rows, puzzle.cols);
    b.classList.toggle('sl-edge--line', v === 1);
    b.classList.toggle('sl-edge--mark', v === 2);
    var orient = info.dir === 'h' ? 'хоризонтален' : 'вертикален';
    b.setAttribute('aria-label',
      'Ръб: ' + orient + ', ред ' + (info.r + 1) + ', колона ' + (info.c + 1) +
      ' — ' + edgeStateName(v));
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
    if (!state || won) return;
    var data = C.serialize(state, elapsed);
    data.level = level;
    data.solutionUsed = solutionUsed;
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
      var conf = LEVELS[data.level];
      // Пъзелът е детерминистичен по seed — регенерираме, за да сверим дължината.
      var p = C.generatePuzzle(data.seed, conf.size, conf.size);
      if (!p) return null;
      if (!Array.isArray(data.edges) || data.edges.length !== p.totalEdges) return null;
      var ok = data.edges.every(function (v) {
        return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 2;
      });
      if (!ok) return null;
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
    var R = puzzle.rows, Cc = puzzle.cols;
    boardEl.innerHTML = '';
    cellEls = [];
    edgeBtns = [];
    boardEl.style.setProperty('--scols', String(Cc));
    boardEl.setAttribute('aria-label',
      'Мрежа от клетки ' + R + ' на ' + Cc);

    // Клетки (числата) — grid елементи в реда
    for (var i = 0; i < R * Cc; i++) {
      var cell = document.createElement('div');
      cell.className = 'sl-cell';
      cell.dataset.cell = String(i);
      var clue = puzzle.clues[i];
      cell.textContent = clue >= 0 ? String(clue) : '';
      boardEl.appendChild(cell);
      cellEls[i] = cell;
    }

    // Ребра — абсолютно позиционирани бутони (един възел на ребро)
    for (var e = 0; e < puzzle.totalEdges; e++) {
      var info = C.edgeInfo(e, R, Cc);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sl-edge sl-edge--' + info.dir;
      b.dataset.edge = String(e);
      b.style.setProperty('--r', String(info.r));
      b.style.setProperty('--c', String(info.c));
      b.addEventListener('click', onEdgeClick);
      boardEl.appendChild(b);
      edgeBtns[e] = b;
      refreshEdge(e);
    }
    refreshTones();
  }

  // --- Вход: циклично смяна на състоянието на ребро ---
  function onEdgeClick(ev) {
    var e = Number(ev.currentTarget.dataset.edge);
    if (!state || won) return;
    var next = (state.edges[e] + 1) % 3; // 0 → 1 → 2 → 0
    setEdge(e, next);
  }

  function setEdge(e, value) {
    if (state.edges[e] === value) return;
    state.edges[e] = value;
    state.moves++;
    startTimer();
    refreshEdge(e);
    refreshTones();
    refreshHud();
    if (C.checkWin(state.edges, puzzle.clues, puzzle.rows, puzzle.cols)) {
      win();
      return;
    }
    scheduleSave();
  }

  // --- Клавиатура: стрелки между ребра; Enter/Space циква (native click) ---
  function findNextEdge(fromE, dr, dc) {
    var cur = edgeCenter(fromE);
    var best = -1;
    var bestPrimary = Infinity;
    var bestSecondary = Infinity;
    for (var e = 0; e < puzzle.totalEdges; e++) {
      if (e === fromE) continue;
      var p = edgeCenter(e);
      var primary, secondary;
      if (dc !== 0) {
        var dx = (p.x - cur.x) * dc;
        if (dx <= 1e-6) continue; // не е „напред" в посоката
        primary = dx;
        secondary = Math.abs(p.y - cur.y);
      } else {
        var dy = (p.y - cur.y) * dr;
        if (dy <= 1e-6) continue;
        primary = dy;
        secondary = Math.abs(p.x - cur.x);
      }
      if (primary < bestPrimary - 1e-6 ||
          (Math.abs(primary - bestPrimary) <= 1e-6 && secondary < bestSecondary)) {
        best = e;
        bestPrimary = primary;
        bestSecondary = secondary;
      }
    }
    return best;
  }

  function onBoardKeydown(ev) {
    var active = document.activeElement;
    var e = active && active.dataset ? Number(active.dataset.edge) : -1;
    if (isNaN(e) || e < 0 || !edgeBtns[e]) return;
    var next;
    switch (ev.key) {
      case 'ArrowRight': next = findNextEdge(e, 0, 1); break;
      case 'ArrowLeft': next = findNextEdge(e, 0, -1); break;
      case 'ArrowDown': next = findNextEdge(e, 1, 0); break;
      case 'ArrowUp': next = findNextEdge(e, -1, 0); break;
      default: return; // Enter/Space пушат native click
    }
    if (next >= 0 && edgeBtns[next]) {
      ev.preventDefault();
      edgeBtns[next].focus();
    }
  }

  // --- Край на играта (победа) ---
  function win() {
    won = true;
    stopTimer();
    clearSave();
    btnContinue.hidden = true;
    winSummary.textContent =
      'Ниво: ' + LEVELS[level].name + ' ' + LEVELS[level].size + '×' + LEVELS[level].size +
      ' · Ходове: ' + state.moves +
      ' · Време: ' + C.formatTime(elapsed);
    setMessage('Всички числа са точни и линията е един затворен цикъл!');
    refreshHud();
    winOverlay.hidden = false;
    if (window.LGLeaderboard) {
      window.LGLeaderboard.winFlow({
        game: 'slitherlink',
        level: level,
        stats: { seconds: elapsed, moves: state.moves },
        disqualified: solutionUsed
      });
    }
  }

  // --- Стартиране и възстановяване ---
  function startLevel(lvl, seed) {
    level = lvl;
    var conf = LEVELS[lvl];
    var p = C.generatePuzzle(seed, conf.size, conf.size);
    var guard = 0;
    while (!p && guard < 10) {
      guard++;
      p = C.generatePuzzle((seed + guard * 7919) >>> 0, conf.size, conf.size);
    }
    if (!p) {
      setMessage('Генерирането не успя — опитай отново.');
      return;
    }
    puzzle = p;
    state = { seed: p.seedUsed, edges: new Array(p.totalEdges).fill(0), moves: 0 };
    elapsed = 0;
    won = false;
    solutionUsed = false;
    stopTimer();
    winOverlay.hidden = true;
    badge.textContent = conf.size + '×' + conf.size;
    buildBoard();
    refreshHud();
    setMessage('Ниво ' + conf.name + '. Начитай една затворена линия по ръбовете.');
    saveNow();
  }

  function restore(save) {
    level = save.level;
    var conf = LEVELS[level];
    var p = C.generatePuzzle(save.seed, conf.size, conf.size);
    if (!p) {
      setMessage('Запазеният пъзел е непълноценен — започни нов.');
      return;
    }
    puzzle = p;
    state = C.deserialize(save);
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

  // --- „Решение" (мини дъска със затворената линия) ---
  // Read-only преглед: не пипа игровото състояние, таймера или хода.
  function renderSolutionPreview() {
    solutionPreview.innerHTML = '';
    var mini = document.createElement('div');
    mini.className = 'sl-board';
    var R = puzzle.rows, Cc = puzzle.cols;
    mini.style.setProperty('--scols', String(Cc));
    for (var i = 0; i < R * Cc; i++) {
      var cell = document.createElement('div');
      cell.className = 'sl-cell';
      var clue = puzzle.clues[i];
      cell.textContent = clue >= 0 ? String(clue) : '';
      mini.appendChild(cell);
    }
    for (var e = 0; e < puzzle.totalEdges; e++) {
      if (!puzzle.solution[e]) continue;
      var info = C.edgeInfo(e, R, Cc);
      var seg = document.createElement('div');
      seg.className = 'sl-edge sl-edge--' + info.dir + ' sl-edge--line';
      seg.style.setProperty('--r', String(info.r));
      seg.style.setProperty('--c', String(info.c));
      mini.appendChild(seg);
    }
    solutionPreview.appendChild(mini);
  }

  function showSolution() {
    if (!state) {
      setMessage('Първо започни игра, за да покажеш решението.');
      return;
    }
    if (C.checkWin(state.edges, puzzle.clues, puzzle.rows, puzzle.cols)) {
      setMessage('Пъзелът вече е решен.');
      return;
    }
    renderSolutionPreview();
    if (!solutionUsed) {
      solutionUsed = true;
      if (window.LGLeaderboard) {
        window.LGLeaderboard.toast(
          'Внимание: използва решението — резултатът ти няма да бъде записан в класациите.',
          'warn');
      }
      saveNow();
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
  btnSolution.addEventListener('click', function () {
    if (solutionModal.open) solutionModal.close();
    else showSolution();
  });
  btnSolutionClose.addEventListener('click', function () {
    solutionModal.close();
  });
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
      game: 'slitherlink',
      getLevel: function () { return level; },
      levels: [
        { value: 'easy', label: 'Лесна 5×5' },
        { value: 'medium', label: 'Средна 7×7' },
        { value: 'hard', label: 'Трудна 9×9' }
      ]
    });
  }

  // Тестов хук за browser сцената (seed-вани състояния).
  window.SlitherlinkGame = {
    start: function (lvl, seed) {
      if (modal.open) modal.close();
      startLevel(lvl, seed);
    },
    openModal: openModal,
    seedRestore: function (save) {
      restore(save);
    },
    state: function () {
      return state;
    },
    puzzle: function () {
      return puzzle;
    },
    showSolution: showSolution,
    solutionOpen: function () {
      return solutionModal.open;
    },
    // Цикляне на ребро по индекс (за тестване без мишка).
    setEdge: function (e, v) {
      if (state && !won) setEdge(e, v);
    },
    // solved-линия: приложи решението върху дъската (за визуална проверка).
    applySolution: function () {
      if (!state || won) return;
      for (var e = 0; e < puzzle.totalEdges; e++) {
        state.edges[e] = puzzle.solution[e] ? 1 : 0;
      }
      buildBoard();
      refreshHud();
    }
  };

  // --- Начално състояние ---
  var save = loadSave();
  if (save) {
    btnContinue.hidden = false;
    setMessage('Има запазен пъзел — натисни „Продължи" или започни нов.');
  } else {
    openModal();
  }
})();