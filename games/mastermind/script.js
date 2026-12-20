'use strict';

// ============================================================
// Mastermind („Пръцъкът") — DOM слой. Чистата логика е в
// mastermind-core.js (window.MastermindCore). Тук: рендер на
// слотове/палитра/история, вход (клик + клавиатура), таймер,
// HUD и запазване (mastermind-save).
// ============================================================

(function () {
  var SAVE_KEY = 'mastermind-save';
  var SAVE_THROTTLE_MS = 400;

  var LEVELS = {
    easy: { name: 'Лесна', positions: 4, colors: 6 },
    medium: { name: 'Средна', positions: 4, colors: 8 },
    hard: { name: 'Трудна', positions: 5, colors: 8 },
  };

  // Имена на цветовете за aria-описания (индекс = цвят+1 в UI).
  var COLOR_NAMES = ['червен', 'син', 'зелен', 'жълт', 'лилав',
    'оранжевъ', 'тюркоаз', 'розов'];

  var guessRow = document.getElementById('guess-row');
  var palette = document.getElementById('palette');
  var historyList = document.getElementById('history');
  var statusLine = document.getElementById('status-line');
  var badge = document.getElementById('level-badge');
  var hudGuesses = document.getElementById('hud-guesses');
  var hudTime = document.getElementById('hud-time');
  var statLevel = document.getElementById('stat-level');
  var statPositions = document.getElementById('stat-positions');
  var statGuesses = document.getElementById('stat-guesses');
  var statTime = document.getElementById('stat-time');
  var btnCheck = document.getElementById('btn-check');
  var btnClear = document.getElementById('btn-clear');
  var endOverlay = document.getElementById('end-overlay');
  var endSummary = document.getElementById('end-summary');
  var btnEndAgain = document.getElementById('btn-end-again');
  var btnEndChoose = document.getElementById('btn-end-choose');
  var modal = document.getElementById('level-modal');
  var levelForm = document.getElementById('level-form');
  var btnNew = document.getElementById('btn-new');
  var btnContinue = document.getElementById('btn-continue');
  var btnStart = document.getElementById('picker-start');
  var btnCancel = document.getElementById('picker-cancel');
  var btnTop5 = document.getElementById('btn-top5');

  var C = window.MastermindCore;

  var level = 'medium';
  var state = null;       // {seed, level, positions, colors, guesses[]}
  var code = null;        // скритият код (от seed-а)
  var row = [];           // текущ опит: null или цветов индекс
  var selected = 0;       // избрана позиция
  var slots = [];         // button елементи на слотовете
  var won = false;
  var elapsed = 0;
  var timerId = null;
  var saveTimer = null;

  // --- Статус и статут ---
  function setMessage(msg) {
    statusLine.textContent = msg;
  }

  function refreshHud() {
    var n = state ? state.guesses.length : 0;
    hudGuesses.textContent = '🎯 ' + n;
    hudTime.textContent = '⏱ ' + C.formatTime(elapsed);
    statLevel.textContent = state ? LEVELS[level].name : '—';
    statPositions.textContent = state ? state.positions + ' позиции, ' +
      state.colors + ' цвята' : '—';
    statGuesses.textContent = String(n);
    statTime.textContent = C.formatTime(elapsed);
  }

  // --- Таймер (започва с първия поставен цвят) ---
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
      if (!Array.isArray(data.guesses)) return null;
      var ok = data.guesses.every(function (g) {
        return Array.isArray(g) && g.length === conf.positions &&
          g.every(function (v) { return v >= 0 && v < conf.colors; });
      });
      return ok ? data : null;
    } catch (e) {
      return null;
    }
  }

  function clearSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (e) { /* играта продължава */ }
  }

  // --- Рендер: слотове и палитра ---
  function buildBoard() {
    guessRow.innerHTML = '';
    palette.innerHTML = '';
    slots = [];
    for (var i = 0; i < state.positions; i++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'mm-slot';
      b.dataset.index = String(i);
      b.addEventListener('click', onSlotClick);
      slots.push(b);
      guessRow.appendChild(b);
    }
    for (var c = 0; c < state.colors; c++) {
      var p = document.createElement('button');
      p.type = 'button';
      p.className = 'mm-chip mm-chip--c' + c;
      p.dataset.color = String(c);
      p.textContent = String(c + 1);
      p.setAttribute('aria-label', 'Цвят ' + (c + 1) + ': ' + COLOR_NAMES[c]);
      p.addEventListener('click', onPaletteClick);
      palette.appendChild(p);
    }
    refreshAll();
  }

  function refreshSlot(i) {
    var b = slots[i];
    var v = row[i];
    var cls = 'mm-slot';
    if (v !== null && v !== undefined) {
      cls += ' mm-slot--filled mm-slot--c' + v;
      b.textContent = String(v + 1);
    } else {
      b.textContent = '';
    }
    if (i === selected) cls += ' mm-slot--sel';
    b.className = cls;
    b.setAttribute('aria-label', 'Позиция ' + (i + 1) + ': ' +
      (v !== null && v !== undefined
        ? COLOR_NAMES[v] + ' (' + (v + 1) + ')'
        : 'празно'));
  }

  function refreshAll() {
    for (var i = 0; i < slots.length; i++) refreshSlot(i);
    var full = row.every(function (v) { return v !== null && v !== undefined; });
    btnCheck.disabled = !full || won;
    btnClear.disabled = won;
  }

  // --- История ---
  function addHistoryRow(num, guess, score) {
    var li = document.createElement('li');
    li.className = 'mm-hrow' + (score.exact === state.positions ? ' mm-hrow--win' : '');
    var names = guess.map(function (v) { return COLOR_NAMES[v]; }).join(', ');
    li.setAttribute('aria-label', 'Опит ' + num + ': ' + names +
      '; маркери: ' + score.exact + ' пълни, ' + score.colorOnly + ' празни');

    var numEl = document.createElement('span');
    numEl.className = 'mm-hnum';
    numEl.textContent = String(num);
    numEl.setAttribute('aria-hidden', 'true');
    li.appendChild(numEl);

    var chips = document.createElement('span');
    chips.className = 'mm-hchips';
    chips.setAttribute('aria-hidden', 'true');
    guess.forEach(function (v) {
      var chip = document.createElement('span');
      chip.className = 'mm-hchip mm-chip--c' + v;
      chip.textContent = String(v + 1);
      chips.appendChild(chip);
    });
    li.appendChild(chips);

    var pegs = document.createElement('span');
    pegs.className = 'mm-hpegs';
    pegs.setAttribute('aria-hidden', 'true');
    var k;
    for (k = 0; k < score.exact; k++) {
      var f = document.createElement('span');
      f.className = 'mm-peg mm-peg--full';
      pegs.appendChild(f);
    }
    for (k = 0; k < score.colorOnly; k++) {
      var e = document.createElement('span');
      e.className = 'mm-peg mm-peg--empty';
      pegs.appendChild(e);
    }
    li.appendChild(pegs);

    // Най-нови отгоре.
    historyList.insertBefore(li, historyList.firstChild);
  }

  function rebuildHistory() {
    historyList.innerHTML = '';
    state.guesses.forEach(function (g, idx) {
      addHistoryRow(idx + 1, g, C.scoreGuess(code, g));
    });
  }

  // --- Вход ---
  function onSlotClick(ev) {
    if (!state || won) return;
    selected = Number(ev.currentTarget.dataset.index);
    refreshAll();
  }

  function onPaletteClick(ev) {
    if (!state || won) return;
    var color = Number(ev.currentTarget.dataset.color);
    // Ако няма избрана позиция (или избраната е пълна и игрателят иска
    // нов слот), слагаме в първата празна; иначе в избраната.
    var target = selected;
    if (row[target] !== null && row[target] !== undefined) {
      // Замяна на избрания слот.
    } else {
      var empty = row.findIndex(function (v) { return v === null || v === undefined; });
      if (empty >= 0) target = empty;
    }
    row[target] = color;
    if (timerId === null) startTimer();
    // Автоматично на следващата празна позиция (или следващата).
    var next = -1;
    for (var i = target + 1; i < row.length; i++) {
      if (row[i] === null || row[i] === undefined) { next = i; break; }
    }
    if (next === -1) {
      for (var j = 0; j < target; j++) {
        if (row[j] === null || row[j] === undefined) { next = j; break; }
      }
    }
    if (next >= 0) selected = next;
    refreshAll();
    scheduleSave();
  }

  function clearSlot() {
    if (!state || won) return false;
    if (row[selected] !== null && row[selected] !== undefined) {
      row[selected] = null;
      return true;
    }
    // Ниша за изчистване на целия ред: ако няма пълнен избран слот.
    return false;
  }

  function clearRow() {
    if (!state || won) return;
    row = row.map(function () { return null; });
    selected = 0;
    refreshAll();
    scheduleSave();
  }

  function onClearClick() {
    if (!clearSlot()) clearRow();
  }

  function onCheck() {
    if (!state || won) return;
    var full = row.every(function (v) { return v !== null && v !== undefined; });
    if (!full) {
      setMessage('Попълни всички позиции преди проверка.');
      return;
    }
    var guess = row.slice();
    var score = C.scoreGuess(code, guess);
    state.guesses.push(guess);
    addHistoryRow(state.guesses.length, guess, score);
    refreshHud();

    if (C.isWin(code, guess)) {
      win();
      return;
    }
    setMessage('Маркери: ' + score.exact + ' пълни, ' + score.colorOnly +
      ' празни. Опитай отново.');
    row = row.map(function () { return null; });
    selected = 0;
    refreshAll();
    scheduleSave();
  }

  function onRowKeydown(ev) {
    if (!state || won) return;
    var key = ev.key;
    if (key === 'ArrowRight' || key === 'ArrowLeft') {
      ev.preventDefault();
      var d = key === 'ArrowRight' ? 1 : -1;
      selected = (selected + d + row.length) % row.length;
      refreshAll();
      slots[selected].focus();
      return;
    }
    if (key >= '1' && key <= '8') {
      var color = Number(key) - 1;
      if (color < state.colors) {
        ev.preventDefault();
        row[selected] = color;
        if (timerId === null) startTimer();
        var next = -1;
        for (var i = selected + 1; i < row.length; i++) {
          if (row[i] === null || row[i] === undefined) { next = i; break; }
        }
        if (next >= 0) selected = next;
        refreshAll();
        scheduleSave();
      }
      return;
    }
    if (key === 'Backspace' || key === 'Delete') {
      ev.preventDefault();
      if (row[selected] !== null && row[selected] !== undefined) {
        row[selected] = null;
        refreshAll();
        scheduleSave();
      }
      return;
    }
    if (key === 'Enter') {
      ev.preventDefault();
      onCheck();
    }
  }

  // --- Край на играта ---
  function win() {
    won = true;
    stopTimer();
    clearSave();
    btnContinue.hidden = true;
    endSummary.textContent = 'Ниво: ' + LEVELS[level].name + ' · Опити: ' +
      state.guesses.length + ' · Време: ' + C.formatTime(elapsed);
    refreshAll();
    refreshHud();
    setMessage('Кодът е разгадан!');
    endOverlay.hidden = false;
    // Класиране: точки само при спечелена игра (Фаза 10).
    if (window.LGLeaderboard) {
      window.LGLeaderboard.winFlow({
        game: 'mastermind',
        level: level,
        stats: { seconds: elapsed, guesses: state.guesses.length }
      });
    }
  }

  // --- Стартиране и възстановяване ---
  function startLevel(lvl, seed) {
    level = lvl;
    var conf = LEVELS[lvl];
    state = {
      seed: seed >>> 0,
      level: lvl,
      positions: conf.positions,
      colors: conf.colors,
      guesses: [],
    };
    code = C.generateCode(seed, conf.positions, conf.colors);
    row = new Array(conf.positions).fill(null);
    selected = 0;
    won = false;
    elapsed = 0;
    stopTimer();
    endOverlay.hidden = true;
    historyList.innerHTML = '';
    badge.textContent = conf.positions + '×' + conf.colors;
    buildBoard();
    refreshHud();
    setMessage('Ниво ' + conf.name + ': ' + conf.positions + ' позиции, ' +
      conf.colors + ' цвята. Угадай кода!');
    saveNow();
  }

  function restore(save) {
    level = save.level;
    state = C.deserialize(save);
    code = C.generateCode(state.seed, state.positions, state.colors);
    row = new Array(state.positions).fill(null);
    selected = 0;
    won = false;
    elapsed = save.elapsed || 0;
    stopTimer();
    endOverlay.hidden = true;
    badge.textContent = state.positions + '×' + state.colors;
    buildBoard();
    rebuildHistory();
    refreshHud();
    setMessage('Продължаваме партия ' + LEVELS[level].name + '.');
    startTimer();
  }

  function randomSeed() {
    return (Math.floor(Math.random() * 0x7fffffff) >>> 0);
  }

  function openModal() {
    modal.showModal();
  }

  // --- Събития ---
  guessRow.addEventListener('keydown', onRowKeydown);
  btnCheck.addEventListener('click', onCheck);
  btnClear.addEventListener('click', onClearClick);
  btnNew.addEventListener('click', openModal);
  btnContinue.addEventListener('click', function () {
    var save = loadSave();
    if (save) restore(save);
    else {
      btnContinue.hidden = true;
      setMessage('Няма запазена партия — започни нова.');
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
    window.LGLeaderboard.attachTop5Button(btnTop5, {
      game: 'mastermind',
      getLevel: function () { return level; },
      levels: [
        { value: 'easy', label: 'Лесна 4×6' },
        { value: 'medium', label: 'Средна 4×8' },
        { value: 'hard', label: 'Трудна 5×8' }
      ]
    });
  }

  // Тестов хук за browser сцената (seed-вани състояния).
  window.MastermindGame = {
    start: function (lvl, seed) {
      if (modal.open) modal.close();
      startLevel(lvl, seed);
    },
    openModal: openModal,
    seedRestore: function (save) {
      restore(save);
    },
    // Само за тестване: текущото състояние (кодът е нужен за win-варианта).
    state: function () {
      return {
        code: code ? code.slice() : null,
        colors: state ? state.colors : 0,
        positions: state ? state.positions : 0,
        guesses: state ? state.guesses : [],
        level: level,
        won: won,
      };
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