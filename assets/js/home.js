'use strict';

// home.js — „Залата на славата“ на началната страница.
// Кратък изглед (по подразбиране): последните 5 постигнати ПЪРВИ места,
// най-отгоре най-скорошното. Пълен изглед: диалог с всички текущи позиции
// 1–5 по игра (нивата обединени), групирани по позиция и подредени най-скоро
// напред. Обновява се при всяко зареждане И при връщане от страница на игра
// (pageshow хваща и back навигацията през bfcache), така че нов рекорд се
// вижда веднага.

(function () {
  var bodyEl = document.getElementById('hof-body');
  var allBtn = document.getElementById('hof-all');
  var panelEl = document.getElementById('hof-section');
  if (!bodyEl || !window.LGLeaderboard) return;

  // Икони съвпадащи с картите на игрите в основната мрежа.
  var GAME_ICONS = {
    multiplication: '✖️',
    sudoku: '🧩',
    nonogram: '🎨',
    memory: '🃏',
    takuzu: '⬛',
    minesweeper: '💣',
    mastermind: '🔐',
    lightsout: '💡',
    hashiwaka: '🌉',
    fifteen: '🔢',
    slitherlink: '➰'
  };

  // Медали за пълния списък (позиции 1–3); останалите — обикновени чипове.
  var MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };
  var RANK_LABELS = {
    1: 'Първо място', 2: 'Второ място', 3: 'Трето място',
    4: '4-то място', 5: '5-то място'
  };

  var lastData = null; // последно заредени { compact, full }
  var dialogEl = null; // пълният диалог (създава се лениво)

  function fmtDate(d) {
    return d ? d.toLocaleDateString('bg-BG') : '';
  }

  function icon(game) {
    return GAME_ICONS[game] || '🎮';
  }

  function renderStatus(text) {
    bodyEl.textContent = '';
    var p = document.createElement('p');
    p.className = 'hof__status';
    p.textContent = text;
    bodyEl.appendChild(p);
  }

  /* --- Кратък списък: последните 5 първи места --- */

  function renderCompact(rows) {
    bodyEl.textContent = '';
    if (!rows || !rows.length) {
      renderStatus('Още няма постижения — спечели първа игра и попади в залата! 🏆');
      return;
    }
    var ol = document.createElement('ol');
    ol.className = 'hof__list';
    rows.forEach(function (row) {
      var li = document.createElement('li');
      li.className = 'hof__item';

      // Позиция — винаги #1 в краткия списък (златен чип).
      var rank = document.createElement('span');
      rank.className = 'hof__rank hof__rank--top';
      rank.textContent = '#1';
      rank.setAttribute('aria-label',
        'Първо място в класацията на ' + row.gameLabel);

      // Играч
      var who = document.createElement('span');
      who.className = 'hof__who';
      var name = document.createElement('strong');
      name.className = 'hof__name';
      name.textContent = row.name; // textContent — защита от XSS
      who.appendChild(name);

      // Тип на играта (икона + име)
      var game = document.createElement('span');
      game.className = 'hof__game';
      game.textContent = icon(row.game) + ' ' + row.gameLabel;

      // Точки
      var pts = document.createElement('span');
      pts.className = 'hof__points';
      pts.textContent = row.points + ' т.';

      // Дата на постижението
      var date = document.createElement('span');
      date.className = 'hof__date';
      date.textContent = fmtDate(row.date);

      li.appendChild(rank);
      li.appendChild(who);
      li.appendChild(pts);
      li.appendChild(game);
      li.appendChild(date);
      ol.appendChild(li);
    });
    bodyEl.appendChild(ol);
  }

  /* --- Пълен списък: диалог с всички позиции 1–5 по игра --- */

  function buildDialog() {
    var dlg = document.createElement('dialog');
    dlg.className = 'lg-dialog hof-dialog';
    dlg.setAttribute('aria-labelledby', 'hof-dialog-title');

    var head = document.createElement('div');
    head.className = 'lg-dialog__head';
    var title = document.createElement('h2');
    title.className = 'lg-dialog__title';
    title.id = 'hof-dialog-title';
    title.textContent = '🏆 Залата на славата — пълна класация';
    var close = document.createElement('button');
    close.className = 'lg-dialog__close';
    close.type = 'button';
    close.setAttribute('aria-label', 'Затвори');
    close.textContent = '✕';
    close.addEventListener('click', function () { dlg.close(); });
    head.appendChild(title);
    head.appendChild(close);

    var msg = document.createElement('p');
    msg.className = 'lg-dialog__msg';
    msg.textContent = 'Текущите позиции 1–5 по игра · най-скоро постигнати отгоре';

    var body = document.createElement('div');
    body.id = 'hof-dialog-body';

    dlg.appendChild(head);
    dlg.appendChild(msg);
    dlg.appendChild(body);

    // Затваряне при клик върху фонът (извън самия диалог).
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) dlg.close();
    });

    document.body.appendChild(dlg);
    return dlg;
  }

  function renderDialogBody(data) {
    var body = document.getElementById('hof-dialog-body');
    if (!body) return;
    body.textContent = '';

    var hasAny = data.full.some(function (g) { return g.length > 0; });
    if (!hasAny) {
      var p = document.createElement('p');
      p.className = 'lg-dialog__msg';
      p.textContent = 'Още няма записи в класациите.';
      body.appendChild(p);
      return;
    }

    data.full.forEach(function (group, idx) {
      if (!group.length) return; // пропускаме празните позиции (напр. няма #5)
      var rank = idx + 1;

      var section = document.createElement('section');
      section.className = 'hof-dialog__section';

      var h = document.createElement('h3');
      var marker = document.createElement('span');
      marker.className = 'lg-top5-rank';
      marker.textContent = MEDALS[rank] || ('#' + rank);
      h.appendChild(marker);
      h.appendChild(document.createTextNode(' ' + RANK_LABELS[rank]));
      section.appendChild(h);

      var ol = document.createElement('ol');
      ol.className = 'lg-top5-list';
      group.forEach(function (row) {
        var li = document.createElement('li');

        var rk = document.createElement('span');
        rk.className = 'lg-top5-rank';
        rk.textContent = MEDALS[rank] || ('#' + rank);

        var nm = document.createElement('span');
        nm.className = 'lg-top5-name';
        var nameTxt = document.createElement('strong');
        nameTxt.textContent = row.name; // textContent — защита от XSS
        var gameTxt = document.createElement('span');
        gameTxt.className = 'lg-top5-game';
        gameTxt.textContent = icon(row.game) + ' ' + row.gameLabel;
        nm.appendChild(nameTxt);
        nm.appendChild(gameTxt);

        var pts = document.createElement('span');
        pts.className = 'lg-top5-points';
        pts.textContent = row.points + ' т.';

        var dt = document.createElement('span');
        dt.className = 'lg-top5-date';
        dt.textContent = fmtDate(row.date);

        li.appendChild(rk);
        li.appendChild(nm);
        li.appendChild(pts);
        li.appendChild(dt);
        ol.appendChild(li);
      });
      section.appendChild(ol);
      body.appendChild(section);
    });
  }

  function openDialog() {
    if (!lastData) return; // още се зарежда — няма какво да се показва
    if (!dialogEl) dialogEl = buildDialog();
    renderDialogBody(lastData);
    if (typeof dialogEl.showModal === 'function') {
      dialogEl.showModal();
    } else {
      dialogEl.setAttribute('open', '');
    }
  }

  /* --- Зареждане и обновяване --- */

  function refresh() {
    renderStatus('Зарежда се…');
    window.LGLeaderboard.loadHallOfFame().then(function (data) {
      if (data === null) {
        lastData = null;
        renderStatus('Няма връзка — класирането е временно недоступно.');
        return;
      }
      lastData = data;
      renderCompact(data.compact);
      // Ако пълният диалог е отворен — обновяваме и неговото съдържание.
      if (dialogEl && dialogEl.open) renderDialogBody(data);
    }).catch(function () {
      lastData = null;
      renderStatus('Няма връзка — класирането е временно недоступно.');
    });
  }

  // Бутонът „Виж всички“ и допир до самия панел отварят пълния списък.
  if (allBtn) allBtn.addEventListener('click', openDialog);
  if (panelEl) {
    panelEl.addEventListener('click', function (e) {
      // Клик по бутон/линк в панела няма да отваря диалога повторно.
      if (e.target.closest('button, a')) return;
      openDialog();
    });
  }

  // pageshow се случва и при първоначално зареждане, и при възстановяване
  // от back навигация (bfcache) — един обработчик покрива и двете изисквания.
  window.addEventListener('pageshow', refresh);
})();