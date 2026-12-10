/* 共用資料與演算法：8×8 範例矩陣、count()、二分搜尋、min-heap */
(function () {
  const M = [
    [1, 3, 5, 7, 9, 11, 13, 15],
    [4, 6, 8, 10, 12, 15, 17, 19],
    [7, 9, 11, 14, 16, 19, 21, 23],
    [10, 12, 15, 17, 20, 23, 25, 28],
    [13, 15, 18, 21, 24, 27, 29, 32],
    [16, 19, 22, 25, 28, 31, 34, 37],
    [19, 22, 25, 28, 31, 35, 38, 41],
    [22, 25, 28, 32, 35, 39, 42, 45]
  ];
  const N = M.length;
  const SORTED = M.flat().sort((a, b) => a - b);

  /** 爬樓梯：回傳矩陣中 ≤ v 的元素個數 */
  function count(mat, v) {
    const n = mat.length;
    let c = 0, i = n - 1, j = 0;
    while (i >= 0 && j < n) {
      if (v >= mat[i][j]) { c += i + 1; j++; } else { i--; }
    }
    return c;
  }

  /** 爬樓梯的每一步（給動畫用） */
  function walkSteps(mat, v) {
    const n = mat.length, steps = [];
    let c = 0, i = n - 1, j = 0;
    while (i >= 0 && j < n) {
      const val = mat[i][j];
      if (v >= val) { c += i + 1; steps.push({ i, j, val, wet: true, add: i + 1, c }); j++; }
      else { steps.push({ i, j, val, wet: false, add: 0, c }); i--; }
    }
    return steps;
  }

  /** 每一欄被淹沒的高度（由上往下連續幾格 ≤ v） */
  function columnHeights(mat, v) {
    const n = mat.length;
    return Array.from({ length: n }, (_, j) => {
      let h = 0; while (h < n && mat[h][j] <= v) h++; return h;
    });
  }

  /** 二分搜尋水位的追蹤（跑到 low == high 為止） */
  function binaryTrace(mat, k) {
    const n = mat.length;
    let low = mat[0][0], high = mat[n - 1][n - 1];
    const rows = [];
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      const c = count(mat, mid);
      const go = c >= k ? 'down' : 'up';
      rows.push({ low, high, mid, c, go });
      if (c >= k) high = mid; else low = mid + 1;
    }
    rows.push({ low, high, mid: null, c: null, go: 'done' });
    return { rows, answer: low };
  }

  /** 方法 1：與報告中的 Python 相同（固定 50 次），另回傳走過的步數 */
  function method1(mat, k) {
    const n = mat.length;
    let low = mat[0][0], high = mat[n - 1][n - 1], mid = low, ops = 0;
    for (let t = 0; t < 50; t++) {
      mid = Math.floor((low + high) / 2);
      let c = 0, i = n - 1, j = 0;
      while (i >= 0 && j < n) {
        ops++;
        if (mid >= mat[i][j]) { c += i + 1; j++; } else { i--; }
      }
      if (c >= k) high = mid; else low = mid + 1;
    }
    return { value: mid, ops };
  }

  /** 最小堆積：元素為 [val, i, j]，以 (val, i, j) 字典序比較，與 Python tuple 相同 */
  class MinHeap {
    constructor(items) { this.a = items.slice(); for (let p = (this.a.length >> 1) - 1; p >= 0; p--) this.down(p); }
    get size() { return this.a.length; }
    less(x, y) { return x[0] !== y[0] ? x[0] < y[0] : x[1] !== y[1] ? x[1] < y[1] : x[2] < y[2]; }
    up(i) { const a = this.a; while (i > 0) { const p = (i - 1) >> 1; if (!this.less(a[i], a[p])) break; [a[i], a[p]] = [a[p], a[i]]; i = p; } }
    down(i) {
      const a = this.a, n = a.length;
      for (;;) {
        let m = i; const l = 2 * i + 1, r = l + 1;
        if (l < n && this.less(a[l], a[m])) m = l;
        if (r < n && this.less(a[r], a[m])) m = r;
        if (m === i) return; [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    push(x) { this.a.push(x); this.up(this.a.length - 1); }
    pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; this.down(0); } return top; }
  }

  /** 方法 2：min-heap 合併 n 條已排序的列 */
  function method2(mat, k) {
    const n = mat.length;
    const h = new MinHeap(mat.map((row, i) => [row[0], i, 0]));
    let val = null, ops = 0;
    for (let t = 0; t < k; t++) {
      const top = h.pop(); val = top[0]; ops++;
      const j = top[2] + 1;
      if (j < n) { h.push([mat[top[1]][j], top[1], j]); ops++; }
    }
    return { value: val, ops };
  }

  /** 隨機產生列、欄都遞增的 n×n 矩陣 */
  function randomSortedMatrix(n, maxStep) {
    const m = Array.from({ length: n }, () => new Array(n));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const top = i ? m[i - 1][j] : -1e9, left = j ? m[i][j - 1] : -1e9;
      const base = (i || j) ? Math.max(top, left) : -1e9 + Math.floor(Math.random() * 1000);
      m[i][j] = base + Math.floor(Math.random() * maxStep);
    }
    return m;
  }

  /** 可重現的亂數（mulberry32） */
  function seeded(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** 產生列、欄都遞增、而且沒有重複元素的 n×n 矩陣：
      先抽 n² 個不同的數排好，再從左上角開始，每次挑一個「上面和左邊都已經填好」的格子放下一個數 */
  function distinctSortedMatrix(n, rng = Math.random) {
    const maxV = Math.round(n * n * 1.5), pool = Array.from({ length: maxV }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const vals = pool.slice(0, n * n).sort((a, b) => a - b);
    const m = Array.from({ length: n }, () => new Array(n)), filled = new Array(n).fill(0);
    for (const v of vals) {
      // 可以填的格子中，挑 i + j 加上一點亂數最小的：大致沿著反對角線長，地形會是平順的斜坡
      let i = -1, best = Infinity;
      for (let r = 0; r < n; r++) if (filled[r] < n && (r === 0 || filled[r - 1] > filled[r])) {
        const score = r + filled[r] + rng() * 2.5; if (score < best) { best = score; i = r; }
      }
      m[i][filled[i]++] = v;
    }
    return m;
  }

  /** 簡報共用的範例矩陣與 k：各頁的 k 滑桿互相連動 */
  const STATE = {
    mat: distinctSortedMatrix(8, seeded(378)),
    k: 20,
    get n() { return this.mat.length; },
    get sorted() { return this.mat.flat().sort((a, b) => a - b); },
    get answer() { return this.sorted[this.k - 1]; },
    get max() { return this.mat[this.n - 1][this.n - 1]; },
    regenerate() { this.mat = distinctSortedMatrix(8); }
  };
  window.STATE = STATE;

  window.ALGO = {
    distinctSortedMatrix, M, N, SORTED, count, walkSteps, columnHeights, binaryTrace, method1, method2, MinHeap, randomSortedMatrix };
})();
