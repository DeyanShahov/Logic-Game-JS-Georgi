/* ==========================================================================
   leaderboard.js — общ модул за онлайн класации (Фаза 10 от PLAN.md).
   Единствен файл, който пипа Firebase. Игрите викат само:
     LGLeaderboard.attachTop5Button(btn, opts)  — бутон „🏆 Топ 5“ в HUD-а
     LGLeaderboard.winFlow(opts)                — при СПЕЧЕЛЕНА игра
   Точки се записват само при пълно приключена (спечелена) игра; прекъснат
   ход не генерира запис (решение на собственика 2026-12-20).
   Firebase SDK се зарежда лениво от CDN (модулен v10); при липса на мрежа
   модулът остава неактивен без грешки по игровия код.
   ========================================================================== */
(function () {
  'use strict';

  var SDK_BASE = 'https://www.gstatic.com/firebasejs/10.14.1/';
  var PLAYER_ID_KEY = 'lg-player-id';
  var PLAYER_NAME_KEY = 'lg-player-name';
  var MAX_POINTS = 500;

  /* --- Формули за точки (единствен източник на истина; лесни за настройка) ---
     Всяка функция връща база по ниво и вади наказанията; резултатът се
     ограничава в 0…MAX_POINTS от clampPoints(). */
  var SCORE_RULES = {
    // level е броят цифри на множителите като низ, напр. "6" за 3×3
    multiplication: function (level, s) {
      var digits = parseInt(level, 10) || 2;
      var base = Math.max(100, 50 * digits);
      return base - Math.floor((s.seconds || 0) / 30);
    },
    sudoku: function (level, s) {
      var base = { easy: 100, medium: 150, hard: 200 }[level] || 150;
      return base - 10 * (s.mistakes || 0) - Math.floor((s.seconds || 0) / 30);
    },
    nonogram: function (level, s) {
      var base = { easy: 100, medium: 150, hard: 200 }[level] || 150;
      return base - 10 * (s.mistakes || 0) - Math.floor((s.seconds || 0) / 30);
    },
    // stats.moves тук е УЖЕ ИЗЧИСЛЕНИЯТ брой надбягаещи ходове (moves − двойки)
    memory: function (level, s) {
      return 200 - 5 * (s.moves || 0) - Math.floor((s.seconds || 0) / 15);
    },
    // level: easy = 6×6 (база 100), medium/hard = 8×8 (база 150)
    takuzu: function (level, s) {
      var base = level === 'easy' ? 100 : 150;
      return base - Math.floor((s.seconds || 0) / 20);
    },
    minesweeper: function (level, s) {
      var base = { easy: 100, medium: 150, hard: 200 }[level] || 150;
      return base - Math.floor((s.seconds || 0) / 15);
    },
    mastermind: function (level, s) {
      var over = Math.max(0, (s.guesses || 0) - 4);
      return 150 - 10 * over - Math.floor((s.seconds || 0) / 30);
    },
    // Lights Out: база по ниво; наказание само за време (няма грешки).
    lightsout: function (level, s) {
      var base = { easy: 100, medium: 150, hard: 200 }[level] || 150;
      return base - Math.floor((s.seconds || 0) / 20);
    },
    // Хашивакаке: база по ниво; наказание само за време (няма грешки).
    hashiwaka: function (level, s) {
      var base = { easy: 100, medium: 150, hard: 200 }[level] || 150;
      return base - Math.floor((s.seconds || 0) / 20);
    },
    // 15-puzzle: база по ниво; наказание само за време (няма грешки).
    fifteen: function (level, s) {
      var base = { easy: 100, medium: 150, hard: 200 }[level] || 150;
      return base - Math.floor((s.seconds || 0) / 20);
    },
    // Слитерлинк: база по ниво; −1 за изтеклите 30 s (по-бавен е от Lights Out).
    slitherlink: function (level, s) {
      var base = { easy: 100, medium: 150, hard: 200 }[level] || 150;
      return base - Math.floor((s.seconds || 0) / 30);
    }
  };

  function clampPoints(n) {
    n = Math.floor(n);
    if (!isFinite(n)) return 0;
    return Math.max(0, Math.min(MAX_POINTS, n));
  }

  /* --- Идентичност: UUID в localStorage (анонимен токен; без Firebase Auth) --- */
  function newUuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    // Фолбек за по-стари браузъри: RFC4122 v4 (достатъчно за този мащаб)
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }

  function getPlayerId() {
    try {
      var id = localStorage.getItem(PLAYER_ID_KEY);
      if (!id) {
        id = newUuid();
        localStorage.setItem(PLAYER_ID_KEY, id);
      }
      return id;
    } catch (e) {
      // localStorage недостъпен (private mode): еднократен сесен fallback
      return newUuid();
    }
  }

  function getSavedName() {
    try { return localStorage.getItem(PLAYER_NAME_KEY) || ''; } catch (e) { return ''; }
  }

  function saveName(name) {
    try { localStorage.setItem(PLAYER_NAME_KEY, name); } catch (e) { /* игнорираме */ }
  }

  /* --- Лениво зареждане на Firebase SDK (модулен v10 от CDN) --- */
  var app = null;
  var db = null;
  var firestoreMod = null;
  var sdkPromise = null;
  // Последна конкретна грешка при зареждане/запис (за конзолата и уточнени toast-ове).
  var lastSubmitError = null;

  function ensureSdk() {
    if (db && firestoreMod) return Promise.resolve(true);
    if (!sdkPromise) {
      sdkPromise = Promise.all([
        import(SDK_BASE + 'firebase-app.js'),
        import(SDK_BASE + 'firebase-firestore.js')
      ]).then(function (mods) {
        var config = window.LG_FIREBASE_CONFIG;
        if (!config) throw new Error('LG_FIREBASE_CONFIG липсва');
        app = mods[0].initializeApp(config);
        db = mods[1].getFirestore(app);
        firestoreMod = mods[1];
        return true;
      }).catch(function (e) {
        sdkPromise = null; // позволява повторен опит след възстановяване на връзка
        lastSubmitError = { code: 'sdk-import', message: String(e && e.message) };
        console.warn('[LGLeaderboard] Firebase SDK не се зареди:', e);
        return false;
      });
    }
    return sdkPromise;
  }

  /* --- Точки --- */

  function computePoints(game, level, stats) {
    var rule = SCORE_RULES[game];
    if (!rule) return 0;
    return clampPoints(rule(level || '', stats || {}));
  }

  /* --- Данни: query на топ 5 и запис на резултат --- */

  function loadTop5(game, level) {
    return ensureSdk().then(function (ok) {
      if (!ok) return null;
      var q = firestoreMod.query(
        firestoreMod.collection(db, 'scores'),
        firestoreMod.where('game', '==', game),
        firestoreMod.where('level', '==', level),
        firestoreMod.orderBy('points', 'desc'),
        firestoreMod.limit(5)
      );
      return firestoreMod.getDocs(q).then(function (snap) {
        return snap.docs.map(function (d) {
          var data = d.data();
          return {
            name: String(data.name || ''),
            points: Number(data.points) || 0,
            date: (data.createdAt && data.createdAt.toDate)
              ? data.createdAt.toDate() : null
          };
        });
      }).catch(function () { return null; });
    });
  }

  function sanitizeName(raw) {
    var name = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    if (!name) return '';
    return name.slice(0, 20);
  }

  function submitScore(opts) {
    return ensureSdk().then(function (ok) {
      if (!ok) return false;
      var name = sanitizeName(opts.name);
      if (!name) return false;
      var stats = {};
      ['seconds', 'mistakes', 'moves', 'guesses'].forEach(function (k) {
        var v = opts.stats && opts.stats[k];
        if (typeof v === 'number' && isFinite(v)) {
          stats[k] = Math.max(0, Math.floor(v));
        }
      });
      var doc = {
        game: opts.game,
        level: String(opts.level),
        playerId: getPlayerId(),
        name: name,
        points: clampPoints(opts.points),
        stats: stats,
        createdAt: firestoreMod.serverTimestamp()
      };
      return firestoreMod.addDoc(firestoreMod.collection(db, 'scores'), doc)
        .then(function () { lastSubmitError = null; return true; })
        .catch(function (e) {
          // Причината остава в конзолата; UI-то получава само false.
          lastSubmitError = { code: (e && e.code) || 'unknown', message: String(e && e.message) };
          console.warn('[LGLeaderboard] записът е отказан (' + lastSubmitError.code + '):', e);
          if (lastSubmitError.code === 'permission-denied') {
            console.warn('[LGLeaderboard] провери бял списък d.game в firestore.rules за game="' +
              opts.game + '"');
          }
          return false;
        });
    });
  }

  /* --- UI: toast и диалози (стиловете са в leaderboard.css) --- */

  var GAME_LABELS = {
    multiplication: 'Умножение с букви',
    sudoku: 'Судоку',
    nonogram: 'Неограми',
    memory: 'Памет и асоциации',
    takuzu: 'Такзу',
    minesweeper: 'Мини',
    mastermind: 'Mastermind',
    lightsout: 'Lights Out',
    hashiwaka: 'Хашивакаке',
    fifteen: '15-puzzle',
    slitherlink: 'Слитерлинк'
  };

  var toastEl = null;
  var toastTimer = null;

  function toast(message, kind) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.className = 'lg-toast lg-toast--' + (kind || 'info') + ' lg-toast--show';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('lg-toast--show');
    }, 4500);
  }

  function makeDialog() {
    var dlg = document.createElement('dialog');
    dlg.className = 'lg-dialog';
    document.body.appendChild(dlg);
    return dlg;
  }

  var top5Dialog = null;
  var nameDialog = null;

  function ensureTop5Dialog() {
    if (top5Dialog) return top5Dialog;
    top5Dialog = makeDialog();
    top5Dialog.innerHTML =
      '<div class="lg-dialog__head">' +
        '<h2 class="lg-dialog__title" id="lg-top5-title">🏆 Топ 5</h2>' +
        '<button type="button" class="lg-dialog__close" aria-label="Затвори">✕</button>' +
      '</div>' +
      '<div class="lg-dialog__levelrow" hidden>' +
        '<label for="lg-top5-level">Ниво:</label> ' +
        '<select id="lg-top5-level"></select>' +
      '</div>' +
      '<div class="lg-dialog__body" id="lg-top5-body">Зарежда се…</div>';
    top5Dialog.querySelector('.lg-dialog__close')
      .addEventListener('click', function () { top5Dialog.close(); });
    return top5Dialog;
  }

  function ensureNameDialog() {
    if (nameDialog) return nameDialog;
    nameDialog = makeDialog();
    nameDialog.innerHTML =
      '<div class="lg-dialog__head">' +
        '<h2 class="lg-dialog__title">🏆 Класиране в топ 5!</h2>' +
      '</div>' +
      '<p class="lg-dialog__msg" id="lg-name-msg"></p>' +
      '<form id="lg-name-form" class="lg-dialog__form">' +
        '<label for="lg-name-input">Име (до 20 знака):</label>' +
        '<input id="lg-name-input" type="text" maxlength="20" autocomplete="nickname" required>' +
        '<div class="lg-dialog__actions">' +
          '<button type="submit" class="btn btn--primary">Запиши</button>' +
          '<button type="button" class="btn btn--ghost" id="lg-name-cancel">Отказ</button>' +
        '</div>' +
      '</form>';
    nameDialog.querySelector('#lg-name-cancel')
      .addEventListener('click', function () { nameDialog.close(); });
    return nameDialog;
  }

  function renderTop5(bodyEl, rows, gameLabel, levelLabel) {
    bodyEl.textContent = '';
    if (rows === null) {
      var err = document.createElement('p');
      err.textContent = 'Няма връзка — класирането е временно недоступно.';
      bodyEl.appendChild(err);
      return;
    }
    if (!rows.length) {
      var empty = document.createElement('p');
      empty.textContent = 'Няма още резултати за „' + gameLabel + ' · ' + levelLabel +
        '“ — бъди първи!';
      bodyEl.appendChild(empty);
      return;
    }
    var medals = ['🥇', '🥈', '🥉'];
    var ol = document.createElement('ol');
    ol.className = 'lg-top5-list';
    rows.forEach(function (row, i) {
      var li = document.createElement('li');
      var rank = document.createElement('span');
      rank.className = 'lg-top5-rank';
      rank.textContent = medals[i] || (i + 1) + '-я';
      var name = document.createElement('span');
      name.className = 'lg-top5-name';
      name.textContent = row.name; // textContent — защита от XSS
      var pts = document.createElement('span');
      pts.className = 'lg-top5-points';
      pts.textContent = row.points + ' т.';
      li.appendChild(rank);
      li.appendChild(name);
      li.appendChild(pts);
      if (row.date) {
        var date = document.createElement('span');
        date.className = 'lg-top5-date';
        date.textContent = row.date.toLocaleDateString('bg-BG');
        li.appendChild(date);
      }
      ol.appendChild(li);
    });
    bodyEl.appendChild(ol);
  }

  function findLevelLabel(levels, value) {
    if (!levels) return String(value);
    for (var i = 0; i < levels.length; i++) {
      if (levels[i].value === value) return levels[i].label;
    }
    return String(value);
  }

  function openTop5(game, level, levels) {
    var dlg = ensureTop5Dialog();
    var body = dlg.querySelector('#lg-top5-body');
    var selectRow = dlg.querySelector('.lg-dialog__levelrow');
    var select = dlg.querySelector('#lg-top5-level');
    var gameLabel = GAME_LABELS[game] || game;

    dlg.querySelector('#lg-top5-title').textContent = '🏆 ' + gameLabel;

    if (levels && levels.length > 1) {
      selectRow.hidden = false;
      select.textContent = '';
      levels.forEach(function (lv) {
        var opt = document.createElement('option');
        opt.value = lv.value;
        opt.textContent = lv.label;
        if (lv.value === level) opt.selected = true;
        select.appendChild(opt);
      });
      select.onchange = function () { refresh(select.value); };
    } else {
      selectRow.hidden = true;
    }

    function refresh(lvl) {
      body.textContent = 'Зарежда се…';
      var levelLabel = findLevelLabel(levels, lvl);
      loadTop5(game, lvl).then(function (rows) {
        renderTop5(body, rows, gameLabel, levelLabel);
      });
    }

    refresh(level);
    if (!dlg.open) dlg.showModal();
  }

  function askName(message) {
    var dlg = ensureNameDialog();
    dlg.querySelector('#lg-name-msg').textContent = message;
    var input = dlg.querySelector('#lg-name-input');
    var form = dlg.querySelector('#lg-name-form');
    input.value = getSavedName();

    return new Promise(function (resolve) {
      function onSubmit(e) {
        e.preventDefault();
        var name = sanitizeName(input.value);
        if (!name) { input.focus(); return; }
        form.removeEventListener('submit', onSubmit);
        dlg.close();
        resolve(name);
      }
      form.addEventListener('submit', onSubmit);
      if (!dlg.open) dlg.showModal();
      input.focus();
      input.select();
    });
  }

  /* --- Публичен API за игрите --- */

  /**
   * Бутон „🏆 Топ 5“ за HUD-а.
   * opts = { game, getLevel, levels? } — levels: [{value, label}, …] за
   * превключвател на нивата в диалога (по избор).
   */
  function attachTop5Button(btn, opts) {
    if (!btn) return;
    btn.addEventListener('click', function () {
      openTop5(opts.game, opts.getLevel(), opts.levels);
    });
  }

  /**
   * Виква се САМО при пълно приключена (спечелена) игра.
   * opts = { game, level, stats: {seconds?, mistakes?, moves?, guesses?}, disqualified? }
   * Пресмята точките, проверява топ 5 и при попадение в топ 5 записва с име.
   * При disqualified: true НЕ записва — само предупреждение (използвано е решение).
   */
  function winFlow(opts) {
    // Ако е било използвано решението, резултатът няма право за класиране —
    // няма смисъл да влизаш в топ 5, при положение че отговорът е подсказан.
    if (opts && opts.disqualified) {
      toast('Резултатът ти няма да бъде записан в класациите, ' +
        'защото беше използвано решението.', 'warn');
      return;
    }
    var points = computePoints(opts.game, opts.level, opts.stats || {});
    if (points <= 0) {
      toast('Резултатът ти не донесе точки — опитай отново!', 'warn');
      return;
    }
    ensureSdk().then(function (ok) {
      if (!ok) {
        toast('Няма връзка — резултатът няма да бъде записан.', 'warn');
        return null;
      }
      return loadTop5(opts.game, opts.level);
    }).then(function (rows) {
      if (rows === null || rows === undefined) return; // Липса на връзка: вече съобщено
      var qualifies = rows.length < 5 || points > rows[rows.length - 1].points;
      if (!qualifies) {
        toast('Този път не стигна за топ 5 — най-добрият е с ' +
          rows[rows.length - 1].points + ' т.', 'info');
        return null;
      }
      // Ранг = броят на по-високите резултати + 1 (ползва се мястото,
      // което новият резултат би заел в низходящата подредба).
      var rank = 1;
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].points > points) rank++;
      }
      var ordinal = { 1: '-во', 2: '-ро', 3: '-то' }[rank] || '-о';
      return askName(
        '🎉 ' + points + ' точки! Това би те класирало на ' + rank + ordinal +
        ' място. Запиши резултата си?'
      ).then(function (name) {
        saveName(name);
        return submitScore({
          game: opts.game,
          level: opts.level,
          points: points,
          stats: opts.stats || {},
          name: name
        });
      }).then(function (done) {
        if (done) {
          toast('Записано! 👑 ' + points + ' точки са в класиране.', 'success');
        } else {
          var reason = lastSubmitError && lastSubmitError.code
            ? ' (' + lastSubmitError.code + ')' : '';
          toast('Грешка при запис' + reason + ' — опитай отново по-късно.', 'warn');
        }
      });
    });
  }

  /**
   * Данни за „Залата на славата“ на началната страница.
   * Прави по една query на игра (game == X, points DESC, топ 5 — нивата са
   * обединени) и от същите данни графично изгражда два изгледа:
   *   compact — настоящият #1 на всяка игра, най-отгоре най-скоро постигнатият,
   *             до 5 записа (кратък изглед по подразбиране);
   *   full    — 5 групи (1-во … 5-то място), всяка с най-скорошните записи.
   * Връща null при липса на връзка, иначе:
   * { compact: [...], full: [[...], [...], [...], [...], [...]] }
   * Всеки запис: { game, gameLabel, name, points, rank, date }
   */
  function loadHallOfFame() {
    return ensureSdk().then(function (ok) {
      if (!ok) return null;
      var games = Object.keys(GAME_LABELS);
      var queries = games.map(function (game) {
        var q = firestoreMod.query(
          firestoreMod.collection(db, 'scores'),
          firestoreMod.where('game', '==', game),
          firestoreMod.orderBy('points', 'desc'),
          firestoreMod.limit(5)
        );
        return firestoreMod.getDocs(q).then(function (snap) {
          return snap.docs.map(function (d, i) {
            var data = d.data();
            return {
              game: game,
              gameLabel: GAME_LABELS[game] || game,
              name: String(data.name || ''),
              points: Number(data.points) || 0,
              rank: i + 1, // позиция в класацията на именно тази игра (нивата обединени)
              date: (data.createdAt && data.createdAt.toDate)
                ? data.createdAt.toDate() : null
            };
          });
        }).catch(function () { return []; }); // една неуспешна query не чупи целия панел
      });
      return Promise.all(queries).then(function (lists) {
        // Подредба: най-скоро постигнати първи; записите без дата са последни;
        // при равни дати решава броят точки (низходящо).
        function byNewest(a, b) {
          var ta = a.date ? a.date.getTime() : 0;
          var tb = b.date ? b.date.getTime() : 0;
          if (tb !== ta) return tb - ta;
          return b.points - a.points;
        }
        // Кратък списък: настоящите шампиони (#1), до 5 бройки.
        var compact = lists
          .map(function (l) { return l.length ? l[0] : null; })
          .filter(Boolean)
          .sort(byNewest)
          .slice(0, 5);
        // Пълен списък: групи по позиция 1..5, всяка група най-скоро напред.
        var full = [];
        for (var r = 1; r <= 5; r++) {
          (function (rank) {
            var group = lists
              .map(function (l) { return l.length >= rank ? l[rank - 1] : null; })
              .filter(Boolean)
              .sort(byNewest);
            full.push(group);
          })(r);
        }
        return { compact: compact, full: full };
      });
    });
  }

  window.LGLeaderboard = {
    computePoints: computePoints,
    loadTop5: loadTop5,
    loadHallOfFame: loadHallOfFame,
    submitScore: submitScore,
    attachTop5Button: attachTop5Button,
    winFlow: winFlow,
    toast: toast
  };
})();