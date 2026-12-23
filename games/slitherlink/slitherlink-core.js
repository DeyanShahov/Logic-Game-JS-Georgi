'use strict';

// ============================================================
// Слитерлинк — чиста логика (без DOM). Излагва се като
// window.SlitherlinkCore за _coretest.html и script.js.
//
// Ребетрениета на дъската R×C:
//  • хоризонтално(h, r, c): между връх (c, r) и (c+1, r),
//    r ∈ [0..R], c ∈ [0..C-1]  → индекс H(r,c) = r*(C+1) + c
//  • вертикално(v, r, c): между връх (c, r) и (c, r+1),
//    r ∈ [0..R-1], c ∈ [0..C]  → индекс V(r,c) = R*(C+1)*? не —
//    V(r,c) = H_COUNT + r*C + c, където H_COUNT = R*(C+1)
//  • клетки: клетка (r,c) има горен ръб H(r,c), долен H(r+1,c),
//    ляв V(r,c), десен V(r,c+1).
//  • връх: vidx(r,c) = r*(C+1) + c, r ∈ [0..R], c ∈ [0..C]
//
// Състояние на ръб: 0 = неопределен, 1 = линия, 2 = черта (не-линия)
// (в играта: 0 = празно, 1 = линия, 2 = × mark).
// ============================================================

