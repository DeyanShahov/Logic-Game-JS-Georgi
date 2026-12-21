/* ============================================================
   Хашивакаке (мостове) — чиста логика без DOM (Фаза 12 от PLAN.md).
   Експорт: window.HashiwakaCore. Тества се изолирано в _coretest.html.

   Пъзел = {
     seedUsed, size,
     islands: [индекс на клетка редица*size+колона, сортирани],
     edges:   [[a, b], …] — възможните двойки острови (същия ред/колона,
              без друг остров по средата),
     clues:   [число по остров] — брой мостове, които трябва да излизат,
     solution:[0|1|2 по edge] — едно валидно (единственото) решение
   }
   ============================================================ */
(function (global) {
  'use strict';

  /* --- Seed-рандом (същият mulberry32 като Такзу/Мини/Lights Out) --- */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(rng, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  /* --- Възможни двойки: острови на същия ред/колона без остров по средата.
      Равносилно на „съседни“ острови в сортиран ред по редове и колони. --- */
  function candidateEdges(islands, size) {
    var byRow = {};
    var byCol = {};
    islands.forEach(function (idx) {
      var r = Math.floor(idx / size);
      var c = idx % size;
      (byRow[r] = byRow[r] || []).push({ idx: idx, k: c });
      (byCol[c] = byCol[c] || []).push({ idx: idx, k: r });
    });
    var edges = [];
    Object.keys(byRow).forEach(function (r) {
      var list = byRow[r].sort(function (a, b) { return a.k - b.k; });
      for (var i = 1; i < list.length; i++) edges.push([list[i - 1].idx, list[i].idx]);
    });
    Object.keys(byCol).forEach(function (c) {
      var list = byCol[c].sort(function (a, b) { return a.k - b.k; });
      for (var i = 1; i < list.length; i++) edges.push([list[i - 1].idx, list[i].idx]);
    });
    return edges;
  }

  /* --- Разполагане на острови така, че кандидат-графът да е СВЪРЗАН
      по конструкция: първият остров е случайна клетка; всеки следващ се
      поставя в първата свободна клетка по посока към вече поставен
      остров (а по пътя има заети клетки — и те са вече свързани).
      така всеки нов остров е „видим“ от поставен остров → графът остава
      свързан. Връща null, ако броят острови не може да се достигне. --- */
  function placeIslands(rng, size, count) {
    var occupied = new Array(size * size).fill(false);
    var islands = [];
    var first = Math.floor(rng() * size * size);
    islands.push(first);
    occupied[first] = true;
    var dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    var guard = 0;
    while (islands.length < count && guard < 500) {
      guard++;
      var before = islands.length;
      var anchor = islands[Math.floor(rng() * islands.length)];
      shuffle(rng, dirs);
      for (var d = 0; d < 4 && islands.length === before; d++) {
        var r = Math.floor(anchor / size);
        var c = anchor % size;
        var dr = dirs[d][0];
        var dc = dirs[d][1];
        while (true) {
          r += dr;
          c += dc;
          if (r < 0 || r >= size || c < 0 || c >= size) break;
          var idx = r * size + c;
          if (!occupied[idx]) {
            islands.push(idx);
            occupied[idx] = true;
            break;
          }
          // заета клетка = вече поставен остров — продълваме нататък
        }
      }
    }
    if (islands.length < count) return null;
    return islands.sort(function (a, b) { return a - b; });
  }

  /* --- Случайно дърво от разбъркани ръбове (randomized Kruskal).
      Връща индекси на ръбове от `edges` или connected:false. --- */
  function buildSpanningTree(rng, n, edges) {
    var parent = [];
    for (var i = 0; i < n; i++) parent[i] = i;
    function find(x) {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    }
    var order = shuffle(rng, edges.map(function (_, i) { return i; }));
    var tree = [];
    for (var k = 0; k < order.length && tree.length < n - 1; k++) {
      var e = edges[order[k]];
      var ra = find(e[0]);
      var rb = find(e[1]);
      if (ra !== rb) {
        parent[ra] = rb;
        tree.push(order[k]);
      }
    }
    return { tree: tree, connected: tree.length === n - 1 };
  }

  /* --- Числа по острови = сума на мостовете по инцидентните ръбове --- */
  function computeClues(n, edges, bridges) {
    var clues = new Array(n).fill(0);
    edges.forEach(function (e, i) {
      clues[e[0]] += bridges[i];
      clues[e[1]] += bridges[i];
    });
    return clues;
  }

  /* --- Свързаност на графа от ръбове с мост > 0 (BFS над островите) --- */
  function isConnected(n, edges, bridges) {
    var adj = [];
    for (var i = 0; i < n; i++) adj.push([]);
    edges.forEach(function (e, i) {
      if (bridges[i] > 0) {
        adj[e[0]].push(e[1]);
        adj[e[1]].push(e[0]);
      }
    });
    var seen = new Array(n).fill(false);
    var stack = [0];
    seen[0] = true;
    var reached = 1;
    while (stack.length) {
      var u = stack.pop();
      for (var j = 0; j < adj[u].length; j++) {
        var v = adj[u][j];
        if (!seen[v]) {
          seen[v] = true;
          reached++;
          stack.push(v);
        }
      }
    }
    return reached === n;
  }

  /* --- Брои решения до `limit` (backtracking с прунинг):
      (а) сума по остров > число → отсяване;
      (б) остатъчен капацитет 2×неизползвани ръбове < Needed → отсяване;
      (в) на лист: равенство на числата + свързаност. --- */
  function countSolutions(puzzle, limit) {
    var edges = puzzle.edges;
    var clues = puzzle.clues;
    var n = puzzle.islands.length;
    var m = edges.length;
    var incident = [];
    for (var i = 0; i < n; i++) incident.push([]);
    edges.forEach(function (e, i) {
      incident[e[0]].push(i);
      incident[e[1]].push(i);
    });
    var sums = new Array(n).fill(0);
    var undecided = incident.map(function (l) { return l.length; });
    var count = 0;

    function rec(pos) {
      if (count >= limit) return;
      if (pos === m) {
        var ok = true;
        for (var i2 = 0; i2 < n; i2++) {
          if (sums[i2] !== clues[i2]) { ok = false; break; }
        }
        if (ok && isConnected(n, edges, assign)) count++;
        return;
      }
      var a = edges[pos][0];
      var b = edges[pos][1];
      for (var v = 0; v <= 2; v++) {
        if (sums[a] + v > clues[a] || sums[b] + v > clues[b]) continue;
        assign[pos] = v;
        sums[a] += v;
        sums[b] += v;
        undecided[a]--;
        undecided[b]--;
        var feasible =
          sums[a] + 2 * undecided[a] >= clues[a] &&
          sums[b] + 2 * undecided[b] >= clues[b];
        if (feasible) rec(pos + 1);
        sums[a] -= v;
        sums[b] -= v;
        undecided[a]++;
        undecided[b]++;
        if (count >= limit) {
          assign[pos] = 0;
          return;
        }
      }
      assign[pos] = 0;
    }

    var assign = new Array(m).fill(0);
    rec(0);
    return count;
  }

  /* --- Генериране с опити по seed (kernel-guard като при Мини/Lights Out).
      Вратите за качество: свързан кандидат-граф, UNIQUE решение,
      поне един двоен мост (визуален интерес). --- */
  function generatePuzzle(seed, size, islandCount, maxAttempts) {
    if (!islandCount || islandCount > size * size || islandCount < 2) return null;
    maxAttempts = maxAttempts || 30;
    for (var attempt = 0; attempt < maxAttempts; attempt++) {
      var s = (seed + attempt) >>> 0;
      var rng = mulberry32(s);
      var islands = placeIslands(rng, size, islandCount);
      if (!islands) continue; // разполагането не успева — опит с нов seed
      var cellEdges = candidateEdges(islands, size);
      if (cellEdges.length < islandCount - 1) continue; // няма как да е свързан
      // Ръбовете се пазят КАТО ПОЗИЦИИ НА ОСТРОВИТЕ (0..islandCount−1),
      // за да са съвместими с countSolutions/computeClues/checkWin.
      // DOM-ът си намира клетъчните координати през puzzle.islands[pos].
      var posOf = {};
      islands.forEach(function (cell, pos) { posOf[cell] = pos; });
      var edges = cellEdges.map(function (e) {
        return [posOf[e[0]], posOf[e[1]]];
      });
      var st = buildSpanningTree(rng, islandCount, edges);
      if (!st.connected) continue;

      var bridges = new Array(edges.length).fill(0);
      st.tree.forEach(function (ei) {
        bridges[ei] = rng() < 0.3 ? 2 : 1;
      });
      var inTree = {};
      st.tree.forEach(function (ei) { inTree[ei] = true; });
      for (var i = 0; i < edges.length; i++) {
        if (inTree[i]) continue;
        var roll = rng();
        if (roll < 0.22) bridges[i] = 1;
        else if (roll < 0.34) bridges[i] = 2;
      }

      var clues = computeClues(islandCount, edges, bridges);
      var puzzle = {
        seedUsed: s,
        size: size,
        islands: islands,
        edges: edges,
        clues: clues,
        solution: bridges.slice()
      };
      if (countSolutions(puzzle, 2) !== 1) continue;
      var hasDouble = bridges.some(function (v) { return v === 2; });
      if (!hasDouble) continue;
      return puzzle;
    }
    return null;
  }

  /* --- Победа: всички числа точни И графът свързан --- */
  function checkWin(bridges, puzzle) {
    var clues = puzzle.clues;
    var sums = new Array(puzzle.islands.length).fill(0);
    for (var i = 0; i < puzzle.edges.length; i++) {
      sums[puzzle.edges[i][0]] += bridges[i];
      sums[puzzle.edges[i][1]] += bridges[i];
    }
    for (var j = 0; j < sums.length; j++) {
      if (sums[j] !== clues[j]) return false;
    }
    return isConnected(puzzle.islands.length, puzzle.edges, bridges);
  }

  /* --- Индекс на ръба между два острова, или −1 --- */
  function edgeIndexBetween(puzzle, a, b) {
    for (var i = 0; i < puzzle.edges.length; i++) {
      var e = puzzle.edges[i];
      if ((e[0] === a && e[1] === b) || (e[0] === b && e[1] === a)) return i;
    }
    return -1;
  }

  /* --- Serialize/deserialize за save-а (чисти; нивото е DOM-контекст) --- */
  function serialize(state, elapsed) {
    return {
      seed: state.seed,
      bridges: state.bridges.slice(),
      moves: state.moves,
      elapsed: elapsed
    };
  }

  function deserialize(save) {
    if (!save || !Array.isArray(save.bridges)) {
      throw new Error('невалиден запис');
    }
    return {
      seed: save.seed,
      bridges: save.bridges.slice(),
      moves: save.moves || 0
    };
  }

  function formatTime(totalSeconds) {
    var m = Math.floor(totalSeconds / 60);
    var s = totalSeconds % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  global.HashiwakaCore = {
    mulberry32: mulberry32,
    candidateEdges: candidateEdges,
    placeIslands: placeIslands,
    buildSpanningTree: buildSpanningTree,
    computeClues: computeClues,
    isConnected: isConnected,
    countSolutions: countSolutions,
    generatePuzzle: generatePuzzle,
    checkWin: checkWin,
    edgeIndexBetween: edgeIndexBetween,
    serialize: serialize,
    deserialize: deserialize,
    formatTime: formatTime
  };
})(window);