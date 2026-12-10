/* 投影片內容。每張投影片：{ phase, section, title, render(body) }。
   phase：phase-one 題目（紫）／phase-two 思路一 Min-Heap（桃紅）／phase-three 思路二 放水 + 二元搜尋（綠）／phase-four 比較與結論（藍）
   卡片加上 data-lab="key" 就能點開右側 Learning Lab（內容在 labs.js）。 */
(function () {
  const { M, N, SORTED, count, walkSteps, columnHeights, binaryTrace, MinHeap } = window.ALGO;

  /* ---------- 小工具 ---------- */
  const html = (s) => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstElementChild; };
  const add = (body, s) => { const el = html(s); body.appendChild(el); return el; };
  const box = (x, y, w, h) => `left:${x}px;top:${y}px;width:${w}px;${h ? `height:${h}px;` : ''}`;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const onLeave = (fn) => window.SlideApp.onLeave(fn);

  /** 8×8（或任意）矩陣格子 */
  function makeGrid(mat, { c = 50, g = 5, axes = true } = {}) {
    const n = mat.length;
    const wrap = html(`<div style="position:relative"></div>`);
    const grid = html(`<div class="mgrid" style="--n:${n};--c:${c}px;--g:${g}px"></div>`);
    const cells = [];
    mat.forEach((row, i) => { cells.push([]); row.forEach((v, j) => {
      const el = html(`<div class="mcell" data-i="${i}" data-j="${j}">${v}</div>`);
      grid.appendChild(el); cells[i].push(el);
    }); });
    wrap.appendChild(grid);
    if (axes) {
      const p = c + g;
      for (let j = 0; j < n; j++) wrap.appendChild(html(`<span class="axis-lbl" style="left:${j * p + c / 2 - 4}px;top:-24px">${j}</span>`));
      for (let i = 0; i < n; i++) wrap.appendChild(html(`<span class="axis-lbl" style="left:-22px;top:${i * p + c / 2 - 11}px">${i}</span>`));
      wrap.appendChild(html(`<span class="axis-lbl" style="left:-40px;top:-26px;font-size:13px">i＼j</span>`));
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'stair-svg'); svg.setAttribute('width', n * (c + g)); svg.setAttribute('height', n * (c + g));
    wrap.appendChild(svg);
    wrap.cells = cells; wrap.svg = svg; wrap.c = c; wrap.g = g; wrap.n = n;
    wrap.each = (fn) => cells.forEach((r, i) => r.forEach((el, j) => fn(el, i, j, mat[i][j])));
    return wrap;
  }

  /** 在格子上畫出水面邊界（樓梯） */
  function drawStair(gridWrap, heights, color = '#f39a42') {
    const { c, g, n, svg } = gridWrap, p = c + g;
    const y = (h) => h * p - g / 2;
    let d = `M ${-g / 2} ${y(heights[0])}`;
    for (let j = 0; j < n; j++) { d += ` H ${(j + 1) * p - g / 2}`; if (j + 1 < n) d += ` V ${y(heights[j + 1])}`; }
    svg.innerHTML = `<path d="${d}" fill="none" stroke="${color}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`;
  }

  /** 簡易 Python 上色 */
  function pyCode(src, { size = 15 } = {}) {
    const KW = /\b(class|def|for|in|while|if|else|return|and|range|len|enumerate)\b/g;
    const lines = src.replace(/^\n/, '').replace(/\s+$/, '').split('\n');
    const out = lines.map((line, k) => {
      const h = line.indexOf('#');
      let code = h >= 0 ? line.slice(0, h) : line, cm = h >= 0 ? line.slice(h) : '';
      code = esc(code)
        .replace(KW, '\u0001$1\u0002')
        .replace(/\b(\d+)\b/g, '<span class="nu">$1</span>')
        .replace(/\u0001(\w+)\u0002/g, (m, w) => `<span class="${['range', 'len', 'enumerate'].includes(w) ? 'fn' : 'kw'}">${w}</span>`)
        .replace(/\b(kthSmallest|count|heapify|heappop|heappush)\b/g, '<span class="fn">$1</span>');
      return `<span class="ln" data-n="${k + 1}">${code}${cm ? `<span class="cm">${esc(cm)}</span>` : ''}${line ? '' : ' '}</span>`;
    });
    return `<div class="code" style="font-size:${size}px">${out.join('')}</div>`;
  }

  /** 讓卡片 hover 時點亮程式碼的某幾行 */
  function linkLines(body, codeEl) {
    body.querySelectorAll('[data-lines]').forEach((card) => {
      const [a, b] = card.dataset.lines.split('-').map(Number);
      const set = (on) => codeEl.querySelectorAll('.ln').forEach((ln) => {
        const n = +ln.dataset.n; if (n >= a && n <= (b || a)) ln.classList.toggle('hot', on);
      });
      card.addEventListener('mouseenter', () => set(true));
      card.addEventListener('mouseleave', () => set(false));
      card.addEventListener('focus', () => set(true));
      card.addEventListener('blur', () => set(false));
    });
  }

  /** 計時播放器 */
  /** 自動播放：整段 PLAY_TOTAL 毫秒播完，每一步的間隔 = 總長 / 剩下的步數；
      步數很少時每步最多 STEP_MAX，免得一步停太久 */
  const PLAY_TOTAL = 3000, STEP_MAX = 800;
  function player(stepFn, remaining) {
    let t = null;
    const api = {
      get on() { return !!t; },
      start() {
        if (t) return;
        const ms = Math.min(STEP_MAX, PLAY_TOTAL / Math.max(1, remaining()));
        t = setInterval(() => { if (!stepFn()) api.stop(); }, ms); api.onchange && api.onchange();
      },
      stop() { clearInterval(t); t = null; api.onchange && api.onchange(); },
      toggle() { t ? api.stop() : api.start(); }
    };
    onLeave(() => clearInterval(t));
    return api;
  }


  /** 畫 Min-Heap 樹：arr 的元素是陣列，第 0 項是值 */
  function heapTree(svg, arr, { W, H, r = 22, sub = null, hot = new Set() }) {
    const levels = 4, gy = (H - 2 * (r + 4)) / (levels - 1);
    const pos = arr.map((_, k) => { const lv = Math.floor(Math.log2(k + 1)), idx = k - (2 ** lv - 1); return { x: W * (idx + 0.5) / 2 ** lv, y: r + 4 + lv * gy }; });
    let s = '';
    for (let k = 1; k < arr.length; k++) { const p = pos[(k - 1) >> 1], c = pos[k]; s += `<line x1="${p.x}" y1="${p.y}" x2="${c.x}" y2="${c.y}" stroke="#c7d4e4" stroke-width="2"/>`; }
    arr.forEach((e, k) => { const { x, y } = pos[k];
      s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${k ? '#fff3cd' : '#f6c445'}" stroke="${hot.has(k) ? '#f39a42' : '#c99a27'}" stroke-width="${hot.has(k) ? 4 : 2}"/>
        <text x="${x}" y="${y + (sub ? 1 : r * 0.28)}" text-anchor="middle" font-size="${Math.round(r * 0.78)}" font-weight="800" fill="#3f2d00">${e[0]}</text>
        ${sub ? `<text x="${x}" y="${y + r * 0.72}" text-anchor="middle" font-size="${Math.round(r * 0.5)}" fill="#7a5a22">${sub(e)}</text>` : ''}`; });
    if (!arr.length) s = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="#60708a">空的</text>`;
    svg.innerHTML = s;
  }

  /* ---------- 3D 地形（canvas） ---------- */
  function terrain(canvas, opts) {
    const W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d');
    // 預設俯視（el = 90°），方向和二維格子一樣：欄 j 往右、列 i 往下；拖曳可以旋轉、傾斜
    const TOP = { th: 0, el: Math.PI / 2 }, view = { ...TOP };
    const mat = opts.mat || M, n = mat.length, half = n / 2, maxV = mat[n - 1][n - 1] + 1;
    const s = W / 15.2, hs = H / 2.5 / maxV, ox = W / 2, oy = H * 0.54;
    let level = opts.level;
    function P(x, y, z) {
      const dx = x - half, dy = y - half, c = Math.cos(view.th), sn = Math.sin(view.th);
      const xr = dx * c - dy * sn, yr = dx * sn + dy * c;
      return { X: ox + xr * s, Y: oy + yr * s * Math.sin(view.el) - z * hs * Math.cos(view.el), d: yr };
    }
    function poly(pts, fill, stroke) {
      ctx.beginPath(); pts.forEach((p, k) => (k ? ctx.lineTo(p.X, p.Y) : ctx.moveTo(p.X, p.Y))); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
    }
    function shade(hex, f) {
      const v = parseInt(hex.slice(1), 16), r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255;
      const k = (x) => Math.max(0, Math.min(255, Math.round(x * f)));
      return `rgb(${k(r)},${k(g)},${k(b)})`;
    }
    function prism(x, y, z0, z1, base, label) {
      if (z1 <= z0) return;
      const g = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
      const faces = [];
      for (let e = 0; e < 4; e++) {
        const a = g[e], b = g[(e + 1) % 4];
        const pa0 = P(a[0], a[1], z0), pb0 = P(b[0], b[1], z0), pb1 = P(b[0], b[1], z1), pa1 = P(a[0], a[1], z1);
        const nx = b[1] - a[1], ny = -(b[0] - a[0]);           // 外法向量（地面座標）
        const c = Math.cos(view.th), sn = Math.sin(view.th);
        const nxr = nx * c - ny * sn;
        faces.push({ pts: [pa0, pb0, pb1, pa1], d: (pa0.d + pb0.d) / 2, f: 0.72 + 0.16 * nxr });
      }
      faces.sort((u, v) => u.d - v.d).forEach((f) => poly(f.pts, shade(base, f.f), 'rgba(16,26,48,.35)'));
      poly(g.map(([a, b]) => P(a, b, z1)), shade(base, 1.06), 'rgba(16,26,48,.35)');
      if (label != null && Math.sin(view.el) > 0.8) {          // 接近俯視時，在柱子頂端寫上數值
        const c = P(x + 0.5, y + 0.5, z1);
        ctx.fillStyle = base === '#2f7be0' ? '#fff' : '#5a4320'; ctx.font = `bold ${Math.round(s * 0.34)}px "Microsoft JhengHei",sans-serif`;
        ctx.textAlign = 'center'; ctx.fillText(label, c.X, c.Y + s * 0.12);
      }
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      // 地板
      poly([P(0, 0, 0), P(n, 0, 0), P(n, n, 0), P(0, n, 0)], '#eef2f7', '#cdd6e2');
      const bars = [];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) bars.push({ i, j, h: mat[i][j], d: P(j + 0.5, i + 0.5, 0).d });
      bars.sort((a, b) => a.d - b.d);
      const v = level;
      bars.forEach((b) => prism(b.j, b.i, 0, Math.min(b.h, v), b.h <= v ? '#2f7be0' : '#b99a6a', b.h <= v ? b.h : null));
      if (v > 0) poly([P(0, 0, v), P(n, 0, v), P(n, n, v), P(0, n, v)], 'rgba(90,175,240,.30)', 'rgba(33,96,192,.55)');
      bars.forEach((b) => { if (b.h > v) prism(b.j, b.i, Math.max(v, 0), b.h, '#dcb983', b.h); });
      // 軸標
      ctx.fillStyle = '#60708a'; ctx.font = `${Math.round(W / 46)}px "Microsoft JhengHei",sans-serif`; ctx.textAlign = 'center';
      for (let k = 0; k < n; k++) {
        const a = P(k + 0.5, -0.55, 0), b = P(-0.55, k + 0.5, 0);
        ctx.fillText(k, a.X, a.Y + 6); ctx.fillText(k, b.X, b.Y + 6);
      }
      const ja = P(n / 2, -1.5, 0), ia = P(-1.5, n / 2, 0);
      ctx.font = `bold ${Math.round(W / 42)}px "Microsoft JhengHei",sans-serif`;
      ctx.fillText('欄 j', ja.X, ja.Y + 6); ctx.fillText('列 i', ia.X, ia.Y + 6);
      // 垂直的數值軸：放在畫面最左邊的那個角，稍微往外移，畫在最上層；俯視時看不到高度，就不畫
      if (Math.cos(view.el) < 0.2) return;
      const cs = [[0, 0], [n, 0], [n, n], [0, n]].map(([x, y]) => ({ x, y, p: P(x, y, 0) }));
      const c = cs.reduce((u, w) => (w.p.X < u.p.X ? w : u));
      const ax = c.x + (c.x - half) * 0.14, ay = c.y + (c.y - half) * 0.14;
      const step = maxV > 100 ? 20 : maxV > 50 ? 10 : 5, fs = Math.round(W / 50);
      const b0 = P(ax, ay, 0), b1 = P(ax, ay, maxV);
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(b0.X, b0.Y); ctx.lineTo(b1.X, b1.Y); ctx.stroke();
      ctx.font = `${fs}px "Microsoft JhengHei",sans-serif`; ctx.textAlign = 'right'; ctx.fillStyle = '#60708a'; ctx.lineWidth = 2;
      for (let t = 0; t <= maxV; t += step) {
        const q = P(ax, ay, t);
        ctx.beginPath(); ctx.moveTo(q.X - 10, q.Y); ctx.lineTo(q.X, q.Y); ctx.stroke();
        ctx.fillText(t, q.X - 16, q.Y + fs * 0.35);
      }
      ctx.font = `bold ${fs}px "Microsoft JhengHei",sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('數值', b1.X, b1.Y - fs);
      if (v > 0) {
        const q = P(ax, ay, v);
        ctx.fillStyle = '#2160c0';
        ctx.beginPath(); ctx.moveTo(q.X + 2, q.Y); ctx.lineTo(q.X + 20, q.Y - 11); ctx.lineTo(q.X + 20, q.Y + 11); ctx.closePath(); ctx.fill();
        ctx.textAlign = 'left'; ctx.font = `bold ${fs}px "Microsoft JhengHei",sans-serif`;
        const label = `水位 ${v}`, tw = ctx.measureText(label).width, bx = q.X + 24, bh = fs * 1.5;
        ctx.beginPath(); ctx.roundRect(bx, q.Y - bh / 2, tw + 20, bh, bh / 2); ctx.fillStyle = '#2160c0'; ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(label, bx + 10, q.Y + fs * 0.35);
      }
    }
    // 拖曳旋轉
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, th: view.th, el: view.el }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      view.th = drag.th - (e.clientX - drag.x) * 0.01;
      view.el = Math.max(0.35, Math.min(Math.PI / 2, drag.el + (e.clientY - drag.y) * 0.006));
      draw();
    });
    canvas.addEventListener('pointerup', () => { drag = null; });
    draw();
    return { set(v) { level = v; draw(); }, reset() { Object.assign(view, TOP); draw(); } };
  }

  /** 程式碼 + 框出區段，右邊標上複雜度 */
  function framedCode(body, src, frames, { x, y, width, size }) {
    const wrap = add(body, `<div class="abs" style="${box(x, y, width)}">${pyCode(src, { size })}</div>`);
    const lh = size * 1.6, pad = 16, right = x + width + 20, bw = 1220 - right;
    let prevBottom = -Infinity;
    frames.forEach((f) => {
      const top = pad + (f.from - 1) * lh, h = (f.to - f.from + 1) * lh;
      const fr = html(`<div class="cframe" style="top:${top}px;height:${h}px;border-left-color:${f.color};background:${f.color}29"></div>`);
      wrap.appendChild(fr);
      const b = add(body, `<div class="cbadge native-card abs" ${f.lab ? `data-lab="${f.lab}"` : ''} style="left:${right}px;width:${bw}px;border-left:6px solid ${f.color}"><b style="color:${f.color}">${f.big}</b><p>${f.note}</p></div>`);
      const t = Math.max(y + top, prevBottom + 10); b.style.top = t + 'px'; prevBottom = t + b.offsetHeight;
      b.addEventListener('mouseenter', () => { fr.style.background = f.color + '55'; });
      b.addEventListener('mouseleave', () => { fr.style.background = f.color + '29'; });
    });
  }

  /* ====================================================================== */
  const SLIDES = [

    /* 1 封面 ---------------------------------------------------------------- */
    { phase: 'phase-one', section: '封面', title: 'Kth Smallest Element in a Sorted Matrix', cover: true,
      render(body) {
        add(body, `<div class="cover-bg"></div>`);
        add(body, `<div class="slide-top-rule phase-one"></div>`);
        add(body, `<span class="cover-kicker">高等演算法 · 期末報告</span>`);
        add(body, `<h1 class="cover-title">Kth Smallest Element in a Sorted Matrix</h1>`);
        add(body, `<p class="cover-zh">有序矩陣中第 K 小的元素</p>`);
        add(body, `<p class="cover-name">報告人：F115118101 李郅陞</p>`);
        add(body, `<div class="cover-meta"><span class="lc">LeetCode 378</span><span class="tag">Medium</span><span>Min-Heap</span><span>二元搜尋</span></div>`);
        const mat = window.STATE.mat, n = mat.length, lo = mat[0][0], hi = mat[n - 1][n - 1];
        const g = makeGrid(mat, { c: 46, g: 5, axes: false });
        g.style.position = 'absolute'; g.style.left = '770px'; g.style.top = '160px';
        body.appendChild(g);
        // 依數值上淡淡的底色：低 = 藍、中間 = 淡紫灰、高 = 紅（RGB 內插，不會經過綠和黃）
        const stops = [[196, 218, 250], [238, 232, 244], [250, 196, 188]];
        const tint = (t) => { const [a, b, u] = t < 0.5 ? [stops[0], stops[1], t * 2] : [stops[1], stops[2], t * 2 - 1];
          return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * u)).join(',')})`; };
        g.each((el, i, j, v) => { const c = tint((v - lo) / (hi - lo || 1)); el.style.background = c; el.style.borderColor = c; });
      } },

    /* 2 題目（LeetCode 原始畫面） --------------------------------------------- */
    { phase: 'phase-one', section: '01 · 題目', title: 'LeetCode 378 · Kth Smallest Element in a Sorted Matrix',
      source: '截圖：LeetCode 378 題目頁',
      render(body) {
        add(body, `<div class="lc-panel abs" style="${box(60, 118, 600, 498)}"><img src="assets/problem.jpg" alt="LeetCode 378 題目敘述與範例"></div>`);
        add(body, `<div class="lc-panel abs" style="${box(690, 118, 530, 216)}"><img src="assets/constraints.jpg" alt="LeetCode 378 限制條件"></div>`);
        add(body, `<div class="native-card abs tone-teal" style="${box(690, 352, 530, 264)}">
          <h2>重點</h2>
          <ul><li>每一列、每一欄都<b>由小到大</b>排好序</li>
          <li>第 k 小是<b>排序後第 k 個</b>，重複的也算</li>
          <li>空間要<b>優於 O(n²)</b>：不能攤平再排序</li>
          <li>n ≤ 300，數值 −10⁹ ~ 10⁹</li></ul></div>`);
      } },

    /* 3 思路分隔頁：思路一 -------------------------------------------------- */
    { phase: 'phase-two', section: '02 · 思路一', title: '思路一：正向思考', cover: true,
      render(body) {
        add(body, `<div class="cover-bg"></div>`);
        add(body, `<div class="slide-top-rule phase-two"></div>`);
        add(body, `<span class="divider-num phase-two">1</span>`);
        add(body, `<span class="cover-kicker">02 · 思路一</span>`);
        add(body, `<h1 class="divider-title">思路一</h1>`);
        add(body, `<p class="divider-sub phase-two">正向思考</p>`);
        add(body, `<p class="divider-desc">從最小的開始，<b>一個一個數</b>，數到第 k 個就是答案。</p>`);
        add(body, `<div class="divider-steps"><span>每列一個指針</span><span>Min-Heap</span><span>程式碼與複雜度</span></div>`);
      } },

    /* 4 思路一：從最小的開始數，每列一個指針 ------------------------------------------ */
    { phase: 'phase-two', section: '02 · 思路一：Min-Heap', title: '從最小的開始數：每一列都從最左邊取',
      render(body) {
        const S = window.STATE, M = S.mat, N = S.n;
        const g = makeGrid(M, { c: 50, g: 5 });
        g.style.position = 'absolute'; g.style.left = '110px'; g.style.top = '172px';
        body.appendChild(g);
        // 每一列框起來 = 一組排好序的串列；框只包住「還沒取出」的部分，取掉一個就往右縮一格
        const P = g.c + g.g;
        const frames = Array.from({ length: N }, (_, i) => {
          const f = html(`<div class="row-frame" style="top:${i * P - 4}px;height:${g.c + 8}px"></div>`);
          g.appendChild(f); return f;
        });
        add(body, `<div class="legend abs" style="${box(60, 630, 560)};gap:12px;white-space:nowrap;flex-wrap:nowrap"><span><i style="background:#2f7be0"></i>已取出</span><span><i style="background:#fff3cd;border-color:#c99a27"></i>候選（每列最左邊）</span><span><i style="background:#f6c445"></i>下一個要取的</span><span><i style="background:#fff;border:2.5px solid #8b2d58"></i>同一列（還沒取的）</span></div>`);
        const panel = add(body, `<div class="abs" style="${box(600, 118, 620)}">
          <div class="native-card">
            <div class="ctrl"><label for="k3">k</label><input id="k3" type="range" min="1" max="64" value="${S.k}"><output>${S.k}</output></div>
            <div class="btn-row" style="margin-top:12px"><button class="btn primary" data-a="step">取一個 →</button><button class="btn" data-a="play">▶ 自動播放</button><button class="btn" data-a="all">直接跑完</button><button class="btn" data-a="reset">重設</button></div>
          </div>
          <div class="native-card" style="margin-top:12px;padding:12px 18px">
            <p style="color:#60708a;font-size:15px;margin-bottom:8px">n 個候選（每一列的指針）</p>
            <div class="cands" style="display:grid;grid-template-columns:repeat(8,1fr);gap:6px"></div>
          </div>
          <div class="native-card log" style="margin-top:12px;height:150px;overflow:auto;padding:10px 16px;font-size:16px;line-height:1.65"></div>
          <div class="native-card tone-gold" data-lab="heap" style="margin-top:12px;padding:12px 18px">
            <p>每次從 n 個候選取最小，那一列的指針往右一格。<br>找最小：指針硬掃要 O(n)，用 <b>Min-Heap 只要 O(log n)</b>（下一頁）。</p></div>
        </div>`);
        const inp = panel.querySelector('input'), log = panel.querySelector('.log'), cands = panel.querySelector('.cands');
        let ptr, taken, last;
        const pl = player(() => step(), () => +inp.value - taken.length);
        const playBtn = panel.querySelector('[data-a=play]');
        pl.onchange = () => { playBtn.textContent = pl.on ? '⏸ 暫停' : '▶ 自動播放'; };
        const nextMin = () => { let best = -1; for (let i = 0; i < N; i++) if (ptr[i] < N && (best < 0 || M[i][ptr[i]] < M[best][ptr[best]])) best = i; return best; };
        function paint() {
          const nx = taken.length < +inp.value ? nextMin() : -1;
          g.each((el, i, j) => {
            el.className = 'mcell' + (j < ptr[i] ? ' wet' : j === ptr[i] ? (i === nx ? ' eq' : ' inheap') : ' dim') + (last && last[0] === i && last[1] === j ? ' cur' : '');
          });
          frames.forEach((f, i) => {
            const left = ptr[i] * P - 4, w = (N - ptr[i]) * P - g.g + 8;
            f.style.left = left + 'px'; f.style.width = Math.max(0, w) + 'px'; f.style.opacity = ptr[i] < N ? 1 : 0;
          });
          cands.innerHTML = ptr.map((p, i) => `<div style="text-align:center;padding:5px 0;border-radius:8px;font-weight:800;font-size:19px;${p < N ? (i === nx ? 'background:#f6c445;color:#3f2d00' : 'background:#fff3cd;color:#6b4c00') : 'background:#f1f5fa;color:#94a3b8'}">${p < N ? M[i][p] : '—'}<small style="display:block;font-size:12px;font-weight:500;color:#60708a">列 ${i}</small></div>`).join('');
        }
        function reset() {
          pl.stop(); S.k = +inp.value; panel.querySelector('output').textContent = inp.value;
          ptr = new Array(N).fill(0); taken = []; last = null;
          log.innerHTML = `<span style="color:#60708a">每一列最小的在最左邊，所以一開始的候選就是第 0 欄。</span>`;
          paint();
        }
        function step() {
          const k = +inp.value;
          if (taken.length >= k) return false;
          const i = nextMin(), j = ptr[i], v = M[i][j];
          taken.push(v); last = [i, j]; ptr[i]++;
          log.insertAdjacentHTML('beforeend', `<div>${taken.length}. 取出列 ${i} 的 <b>${v}</b> → ${j + 1 < N ? `列 ${i} 換成 ${M[i][j + 1]}` : `列 ${i} 取完了`}</div>`);
          if (taken.length === k) log.insertAdjacentHTML('beforeend', `<div class="hl-teal">第 ${k} 次取出的 ${v} 就是答案</div>`);
          log.scrollTop = log.scrollHeight; paint();
          return taken.length < k;
        }
        inp.addEventListener('input', reset);
        panel.querySelector('[data-a=step]').addEventListener('click', () => { pl.stop(); step(); });
        playBtn.addEventListener('click', () => { if (taken.length >= +inp.value) reset(); pl.toggle(); });
        panel.querySelector('[data-a=all]').addEventListener('click', () => { pl.stop(); while (step()); });
        panel.querySelector('[data-a=reset]').addEventListener('click', reset);
        reset();
      } },

    /* 5 思路一：什麼是 Min-Heap ---------------------------------------------- */
    { phase: 'phase-two', section: '02 · 思路一：Min-Heap', title: '先認識 Min-Heap：最小的永遠在最上面',
      render(body) {
        const card = add(body, `<div class="native-card abs" style="${box(60, 118, 620, 490)};padding:12px 16px">
          <svg class="heap-svg" viewBox="0 0 588 330" width="588" height="330"></svg>
          <p style="font-size:15px;color:#60708a;margin:6px 0 6px">實際上存成一個陣列：索引 i 的子節點是 2i+1、2i+2</p>
          <div class="arr" style="display:flex;gap:4px;flex-wrap:wrap"></div></div>`);
        const panel = add(body, `<div class="abs" style="${box(710, 118, 510)}">
          <div class="native-card">
            <div class="btn-row"><button class="btn primary" data-a="push">push 隨機數</button><button class="btn" data-a="pop">pop 最小</button><button class="btn" data-a="reset">重設</button></div>
            <p class="msg" style="margin-top:12px;min-height:52px"></p></div>
          <div class="native-card tone-gold" style="margin-top:12px"><h2>規則</h2>
            <p>完全二元樹，<b>每個父節點 ≤ 子節點</b> → 最小的一定在頂端</p></div>
          <div class="native-card" style="margin-top:12px;padding:8px 14px"><table class="tbl" style="font-size:16px">
            <tr><th>操作</th><th>做法</th><th>時間</th></tr>
            <tr><td>看最小</td><td>就是頂端</td><td><b>O(1)</b></td></tr>
            <tr><td>pop</td><td>最後一個補到頂端，往下換</td><td><b>O(log n)</b></td></tr>
            <tr><td>push</td><td>放到最後，往上換</td><td><b>O(log n)</b></td></tr>
            <tr><td>heapify</td><td>把 n 個數一次整理好</td><td><b>O(n)</b></td></tr></table></div>
        </div>`);
        const svg = card.querySelector('svg'), arr = card.querySelector('.arr'), msg = panel.querySelector('.msg');
        let a, hot = new Set();
        const swap = (i, j) => { [a[i], a[j]] = [a[j], a[i]]; };
        function draw() {
          heapTree(svg, a.map((v) => [v]), { W: 588, H: 330, r: 26, hot });
          arr.innerHTML = a.map((v, i) => `<div style="width:44px;text-align:center"><div style="height:36px;display:grid;place-items:center;border-radius:7px;font-weight:800;${i ? 'background:#fff3cd' : 'background:#f6c445'};${hot.has(i) ? 'outline:3px solid #f39a42' : ''}">${v}</div><small style="color:#94a3b8">${i}</small></div>`).join('');
          panel.querySelector('[data-a=push]').disabled = a.length >= 15;
          panel.querySelector('[data-a=pop]').disabled = !a.length;
        }
        function reset() {
          const col = window.STATE.mat.map((r) => r[0]);   // 矩陣第 0 欄 = 每一列最小的，也就是思路一一開始放進 heap 的 n 個數
          a = col.slice(); hot = new Set();
          for (let p = (a.length >> 1) - 1; p >= 0; p--) { let i = p; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < a.length && a[l] < a[m]) m = l; if (r < a.length && a[r] < a[m]) m = r; if (m === i) break; swap(i, m); i = m; } }
          msg.innerHTML = `heapify 第 0 欄 [${col.join(', ')}] → 最小的 ${a[0]} 在頂端`; draw();
        }
        panel.querySelector('[data-a=push]').addEventListener('click', () => {
          const v = 1 + Math.floor(Math.random() * window.STATE.max);
          a.push(v); let i = a.length - 1, n = 0; hot = new Set([i]);
          while (i > 0) { const p = (i - 1) >> 1; if (a[p] <= a[i]) break; swap(i, p); i = p; n++; hot.add(i); }
          msg.innerHTML = `push <b>${v}</b>：放到最後，往上換了 <b>${n}</b> 次`; draw();
        });
        panel.querySelector('[data-a=pop]').addEventListener('click', () => {
          const top = a[0], last = a.pop(); let n = 0; hot = new Set();
          if (a.length) { a[0] = last; let i = 0; hot.add(0);
            for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < a.length && a[l] < a[m]) m = l; if (r < a.length && a[r] < a[m]) m = r; if (m === i) break; swap(i, m); i = m; n++; hot.add(i); } }
          msg.innerHTML = `pop 出 <b>${top}</b>：最後一個 ${last} 補到頂端，往下換了 <b>${n}</b> 次`; draw();
        });
        panel.querySelector('[data-a=reset]').addEventListener('click', reset);
        reset();
        add(body, `<div class="takeaway" style="top:626px">思路一要「一直取最小」：交給 Min-Heap，每次只要 <b>O(log n)</b>。</div>`);
      } },

    /* 6 思路一：程式碼與複雜度 ------------------------------------------------- */
    { phase: 'phase-two', section: '02 · 思路一：Min-Heap', title: 'Min-Heap 程式碼與複雜度',
      render(body) {
        framedCode(body, `
class Solution:
    def kthSmallest(self, matrix, k):
        n = len(matrix)
        minHeap = [(lst[0], (i, 0)) for i, lst in enumerate(matrix)]
        heapq.heapify(minHeap)
        for _ in range(k):
            val, (i, j) = heapq.heappop(minHeap)
            j += 1
            if j < n:
                heapq.heappush(minHeap, (matrix[i][j], (i, j)))
        return val`, [
          { from: 4, to: 5, color: '#4777cb', big: 'O(n)', note: '每一列最左邊的 n 個數放進 Min-Heap' },
          { from: 6, to: 10, color: '#c99a27', big: 'n² 次 × O(log n)', note: '最壞 k = n²：pop 最小、push 同一列下一個；Min-Heap 最多 n 個', lab: 'Min-Heap' }
        ], { x: 60, y: 150, width: 730, size: 17 });
        add(body, `<div class="takeaway" style="top:560px">時間 O(n) + n² × O(log n) = <b>O(n² log n)</b>　·　空間 <b>O(n)</b></div>`);
      } },

    /* 7 思路分隔頁：思路二 -------------------------------------------------- */
    { phase: 'phase-three', section: '03 · 思路二', title: '思路二：逆向思考', cover: true,
      render(body) {
        add(body, `<div class="cover-bg"></div>`);
        add(body, `<div class="slide-top-rule phase-three"></div>`);
        add(body, `<span class="divider-num phase-three">2</span>`);
        add(body, `<span class="cover-kicker">03 · 思路二</span>`);
        add(body, `<h1 class="divider-title">思路二</h1>`);
        add(body, `<p class="divider-sub phase-three">逆向思考</p>`);
        add(body, `<p class="divider-desc">不直接找第 k 個：<b>先給一個數值 v</b>，反推它是第幾小，再調整 v。</p>`);
        add(body, `<div class="divider-steps"><span>用數值反推 k</span><span>爬樓梯</span><span>倒水</span><span>二元搜尋</span><span>程式碼與複雜度</span></div>`);
      } },

    /* 8 思路二：用數值反推 k --------------------------------------------------- */
    { phase: 'phase-three', section: '03 · 思路二：觀察', title: '反過來想：給一個數值 v，它是第幾小？',
      render(body) {
        const S = window.STATE;
        const holder = add(body, `<div class="abs" style="left:110px;top:172px"></div>`);
        const panel = add(body, `<div class="abs" style="${box(600, 118, 620)}">
          <div class="native-card">
            <div class="ctrl"><label for="v6">v</label><input id="v6" type="range" min="0" max="${S.max}" value="${S.answer}"><output></output></div>
            <div class="btn-row" style="margin-top:12px"><button class="btn primary" data-a="v">隨機 v</button></div>
            <div style="display:flex;align-items:baseline;gap:12px;margin-top:16px">
              <span style="font-size:var(--fs-body)">≤ v 的有</span><b class="cnt" style="font-size:44px;color:#2160c0;line-height:1"></b><span style="font-size:var(--fs-body)">個</span></div>
            <p class="rank" style="margin-top:8px;color:#60708a;font-size:16px;min-height:22px"></p>
          </div>
          <div class="native-card" style="margin-top:14px">
            <p style="font-size:var(--fs-label);color:#60708a;margin-bottom:8px">全部 64 個數排序後（橘框 = 第 count(v) 個）</p>
            <div class="strip"></div></div>
        </div>`);
        add(body, `<div class="takeaway" style="top:626px">≤ v 的格子一定擠在<b>左上角</b>，邊界是<b>樓梯形</b>：v 越大，k 越大。</div>`);
        const inp = panel.querySelector('input'), strip = panel.querySelector('.strip');
        const g = makeGrid(S.mat, { c: 50, g: 5 }); holder.appendChild(g);
        function draw() {
          const v = +inp.value, c = count(S.mat, v);
          if (c >= 1) S.k = c;                       // 反推出的 k，後面幾頁接著用
          panel.querySelector('output').textContent = v; panel.querySelector('.cnt').textContent = c;
          g.each((el, i, j, x) => el.className = 'mcell' + (x < v ? ' wet' : x === v ? ' eq' : ''));
          drawStair(g, columnHeights(S.mat, v));
          strip.innerHTML = S.sorted.map((x, i) => `<span class="${x < v ? 'lt' : x === v ? 'eq' : ''}${i === c - 1 ? ' k' : ''}">${x}</span>`).join('');
          const f = S.sorted.indexOf(v) + 1, l = S.sorted.lastIndexOf(v) + 1;
          panel.querySelector('.rank').innerHTML = !c ? `比最小的數還小，一格都沒有`
            : f ? `${v} 是第 <b>${f === l ? f : `${f}–${l}`}</b> 小${l > f ? `（出現 ${l - f + 1} 次，重複的也算）` : ''}`
            : `${v} 不在矩陣裡；≤ ${v} 的最大值 ${S.sorted[c - 1]} 是第 <b>${c}</b> 小`;
        }
        inp.addEventListener('input', draw);
        panel.querySelector('[data-a=v]').addEventListener('click', () => { inp.value = Math.floor(Math.random() * (S.max + 1)); draw(); });
        draw();
      } },

    /* 9 思路二：爬樓梯 ------------------------------------------------------- */
    { phase: 'phase-three', section: '03 · 思路二：爬樓梯', title: '邊界是樓梯形：沿著樓梯數 ≤ v 有幾個',
      render(body) {
        const S = window.STATE, mat = S.mat, n = S.n;
        const g = makeGrid(mat, { c: 50, g: 5 });
        g.style.position = 'absolute'; g.style.left = '110px'; g.style.top = '182px';
        body.appendChild(g);
        const panel = add(body, `<div class="abs" style="${box(600, 130, 620)}">
          <div class="native-card">
            <div class="ctrl"><label for="w8">v</label><input id="w8" type="range" min="0" max="${S.max + 1}" value="${S.answer}"><output>${S.answer}</output></div>
            <div class="btn-row" style="margin-top:12px"><button class="btn primary" data-a="step">下一步 →</button><button class="btn" data-a="play">▶ 自動播放</button><button class="btn" data-a="all">直接跑完</button><button class="btn" data-a="reset">重設</button></div>
          </div>
          <div class="native-card" style="margin-top:12px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;text-align:center">
            <div><p style="color:#60708a;font-size:15px">目前位置 (i, j)</p><span class="big pos"></span></div>
            <div><p style="color:#60708a;font-size:15px">已走步數</p><span class="big st">0</span></div>
            <div><p style="color:#60708a;font-size:15px">累計 c</p><span class="big cc" style="color:#2160c0">0</span></div>
          </div>
          <div class="native-card log" style="margin-top:12px;height:146px;overflow:auto;padding:10px 16px;font-size:16px;line-height:1.65"></div>
          <div class="native-card tone-teal" data-lab="walk" style="margin-top:12px;padding:12px 18px">
            <p><b>≤ v</b>：這一欄 0..i 全淹，<b>c += i + 1</b>，<span class="hl-water">往右</span>　<b>&gt; v</b>：<span class="hl-red">往上</span></p></div>
        </div>`);
        const inp = panel.querySelector('input'), log = panel.querySelector('.log');
        let steps = [], k = 0;
        const pl = player(() => step(), () => steps.length - k);
        const playBtn = panel.querySelector('[data-a=play]');
        pl.onchange = () => { playBtn.textContent = pl.on ? '⏸ 暫停' : '▶ 自動播放'; };
        function reset() {
          pl.stop();
          const v = +inp.value; panel.querySelector('output').textContent = v;
          steps = walkSteps(mat, v); k = 0;
          g.each((el) => el.className = 'mcell dim'); g.cells[n - 1][0].classList.add('cur'); g.svg.innerHTML = '';
          log.innerHTML = `<span style="color:#60708a">從左下角 (${n - 1}, 0) 出發。按「下一步」開始。</span>`;
          stat();
        }
        function stat() {
          const s = steps[k - 1], next = steps[k];
          panel.querySelector('.pos').textContent = next ? `(${next.i}, ${next.j})` : '走出矩陣';
          panel.querySelector('.st').textContent = k;
          panel.querySelector('.cc').textContent = s ? s.c : 0;
        }
        function step() {
          if (k >= steps.length) return false;
          const s = steps[k++], v = +inp.value;
          g.each((el) => el.classList.remove('cur'));
          if (s.wet) for (let r = 0; r <= s.i; r++) { const el = g.cells[r][s.j]; el.classList.remove('dim'); el.classList.add('wet'); }
          else { const el = g.cells[s.i][s.j]; el.classList.remove('dim'); el.classList.add('miss'); }
          const next = steps[k];
          if (next) g.cells[next.i][next.j].classList.add('cur');
          log.insertAdjacentHTML('beforeend', `<div>${k}. (${s.i}, ${s.j}) = <b>${s.val}</b> ${s.wet ? `≤ ${v} → <span class="hl-water">c += ${s.add}，往右</span>` : `&gt; ${v} → <span class="hl-red">往上</span>`}</div>`);
          if (!next) {
            log.insertAdjacentHTML('beforeend', `<div class="hl-teal">走出矩陣：共 ${k} 步（≤ 2n − 1 = ${2 * n - 1}），count(${v}) = ${s.c}</div>`);
            drawStair(g, columnHeights(mat, v));
          }
          log.scrollTop = log.scrollHeight; stat();
          return k < steps.length;
        }
        inp.addEventListener('input', reset);
        panel.querySelector('[data-a=step]').addEventListener('click', () => { pl.stop(); step(); });
        playBtn.addEventListener('click', () => { if (k >= steps.length) reset(); pl.toggle(); });
        panel.querySelector('[data-a=all]').addEventListener('click', () => { pl.stop(); while (step()); });
        panel.querySelector('[data-a=reset]').addEventListener('click', reset);
        reset();
      } },


    /* 10 思路二：放水 --------------------------------------------------------- */
    { phase: 'phase-three', section: '03 · 思路二：放水', title: '把數值當高度，往矩陣裡倒水',
      render(body) {
        const S = window.STATE, mat = S.mat, top = S.max + 1;
        const cv = add(body, `<canvas width="1440" height="1080" style="position:absolute;${box(40, 112, 720, 540)};cursor:grab;touch-action:none"></canvas>`);
        const panel = add(body, `<div class="abs" style="${box(790, 118, 430)}">
          <div class="native-card">
            <div class="ctrl"><label for="w7">水位</label><input id="w7" type="range" min="0" max="${top}" value="${S.answer}"><output></output></div>
            <div style="display:flex;align-items:baseline;gap:12px;margin-top:14px"><span style="font-size:var(--fs-body)">淹沒格數</span>
              <span class="cnt" style="font-size:52px;font-weight:800;color:#2160c0;line-height:1"></span><span style="font-size:var(--fs-secondary);color:#60708a">/ 64 格</span></div>
            <div class="btn-row" style="margin-top:12px"><button class="chip-btn" data-reset>回到俯視</button></div>
          </div>
          <div class="native-card tone-blue" data-lab="terrain" style="margin-top:14px">
            <p>水位 = 數值　·　淹沒的格子 = <b>≤ 水位的數</b></p>
            <p>水位越高，淹的格子越多。</p></div>
          <p class="status" style="margin-top:10px">拖曳地形：左右旋轉、上下傾斜</p>
        </div>`);
        const t = terrain(cv, { level: S.answer, mat });
        const win = panel.querySelector('input'), wout = panel.querySelector('output');
        const upd = () => {
          const v = +win.value, c = count(mat, v);
          wout.textContent = v; panel.querySelector('.cnt').textContent = c;
          t.set(v);
        };
        win.addEventListener('input', upd);
        panel.querySelector('[data-reset]').addEventListener('click', () => t.reset());
        upd();
        add(body, `<div class="takeaway" style="top:626px">問題變成：<b>找最低的水位，讓淹沒格數 ≥ k</b>。水位越高淹越多 → 可以<b>二元搜尋</b>水位。</div>`);
      } },

    /* 11 思路二：二元搜尋水位 ---------------------------------------------------- */
    { phase: 'phase-three', section: '03 · 思路二：二元搜尋', title: '二元搜尋水位：每一輪把範圍砍一半',
      render(body) {
        const S = window.STATE, mat = S.mat, lo0 = mat[0][0], hi0 = S.max;
        const svg = add(body, `<svg class="abs" style="${box(60, 118, 1160, 104)}" viewBox="0 0 1160 104"></svg>`);
        const tcard = add(body, `<div class="native-card abs" style="${box(60, 236, 700, 372)};padding:10px 16px">
          <table class="tbl"><thead><tr><th>輪</th><th>low</th><th>high</th><th>mid（水位）</th><th>count(mid)</th><th>判斷</th></tr></thead><tbody></tbody></table></div>`);
        const panel = add(body, `<div class="abs" style="${box(790, 236, 430)}">
          <div class="native-card"><div class="ctrl"><label for="k9">k</label><input id="k9" type="range" min="1" max="64" value="${S.k}"><output>${S.k}</output></div>
            <div class="btn-row" style="margin-top:12px"><button class="btn primary" data-a="step">下一輪 →</button><button class="btn" data-a="all">全部</button><button class="btn" data-a="reset">重設</button></div></div>
          <div class="native-card tone-teal" style="margin-top:12px"><h2>規則</h2>
            <p><span class="hl-water">count ≥ k</span>：夠了 → high = mid</p>
            <p><span class="hl-red">count &lt; k</span>：不夠 → low = mid + 1</p></div>
          <div class="native-card tone-gold res" style="margin-top:12px"><h2>結果</h2><p class="rtext">按「下一輪」開始</p></div>
        </div>`);
        const inp = panel.querySelector('input'), tb = tcard.querySelector('tbody');
        let tr, k = 0;
        const X = (v) => 30 + (v - lo0) / (hi0 - lo0) * 1100;
        function line(row) {
          const lo = row ? row.low : lo0, hi = row ? row.high : hi0;
          let ticks = '';
          for (let v = lo0; v <= hi0; v++) ticks += `<line x1="${X(v)}" x2="${X(v)}" y1="58" y2="${v % 10 === 0 || v === lo0 || v === hi0 ? 68 : 63}" stroke="#94a3b8"/>${v % 10 === 0 || v === lo0 || v === hi0 ? `<text x="${X(v)}" y="86" font-size="14" fill="#60708a" text-anchor="middle">${v}</text>` : ''}`;
          const ans = S.answer;
          svg.innerHTML = `<line x1="${X(lo0)}" x2="${X(hi0)}" y1="58" y2="58" stroke="#94a3b8" stroke-width="2"/>${ticks}
            <rect x="${X(lo) - 8}" y="40" width="${X(hi) - X(lo) + 16}" height="18" rx="6" fill="#0b9d98" opacity=".25"/>
            <text x="${X(lo)}" y="32" font-size="15" font-weight="800" fill="#087e79" text-anchor="middle">low ${lo}</text>
            <text x="${X(hi)}" y="${lo === hi ? 104 : 32}" font-size="15" font-weight="800" fill="#087e79" text-anchor="middle">${lo === hi ? '' : 'high ' + hi}</text>
            ${row && row.mid != null ? `<path d="M ${X(row.mid)} 60 l -8 -18 h 16 z" fill="#f39a42"/><text x="${X(row.mid)}" y="102" font-size="15" font-weight="800" fill="#c26a12" text-anchor="middle">mid ${row.mid}</text>` : ''}
            <circle cx="${X(ans)}" cy="58" r="4" fill="#a37812"/>`;
        }
        function reset() {
          const kk = +inp.value; S.k = kk; panel.querySelector('output').textContent = kk;
          tr = binaryTrace(mat, kk); k = 0; tb.innerHTML = '';
          tk.innerHTML = `${S.n}×${S.n}、k = ${kk}：<b>${tr.rows.length - 1} 輪</b>就收斂。每一輪用<b>爬樓梯</b>數一次 count(mid)，O(n)`;
          panel.querySelector('.rtext').textContent = '按「下一輪」開始'; line(null);
        }
        function step() {
          if (k >= tr.rows.length) return false;
          const r = tr.rows[k++];
          if (r.go === 'done') {
            tb.insertAdjacentHTML('beforeend', `<tr class="ans new"><td>—</td><td>${r.low}</td><td>${r.high}</td><td colspan="3">收斂，答案是 ${r.low}</td></tr>`);
            panel.querySelector('.rtext').innerHTML = `<span style="font-size:30px;font-weight:800;color:#a37812">${r.low}</span>　${k - 1} 輪收斂，low = high 停止`;
            line(r);
          } else {
            tb.insertAdjacentHTML('beforeend', `<tr class="new"><td>${k}</td><td>${r.low}</td><td>${r.high}</td><td><b>${r.mid}</b></td><td>${r.c}</td><td class="${r.go === 'down' ? 'go-down' : 'go-up'}">${r.go === 'down' ? '≥ k，往下調' : '&lt; k，往上調'}</td></tr>`);
            line(r);
            panel.querySelector('.rtext').textContent = `第 ${k} 輪：水位 ${r.mid} 淹了 ${r.c} 格`;
          }
          return k < tr.rows.length;
        }
        inp.addEventListener('input', reset);
        panel.querySelector('[data-a=step]').addEventListener('click', step);
        panel.querySelector('[data-a=all]').addEventListener('click', () => { while (step()); });
        panel.querySelector('[data-a=reset]').addEventListener('click', reset);
        const tk = add(body, `<div class="takeaway" style="top:626px"></div>`);
        reset();
      } },


    /* 12 思路二：程式碼與複雜度 ------------------------------------------------- */
    { phase: 'phase-three', section: '04 · 思路二：程式碼', title: '二元搜尋 + 爬樓梯：程式碼與複雜度',
      render(body) {
        framedCode(body, `
class Solution:
    def kthSmallest(self, matrix, k):
        n = len(matrix)
        def count(val):              # 爬樓梯：算 ≤ val 的個數
            c = 0
            i, j = n - 1, 0          # 從左下角出發
            while i >= 0 and j < n:
                if val >= matrix[i][j]:
                    c += i + 1       # 這一欄 0..i 都淹了
                    j += 1           # 往右
                else:
                    i -= 1           # 往上
            return c
        low, high = matrix[0][0], matrix[-1][-1]
        while low < high:            # 二元搜尋水位
            mid = (low + high) // 2
            if count(mid) >= k:
                high = mid
            else:
                low = mid + 1
        return low`, [
          { from: 4, to: 13, color: '#4777cb', big: 'O(n)', note: '只往右或往上，最多走 2n − 1 步', lab: 'walk' },
          { from: 14, to: 14, color: '#8b62c6', big: 'R = high − low', note: '水位的範圍 = 右下角 − 左上角（最大值 − 最小值）' },
          { from: 15, to: 20, color: '#c99a27', big: '× log₂R 次', note: '每次範圍砍一半，low = high 就停。題目 R ≤ 2×10⁹ → 最多 31 次', lab: 'loop50' }
        ], { x: 60, y: 116, width: 720, size: 14 });
        add(body, `<div class="takeaway" style="top:630px">時間 O(n) × log R = <b>O(n log R)</b>　·　空間 <b>O(1)</b>（只用幾個變數）</div>`);
      } },

    /* 13 LeetCode 成績 ------------------------------------------------------- */
    { phase: 'phase-four', section: '05 · 比較', title: 'LeetCode 實測：二元搜尋比 Min-Heap 快',
      source: '截圖：LeetCode 提交結果（Python）',
      render(body) {
        add(body, `<div class="abs" style="${box(60, 118, 560)}"><p style="font-weight:750;color:#8b2d58;margin:0 0 6px;font-size:var(--fs-secondary)">思路一：Min-Heap</p><img class="shot" style="height:290px;width:auto;max-width:100%" src="assets/method2-score.jpg" alt="Min-Heap 解法 LeetCode 成績：26 ms、22.96 MB"></div>`);
        add(body, `<div class="abs" style="${box(660, 118, 560)}"><p style="font-weight:750;color:#38602a;margin:0 0 6px;font-size:var(--fs-secondary)">思路二：二元搜尋 + 爬樓梯</p><img class="shot" style="height:290px;width:auto;max-width:100%" src="assets/method1-score.jpg" alt="二元搜尋解法 LeetCode 成績：0 ms、22.69 MB"></div>`);
        add(body, `<div class="native-card abs" data-lab="leetcode" style="${box(60, 452, 1160, 160)};padding:6px 16px">
          <table class="tbl">
            <tr><th></th><th>Runtime</th><th>Memory</th><th>時間複雜度</th><th>空間複雜度</th></tr>
            <tr><td><b>思路一：Min-Heap</b></td><td>26 ms（贏過 28.19%）</td><td>22.96 MB（贏過 38.94%）</td><td>O(n² log n)</td><td>O(n)</td></tr>
            <tr><td><b>思路二：二元搜尋 + 爬樓梯</b></td><td class="hl-teal">0 ms（贏過 100%）</td><td class="hl-teal">22.69 MB（贏過 95.00%）</td><td>O(n log R)</td><td>O(1)</td></tr>
          </table></div>`);
        add(body, `<div class="takeaway" style="top:620px">Runtime <b>26 ms → 0 ms</b>（不到 1 ms）；記憶體差不多，因為 Min-Heap 最多只多存 n = 300 個元素。</div>`);
      } },


    /* 14 執行時間比較 ---------------------------------------------------------- */
    { phase: 'phase-four', section: '05 · 比較', title: 'n 變大時：最壞情況 k = n² 的執行時間',
      render(body) {
        const svg = add(body, `<svg class="abs" style="${box(60, 112, 1160, 500)}" viewBox="0 0 1160 500"></svg>`);
        add(body, `<div class="takeaway" style="top:626px">Min-Heap 要 pop n² 次，接近 O(n² log n) 往上翹；二元搜尋是 O(n log R)，<b>幾乎是一條直線</b>。</div>`);
        // 預先量好的結果（Node.js 22，同一份 algo.js，k = n²，隨機排序矩陣，取 3 次中位數）
        const DATA = [
          { n: 100, t1: 0.008, t2: 0.9 }, { n: 200, t1: 0.017, t2: 3.9 }, { n: 300, t1: 0.024, t2: 9.6 },
          { n: 400, t1: 0.032, t2: 18.5 }, { n: 500, t1: 0.039, t2: 29.7 }, { n: 600, t1: 0.047, t2: 45.9 },
          { n: 700, t1: 0.055, t2: 66.9 }, { n: 800, t1: 0.062, t2: 95.0 }, { n: 900, t1: 0.071, t2: 128.1 },
          { n: 1000, t1: 0.079, t2: 168.5 }
        ];
        const NS = DATA.map((d) => d.n);
        function chart(res, status) {
          const W = 1160, H = 500, pad = { l: 72, r: 30, t: 24, b: 54 };
          const ymax = Math.max(1, ...res.flatMap((r) => [r.t1, r.t2])) * 1.1;
          const X = (n) => pad.l + (n - 100) / 900 * (W - pad.l - pad.r), Y = (t) => H - pad.b - t / ymax * (H - pad.t - pad.b);
          let s = '';
          for (let q = 0; q <= 5; q++) { const t = ymax * q / 5; s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="#e6ecf3"/><text x="${pad.l - 10}" y="${Y(t) + 5}" text-anchor="end" font-size="15" fill="#60708a">${t < 10 ? t.toFixed(1) : Math.round(t)}</text>`; }
          NS.forEach((n) => { s += `<text x="${X(n)}" y="${H - pad.b + 24}" text-anchor="middle" font-size="15" fill="#60708a">${n}</text>`; });
          const path = (key, col) => res.length ? `<path d="${res.map((r, i) => `${i ? 'L' : 'M'} ${X(r.n)} ${Y(r[key])}`).join(' ')}" fill="none" stroke="${col}" stroke-width="4"/>` + res.map((r) => `<circle cx="${X(r.n)}" cy="${Y(r[key])}" r="5.5" fill="${col}"/>`).join('') : '';
          s += path('t1', '#0b9d98') + path('t2', '#8b2d58');
          const L = res[res.length - 1];
          if (L) s += `<text x="${X(L.n) - 10}" y="${Y(L.t2) - 14}" text-anchor="end" font-size="17" font-weight="800" fill="#8b2d58">${L.t2.toFixed(1)} ms</text><text x="${X(L.n) - 10}" y="${Y(L.t1) - 14}" text-anchor="end" font-size="17" font-weight="800" fill="#087e79">${L.t1.toFixed(2)} ms</text>`;
          s += `<text x="${(W + pad.l) / 2}" y="${H - 8}" text-anchor="middle" font-size="16" font-weight="700" fill="#3c4d6b">n（矩陣邊長）</text>
            <text x="20" y="${(H - pad.b) / 2}" text-anchor="middle" font-size="16" font-weight="700" fill="#3c4d6b" transform="rotate(-90 20 ${(H - pad.b) / 2})">執行時間 (ms)</text>
            <rect x="${pad.l + 18}" y="${pad.t + 4}" width="16" height="16" rx="3" fill="#0b9d98"/><text x="${pad.l + 42}" y="${pad.t + 18}" font-size="17" fill="#20314e">二元搜尋 + 爬樓梯</text>
            <rect x="${pad.l + 18}" y="${pad.t + 32}" width="16" height="16" rx="3" fill="#8b2d58"/><text x="${pad.l + 42}" y="${pad.t + 46}" font-size="17" fill="#20314e">Min-Heap</text>
            <text x="${W - pad.r}" y="${pad.t + 16}" text-anchor="end" font-size="14" fill="#94a3b8">${status}</text>`;
          svg.innerHTML = s;
        }
        chart(DATA, '');
      } },

    /* 15 結論 ---------------------------------------------------------------- */
    { phase: 'phase-four', section: '06 · 結論', title: '結論',
      render(body) {
        add(body, `<div class="abs" style="${box(60, 125, 1160)};display:grid;grid-template-columns:1fr 1fr;gap:18px">
          <div class="native-card tone-gold"><h2>思路一：Min-Heap</h2>
            <p>從最小的開始數，每一列從最左邊取，用 Min-Heap 找最小。</p><p><b>O(n² log n)</b> 時間 · <b>O(n)</b> 空間 · 26 ms</p></div>
          <div class="native-card tone-blue"><h2>思路二：二元搜尋 + 爬樓梯</h2>
            <p>找淹沒 ≥ k 格的最低水位，沿樓梯 O(n) 數格子。</p><p><b>O(n log R)</b> 時間 · <b>O(1)</b> 空間 · 0 ms</p></div>
        </div>`);
        add(body, `<div class="native-card abs tone-teal" style="${box(60, 318, 1160)};padding:20px 26px">
          <h2>心得</h2>
          <ul style="font-size:var(--fs-body);line-height:1.9">
            <li><b>先實際畫出來，一步一步做</b>：把矩陣畫出來、代幾個 k，才看到前 k 小都擠在左上角。</li>
            <li><b>找規律</b>：左上角、邊界是樓梯 → 聯想到倒水，問題就變成「找水位」。</li>
            <li><b>想想能用哪些工具</b>：DP、二元搜尋、backtracking、heap…… 這題的「淹沒格數」隨水位單調增加，所以選二元搜尋。</li>
            <li><b>先寫出直覺的解，再找更好的</b>：Min-Heap 好想好寫；觀察結構之後，二元搜尋更快、更省空間。</li>
          </ul></div>`);
      } },

    /* 16 參考文獻 ------------------------------------------------------------ */
    { phase: 'phase-four', section: '07 · 參考文獻', title: '參考文獻',
      render(body) {
        add(body, `<div class="native-card abs" style="${box(60, 135, 1160)};padding:24px 30px"><ol class="ref-list">
          <li>LeetCode 378. Kth Smallest Element in a Sorted Matrix<a href="https://leetcode.com/problems/kth-smallest-element-in-a-sorted-matrix/" target="_blank" rel="noopener">https://leetcode.com/problems/kth-smallest-element-in-a-sorted-matrix/</a></li>
          <li>Python 官方文件 <code>heapq</code> — Heap queue algorithm<a href="https://docs.python.org/3/library/heapq.html" target="_blank" rel="noopener">https://docs.python.org/3/library/heapq.html</a></li>
          <li>Cormen, Leiserson, Rivest, Stein, <i>Introduction to Algorithms</i>, 4th ed., MIT Press, 2022 — Ch. 6 Heapsort（二元堆積）</li>
        </ol></div>`);
      } }
  ];

  window.SLIDES = SLIDES;
  window.SlideKit = { makeGrid, drawStair, pyCode };
})();