window.SlitherlinkCore = (function () {
  var MAX_GEN_ATTEMPTS = 30;       // kernel guard за generatePuzzle/generateLoop
  var SOLVE_NODE_BUDGET = 120000;  // DFS възли за едно countSolutions извикване
  var BLANK_FRACTION = 0.15;       // ~15% празни клетки (прието предложение)
  var MAX_LOOP_FRACTION = 0.55;    // капро на дължината на цикъла (fraction от всички ребра)

  function totalEdges(rows, cols) {
    return rows * (cols + 1) + (rows + 1) * cols;
  }

  function hCount(rows, cols) {
    return (rows + 1) * cols; // брой хоризонтални ръбове
  }

  // Четирите ръбове на клетка i (row-major): [горен, долен, ляв, десен]
  function cellEdges(i, rows, cols) {
    var r = Math.floor(i / cols);
    var c = i % cols;
    var hc = hCount(rows, cols);
    return [
      r * cols + c,                    // горен  H(r, c)
      (r + 1) * cols + c,              // долен  H(r+1, c)
      hc + r * (cols + 1) + c,         // ляв    V(r, c)
      hc + r * (cols + 1) + (c + 1)    // десен  V(r, c+1)
    ];
  }

  // Два крайни върха на ръб e → [v0, v1]
  function edgeVertices(e, rows, cols) {
    var hc = hCount(rows, cols);
    if (e < hc) {
      // хоризонтален H(r,c) = r*cols + c → върхове (c,r) и (c+1,r)
      var r = Math.floor(e / cols);
      var c = e % cols;
      var base = r * (cols + 1);
      return [base + c, base + c + 1];
    }
    // вертикален V(r,c) = hc + r*(cols+1) + c → върхове (c,r) и (c,r+1)
    var ve = e - hc;
    var vr = Math.floor(ve / (cols + 1));
    var vc = ve % (cols + 1);
    var top = vr * (cols + 1) + vc;
    return [top, top + (cols + 1)];
  }

  // Геометрия на ръб за DOM-а: посока + координати на върха
  function edgeInfo(e, rows, cols) {
    var hc = hCount(rows, cols);
    if (e < hc) {
      return { dir: 'h', r: Math.floor(e / cols), c: e % cols };
    }
    var ve = e - hc;
    return { dir: 'v', r: Math.floor(ve / (cols + 1)), c: ve % (cols + 1) };
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // --------------------------------------------------------
  // Генериране на цикъл: правоъгълник + bump-ове
  // --------------------------------------------------------

  // --------------------------------------------------------
  // Бумъ: замяна на 1 ръб от цикъла с 3 ръба, заобикалящи
  // 2 свободни върха (навън или навътре). Връща {e1,e2,e3}
  // или null ако не е възможен (граници / заети върхове).
  // --------------------------------------------------------
  function computeBump(vdeg, info, dir, rows, cols) {
    var hc = hCount(rows, cols);
    if (info.dir === 'h') {
      // Хоризонтален H(r,c): върхове A=(c,r), B=(c+1,r).
      // dir 0 = нагоре (nr=r-1), dir 1 = надолу (nr=r+1)
      var r = info.r, c = info.c;
      var nr = dir === 0 ? r - 1 : r + 1;
      if (nr < 0 || nr > rows) return null;
      var vP = nr * (cols + 1) + c;       // (c, nr)
      var vQ = nr * (cols + 1) + (c + 1); // (c+1, nr)
      if (vdeg[vP] !== 0 || vdeg[vQ] !== 0) return null;
      var vLo = Math.min(r, nr);
      return {
        e1: hc + vLo * (cols + 1) + c,        // V(vLo, c):    A–P
        e2: nr * cols + c,                    // H(nr, c):    P–Q
        e3: hc + vLo * (cols + 1) + (c + 1)   // V(vLo, c+1): Q–B
      };
    }
    // Вертикален V(r,c): върхове A=(c,r), B=(c,r+1).
    // dir 0 = наляво (nc=c-1), dir 1 = надясно (nc=c+1)
    var r2 = info.r, c2 = info.c;
    var nc = dir === 0 ? c2 - 1 : c2 + 1;
    if (nc < 0 || nc > cols) return null;
    var vP2 = r2 * (cols + 1) + nc;       // (nc, r)
    var vQ2 = (r2 + 1) * (cols + 1) + nc; // (nc, r+1)
    if (vdeg[vP2] !== 0 || vdeg[vQ2] !== 0) return null;
    var cLo = Math.min(c2, nc);
    return {
      e1: r2 * cols + cLo,              // H(r2, cLo):    A–P
      e2: hc + r2 * (cols + 1) + nc,    // V(r2, nc):    P–Q
      e3: (r2 + 1) * cols + cLo         // H(r2+1, cLo): Q–B
    };
  }

  // Един опит за конструкции: правоъгълник + bump-ове.
  // Връща boolean масив над ръбове или null.
  function buildLoopFromRng(rng, rows, cols) {
    var R = rows, C = cols;
    var nEdges = totalEdges(R, C);
    var nVerts = (R + 1) * (C + 1);
    var loop = new Uint8Array(nEdges);
    var vdeg = new Int8Array(nVerts);
    var hc = hCount(R, C);

    function addEdge(e) {
      if (loop[e]) return;
      loop[e] = 1;
      var vv = edgeVertices(e, R, C);
      vdeg[vv[0]]++; vdeg[vv[1]]++;
    }
    function removeEdge(e) {
      if (!loop[e]) return;
      loop[e] = 0;
      var vv = edgeVertices(e, R, C);
      vdeg[vv[0]]--; vdeg[vv[1]]--;
    }

    // Правоъгълник r0..r1 × c0..c1 (върхови редове/колони; r1≤R, c1≤C)
    var r0 = Math.floor(rng() * R);
    var r1 = r0 + 1 + Math.floor(rng() * (R - r0));
    if (r1 > R) r1 = R;
    var c0 = Math.floor(rng() * C);
    var c1 = c0 + 1 + Math.floor(rng() * (C - c0));
    if (c1 > C) c1 = C;
    if (r1 <= r0 || c1 <= c0) return null;
    // Гаранция на минимум площ 4 (ако мрежата позволява) — произволно разширяване.
    // За 2×2 това гарантира цикъла по пълната граница (единствен с площ ≥4).
    var growGuard = 0;
    while ((r1 - r0) * (c1 - c0) < 4 && growGuard++ < 24) {
      var opts = [];
      if (r1 < R) opts.push(1);
      if (r0 > 0) opts.push(2);
      if (c1 < C) opts.push(3);
      if (c0 > 0) opts.push(4);
      if (opts.length === 0) break;
      var pick = opts[Math.floor(rng() * opts.length)];
      if (pick === 1) r1++;
      else if (pick === 2) r0--;
      else if (pick === 3) c1++;
      else c0--;
    }

    var cEdge;
    for (cEdge = c0; cEdge < c1; cEdge++) {
      addEdge(r0 * C + cEdge);        // горен H(r0, c)
      addEdge(r1 * C + cEdge);        // долен H(r1, c)
    }
    for (var rEdge = r0; rEdge < r1; rEdge++) {
      addEdge(hc + rEdge * (C + 1) + c0);   // ляв V(r, c0)
      addEdge(hc + rEdge * (C + 1) + c1);   // десен V(r, c1)
    }

    // Активен списък от ръбове на цикъла (за случайния избор при bump)
    var edgeList = [];
    for (var e0 = 0; e0 < nEdges; e0++) if (loop[e0]) edgeList.push(e0);

    var maxLen = Math.ceil(nEdges * MAX_LOOP_FRACTION);
    var attempts = 2 * R * C;

    for (var attempt = 0; attempt < attempts; attempt++) {
      if (edgeList.length === 0 || edgeList.length >= maxLen) break;
      var ei = edgeList[Math.floor(rng() * edgeList.length)];
      if (!loop[ei]) continue; // safety (edgeList се поддържа актуален)
      var info = edgeInfo(ei, R, C);
      var dirs = rng() < 0.5 ? [0, 1] : [1, 0];
      var bumped = false;
      for (var d = 0; d < 2 && !bumped; d++) {
        var res = computeBump(vdeg, info, dirs[d], R, C);
        if (!res) continue;
        removeEdge(ei);
        addEdge(res.e1); addEdge(res.e2); addEdge(res.e3);
        var idx = edgeList.indexOf(ei);
        if (idx >= 0) edgeList.splice(idx, 1);
        edgeList.push(res.e1, res.e2, res.e3);
        bumped = true;
      }
    }

    return loop;
  }

  // --------------------------------------------------------
  // Площ на цикъла (shoelace по върховете на линията)
  // --------------------------------------------------------
  function loopArea(loop, rows, cols) {
    // Събери върховете на цикъла и преминай по него
    // За правоъгълно-линеен прост цикъл: площ = |shoelace| / 2
    // Тук: тръгни от произволен ръб от линията и обикни цикъла.
    var nVerts = (rows + 1) * (cols + 1);
    var adj = [];
    for (var v = 0; v < nVerts; v++) adj[v] = [];
    var hc = hCount(rows, cols);
    for (var e = 0; e < loop.length; e++) {
      if (!loop[e]) continue;
      var verts = edgeVertices(e, rows, cols);
      adj[verts[0]].push([verts[1], e]);
      adj[verts[1]].push([verts[0], e]);
    }
    // Намери start връх с линия
    var start = -1;
    for (var e2 = 0; e2 < loop.length; e2++) {
      if (loop[e2]) { start = edgeVertices(e2, rows, cols)[0]; break; }
    }
    if (start < 0) return 0;
    // Обикни цикъла, събирай върхове (всеки връх има точно 2.line ръба)
    var path = [];
    var prevV = -1, prevE = -1, curV = start;
    while (true) {
      path.push(curV);
      var nextV = -1, nextE = -1;
      var edges = adj[curV];
      for (var i = 0; i < edges.length; i++) {
        var ev = edges[i][0], ee = edges[i][1];
        if (ee === prevE) continue;
        nextV = ev; nextE = ee; break;
      }
      prevE = nextE; prevV = curV; curV = nextV;
      if (curV === start && path.length > 1) break;
      if (path.length > nVerts + 2) return -1; // безопасност
    }
    // Shoelace върху.path (връх v → (x=c, y=r))
    var area2 = 0;
    for (var p = 0; p < path.length; p++) {
      var vA = path[p];
      var vB = path[(p + 1) % path.length];
      var xA = vA % (cols + 1), yA = Math.floor(vA / (cols + 1));
      var xB = vB % (cols + 1), yB = Math.floor(vB / (cols + 1));
      area2 += xA * yB - xB * yA;
    }
    return Math.abs(area2) / 2;
  }

  // --------------------------------------------------------
  // solver: countSolutions (DFS + propagation, валидно решение =
  // числа + затворен цикъл: степени 0/2 + свързан)
  // --------------------------------------------------------
  function countSolutions(clues, rows, cols, limit) {
    limit = limit || 2;
    var R = rows, C = cols;
    var nCells = R * C;
    var hc = hCount(R, C);
    var nEdges = totalEdges(R, C);
    var nVerts = (R + 1) * (C + 1);

    var cellE = [];
    for (var i = 0; i < nCells; i++) cellE.push(cellEdges(i, R, C));

    var eV0 = new Int16Array(nEdges), eV1 = new Int16Array(nEdges);
    for (var e = 0; e < nEdges; e++) {
      var vv = edgeVertices(e, R, C);
      eV0[e] = vv[0]; eV1[e] = vv[1];
    }
    var vEdges = [];
    for (var v = 0; v < nVerts; v++) vEdges[v] = [];
    for (var e3 = 0; e3 < nEdges; e3++) {
      vEdges[eV0[e3]].push(e3);
      vEdges[eV1[e3]].push(e3);
    }

    var edgeState = new Int8Array(nEdges); // 0/1/2
    var vdeg = new Int8Array(nVerts);
    var solutions = 0;
    var nodes = 0;
    var budgetHit = false;

    function applyConfig(i, S) {
      // S: масив от ръбове, които стават линия. Останалите 4-те ръба на
      // клетката стават „черта“ (state 2). Връща false при контрадикция.
      var ce = cellE[i];
      var inS = {};
      var j;
      for (j = 0; j < S.length; j++) inS[S[j]] = true;
      var touched = [];
      for (j = 0; j < 4; j++) {
        var e = ce[j];
        var want = inS[e] ? 1 : 2;
        if (edgeState[e] === want) continue;
        if (edgeState[e] !== 0) return false; // контрадикция
        edgeState[e] = want;
        if (want === 1) {
          var v0 = eV0[e], v1 = eV1[e];
          vdeg[v0]++; vdeg[v1]++;
          if (vdeg[v0] > 2 || vdeg[v1] > 2) return false;
          if (vdeg[v0] === 2) touched.push(v0);
          if (vdeg[v1] === 2) touched.push(v1);
        }
      }
      // Force: връх със степен 2 → всички ДРУГИ ръбове там стават „черта“.
      // State 1 ръбовете на този връх са точно двете линии (степен 2) — ОК.
      // State 0 → принудително X (през достигнат връх не минава трета линия;
      // трета линия се хваща от vdeg>2 проверката в applyConfig по-горе).
      for (j = 0; j < touched.length; j++) {
        var v = touched[j];
        var ve = vEdges[v];
        for (var q = 0; q < ve.length; q++) {
          var e2 = ve[q];
          if (edgeState[e2] === 0) edgeState[e2] = 2;
        }
      }
      return true; // успех
    }

    function configsFor(i) {
      // Всички консистентни подмножества S ⊆ ръбовете на клетка i
      var ce = cellE[i];
      var clue = clues[i];
      var detLines = [], undet = [];
      var j;
      for (j = 0; j < 4; j++) {
        var e = ce[j];
        if (edgeState[e] === 1) detLines.push(e);
        else if (edgeState[e] === 0) undet.push(e);
        // state 2 → забранен, не влиза nikade
      }
      if (clue >= 0) {
        if (detLines.length > clue) return [];
        if (detLines.length + undet.length < clue) return [];
      }
      var need = clue < 0 ? -1 : clue - detLines.length;
      var out = [];
      var m = undet.length;
      for (var mask = 0; mask < (1 << m); mask++) {
        if (need >= 0) {
          var cnt = 0;
          for (var b = 0; b < m; b++) if (mask & (1 << b)) cnt++;
          if (cnt !== need) continue;
        }
        var S = detLines.slice();
        for (var b2 = 0; b2 < m; b2++) if (mask & (1 << b2)) S.push(undet[b2]);
        out.push(S);
      }
      return out;
    }

    function verifyComplete() {
      // Степени ∈ {0,2}, ≥1 линия, един свързан компонент
      var v;
      for (v = 0; v < nVerts; v++) {
        if (vdeg[v] !== 0 && vdeg[v] !== 2) return false;
      }
      var hasLine = false;
      var startE = -1;
      for (var e4 = 0; e4 < nEdges; e4++) {
        if (edgeState[e4] === 1) { hasLine = true; startE = e4; break; }
      }
      if (!hasLine) return false;
      var visited = new Uint8Array(nVerts);
      var stack = [eV0[startE]];
      visited[stack[0]] = 1;
      var count = 1;
      while (stack.length) {
        var cv = stack.pop();
        var ve2 = vEdges[cv];
        for (var q2 = 0; q2 < ve2.length; q2++) {
          var ee = ve2[q2];
          if (edgeState[ee] !== 1) continue;
          var other = (eV0[ee] === cv) ? eV1[ee] : eV0[ee];
          if (!visited[other]) {
            visited[other] = 1; count++; stack.push(other);
          }
        }
      }
      for (v = 0; v < nVerts; v++) {
        if (vdeg[v] > 0 && !visited[v]) return false;
      }
      return true;
    }

    function dfs(cellIdx) {
      if (budgetHit) return;
      if (solutions >= limit) return;
      if (cellIdx === nCells) {
        if (verifyComplete()) solutions++;
        return;
      }
      nodes++;
      if (nodes > SOLVE_NODE_BUDGET) { budgetHit = true; return; }
      var cfgs = configsFor(cellIdx);
      for (var ci = 0; ci < cfgs.length; ci++) {
        var savedE = edgeState.slice();
        var savedD = vdeg.slice();
        if (applyConfig(cellIdx, cfgs[ci])) {
          dfs(cellIdx + 1);
        }
        edgeState.set(savedE);
        vdeg.set(savedD);
        if (budgetHit || solutions >= limit) return;
      }
    }

    dfs(0);
    if (budgetHit) return -1;
    return solutions;
  }

  // --------------------------------------------------------
  // checkWin: числа + един затворен цикъл
  // --------------------------------------------------------
  function checkWin(edges, clues, rows, cols) {
    var R = rows, C = cols;
    var nCells = R * C;
    var nEdges = totalEdges(R, C);
    var nVerts = (R + 1) * (C + 1);
    var i, e;

    // 1) Числата: за всяка клетка с число, брой линии точно равен на числото
    for (i = 0; i < nCells; i++) {
      if (clues[i] < 0) continue; // празна клетка — без ограничение
      var ce = cellEdges(i, R, C);
      var cnt = 0;
      for (e = 0; e < 4; e++) if (edges[ce[e]] === 1) cnt++;
      if (cnt !== clues[i]) return false;
    }

    // 2) Един затворен цикъл: степени ∈ {0,2}, ≥1 линия, свързан
    var vdeg = new Int8Array(nVerts);
    var vEdges = [];
    for (i = 0; i < nVerts; i++) vEdges[i] = [];
    for (e = 0; e < nEdges; e++) {
      var vv = edgeVertices(e, R, C);
      vEdges[vv[0]].push(e);
      vEdges[vv[1]].push(e);
      if (edges[e] === 1) { vdeg[vv[0]]++; vdeg[vv[1]]++; } // само линиите броим за степен
    }
    for (i = 0; i < nVerts; i++) {
      if (vdeg[i] !== 0 && vdeg[i] !== 2) return false;
    }
    var hasLine = false, startE = -1;
    for (e = 0; e < nEdges; e++) {
      if (edges[e] === 1) { hasLine = true; startE = e; break; }
    }
    if (!hasLine) return false;
    var visited = new Uint8Array(nVerts);
    var stack = [edgeVertices(startE, R, C)[0]];
    visited[stack[0]] = 1;
    while (stack.length) {
      var cv = stack.pop();
      var ve = vEdges[cv];
      for (var q = 0; q < ve.length; q++) {
        var ee = ve[q];
        if (edges[ee] !== 1) continue;
        var other = 0;
        var evv = edgeVertices(ee, R, C);
        other = (evv[0] === cv) ? evv[1] : evv[0];
        if (!visited[other]) { visited[other] = 1; stack.push(other); }
      }
    }
    for (i = 0; i < nVerts; i++) {
      if (vdeg[i] > 0 && !visited[i]) return false;
    }
    return true;
  }

  // --------------------------------------------------------
  // Пъзел: clues + solution
  // --------------------------------------------------------
  function generateLoop(seed, rows, cols) {
    for (var attempt = 0; attempt < MAX_GEN_ATTEMPTS; attempt++) {
      var s = (seed + attempt * 7919) >>> 0;
      var rng = mulberry32(s);
      var loop = buildLoopFromRng(rng, rows, cols);
      if (!loop) continue;
      var area = loopArea(loop, rows, cols);
      if (area >= 4) return loop; // kernel guard: площ < 4 → следващ seed
    }
    return null;
  }

  function makeClues(loop, rows, cols, rng) {
    var R = rows, C = cols;
    var nCells = R * C;
    // Пълни числа
    var full = new Int8Array(nCells);
    for (var i = 0; i < nCells; i++) {
      var ce = cellEdges(i, R, C);
      var cnt = 0;
      for (var e = 0; e < 4; e++) if (loop[ce[e]]) cnt++;
      full[i] = cnt;
    }
    // Затваряне ~15% (поне 1), seed-driven shuffle
    var order = [];
    for (i = 0; i < nCells; i++) order.push(i);
    for (i = nCells - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = order[i]; order[i] = order[j]; order[j] = t;
    }
    var blankCount = Math.max(1, Math.round(BLANK_FRACTION * nCells));
    if (blankCount > nCells) blankCount = nCells;
    var clues = full.slice();
    var blanked = [];
    for (i = 0; i < blankCount; i++) {
      clues[order[i]] = -1;
      blanked.push(order[i]);
    }
    // Уникалност: възстановявай (разбуквай) докато countSolutions == 1
    while (blanked.length > 0) {
      var n = countSolutions(clues, R, C, 2);
      if (n === 1) return { clues: clues, blanked: blanked };
      // n ≥ 2 или n === -1 (budget) → възстанови последната закрита клетка
      var restore = blanked.pop();
      clues[restore] = full[restore];
    }
    // Всички числа видими — провери уникалност веднъж
    var nFinal = countSolutions(clues, R, C, 2);
    if (nFinal === 1) return { clues: clues, blanked: blanked };
    return null; // не уникален → следващ seed (kernel guard вън)
  }

  function generatePuzzle(seed, rows, cols) {
    for (var attempt = 0; attempt < MAX_GEN_ATTEMPTS; attempt++) {
      var s = (seed + attempt * 7919) >>> 0;
      var loop = generateLoop(s, rows, cols);
      if (!loop) continue;
      var rng = mulberry32((s ^ 0x9E3779B9) >>> 0);
      var res = makeClues(loop, rows, cols, rng);
      if (res) {
        return {
          seedUsed: s,
          rows: rows,
          cols: cols,
          clues: Array.prototype.slice.call(res.clues),
          solution: Array.prototype.slice.call(loop),
          totalEdges: totalEdges(rows, cols)
        };
      }
    }
    return null;
  }

  // --------------------------------------------------------
  // serialize / deserialize (запазване)
  // --------------------------------------------------------
  function serialize(state, elapsed) {
    return {
      v: 1,
      seed: state.seed,
      edges: Array.prototype.slice.call(state.edges),
      moves: state.moves,
      elapsed: elapsed
    };
  }

  function deserialize(data) {
    if (!data || typeof data !== 'object') throw new Error('невалиден запис');
    if (data.v !== 1) throw new Error('неподдържана версия');
    if (!Number.isInteger(data.seed) || data.seed < 0) throw new Error('невалиден seed');
    if (!Array.isArray(data.edges)) throw new Error('невалиден списък ръбове');
    for (var i = 0; i < data.edges.length; i++) {
      var v = data.edges[i];
      if (!Number.isInteger(v) || v < 0 || v > 2) throw new Error('невалиден ръб');
    }
    if (!Number.isInteger(data.moves) || data.moves < 0) throw new Error('невалидни ходове');
    if (typeof data.elapsed !== 'number' || !isFinite(data.elapsed) || data.elapsed < 0) {
      throw new Error('невалидно време');
    }
    return { seed: data.seed, edges: data.edges.slice(), moves: data.moves };
  }

  function formatTime(totalSeconds) {
    var s = Math.max(0, Math.floor(totalSeconds));
    var m = Math.floor(s / 60);
    var sec = s % 60;
    return m + ':' + (sec < 10 ? '0' : '') + sec;
  }

  return {
    totalEdges: totalEdges,
    hCount: hCount,
    cellEdges: cellEdges,
    edgeVertices: edgeVertices,
    edgeInfo: edgeInfo,
    mulberry32: mulberry32,
    generateLoop: generateLoop,
    makeClues: makeClues,
    countSolutions: countSolutions,
    checkWin: checkWin,
    generatePuzzle: generatePuzzle,
    serialize: serialize,
    deserialize: deserialize,
    formatTime: formatTime,
    MAX_GEN_ATTEMPTS: MAX_GEN_ATTEMPTS
  };
})();