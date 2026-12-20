/*
 * Memory & associations — DOM wiring and game state.
 * Pure logic lives in memory-core.js; data in puzzles.js.
 */
(function () {
  'use strict';

  var C = window.MemoryCore;
  var PUZZLES = window.MemoryPuzzles;

  var SAVE_KEY = 'memory-save';
  var FLIP_BACK_MS = 700;
  var SAVE_THROTTLE_MS = 400;

  var LEVELS = {
    easy:   { name: 'Лесна',   pairs: 6,  cols: 4 },
    medium: { name: 'Средна', pairs: 10, cols: 5 },
    hard:   { name: 'Трудна', pairs: 14, cols: 7 }
  };

  // --- DOM refs ---
  var boardEl = document.getElementById('board');
  var whyEl = document.getElementById('why-line');
  var statusEl = document.getElementById('status-line');
  var badgeEl = document.getElementById('puzzle-badge');
  var statLevel = document.getElementById('stat-level');
  var statPairs = document.getElementById('stat-pairs');
  var statMoves = document.getElementById('stat-moves');
  var statTime = document.getElementById('stat-time');
  var btnNew = document.getElementById('btn-new');
  var btnContinue = document.getElementById('btn-continue');
  var winOverlay = document.getElementById('win-overlay');
  var winSummary = document.getElementById('win-summary');
  var btnWinNext = document.getElementById('btn-win-next');
  var btnWinChoose = document.getElementById('btn-win-choose');
  var modal = document.getElementById('puzzle-modal');
  var puzzleForm = document.getElementById('puzzle-form');
  var pickerEl = document.getElementById('puzzle-picker');
  var pickerCancel = document.getElementById('picker-cancel');

  // --- State ---
  var level = null;
  var puzzle = null;
  var puzzleIndex = 0;
  var deck = [];          // [{pairId, side, kind, label}]
  var openIdx = [];       // indices of the (max 2) currently open cards
  var matched = [];       // matched pairIds
  var moves = 0;
  var elapsed = 0;
  var timerId = null;
  var locked = false;
  var saveTimer = null;

  function setStatus(text) { statusEl.textContent = text; }

  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }

  function startTimer() {
    if (timerId) return;
    timerId = setInterval(function () {
      elapsed++;
      statTime.textContent = C.formatTime(elapsed);
    }, 1000);
  }

  // --- Saving ---
  function saveNow() {
    if (!level || !puzzle) return;
    var data = {
      level: level,
      puzzleId: puzzle.id,
      deckOrder: deck.map(function (c) { return { p: c.pairId, s: c.side }; }),
      matched: matched,
      moves: moves,
      elapsed: elapsed
    };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
  }

  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(function () { saveTimer = null; saveNow(); }, SAVE_THROTTLE_MS);
  }

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !LEVELS[data.level]) return null;
      var list = PUZZLES[data.level] || [];
      var pz = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === data.puzzleId) { pz = list[i]; break; }
      }
      if (!pz || !Array.isArray(data.deckOrder) || data.deckOrder.length !== pz.pairs.length * 2) return null;
      return { data: data, puzzle: pz, index: iOf(list, pz) };
    } catch (e) { return null; }
  }

  function iOf(list, pz) {
    for (var i = 0; i < list.length; i++) if (list[i].id === pz.id) return i;
    return 0;
  }

  function clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
  }

  // --- Rendering ---
  function updateStats() {
    statLevel.textContent = level ? LEVELS[level].name : '—';
    statPairs.textContent = puzzle ? (matched.length + '/' + puzzle.pairs.length) : '—';
    statMoves.textContent = String(moves);
    statTime.textContent = C.formatTime(elapsed);
  }

  function renderBoard() {
    boardEl.innerHTML = '';
    boardEl.style.setProperty('--cols', String(LEVELS[level].cols));
    boardEl.classList.remove('is-locked');
    deck.forEach(function (card, idx) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mcard mcard--' + card.kind;
      btn.dataset.idx = String(idx);
      btn.setAttribute('aria-label', 'Карта ' + (idx + 1) + ', затворена');
      // The front label is aria-hidden while the card is face-down so assistive
      // tech cannot read hidden answers; the button aria-label carries the
      // state (and the label once open/matched) instead.
      btn.innerHTML =
        '<span class="mcard__inner">' +
          '<span class="mcard__face mcard__face--back" aria-hidden="true">?</span>' +
          '<span class="mcard__face mcard__face--front" aria-hidden="true"></span>' +
        '</span>';
      btn.querySelector('.mcard__face--front').textContent = card.label;
      btn.addEventListener('click', onCardClick);
      boardEl.appendChild(btn);
    });
  }

  function cardBtn(idx) {
    return boardEl.children[idx];
  }

  // --- Game flow ---
  function startPuzzle(lvl, index) {
    level = lvl;
    var list = PUZZLES[lvl];
    puzzleIndex = index;
    puzzle = list[index];
    deck = C.buildDeck(puzzle);
    openIdx = [];
    matched = [];
    moves = 0;
    elapsed = 0;
    locked = false;
    stopTimer();
    winOverlay.hidden = true;
    whyEl.textContent = '';
    badgeEl.textContent = LEVELS[lvl].name;
    renderBoard();
    updateStats();
    setStatus('Пъзел: ' + puzzle.name + '. Обърни първата карта.');
    scheduleSave();
  }

  function onCardClick(ev) {
    var idx = Number(ev.currentTarget.dataset.idx);
    if (locked) return;
    var btn = cardBtn(idx);
    if (btn.classList.contains('is-open') || btn.classList.contains('is-matched')) return;

    if (!timerId && elapsed >= 0) startTimer();

    btn.classList.add('is-open');
    btn.setAttribute('aria-label', 'Карта ' + (idx + 1) + ', отворена: ' + deck[idx].label);
    openIdx.push(idx);

    if (openIdx.length === 2) {
      moves++;
      locked = true;
      boardEl.classList.add('is-locked');
      updateStats();
      scheduleSave();
      var a = openIdx[0], b = openIdx[1];
      setTimeout(function () { evaluate(a, b); }, FLIP_BACK_MS);
    }
  }

  function evaluate(a, b) {
    var cardA = deck[a], cardB = deck[b];
    if (C.isMatch(cardA, cardB)) {
      matched.push(cardA.pairId);
      [a, b].forEach(function (i) {
        var btn = cardBtn(i);
        btn.classList.remove('is-open');
        btn.classList.add('is-matched');
        btn.setAttribute('aria-label', 'Карта ' + (i + 1) + ', съвпадение: ' + deck[i].label);
      });
      var pair = puzzle.pairs.filter(function (p) { return p.id === cardA.pairId; })[0];
      showWhy(pair ? pair.why : '');
      var left = puzzle.pairs.length - matched.length;
      setStatus(left > 0 ? 'Съвпадение! Остават ' + left + ' двойки.' : 'Съвпадение!');
      updateStats();
      scheduleSave();
      openIdx = [];
      locked = false;
      boardEl.classList.remove('is-locked');
      if (C.checkWin(matched.length, puzzle.pairs.length)) win();
    } else {
      [a, b].forEach(function (i) {
        var btn = cardBtn(i);
        btn.classList.remove('is-open');
        btn.setAttribute('aria-label', 'Карта ' + (i + 1) + ', затворена');
      });
      setStatus('Не е асоциация. Запомни позициите.');
      openIdx = [];
      locked = false;
      boardEl.classList.remove('is-locked');
    }
  }

  function showWhy(text) {
    whyEl.innerHTML = '';
    var strong = document.createElement('strong');
    strong.textContent = 'Защо: ';
    whyEl.appendChild(strong);
    whyEl.appendChild(document.createTextNode(text));
  }

  function win() {
    stopTimer();
    clearSave();
    btnContinue.hidden = true;
    winSummary.textContent =
      'Пъзел: ' + puzzle.name + ' · Ниво: ' + LEVELS[level].name +
      ' · Ходове: ' + moves + ' · Време: ' + C.formatTime(elapsed);
    winOverlay.hidden = false;
    setStatus('Поздравления! Пъзълът е решен.');
    // Класиране: точки само при спечелена игра (Фаза 10).
    // stats.moves е броят ходове над минимума (moves − брой двойки).
    if (window.LGLeaderboard) {
      var extraMoves = Math.max(0, moves - puzzle.pairs.length);
      window.LGLeaderboard.winFlow({
        game: 'memory',
        level: level,
        stats: { seconds: elapsed, moves: extraMoves }
      });
    }
  }

  // --- Restore ---
  function restore(save) {
    level = save.data.level;
    puzzle = save.puzzle;
    puzzleIndex = save.index;
    deck = save.data.deckOrder.map(function (ref) {
      var pz = save.puzzle;
      var p = null;
      for (var i = 0; i < pz.pairs.length; i++) if (pz.pairs[i].id === ref.p) { p = pz.pairs[i]; break; }
      return {
        pairId: ref.p,
        side: ref.s,
        kind: (ref.s === 'a' ? p.a.kind : p.b.kind),
        label: (ref.s === 'a' ? p.a.label : p.b.label)
      };
    });
    matched = Array.isArray(save.data.matched) ? save.data.matched.slice() : [];
    moves = Number(save.data.moves) || 0;
    elapsed = Number(save.data.elapsed) || 0;
    openIdx = [];
    locked = false;
    winOverlay.hidden = true;
    whyEl.textContent = '';
    badgeEl.textContent = LEVELS[level].name;
    renderBoard();
    matched.forEach(function (pid) {
      deck.forEach(function (card, i) {
        if (card.pairId === pid) {
          var btn = cardBtn(i);
          btn.classList.add('is-matched');
          btn.setAttribute('aria-label', 'Карта ' + (i + 1) + ', съвпадение: ' + card.label);
        }
      });
    });
    updateStats();
    setStatus('Продължаваме пъзел: ' + puzzle.name + '.');
    startTimer();
  }

  // --- Modal picker ---
  function renderPicker() {
    var lvl = puzzleForm.elements.level.value;
    var list = PUZZLES[lvl] || [];
    pickerEl.innerHTML = '';
    list.forEach(function (pz, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      // Shared button system (theme tokens) + ghost variant = "text button";
      // bare .picker__item would fall back to the UA white button look.
      btn.className = 'btn btn--ghost picker__item';
      btn.textContent = pz.name + ' · ' + pz.pairs.length + ' двойки';
      btn.setAttribute('aria-label', pz.name + ', ниво ' + LEVELS[lvl].name + ', ' + pz.pairs.length + ' двойки');
      btn.addEventListener('click', function () {
        modal.close();
        startPuzzle(lvl, i);
      });
      pickerEl.appendChild(btn);
    });
  }

  function openModal() {
    renderPicker();
    modal.showModal();
  }

  // change bubbled from the radios (form.elements.level is a RadioNodeList).
  puzzleForm.addEventListener('change', renderPicker);
  pickerCancel.addEventListener('click', function () { modal.close(); });

  // --- Toolbar ---
  btnNew.addEventListener('click', openModal);
  btnContinue.addEventListener('click', function () {
    var save = loadSave();
    if (!save) { btnContinue.hidden = true; return; }
    restore(save);
  });
  btnWinNext.addEventListener('click', function () {
    var list = PUZZLES[level];
    startPuzzle(level, (puzzleIndex + 1) % list.length);
  });
  btnWinChoose.addEventListener('click', function () {
    winOverlay.hidden = true;
    openModal();
  });

  // --- Persistence hooks ---
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') saveNow();
  });

  // Табло с най-добри резултати (🏆 Топ 5).
  if (window.LGLeaderboard) {
    window.LGLeaderboard.attachTop5Button(document.getElementById('btn-top5'), {
      game: 'memory',
      getLevel: function () { return level || 'medium'; },
      levels: [
        { value: 'easy', label: 'Лесна 6 двойки' },
        { value: 'medium', label: 'Средна 10 двойки' },
        { value: 'hard', label: 'Трудна 14 двойки' }
      ]
    });
  }

  // Test hook for browser-stage bundles; the UI itself never uses it.
  window.MemoryGame = {
    start: startPuzzle,
    openModal: openModal,
    // Seeds a save object and restores it — lets stage bundles start from a
    // known deck order so match/win flows are deterministic.
    seedRestore: function (obj) {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(obj)); } catch (e) { /* ignore */ }
      var s = loadSave();
      if (s) restore(s);
    }
  };

  // --- Init ---
  var existing = loadSave();
  if (existing) {
    btnContinue.hidden = false;
    setStatus('Има запазен пъзъл — натисни „Продължи" или започни нов.');
  } else {
    openModal();
  }
})();