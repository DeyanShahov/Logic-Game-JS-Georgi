'use strict';

// ============================================================
// 15-puzzle — чиста логика (без DOM). Тества се от _coretest.html.
// Състояние: масив `tiles` с дължина n*n; 0 = празно поле;
// tiles[i] е номерът на плочката в поле i. Решено състояние:
// 1, 2, …, n²−1, 0 (празното поле долу вдясно).
// Генерирането е seed-вано (random walk от решеното състояние) →
// гарантирана решимост по конструкция и нулева случайност по
// време на играта (единствено източник на случай е seed-ът).
// ============================================================

window.FifteenCore = (function () {

  // PRNG: mulberry32 — детерминиран по seed.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sizeOf(tiles) {
    return Math.round(Math.sqrt(tiles.length));
  }

  function solvedTiles(n) {
    var t = [];
    for (var i = 1; i < n * n; i++) t.push(i);
    t.push(0);
    return t;
  }

  // Съседни полета на индекс i в дъска n×N (без излизане извън борда).
  function neighbors(i, n) {
    var r = Math.floor(i / n), c = i % n, out = [];
    if (r > 0) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
  }

  function emptyIndex(tiles) {
    return tiles.indexOf(0);
  }

  function isWin(tiles) {
    for (var i = 0; i < tiles.length - 1; i++) {
      if (tiles[i] !== i + 1) return false;
    }
    return tiles[tiles.length - 1] === 0;
  }

  // Може ли плочката в поле i да плъзне (същия ред/колона като празното поле)?
  function canSlide(tiles, i) {
    if (!tiles || i < 0 || i >= tiles.length || tiles[i] === 0) return false;
    var n = sizeOf(tiles);
    var e = tiles.indexOf(0);
    return Math.floor(i / n) === Math.floor(e / n) || i % n === e % n;
  }

  // Плъзгане на плочка i към празното поле: целият интервал между двете
  // се плъзга с едно поле. Връща НОВ масив или null ако ходът е невалиден.
  // Стъпката сочи от i към празното поле.
  function slide(tiles, i) {
    if (!canSlide(tiles, i)) return null;
    var out = tiles.slice();
    var n = sizeOf(out);
    var e = out.indexOf(0);
    var step = (Math.floor(i / n) === Math.floor(e / n))
      ? (i < e ? 1 : -1)
      : (i < e ? n : -n);
    var cur = e;
    while (cur !== i) {
      out[cur] = out[cur - step];
      cur -= step;
    }
    out[i] = 0;
    return out;
  }

  // seed-вано разбъркване: random walk от решеното състояние.
  // moveCount — брой плъзгания; всеки ход върти само сред допустимите
  // съседи на празното поле без незабавно обръщане на предишния ход.
  // Връща { tiles, seedUsed }; резултатът никога не е решено състояние.
  function scramble(seed, n, moveCount) {
    var s = (seed >>> 0);
    var rng = mulberry32(s);
    var tiles = solvedTiles(n);
    var empty = n * n - 1;
    var prev = -1;
    for (var m = 0; m < moveCount; m++) {
      var opts = neighbors(empty, n);
      var choices = opts.filter(function (x) { return x !== prev; });
      if (!choices.length) choices = opts;
      var pick = choices[Math.floor(rng() * choices.length) % choices.length];
      tiles[empty] = tiles[pick];
      tiles[pick] = 0;
      prev = empty;
      empty = pick;
    }
    if (isWin(tiles)) {
      // Практически невъзможно при разумно moveCount — но за пълнота:
      var opts2 = neighbors(empty, n);
      var pick2 = opts2[0];
      tiles[empty] = tiles[pick2];
      tiles[pick2] = 0;
    }
    return { tiles: tiles, seedUsed: s };
  }

  // Валидация на запазено състояние: точно пермутация на 0..n²−1.
  function validateTiles(tiles, n) {
    if (!tiles || !Array.isArray(tiles) || tiles.length !== n * n) return false;
    var seen = {};
    for (var i = 0; i < tiles.length; i++) {
      var v = tiles[i];
      if (typeof v !== 'number' || !isFinite(v) || Math.floor(v) !== v) return false;
      if (v < 0 || v >= n * n) return false;
      if (seen[v]) return false;
      seen[v] = true;
    }
    return true;
  }

  function serialize(state, elapsed) {
    return {
      seed: state.seed >>> 0,
      tiles: state.tiles.slice(),
      moves: state.moves | 0,
      elapsed: elapsed | 0
    };
  }

  // Връща { seed, tiles, moves } или null при невалидно състояние.
  function deserialize(save, n) {
    if (!save || !validateTiles(save.tiles, n)) return null;
    return {
      seed: save.seed >>> 0,
      tiles: save.tiles.slice(),
      moves: save.moves | 0
    };
  }

  // --- решател (за бутона „Решение“; не е част от играта) ---

  function tileDist(v, i, n) {
    var g = v - 1; // цел: поле v−1
    return Math.abs(Math.floor(i / n) - Math.floor(g / n)) +
           Math.abs((i % n) - (g % n));
  }

  function manhattan(tiles, n) {
    var sum = 0;
    for (var i = 0; i < tiles.length; i++) {
      if (tiles[i] !== 0) sum += tileDist(tiles[i], i, n);
    }
    return sum;
  }

  // BFS за 3×3 (пространство ~181k състояния — бързо и изчерпателно).
  // Връща списък от номерата на плъзганите плочки в ред, или null.
  function bfsSolve(tiles0, n) {
    if (isWin(tiles0)) return [];
    var seen = {};
    seen[tiles0.join(',')] = true;
    var queue = [{ tiles: tiles0.slice(), empty: tiles0.indexOf(0), path: [] }];
    var head = 0;
    while (head < queue.length) {
      var cur = queue[head++];
      var opts = neighbors(cur.empty, n);
      for (var k = 0; k < opts.length; k++) {
        var j = opts[k];
        var v = cur.tiles[j];
        var t = cur.tiles.slice();
        t[cur.empty] = v;
        t[j] = 0;
        var key = t.join(',');
        if (seen[key]) continue;
        var path = cur.path.concat(v);
        if (isWin(t)) return path;
        seen[key] = true;
        queue.push({ tiles: t, empty: j, path: path });
      }
    }
    return null;
  }

  // IDA* с Manhattan евристика за 4×4. Връща списък от номерата на
  // плъзганите плочки в ред, или null при невъзможност/капач.
  function idaStarSolve(tiles0, n) {
    var tiles = tiles0.slice();
    var empty = tiles0.indexOf(0);
    var h = manhattan(tiles, n);
    var bound = h;
    var path = [];
    var solution = null;

    function recurse(g, prevEmpty) {
      var f = g + h;
      if (f > bound) return f;
      if (h === 0) {
        solution = path.slice();
        return -1;
      }
      var min = Infinity;
      var opts = neighbors(empty, n);
      for (var k = 0; k < opts.length; k++) {
        var j = opts[k];
        if (j === prevEmpty) continue; // без незабавно обръщане
        var v = tiles[j];
        var dOld = tileDist(v, j, n);
        tiles[empty] = v;
        tiles[j] = 0;
        var dNew = tileDist(v, empty, n);
        h += dNew - dOld;
        var fromEmpty = empty;
        empty = j;
        path.push(v);
        var t = recurse(g + 1, fromEmpty);
        path.pop();
        empty = fromEmpty;
        tiles[j] = v;
        tiles[fromEmpty] = 0;
        h += dOld - dNew;
        if (t === -1) return -1;
        if (t < min) min = t;
      }
      return min;
    }

    var guard = 0;
    while (solution === null && guard++ < 200) {
      var t = recurse(0, -1);
      if (t === -1) break;
      if (!isFinite(t)) return null;
      bound = t;
    }
    return solution;
  }

  // Пълен решател: BFS за 3×3, IDA* за по-големи дъски.
  function solve(tiles, n) {
    if (!validateTiles(tiles, n)) return null;
    return n <= 3 ? bfsSolve(tiles, n) : idaStarSolve(tiles, n);
  }

  function formatTime(total) {
    var s = Math.max(0, Math.floor(total || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  return {
    mulberry32: mulberry32,
    solvedTiles: solvedTiles,
    neighbors: neighbors,
    emptyIndex: emptyIndex,
    isWin: isWin,
    canSlide: canSlide,
    slide: slide,
    scramble: scramble,
    validateTiles: validateTiles,
    serialize: serialize,
    deserialize: deserialize,
    manhattan: manhattan,
    solve: solve,
    formatTime: formatTime
  };
})();