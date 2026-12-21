'use strict';

// ============================================================
// Хашивакаке (мостове) — DOM слой. Чистата логика е в
// hashiwaka-core.js (window.HashiwakaCore). Тук: рендер на
// острови и мостове, вход (избор на двойка острови), таймер,
// „Проверка“, запазване (hashiwaka-save) и анти-чиз флаг.
// Победата викат LGLeaderboard.winFlow.
// ============================================================

(function () {
  var SAVE_KEY = 'hashiwaka-save';
  var SAVE_THROTTLE_MS = 400;

  var LEVELS = {
    easy: { name: 'Лесна', size: 6, count: 6 },
    medium: { name: 'Средна', size: 8, count: 9 },
    hard: { name: 'Трудна', size: 10, count: 13 },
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
  var btnCheck = document.getElementById('btn-check');
  var btnStart = document.getElementById('picker-start');
  var btnCancel = document.getElementById('picker-cancel');
  var btnSolution = document.getElementById('btn-solution');
  var solutionModal = document.getElementById('solution-modal');
  var solutionList = document.getElementById('solution-list');
  var btnSolutionClose = document.getElementById('solution-close');

  var C = window.HashiwakaCore;

  var level = 'medium';
  var state = null;        // {seed, bridges[], moves}
  var puzzle = null;       // от HashiwakaCore.generatePuzzle
  var islandEls = [];      // button елементи по позиция на острова
  var bridgesLayer = null; // overlay контейнерът за линиите
  var selectedPos = -1; // избран остров (позиция) или −1
  var elapsed = 0;
  var timerId = null;
  var saveTimer = null;
  var won = false;
  var solutionUsed = false; // ако е гледано решението — резултатът не се записва

  // --- Помощни ---
  function setMessage(msg) {
    statusLine.textContent = msg;
  }

  function cellOf(pos) {
    return puzzle.islands[pos];
  }

  function rowOf(pos) {
    return Math.floor(cellOf(pos) / puzzle.size);
  }

  function colOf(pos) {
    return cellOf(pos) % puzzle.size;
  }

  function islandLabel(pos) {
    return 'Ред ' + (rowOf(pos) + 1) + ', колона ' + (colOf(pos) + 1);
  }

  // Сума на мостовете по всеки остров (по текущото състояние)
  function currentSums() {
    var sums = new Array(puzzle.islands.length).fill(0);
    puzzle.edges.forEach(function (e, i) {
      sums[e[0]] += state.bridges[i];
      sums[e[1]] += state.bridges[i];
    });
    return sums;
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
      var conf = LEVELS[data.level];
      // Пъзелът е детерминистичен по seed — регенерираме го, за да
      // сверим дължината и обхвата на записаните мостове.
      var p = C.generatePuzzle(data.seed, conf.size, conf.count);
      if (!p) return null;
      if (!Array.isArray(data.bridges) || data.bridges.length !== p.edges.length) return null;
      var ok = data.bridges.every(function (v) {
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
    var size = puzzle.size;
    boardEl.innerHTML = '';
    islandEls = [];
    selectedPos = -1;
    boardEl.style.setProperty('--hsize', String(size));
    boardEl.setAttribute('aria-label',
      'Мрежа от острови ' + size + ' на ' + size);

    // Всички клетки в grid-а (в реда); островите заместват своите клетки.
    var islandAt = {};
    puzzle.islands.forEach(function (cell, pos) { islandAt[cell] = pos; });
    var sums = currentSums();
    for (var cell = 0; cell < size * size; cell++) {
      var pos = islandAt[cell];
      if (pos === undefined) {
        var d = document.createElement('div');
        d.className = 'hcell';
        boardEl.appendChild(d);
        continue;
      }
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'island';
      b.dataset.pos = String(pos);
      b.textContent = String(puzzle.clues[pos]);
      b.addEventListener('click', onIslandClick);
      islandEls[pos] = b;
      boardEl.appendChild(b);
      refreshIsland(pos);
    }

    // Overlay за линиите на мостовете.
    bridgesLayer = document.createElement('div');
    bridgesLayer.className = 'hw-bridges';
    bridgesLayer.setAttribute('aria-hidden', 'true');
    boardEl.appendChild(bridgesLayer);
    renderBridges();
  }

  function refreshIsland(pos) {
    var b = islandEls[pos];
    if (!b) return;
    var sums = currentSums();
    b.setAttribute('aria-pressed', String(pos === selectedPos));
    b.setAttribute('aria-label',
      'Остров ' + islandLabel(pos) + ': число ' + puzzle.clues[pos] +
      ', мостове ' + sums[pos]);
    b.classList.toggle('island--selected', pos === selectedPos);
    b.classList.toggle('island--linkable',
      selectedPos >= 0 && pos !== selectedPos &&
      C.edgeIndexBetween(puzzle, selectedPos, pos) >= 0);
  }

  function refreshAllIslands() {
    for (var i = 0; i < islandEls.length; i++) refreshIsland(i);
  }

  // Мостовете се рисират от реалните координати на островите — работи
  // и за съседни острови (без междинна клетка), и за всякаква отстояност.
  function renderBridges() {
    if (!bridgesLayer || !puzzle || !state) return;
    bridgesLayer.innerHTML = '';
    var boardRect = boardEl.getBoundingClientRect();
    puzzle.edges.forEach(function (e, i) {
      var v = state.bridges[i];
      if (v <= 0) return;
      var elA = islandEls[e[0]];
      var elB = islandEls[e[1]];
      var rA = elA.getBoundingClientRect();
      var rB = elB.getBoundingClientRect();
      var xA = rA.left - boardRect.left + rA.width / 2;
      var yA = rA.top - boardRect.top + rA.height / 2;
      var xB = rB.left - boardRect.left + rB.width / 2;
      var yB = rB.top - boardRect.top + rB.height / 2;
      var inset = rA.width / 2 - 2; // линиите започват от ръба на острова
      var div = document.createElement('div');
      if (Math.abs(yA - yB) < 1) {
        // хоризонтален мост
        var x1 = Math.min(xA, xB) + (xA < xB ? inset : -inset);
        var x2 = Math.max(xA, xB) - (xA < xB ? inset : -inset);
        div.className = 'hwbridge hwbridge--h';
        div.style.left = x1 + 'px';
        div.style.top = (yA - (v === 2 ? 5 : 1.5)) + 'px';
        div.style.width = Math.max(0, x2 - x1) + 'px';
        div.style.height = (v === 2 ? 10 : 3) + 'px';
      } else {
        // вертикален мост
        var y1 = Math.min(yA, yB) + (yA < yB ? inset : -inset);
        var y2 = Math.max(yA, yB) - (yA < yB ? inset : -inset);
        div.className = 'hwbridge hwbridge--v';
        div.style.top = y1 + 'px';
        div.style.left = (xA - (v === 2 ? 5 : 1.5)) + 'px';
        div.style.height = Math.max(0, y2 - y1) + 'px';
        div.style.width = (v === 2 ? 10 : 3) + 'px';
      }
      var lines = v === 2 ? 2 : 1;
      for (var k = 0; k < lines; k++) {
        var ln = document.createElement('div');
        ln.className = 'hwline';
        div.appendChild(ln);
      }
      bridgesLayer.appendChild(div);
    });
  }

  // --- Вход: избор на остров → избор на партньор → цикъл 0→1→2→0 ---
  function onIslandClick(ev) {
    var pos = Number(ev.currentTarget.dataset.pos);
    handleIsland(pos);
  }

  function handleIsland(pos) {
    if (!state || won) return;
    if (selectedPos < 0) {
      selectedPos = pos;
      refreshAllIslands();
      setMessage('Избран ' + islandLabel(pos) + '. Избери партньор за мост ' +
        '(постъпката циква 0 → 1 → 2 → 0).');
      return;
    }
    if (pos === selectedPos) {
      selectedPos = -1;
      refreshAllIslands();
      setMessage('Изборът е отменен.');
      return;
    }
    var ei = C.edgeIndexBetween(puzzle, selectedPos, pos);
    if (ei < 0) {
      // Невалиден партньор — новият остров става избран.
      selectedPos = pos;
      refreshAllIslands();
      setMessage('Няма мост между тези острови. Избран ' + islandLabel(pos) + '.');
      return;
    }
    // Цикъл на моста: 0 → 1 → 2 → 0
    var next = (state.bridges[ei] + 1) % 3;
    setBridge(ei, next);
  }

  function setBridge(ei, value) {
    if (state.bridges[ei] === value) return;
    state.bridges[ei] = value;
    state.moves++;
    startTimer();
    clearOverMarks();
    refreshAllIslands();
    renderBridges();
    refreshHud();
    if (C.checkWin(state.bridges, puzzle)) {
      win();
      return;
    }
    scheduleSave();
  }

  // --- Клавиатура: стрелки между острови; 1/2/0 и Backspace върху двойка ---
  function findNextIsland(fromPos, dr, dc) {
    var best = -1;
    var bestPrimary = Infinity;
    var bestSecondary = Infinity;
    var r0 = rowOf(fromPos);
    var c0 = colOf(fromPos);
    for (var pos = 0; pos < puzzle.islands.length; pos++) {
      if (pos === fromPos) continue;
      var r = rowOf(pos);
      var c = colOf(pos);
      var pr = (r - r0) * dr;
      var pc = (c - c0) * dc;
      // островът трябва да е „напред“ в избраната посока
      var primary, secondary;
      if (dr !== 0) {
        if (pr <= 0) continue;
        primary = pr;
        secondary = Math.abs(pc);
      } else {
        if (pc <= 0) continue;
        primary = pc;
        secondary = Math.abs(pr);
      }
      if (primary < bestPrimary ||
          (primary === bestPrimary && secondary < bestSecondary)) {
        best = pos;
        bestPrimary = primary;
        bestSecondary = secondary;
      }
    }
    return best;
  }

  function onBoardKeydown(ev) {
    var active = document.activeElement;
    var pos = active && active.dataset ? Number(active.dataset.pos) : -1;
    if (isNaN(pos) || pos < 0 || !islandEls[pos]) return;
    switch (ev.key) {
      case 'ArrowRight': {
        var next = findNextIsland(pos, 0, 1);
        if (next >= 0) { ev.preventDefault(); islandEls[next].focus(); }
        break;
      }
      case 'ArrowLeft': {
        var nextL = findNextIsland(pos, 0, -1);
        if (nextL >= 0) { ev.preventDefault(); islandEls[nextL].focus(); }
        break;
      }
      case 'ArrowDown': {
        var nextD = findNextIsland(pos, 1, 0);
        if (nextD >= 0) { ev.preventDefault(); islandEls[nextD].focus(); }
        break;
      }
      case 'ArrowUp': {
        var nextU = findNextIsland(pos, -1, 0);
        if (nextU >= 0) { ev.preventDefault(); islandEls[nextU].focus(); }
        break;
      }
      case 'Escape':
        if (selectedPos >= 0) {
          selectedPos = -1;
          refreshAllIslands();
          setMessage('Изборът е отменен.');
        }
        break;
      case '1':
      case '2':
      case '0':
      case 'Backspace':
      case 'Delete': {
        if (selectedPos < 0) return;
        var ei2 = C.edgeIndexBetween(puzzle, selectedPos, pos);
        if (ei2 < 0) return;
        ev.preventDefault();
        var value = ev.key === 'Backspace' || ev.key === 'Delete' ? 0 : Number(ev.key);
        setBridge(ei2, value);
        break;
      }
      default:
        return; // Enter/Space пушат native click
    }
  }

  // --- „Проверка“: маркира острови с надвишено число (не блокира) ---
  function clearOverMarks() {
    islandEls.forEach(function (b) {
      if (b) b.classList.remove('island--over');
    });
  }

  function checkBoard() {
    if (!state || won) {
      setMessage('Първо започни игра.');
      return;
    }
    var sums = currentSums();
    var over = 0;
    islandEls.forEach(function (b, pos) {
      var isOver = sums[pos] > puzzle.clues[pos];
      if (b) b.classList.toggle('island--over', isOver);
      if (isOver) over++;
    });
    if (over > 0) {
      setMessage('Острови с надвишено число: ' + over + '. Коригирай ги, за да продължиш.');
    } else {
      setMessage('Няма надвишени числа — продължавай. Целта е всички числа точни И свързана мрежа.');
    }
  }

  // --- Край на играта (победа) ---
  function win() {
    won = true;
    stopTimer();
    clearSave();
    btnContinue.hidden = true;
    selectedPos = -1;
    refreshAllIslands();
    renderBridges();
    winSummary.textContent =
      'Ниво: ' + LEVELS[level].name + ' ' + LEVELS[level].size + '×' + LEVELS[level].size +
      ' · Ходове: ' + state.moves +
      ' · Време: ' + C.formatTime(elapsed);
    setMessage('Всички числа са точни и мрежата е свързана!');
    refreshHud();
    winOverlay.hidden = false;
    // Класиране: точки само при спечелена игра (Фаза 10).
    if (window.LGLeaderboard) {
      window.LGLeaderboard.winFlow({
        game: 'hashiwaka',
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
    var p = C.generatePuzzle(seed, conf.size, conf.count);
    var guard = 0;
    // Пъзелът е детерминистичен по seed; при изключително рядък отказ
    // (всички опити) пробваме следващ seed — играта не бива да блокира.
    while (!p && guard < 10) {
      guard++;
      p = C.generatePuzzle((seed + guard * 7919) >>> 0, conf.size, conf.count);
    }
    if (!p) {
      setMessage('Генерирането не успя — опитай отново.');
      return;
    }
    puzzle = p;
    state = { seed: p.seedUsed, bridges: new Array(p.edges.length).fill(0), moves: 0 };
    elapsed = 0;
    won = false;
    solutionUsed = false; // нов пъзел — отново има право за класиране
    stopTimer();
    winOverlay.hidden = true;
    badge.textContent = conf.size + '×' + conf.size;
    buildBoard();
    refreshHud();
    setMessage('Ниво ' + conf.name + '. Свържи островите с мостове съгласно числата.');
    saveNow();
  }

  function restore(save) {
    level = save.level;
    var conf = LEVELS[level];
    var p = C.generatePuzzle(save.seed, conf.size, conf.count);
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

  // --- „Решение“ (двойките острови с брой мостове) ---
  // Read-only преглед: не пипа игровото състояние, таймера или хода.
  function showSolution() {
    if (!state) {
      setMessage('Първо започни игра, за да покажеш решението.');
      return;
    }
    if (C.checkWin(state.bridges, puzzle)) {
      setMessage('Пъзелът вече е решен.');
      return;
    }
    solutionList.innerHTML = '';
    puzzle.solution.forEach(function (v, i) {
      if (v <= 0) return;
      var li = document.createElement('li');
      li.textContent = islandLabel(puzzle.edges[i][0]) + ' ↔ ' +
        islandLabel(puzzle.edges[i][1]) + ': ' + v +
        (v === 2 ? ' моста' : ' мост');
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
  btnCheck.addEventListener('click', checkBoard);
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
  // Мостовете са пиксел-позиционирани — при промяна на размера се преизчисляват.
  window.addEventListener('resize', renderBridges);

  // Табло с най-добри резултати (🏆 Топ 5).
  if (window.LGLeaderboard) {
    window.LGLeaderboard.attachTop5Button(document.getElementById('btn-top5'), {
      game: 'hashiwaka',
      getLevel: function () { return level; },
      levels: [
        { value: 'easy', label: 'Лесна 6×6' },
        { value: 'medium', label: 'Средна 8×8' },
        { value: 'hard', label: 'Трудна 10×10' }
      ]
    });
  }

  // Тестов хук за browser сцената (seed-вани състояния).
  window.HashiwakaGame = {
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
    puzzle: function () {
      return puzzle;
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