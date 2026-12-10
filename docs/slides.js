/* 投影片內容。每張投影片：{ phase, section, title, render(body) }。
   phase：phase-one 題目與觀念（紫）／phase-two 方法 1（桃紅）／phase-three 方法 2、比較與結論（綠）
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

  /** 在格子上畫出水面邊界（階梯） */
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
  function player(stepFn, ms = 650) {
    let t = null;
    const api = {
      get on() { return !!t; },
      start() { if (t) return; t = setInterval(() => { if (!stepFn()) api.stop(); }, ms); api.onchange && api.onchange(); },
      stop() { clearInterval(t); t = null; api.onchange && api.onchange(); },
      toggle() { t ? api.stop() : api.start(); }
    };
    onLeave(() => clearInterval(t));
    return api;
  }

  /* ---------- 3D 地形（canvas） ---------- */
  function terrain(canvas, opts) {
    const W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d');
    const view = { th: 225 * Math.PI / 180, tilt: 0.56 };
    const n = M.length, half = n / 2, maxV = 46;
    const s = W / 15.2, hs = H / 2.5 / maxV, ox = W / 2, oy = H * 0.54;
    let level = opts.level;
    function P(x, y, z) {
      const dx = x - half, dy = y - half, c = Math.cos(view.th), sn = Math.sin(view.th);
      const xr = dx * c - dy * sn, yr = dx * sn + dy * c;
      return { X: ox + xr * s, Y: oy + yr * s * view.tilt - z * hs * (1 - view.tilt * 0.35), d: yr };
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
    function prism(x, y, z0, z1, base) {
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
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      // 地板
      poly([P(0, 0, 0), P(n, 0, 0), P(n, n, 0), P(0, n, 0)], '#eef2f7', '#cdd6e2');
      const bars = [];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) bars.push({ i, j, h: M[i][j], d: P(j + 0.5, i + 0.5, 0).d });
      bars.sort((a, b) => a.d - b.d);
      const v = level;
      bars.forEach((b) => prism(b.j, b.i, 0, Math.min(b.h, v), b.h <= v ? '#2f7be0' : '#b99a6a'));
      if (v > 0) poly([P(0, 0, v), P(n, 0, v), P(n, n, v), P(0, n, v)], 'rgba(90,175,240,.30)', 'rgba(33,96,192,.55)');
      bars.forEach((b) => { if (b.h > v) prism(b.j, b.i, Math.max(v, 0), b.h, '#dcb983'); });
      // 軸標
      ctx.fillStyle = '#60708a'; ctx.font = `${Math.round(W / 46)}px "Microsoft JhengHei",sans-serif`; ctx.textAlign = 'center';
      for (let k = 0; k < n; k++) {
        const a = P(k + 0.5, -0.55, 0), b = P(-0.55, k + 0.5, 0);
        ctx.fillText(k, a.X, a.Y + 6); ctx.fillText(k, b.X, b.Y + 6);
      }
      const ja = P(n / 2, -1.5, 0), ia = P(-1.5, n / 2, 0);
      ctx.font = `bold ${Math.round(W / 42)}px "Microsoft JhengHei",sans-serif`;
      ctx.fillText('欄 j', ja.X, ja.Y + 6); ctx.fillText('列 i', ia.X, ia.Y + 6);
    }
    // 拖曳旋轉
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, th: view.th, tilt: view.tilt }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      view.th = drag.th - (e.clientX - drag.x) * 0.01;
      view.tilt = Math.max(0.25, Math.min(0.9, drag.tilt + (e.clientY - drag.y) * 0.004));
      draw();
    });
    canvas.addEventListener('pointerup', () => { drag = null; });
    draw();
    return { set(v) { level = v; draw(); }, reset() { view.th = 225 * Math.PI / 180; view.tilt = 0.56; draw(); } };
  }

  /* ---------- count(v) 階梯函數圖 ---------- */
  function countChart(svg, W, H, k) {
    const pad = { l: 56, r: 18, t: 18, b: 46 };
    const vMax = 46, cMax = 64;
    const X = (v) => pad.l + (v / vMax) * (W - pad.l - pad.r);
    const Y = (c) => H - pad.b - (c / cMax) * (H - pad.t - pad.b);
    let d = `M ${X(0)} ${Y(0)}`, prev = 0;
    for (let v = 1; v <= vMax; v++) { const c = count(M, v); d += ` H ${X(v)}`; if (c !== prev) d += ` V ${Y(c)}`; prev = c; }
    const ans = SORTED[k - 1];
    let grid = '';
    for (let c = 0; c <= 64; c += 16) grid += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(c)}" y2="${Y(c)}" stroke="#e6ecf3"/><text x="${pad.l - 10}" y="${Y(c) + 5}" text-anchor="end" font-size="14" fill="#60708a">${c}</text>`;
    for (let v = 0; v <= 45; v += 5) grid += `<text x="${X(v)}" y="${H - pad.b + 22}" text-anchor="middle" font-size="14" fill="#60708a">${v}</text>`;
    svg.innerHTML = `${grid}
      <rect x="${X(ans)}" y="${pad.t}" width="${W - pad.r - X(ans)}" height="${Y(0) - pad.t}" fill="#e9f7f5"/>
      <path d="${d}" fill="none" stroke="#2f7be0" stroke-width="3.5"/>
      <line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(k)}" y2="${Y(k)}" stroke="#f39a42" stroke-width="2.5" stroke-dasharray="7 5"/>
      <text x="${W - pad.r - 4}" y="${Y(k) - 8}" text-anchor="end" font-size="16" font-weight="700" fill="#c26a12">k = ${k}</text>
      <line x1="${X(ans)}" x2="${X(ans)}" y1="${pad.t}" y2="${Y(0)}" stroke="#0b9d98" stroke-width="2.5" stroke-dasharray="4 4"/>
      <circle cx="${X(ans)}" cy="${Y(count(M, ans))}" r="7" fill="#0b9d98" stroke="#fff" stroke-width="2"/>
      <text x="${X(ans) + 10}" y="${pad.t + 18}" font-size="16" font-weight="800" fill="#087e79">最低水位 v = ${ans}</text>
      <line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(0)}" y2="${Y(0)}" stroke="#94a3b8"/>
      <line x1="${pad.l}" x2="${pad.l}" y1="${pad.t}" y2="${Y(0)}" stroke="#94a3b8"/>
      <text x="${(W + pad.l) / 2}" y="${H - 6}" text-anchor="middle" font-size="15" fill="#3c4d6b" font-weight="700">水位 v</text>
      <text x="16" y="${(H - pad.b) / 2}" text-anchor="middle" font-size="15" fill="#3c4d6b" font-weight="700" transform="rotate(-90 16 ${(H - pad.b) / 2})">count(v)</text>`;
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
        add(body, `<p class="cover-sub">把矩陣想成一片 3D 地形、往裡面放水：<br>「第 k 小」就是「讓淹沒格數 ≥ k 的最低水位」。</p>`);
        add(body, `<div class="cover-meta"><span class="lc">LeetCode 378</span><span class="tag">Medium</span><span>二分搜尋</span><span>Min-Heap</span><span>報告人：＿＿＿＿</span></div>`);
        const g = makeGrid(M, { c: 46, g: 5, axes: false });
        g.style.position = 'absolute'; g.style.left = '770px'; g.style.top = '160px';
        body.appendChild(g);
        add(body, `<p class="cover-cap">滑過格子：比它小或相等的格子會一起亮起來</p>`);
        g.each((el, i, j, v) => {
          el.addEventListener('mouseenter', () => g.each((e2, a, b, w) => e2.className = 'mcell' + (w < v ? ' wet' : w === v ? ' eq' : '')));
          el.addEventListener('mouseleave', () => g.each((e2) => e2.className = 'mcell'));
        });
      } },

    /* 2 題目 ---------------------------------------------------------------- */
    { phase: 'phase-one', section: '01 · 題目介紹', title: '題目：在列、欄都排序好的矩陣裡找第 k 小',
      source: '來源：LeetCode 378. Kth Smallest Element in a Sorted Matrix',
      render(body) {
        add(body, `<p class="native-lead">給一個 <b>n × n</b> 矩陣 <code>matrix</code>，<b>每一列、每一欄都由小到大排序</b>，回傳整個矩陣中<b>第 k 小</b>的元素。</p>`);
        const ex = add(body, `<div class="native-card abs" style="${box(60, 172, 540, 400)}">
          <h2>範例　<span style="font-weight:500;color:#60708a">k = 8</span></h2>
          <div class="ex-grid" style="position:absolute;left:24px;top:64px"></div>
          <div style="position:absolute;left:262px;top:72px;width:255px">
            <p style="color:#60708a">排序後</p>
            <div class="strip ex-strip" style="margin:8px 0 14px"></div>
            <p>第 8 小 → <span class="hl-gold" style="font-size:30px">13</span></p>
            <p class="dup" style="margin-top:10px;color:#60708a;font-size:16px">13 出現兩次，第 7、第 8 小都是 13</p>
          </div>
          <p style="position:absolute;left:24px;bottom:18px;width:490px;color:#52637c;font-size:16px">點格子可以改 k：看第 k 小是誰</p>
        </div>`);
        const ex3 = [[1, 5, 9], [10, 11, 13], [12, 13, 15]];
        const s3 = ex3.flat().sort((a, b) => a - b);
        const g = makeGrid(ex3, { c: 66, g: 6, axes: false });
        ex.querySelector('.ex-grid').appendChild(g);
        const strip = ex.querySelector('.ex-strip');
        const setK = (k) => {
          const ans = s3[k - 1];
          strip.innerHTML = s3.map((v, i) => `<span class="${v < ans ? 'lt' : v === ans ? 'eq' : ''}${i === k - 1 ? ' k' : ''}">${v}</span>`).join('');
          ex.querySelector('h2 span').textContent = `k = ${k}`;
          ex.querySelector('.hl-gold').textContent = ans;
          ex.querySelector('.hl-gold').parentElement.firstChild.textContent = `第 ${k} 小 → `;
          const ranks = s3.map((v, i) => v === ans ? i + 1 : 0).filter(Boolean);
          ex.querySelector('.dup').textContent = ranks.length > 1 ? `${ans} 出現 ${ranks.length} 次，第 ${ranks.join('、')} 小都是 ${ans}` : `${ans} 只出現一次`;
          g.each((el, i, j, v) => el.className = 'mcell' + (v < ans ? ' wet' : v === ans ? ' eq' : ''));
        };
        g.each((el, i, j, v) => { el.style.cursor = 'pointer'; el.addEventListener('click', () => setK(s3.lastIndexOf(v) + 1)); });
        setK(8);

        add(body, `<div class="native-card abs" style="${box(630, 172, 590, 200)}">
          <h2>限制條件</h2>
          <table class="tbl" style="font-size:17px">
            <tr><th>項目</th><th>範圍</th></tr>
            <tr><td>n</td><td>1 ≤ n ≤ <b>300</b></td></tr>
            <tr><td>matrix[i][j]</td><td>−10⁹ ≤ 值 ≤ 10⁹</td></tr>
            <tr><td>k</td><td>1 ≤ k ≤ n²</td></tr>
          </table></div>`);
        add(body, `<div class="native-card abs tone-gold" data-lab="duplicates" style="${box(630, 388, 285, 184)}">
          <h2>重複的數字也要算</h2><p>第 k 小是「排序後第 k 個」，不是「第 k 個不同的數」。</p></div>`);
        add(body, `<div class="native-card abs tone-red" data-lab="naive" style="${box(935, 388, 285, 184)}">
          <h2>空間要優於 O(n²)</h2><p>不能把整個矩陣攤平再排序。</p></div>`);
        add(body, `<div class="takeaway" style="top:594px">直覺做法「攤平 + 排序」：時間 O(n² log n)、空間 <b class="hl-red">O(n²)</b> → 不符合要求。要善用「列、欄都排好序」。</div>`);
      } },

    /* 3 8×8 範例 ------------------------------------------------------------- */
    { phase: 'phase-one', section: '02 · 實例說明', title: '8×8 範例：k = 20 的答案是 15',
      render(body) {
        const g = makeGrid(M, { c: 50, g: 5 });
        g.style.position = 'absolute'; g.style.left = '110px'; g.style.top = '182px';
        body.appendChild(g);
        const panel = add(body, `<div class="native-card abs" style="${box(600, 140, 620, 470)}">
          <div class="ctrl"><label for="k3">k</label><input id="k3" type="range" min="1" max="64" value="20"><output>20</output></div>
          <div style="display:flex;align-items:baseline;gap:16px;margin:14px 0 4px">
            <span style="font-size:var(--fs-body);color:#3c4d6b">第 <b class="kk">20</b> 小 =</span><span class="ans" style="font-size:54px;font-weight:800;color:#a37812;line-height:1">15</span>
          </div>
          <p class="note" style="color:#52637c;min-height:52px"></p>
          <p style="margin:12px 0 8px;font-size:var(--fs-label);color:#60708a">全部 64 個數排序後：</p>
          <div class="strip"></div>
          <div class="legend" style="margin-top:14px"><span><i style="background:#2f7be0"></i>比答案小</span><span><i style="background:#f6c445"></i>等於答案</span><span><i style="background:#fff;outline:3px solid #f39a42"></i>第 k 個位置</span></div>
        </div>`);
        const strip = panel.querySelector('.strip'), out = panel.querySelector('output'), inp = panel.querySelector('input');
        function upd() {
          const k = +inp.value, ans = SORTED[k - 1];
          out.textContent = k; panel.querySelector('.kk').textContent = k; panel.querySelector('.ans').textContent = ans;
          const first = SORTED.indexOf(ans) + 1, last = SORTED.lastIndexOf(ans) + 1, less = first - 1;
          panel.querySelector('.note').innerHTML = (last > first
            ? `<b>${ans}</b> 出現 ${last - first + 1} 次，占第 ${first}–${last} 小。`
            : `<b>${ans}</b> 只出現 1 次。`) + ` 比 ${ans} 小的有 ${less} 個 <span style="color:#60708a">(&lt; k)</span>，≤ ${ans} 的有 ${last} 個 <span style="color:#60708a">(≥ k)</span>。`;
          strip.innerHTML = SORTED.map((v, i) => `<span class="${v < ans ? 'lt' : v === ans ? 'eq' : ''}${i === k - 1 ? ' k' : ''}">${v}</span>`).join('');
          g.each((el, i, j, v) => el.className = 'mcell' + (v < ans ? ' wet' : v === ans ? ' eq' : ''));
        }
        inp.addEventListener('input', upd); upd();
        add(body, `<div class="takeaway" style="top:626px">矩陣裡有 <b>4 個 15</b>，涵蓋第 20–23 小：剛好說明「重複的數字也要算」。</div>`);
      } },

    /* 4 3D 地形 -------------------------------------------------------------- */
    { phase: 'phase-one', section: '03 · 換個角度', title: '把矩陣變成 3D 地形，再往裡面放水',
      render(body) {
        const cv = add(body, `<canvas width="1440" height="1080" style="position:absolute;${box(40, 112, 720, 540)};cursor:grab;touch-action:none"></canvas>`);
        const panel = add(body, `<div class="abs" style="${box(790, 130, 430)}">
          <div class="native-card">
            <div class="ctrl"><label for="w4">水位 v</label><input id="w4" type="range" min="0" max="46" value="15"><output>15</output></div>
            <div style="display:flex;align-items:baseline;gap:12px;margin-top:12px"><span style="font-size:var(--fs-body)">淹沒格數</span>
              <span class="cnt" style="font-size:52px;font-weight:800;color:#2160c0;line-height:1">23</span><span style="color:#60708a">/ 64</span></div>
            <div class="btn-row" style="margin-top:12px">${[10, 14, 15, 25].map((v) => `<button class="chip-btn" data-v="${v}">v = ${v}</button>`).join('')}<button class="chip-btn" data-reset>重設視角</button></div>
          </div>
          <div class="native-card tone-blue" data-lab="terrain" style="margin-top:14px">
            <h2>被水淹沒的格子 = 所有 ≤ v 的數字</h2>
            <p>格子的數值當成高度：左上角最低、右下角最高，像一片斜坡。</p></div>
          <div class="native-card tone-teal" style="margin-top:14px"><h2>所以問題可以換成：</h2>
            <p>找出<b>最低的水位 v</b>，讓淹沒格數 ≥ k。</p></div>
          <p class="status" style="margin-top:10px">🖱 在左邊拖曳可以旋轉地形</p>
        </div>`);
        const t = terrain(cv, { level: 15 });
        const inp = panel.querySelector('input');
        const upd = () => { const v = +inp.value; panel.querySelector('output').textContent = v; panel.querySelector('.cnt').textContent = count(M, v); t.set(v);
          panel.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', +b.dataset.v === v)); };
        inp.addEventListener('input', upd);
        panel.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => { inp.value = b.dataset.v; upd(); }));
        panel.querySelector('[data-reset]').addEventListener('click', () => t.reset());
        upd();
      } },

    /* 5 問題轉換 ------------------------------------------------------------- */
    { phase: 'phase-one', section: '03 · 換個角度', title: '問題轉換：找最低的水位 v，讓 count(v) ≥ k',
      render(body) {
        add(body, `<p class="native-lead">水位越高、淹沒的格子只會越多：count(v) 是<b>非遞減</b>的階梯函數，所以可以對水位做<b>二分搜尋</b>。</p>`);
        const svg = add(body, `<svg class="abs" style="${box(50, 168, 700, 440)}" viewBox="0 0 700 440"></svg>`);
        const panel = add(body, `<div class="abs" style="${box(780, 168, 440)}">
          <div class="native-card"><div class="ctrl"><label for="k5">k</label><input id="k5" type="range" min="1" max="64" value="20"><output>20</output></div></div>
          <div class="native-card" style="margin-top:12px;padding:10px 14px">
            <table class="tbl"><thead><tr><th>水位 v</th><th>淹沒格數 count(v)</th><th>≥ k ？</th></tr></thead><tbody></tbody></table></div>
          <div class="native-card tone-purple" data-lab="monotone" style="margin-top:12px">
            <h2>為什麼可以二分？</h2><p>v 變大 → count(v) 不會變小。<br>「count(v) ≥ k」對 v 來說是 <b>否…否、是…是</b>。</p></div>
        </div>`);
        const inp = panel.querySelector('input');
        const upd = () => {
          const k = +inp.value, ans = SORTED[k - 1];
          panel.querySelector('output').textContent = k;
          countChart(svg, 700, 440, k);
          const vs = [...new Set([10, ans - 1, ans, 25].filter((v) => v >= 1))].sort((a, b) => a - b);
          panel.querySelector('tbody').innerHTML = vs.map((v) => { const c = count(M, v), ok = c >= k;
            return `<tr class="${v === ans ? 'ans' : ''}"><td>${v}</td><td>${c}</td><td class="${ok ? 'go-down' : 'go-up'}">${ok ? '是' : '否'}</td></tr>`; }).join('');
        };
        inp.addEventListener('input', upd); upd();
        add(body, `<div class="takeaway" style="top:626px">水位 14 只淹到 19 格，不夠 20；水位 15 淹到 23 格，夠了 → <b>答案是 15</b>。</div>`);
      } },

    /* 6 階梯 ----------------------------------------------------------------- */
    { phase: 'phase-one', section: '04 · 關鍵觀察', title: '發現：水面的邊界一定是「階梯」',
      render(body) {
        const g = makeGrid(M, { c: 50, g: 5 });
        g.style.position = 'absolute'; g.style.left = '110px'; g.style.top = '182px';
        body.appendChild(g);
        const panel = add(body, `<div class="abs" style="${box(600, 140, 620)}">
          <div class="native-card"><div class="ctrl"><label for="w6">水位 v</label><input id="w6" type="range" min="0" max="46" value="15"><output>15</output></div>
            <p style="margin-top:10px;font-size:var(--fs-label);color:#60708a">每一欄被淹的格數（由上往下）</p>
            <div class="hrow" style="display:grid;grid-template-columns:repeat(8,1fr);gap:6px;margin-top:6px"></div></div>
          <div class="native-card tone-purple" data-lab="staircase" style="margin-top:14px">
            <h2>如果某一格被淹，它左邊和上面的格子一定也被淹</h2>
            <p>因為往左、往上數值只會變小。所以淹沒區一定是<b>從左上角長出來的階梯</b>，每一欄被淹的是最上面連續的一段。</p></div>
          <div class="native-card tone-teal" style="margin-top:14px">
            <h2>不必檢查 64 格</h2><p>只要<b>沿著階梯的邊緣走一次</b>，就能算出淹沒格數。</p></div>
        </div>`);
        const inp = panel.querySelector('input');
        const upd = () => {
          const v = +inp.value, hs = columnHeights(M, v);
          panel.querySelector('output').textContent = v;
          g.each((el, i, j, x) => el.className = 'mcell' + (x <= v ? ' wet' : ''));
          drawStair(g, hs);
          panel.querySelector('.hrow').innerHTML = hs.map((h, j) => `<div style="text-align:center;padding:6px 0;border-radius:8px;background:#eaf1ff;font-weight:800;color:#2160c0;font-size:20px">${h}<small style="display:block;font-size:12px;color:#60708a;font-weight:500">欄 ${j}</small></div>`).join('');
        };
        inp.addEventListener('input', upd); upd();
        add(body, `<div class="takeaway" style="top:626px">橘色線就是水面邊界：只會<b>往右、往上</b>，所以從左下角出發，最多走 <b>2n − 1</b> 步。</div>`);
      } },

    /* 7 走階梯 --------------------------------------------------------------- */
    { phase: 'phase-two', section: '05 · 方法 1：count(v)', title: '走階梯：O(n) 算出 ≤ v 的個數',
      render(body) {
        const g = makeGrid(M, { c: 50, g: 5 });
        g.style.position = 'absolute'; g.style.left = '110px'; g.style.top = '182px';
        body.appendChild(g);
        const panel = add(body, `<div class="abs" style="${box(600, 130, 620)}">
          <div class="native-card">
            <div class="ctrl"><label for="w7">水位 v</label><input id="w7" type="range" min="0" max="46" value="15"><output>15</output></div>
            <div class="btn-row" style="margin-top:12px"><button class="btn primary" data-a="step">下一步 →</button><button class="btn" data-a="play">▶ 自動播放</button><button class="btn" data-a="all">直接跑完</button><button class="btn" data-a="reset">重設</button></div>
          </div>
          <div class="native-card" style="margin-top:12px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;text-align:center">
            <div><p style="color:#60708a;font-size:15px">目前位置 (i, j)</p><span class="big pos">(7, 0)</span></div>
            <div><p style="color:#60708a;font-size:15px">已走步數</p><span class="big st">0</span></div>
            <div><p style="color:#60708a;font-size:15px">累計 c</p><span class="big cc" style="color:#2160c0">0</span></div>
          </div>
          <div class="native-card log" style="margin-top:12px;height:146px;overflow:auto;padding:10px 16px;font-size:16px;line-height:1.65"></div>
          <div class="native-card tone-teal" data-lab="walk" style="margin-top:12px;padding:12px 18px">
            <p><b>≤ v</b>：這一欄 0..i 全淹，<b>c += i + 1</b>，<span class="hl-water">往右</span>　<b>&gt; v</b>：<span class="hl-red">往上</span></p></div>
        </div>`);
        const inp = panel.querySelector('input'), log = panel.querySelector('.log');
        let steps = [], k = 0;
        const pl = player(() => step(), 600);
        const playBtn = panel.querySelector('[data-a=play]');
        pl.onchange = () => { playBtn.textContent = pl.on ? '⏸ 暫停' : '▶ 自動播放'; };
        function reset() {
          pl.stop();
          const v = +inp.value; panel.querySelector('output').textContent = v;
          steps = walkSteps(M, v); k = 0;
          g.each((el) => el.className = 'mcell dim'); g.cells[N - 1][0].classList.add('cur'); g.svg.innerHTML = '';
          log.innerHTML = `<span style="color:#60708a">從左下角 (7, 0) 出發。按「下一步」開始。</span>`;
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
            log.insertAdjacentHTML('beforeend', `<div class="hl-teal">走出矩陣：共 ${k} 步（≤ 2n − 1 = 15），count(${v}) = ${s.c}</div>`);
            drawStair(g, columnHeights(M, v));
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

    /* 8 方法 1 程式碼 ---------------------------------------------------------- */
    { phase: 'phase-two', section: '06 · 方法 1：演算法', title: '方法 1：二分搜尋水位 + 走階梯',
      render(body) {
        const code = add(body, `<div class="abs" style="${box(60, 122, 720)}">${pyCode(`
class Solution:
    def kthSmallest(self, matrix, k):
        n = len(matrix)

        def count(val):              # 走階梯：算 ≤ val 的個數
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
        for i in range(50):          # 二分搜尋水位
            mid = (low + high) // 2
            if count(mid) >= k:
                high = mid
            else:
                low = mid + 1
        return mid`, { size: 15 })}</div>`);
        add(body, `<div class="abs" style="${box(810, 122, 410)};display:grid;gap:12px">
          <div class="native-card tone-blue" data-lines="5-14" data-lab="walk"><h2>count(val)　<small style="color:#60708a;font-weight:500">第 5–14 行</small></h2><p>從左下角走階梯，最多 2n − 1 步 → <b>O(n)</b></p></div>
          <div class="native-card tone-purple" data-lines="16" data-lab="monotone"><h2>水位範圍　<small style="color:#60708a;font-weight:500">第 16 行</small></h2><p>最低是左上角、最高是右下角</p></div>
          <div class="native-card tone-gold" data-lines="17-22" data-lab="loop50"><h2>固定跑 50 次　<small style="color:#60708a;font-weight:500">第 17–22 行</small></h2><p>夠了 → 水位往下調；不夠 → 往上調。R ≤ 2×10⁹ 時 31 次就收斂</p></div>
          <div class="native-card tone-green" data-lines="23" data-lab="answer-in-matrix"><h2>回傳 mid　<small style="color:#60708a;font-weight:500">第 23 行</small></h2><p>收斂後 low = high = mid，而且它一定是矩陣裡的數</p></div>
        </div>`);
        linkLines(body, code);
        add(body, `<p class="status abs" style="${box(810, 655, 410)}">滑過右側卡片會標出對應的程式碼行</p>`);
      } },

    /* 9 二分搜尋追蹤 ---------------------------------------------------------- */
    { phase: 'phase-two', section: '06 · 方法 1：範例追蹤', title: '二分搜尋追蹤：每一輪把水位範圍砍一半',
      render(body) {
        const svg = add(body, `<svg class="abs" style="${box(60, 118, 1160, 104)}" viewBox="0 0 1160 104"></svg>`);
        const tcard = add(body, `<div class="native-card abs" style="${box(60, 236, 700, 372)};padding:10px 16px">
          <table class="tbl"><thead><tr><th>輪</th><th>low</th><th>high</th><th>mid（水位）</th><th>count(mid)</th><th>判斷</th></tr></thead><tbody></tbody></table></div>`);
        const panel = add(body, `<div class="abs" style="${box(790, 236, 430)}">
          <div class="native-card"><div class="ctrl"><label for="k9">k</label><input id="k9" type="range" min="1" max="64" value="20"><output>20</output></div>
            <div class="btn-row" style="margin-top:12px"><button class="btn primary" data-a="step">下一輪 →</button><button class="btn" data-a="all">全部</button><button class="btn" data-a="reset">重設</button></div></div>
          <div class="native-card tone-teal" style="margin-top:12px"><h2>規則</h2>
            <p><span class="hl-water">count ≥ k</span>：夠了 → high = mid</p>
            <p><span class="hl-red">count &lt; k</span>：不夠 → low = mid + 1</p></div>
          <div class="native-card tone-gold res" style="margin-top:12px"><h2>結果</h2><p class="rtext">按「下一輪」開始</p></div>
        </div>`);
        const inp = panel.querySelector('input'), tb = tcard.querySelector('tbody');
        let tr, k = 0;
        const X = (v) => 30 + (v - 1) / 44 * 1100;
        function line(row) {
          const lo = row ? row.low : 1, hi = row ? row.high : 45;
          let ticks = '';
          for (let v = 1; v <= 45; v++) ticks += `<line x1="${X(v)}" x2="${X(v)}" y1="58" y2="${v % 5 === 0 || v === 1 ? 68 : 63}" stroke="#94a3b8"/>${v % 5 === 0 || v === 1 ? `<text x="${X(v)}" y="86" font-size="14" fill="#60708a" text-anchor="middle">${v}</text>` : ''}`;
          const ans = SORTED[+inp.value - 1];
          svg.innerHTML = `<line x1="${X(1)}" x2="${X(45)}" y1="58" y2="58" stroke="#94a3b8" stroke-width="2"/>${ticks}
            <rect x="${X(lo) - 8}" y="40" width="${X(hi) - X(lo) + 16}" height="18" rx="6" fill="#0b9d98" opacity=".25"/>
            <text x="${X(lo)}" y="32" font-size="15" font-weight="800" fill="#087e79" text-anchor="middle">low ${lo}</text>
            <text x="${X(hi)}" y="${lo === hi ? 104 : 32}" font-size="15" font-weight="800" fill="#087e79" text-anchor="middle">${lo === hi ? '' : 'high ' + hi}</text>
            ${row && row.mid != null ? `<path d="M ${X(row.mid)} 60 l -8 -18 h 16 z" fill="#f39a42"/><text x="${X(row.mid)}" y="102" font-size="15" font-weight="800" fill="#c26a12" text-anchor="middle">mid ${row.mid}</text>` : ''}
            <circle cx="${X(ans)}" cy="58" r="4" fill="#a37812"/>`;
        }
        function reset() {
          const kk = +inp.value; panel.querySelector('output').textContent = kk;
          tr = binaryTrace(M, kk); k = 0; tb.innerHTML = '';
          panel.querySelector('.rtext').textContent = '按「下一輪」開始'; line(null);
        }
        function step() {
          if (k >= tr.rows.length) return false;
          const r = tr.rows[k++];
          if (r.go === 'done') {
            tb.insertAdjacentHTML('beforeend', `<tr class="ans new"><td>—</td><td>${r.low}</td><td>${r.high}</td><td colspan="3">收斂，答案是 ${r.low}</td></tr>`);
            panel.querySelector('.rtext').innerHTML = `<span style="font-size:30px;font-weight:800;color:#a37812">${r.low}</span>　${k - 1} 輪收斂（固定跑 50 輪也不影響）`;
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
        reset();
        add(body, `<div class="takeaway" style="top:626px">8×8、k = 20：只要 <b>5 輪</b>，每輪走一次階梯（≤ 15 步）。</div>`);
      } },

    /* 10 方法 1 分析 ---------------------------------------------------------- */
    { phase: 'phase-two', section: '07 · 方法 1：演算法分析', title: '方法 1 的正確性與複雜度',
      render(body) {
        add(body, `<div class="abs" style="${box(60, 125, 560)};display:grid;gap:14px">
          <div class="native-card tone-purple" data-lab="monotone"><h2>① count(v) 非遞減 → 二分搜尋找得到「最低的 v」</h2>
            <p>不變量：答案永遠在 [low, high] 之內。每輪範圍砍一半，最後 low = high。</p></div>
          <div class="native-card tone-green" data-lab="answer-in-matrix"><h2>② 找到的 v 一定是矩陣裡的數</h2>
            <p>count(v) ≥ k 但 count(v − 1) &lt; k，代表一定有格子的值剛好是 v。</p></div>
          <div class="native-card tone-blue" data-lab="walk"><h2>③ 走階梯不會漏算</h2>
            <p>每一欄被淹的是最上面一段，走到該欄時 i 就是那一段的底，一次加 i + 1。</p></div>
        </div>`);
        add(body, `<div class="native-card abs" data-lab="complexity" style="${box(650, 125, 570, 380)}">
          <h2>複雜度（R = max − min，數值範圍）</h2>
          <table class="tbl" style="margin-top:6px">
            <tr><th></th><th>分析</th><th>結果</th></tr>
            <tr><td><code>count()</code></td><td>最多 2n − 1 步</td><td><b>O(n)</b></td></tr>
            <tr><td>二分次數</td><td>log₂R；R ≤ 2×10⁹ → 約 31 次<br><small style="color:#60708a">程式寫固定 50 次</small></td><td><b>O(log R)</b></td></tr>
            <tr><td>時間</td><td>每輪一次 count()</td><td class="hl-teal" style="font-size:22px">O(n log R)</td></tr>
            <tr><td>空間</td><td>只用了幾個變數</td><td class="hl-teal" style="font-size:22px">O(1)</td></tr>
          </table></div>`);
        add(body, `<div class="native-card abs tone-gold" style="${box(650, 520, 570, 88)}"><p>n = 300：50 輪 × 約 600 步 ≈ <b>3 萬步</b>，與 k 無關。</p></div>`);
        add(body, `<div class="takeaway" style="top:626px">log R 最多約 31，所以實際上<b>幾乎是線性</b>成長；而且空間 O(1) 遠優於題目要求的 O(n²)。</div>`);
      } },

    /* 11 方法 2 想法 ---------------------------------------------------------- */
    { phase: 'phase-three', section: '08 · 方法 2：Min-Heap', title: '方法 2：把 n 列當成 n 條排好序的串列來合併',
      render(body) {
        add(body, `<div class="abs" style="${box(60, 125, 520)};display:grid;gap:12px">
          <div class="native-card tone-teal"><h2>① 每一列的第一個元素放進 min-heap</h2><p>heap 裡放 (值, (列, 欄))</p></div>
          <div class="native-card tone-teal"><h2>② 重複 k 次</h2><p>取出最小的元素，再把<b>它同一列的下一個</b>放進 heap</p></div>
          <div class="native-card tone-teal"><h2>③ 第 k 次取出的就是答案</h2><p>取出順序剛好就是由小到大</p></div>
          <div class="native-card tone-blue" data-lab="heap"><h2>用水位來想</h2><p>heap 像是<b>一格一格把水位往上抬</b>：每次只多淹一格，淹到第 k 格就停。</p></div>
        </div>`);
        add(body, `<div class="abs" style="${box(610, 125, 610)}">${pyCode(`
class Solution:
    def kthSmallest(self, matrix, k):
        n = len(matrix)
        minHeap = [(lst[0], (i, 0))
                   for i, lst in enumerate(matrix)]
        heapq.heapify(minHeap)
        for _ in range(k):
            val, (i, j) = heapq.heappop(minHeap)
            j += 1
            if j < n:
                heapq.heappush(minHeap,
                               (matrix[i][j], (i, j)))
        return val`, { size: 15 })}</div>`);
        const rows = add(body, `<div class="native-card abs" style="${box(610, 494, 610, 116)};padding:12px 16px"><p style="font-size:15px;color:#60708a;margin-bottom:6px">8 列 = 8 條排好序的串列（金色 = 一開始放進 heap 的頭）</p><div class="mini"></div></div>`);
        rows.querySelector('.mini').innerHTML = `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:4px 18px;font:14px/1.35 Consolas,monospace">${M.map((r, i) => `<div><span style="color:#60708a">列${i}</span> <b style="background:#f6c445;padding:0 4px;border-radius:4px">${r[0]}</b> → ${r.slice(1, 5).join(' → ')} …</div>`).join('')}</div>`;
        add(body, `<div class="takeaway" style="top:626px">這就是「合併 k 條排序串列」：heap 大小固定 ≤ n，每次 pop / push 都是 <b>O(log n)</b>。</div>`);
      } },

    /* 12 Heap 模擬 ----------------------------------------------------------- */
    { phase: 'phase-three', section: '08 · 方法 2：範例模擬', title: 'Heap 模擬：一格一格把水位往上抬',
      render(body) {
        const g = makeGrid(M, { c: 40, g: 4 });
        g.style.position = 'absolute'; g.style.left = '90px'; g.style.top = '170px';
        body.appendChild(g);
        add(body, `<div class="legend abs" style="${box(60, 540, 400)}"><span><i style="background:#2f7be0"></i>已取出</span><span><i style="background:#fff3cd;border-color:#c99a27"></i>在 heap 裡</span><span><i style="background:#fff;outline:3px solid #f39a42"></i>剛取出</span></div>`);
        const tree = add(body, `<div class="native-card abs" style="${box(470, 125, 400, 410)};padding:10px"><p style="font-size:15px;color:#60708a;text-align:center">min-heap（大小 ≤ n = 8）</p><svg class="heap-svg" viewBox="0 0 380 360" width="380" height="360"></svg></div>`);
        const panel = add(body, `<div class="abs" style="${box(890, 125, 330)}">
          <div class="native-card"><div class="ctrl"><label for="k12">k</label><input id="k12" type="range" min="1" max="64" value="20"><output>20</output></div>
            <div class="btn-row" style="margin-top:10px"><button class="btn primary" data-a="step">pop →</button><button class="btn" data-a="play">▶ 播放</button><button class="btn" data-a="all">全部</button><button class="btn" data-a="reset">重設</button></div></div>
          <div class="native-card" style="margin-top:12px"><p style="font-size:15px;color:#60708a">已取出 <b class="np">0</b> / k 個</p><div class="pop-list" style="margin-top:8px;max-height:146px;overflow:auto"></div></div>
          <div class="native-card tone-gold" style="margin-top:12px"><p class="msg">按「pop」開始</p></div>
        </div>`);
        const svg = tree.querySelector('svg'), inp = panel.querySelector('input');
        let heap, popped, last;
        const pl = player(() => step(), 450);
        const playBtn = panel.querySelector('[data-a=play]');
        pl.onchange = () => { playBtn.textContent = pl.on ? '⏸ 暫停' : '▶ 播放'; };
        function drawTree() {
          const a = heap.a, pos = [];
          for (let k = 0; k < a.length; k++) {
            const lv = Math.floor(Math.log2(k + 1)), idx = k - (2 ** lv - 1), cnt = 2 ** lv;
            pos.push({ x: 380 * (idx + 0.5) / cnt, y: 34 + lv * 92 });
          }
          let s = '';
          for (let k = 1; k < a.length; k++) { const p = pos[(k - 1) >> 1], c = pos[k]; s += `<line x1="${p.x}" y1="${p.y}" x2="${c.x}" y2="${c.y}" stroke="#c7d4e4" stroke-width="2"/>`; }
          a.forEach((e, k) => { const { x, y } = pos[k];
            s += `<g><circle cx="${x}" cy="${y}" r="27" fill="${k ? '#fff3cd' : '#f6c445'}" stroke="#c99a27" stroke-width="2"/>
              <text x="${x}" y="${y + 2}" text-anchor="middle" font-size="19" font-weight="800" fill="#3f2d00">${e[0]}</text>
              <text x="${x}" y="${y + 18}" text-anchor="middle" font-size="11" fill="#7a5a22">(${e[1]},${e[2]})</text></g>`; });
          if (!a.length) s = `<text x="190" y="180" text-anchor="middle" fill="#60708a">heap 空了</text>`;
          svg.innerHTML = s;
        }
        function paint() {
          const inH = new Set(heap.a.map((e) => e[1] + ',' + e[2])), pop = new Set(popped.map((e) => e[1] + ',' + e[2]));
          g.each((el, i, j) => { const key = i + ',' + j;
            el.className = 'mcell' + (pop.has(key) ? ' wet' : inH.has(key) ? ' inheap' : ' dim') + (last && last[1] === i && last[2] === j ? ' cur' : ''); });
          const k = +inp.value;
          panel.querySelector('.np').textContent = popped.length;
          panel.querySelector('.pop-list').innerHTML = popped.map((e, n) => `<span class="${n === popped.length - 1 ? 'last' : ''}">${e[0]}</span>`).join('');
          const pl2 = panel.querySelector('.pop-list'); pl2.scrollTop = pl2.scrollHeight;
          drawTree();
          if (popped.length === k) panel.querySelector('.msg').innerHTML = `第 ${k} 次取出 <b style="font-size:28px;color:#a37812">${last[0]}</b> → 答案`;
        }
        function reset() {
          pl.stop(); panel.querySelector('output').textContent = inp.value;
          heap = new MinHeap(M.map((r, i) => [r[0], i, 0])); popped = []; last = null;
          panel.querySelector('.msg').textContent = 'heapify：每一列的第一個元素進 heap'; paint();
        }
        function step() {
          const k = +inp.value;
          if (popped.length >= k) return false;
          last = heap.pop(); popped.push(last);
          const j = last[2] + 1;
          if (j < N) heap.push([M[last[1]][j], last[1], j]);
          panel.querySelector('.msg').innerHTML = `pop <b>${last[0]}</b>（列 ${last[1]}）${j < N ? `→ push 同一列下一個 <b>${M[last[1]][j]}</b>` : '→ 這一列已經走完'}`;
          paint();
          return popped.length < k;
        }
        inp.addEventListener('input', reset);
        panel.querySelector('[data-a=step]').addEventListener('click', () => { pl.stop(); step(); });
        playBtn.addEventListener('click', () => { if (popped.length >= +inp.value) reset(); pl.toggle(); });
        panel.querySelector('[data-a=all]').addEventListener('click', () => { pl.stop(); while (step()); });
        panel.querySelector('[data-a=reset]').addEventListener('click', reset);
        reset();
        add(body, `<div class="takeaway" style="top:626px">heap 裡永遠是每一列「下一個還沒取出」的元素 → 全部剩下的數中<b>最小的一定在 heap 頂端</b>。</div>`);
      } },

    /* 13 方法 2 分析 ---------------------------------------------------------- */
    { phase: 'phase-three', section: '09 · 方法 2：演算法分析', title: '方法 2 的複雜度：跟 k 有關',
      render(body) {
        add(body, `<div class="native-card abs" data-lab="complexity" style="${box(60, 125, 620, 340)}">
          <h2>複雜度</h2>
          <table class="tbl" style="margin-top:6px">
            <tr><th></th><th>分析</th><th>結果</th></tr>
            <tr><td>建立 heap</td><td>heapify n 個元素</td><td><b>O(n)</b></td></tr>
            <tr><td>k 次 pop / push</td><td>heap 大小 ≤ n，每次 O(log n)</td><td><b>O(k log n)</b></td></tr>
            <tr><td>時間</td><td>最壞 k = n²</td><td class="hl-teal" style="font-size:20px">O(n + k log n)<br><small>最壞 O(n² log n)</small></td></tr>
            <tr><td>空間</td><td>heap 裡最多 n 個元素</td><td class="hl-teal" style="font-size:22px">O(n)</td></tr>
          </table></div>`);
        add(body, `<div class="native-card abs tone-blue" data-lab="heap" style="${box(60, 480, 620, 128)}"><h2>正確性</h2><p>heap 頂端 = 所有還沒取出的數裡最小的；第 t 次 pop 出來的就是第 t 小。</p></div>`);
        const w = add(body, `<div class="native-card abs" style="${box(710, 125, 510, 483)}">
          <h2>兩種方法要做幾步？（n = 300）</h2>
          <div class="ctrl" style="margin-top:12px"><label for="k13">k</label><input id="k13" type="range" min="0" max="100" value="100"><output style="min-width:90px">90000</output></div>
          <div class="bars" style="margin-top:22px">
            <div class="bar-row"><span>方法 1 二分</span><i class="b1"></i><b class="v1"></b></div>
            <div class="bar-row"><span>方法 2 heap</span><i class="m2 b2"></i><b class="v2"></b></div>
          </div>
          <p class="cmp" style="margin-top:22px;font-size:var(--fs-body)"></p>
          <p style="margin-top:14px;color:#60708a;font-size:15px">方法 1：50 輪 × (2n − 1) 步；方法 2：k × log₂n（pop + push）</p>
        </div>`);
        const inp = w.querySelector('input');
        const upd = () => {
          const n = 300, t = +inp.value / 100, k = Math.max(1, Math.round(Math.pow(n * n, t)));
          w.querySelector('output').textContent = k.toLocaleString();
          const a = 50 * (2 * n - 1), b = Math.round(n + k * Math.log2(n));
          const mx = Math.max(a, b);
          w.querySelector('.b1').style.width = (a / mx * 100) + '%'; w.querySelector('.b2').style.width = (b / mx * 100) + '%';
          w.querySelector('.v1').textContent = a.toLocaleString(); w.querySelector('.v2').textContent = b.toLocaleString();
          w.querySelector('.cmp').innerHTML = b < a ? `k 小時 <b class="hl-teal">heap 比較省</b>（${(a / b).toFixed(1)} 倍）` : `k 大時 <b class="hl-teal">二分比較省</b>（${(b / a).toFixed(1)} 倍）`;
        };
        inp.addEventListener('input', upd); upd();
        add(body, `<div class="takeaway" style="top:626px">交叉點大約在 k ≈ 3,600：k 比這個小用 heap，k 比這個大用二分搜尋。</div>`);
      } },

    /* 14 LeetCode 成績 ------------------------------------------------------- */
    { phase: 'phase-three', section: '10 · 程式模擬與比較', title: 'LeetCode 實測：不用 heap 的方法 1 反而比較快',
      source: '截圖：LeetCode 提交結果（Python）',
      render(body) {
        add(body, `<div class="abs" style="${box(60, 118, 560)}"><p style="font-weight:750;color:#8b2d58;margin:0 0 6px;font-size:var(--fs-secondary)">方法 1：二分 + 階梯</p><img class="shot" src="assets/method1-score.jpg" alt="方法 1 LeetCode 成績：3 ms、22.80 MB"></div>`);
        add(body, `<div class="abs" style="${box(660, 118, 560)}"><p style="font-weight:750;color:#38602a;margin:0 0 6px;font-size:var(--fs-secondary)">方法 2：Heap</p><img class="shot" src="assets/method2-score.jpg" alt="方法 2 LeetCode 成績：26 ms、22.96 MB"></div>`);
        add(body, `<div class="native-card abs" data-lab="leetcode" style="${box(60, 452, 1160, 160)};padding:6px 16px">
          <table class="tbl">
            <tr><th></th><th>Runtime</th><th>Memory</th><th>時間複雜度</th><th>空間複雜度</th></tr>
            <tr><td><b>方法 1：二分 + 階梯</b></td><td class="hl-teal">3 ms（贏過 70.94%）</td><td class="hl-teal">22.80 MB（贏過 85.98%）</td><td>O(n log R)</td><td>O(1)</td></tr>
            <tr><td><b>方法 2：Heap</b></td><td>26 ms（贏過 28.71%）</td><td>22.96 MB（贏過 40.20%）</td><td>O(n + k log n)</td><td>O(n)</td></tr>
          </table></div>`);
        add(body, `<div class="takeaway" style="top:620px">Runtime 差約 <b>9 倍</b>；記憶體差不多，因為 heap 最多只多存 n = 300 個元素。</div>`);
      } },

    /* 15 瀏覽器實測 ---------------------------------------------------------- */
    { phase: 'phase-three', section: '10 · 程式模擬與比較', title: '自己跑一次：n 變大時誰比較快？',
      render(body) {
        const panel = add(body, `<div class="abs" style="${box(60, 118, 1160)};display:flex;gap:18px;align-items:center">
          <span style="font-size:var(--fs-secondary);font-weight:700">k =</span>
          <div class="btn-row">${[['n2', 'n²（最壞）'], ['half', 'n² / 2'], ['n', 'n（很小）']].map(([v, t], i) => `<button class="chip-btn${i ? '' : ' on'}" data-k="${v}">${t}</button>`).join('')}</div>
          <button class="btn primary" data-a="run">▶ 執行實驗</button><span class="status st">n = 50…300，每個 n 隨機產生排序矩陣，各跑數次取中位數（JavaScript，在你的瀏覽器裡）</span></div>`);
        const svg = add(body, `<svg class="abs" style="${box(60, 170, 700, 440)}" viewBox="0 0 700 440"></svg>`);
        const tcard = add(body, `<div class="native-card abs" style="${box(790, 170, 430, 440)};padding:8px 14px">
          <table class="tbl" style="font-size:16px"><thead><tr><th>n</th><th>方法 1 (ms)</th><th>方法 2 (ms)</th><th>結果一致</th></tr></thead><tbody></tbody></table>
          <p class="sum" style="margin-top:10px;font-size:16px;color:#52637c"></p></div>`);
        const takeaway = add(body, `<div class="takeaway" style="top:626px">按「執行實驗」：k = n² 時方法 2 要 pop n² 次，曲線會往上翹；方法 1 幾乎是一條直線。</div>`);
        let kMode = 'n2', alive = true; onLeave(() => { alive = false; });
        panel.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { kMode = b.dataset.k; panel.querySelectorAll('[data-k]').forEach((x) => x.classList.toggle('on', x === b)); }));
        const NS = [50, 100, 150, 200, 250, 300];
        function chart(res) {
          const W = 700, H = 440, pad = { l: 64, r: 20, t: 20, b: 50 };
          const ymax = Math.max(0.05, ...res.flatMap((r) => [r.t1, r.t2])) * 1.1;
          const X = (n) => pad.l + (n - 50) / 250 * (W - pad.l - pad.r), Y = (t) => H - pad.b - t / ymax * (H - pad.t - pad.b);
          let s = '';
          for (let q = 0; q <= 4; q++) { const t = ymax * q / 4; s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="#e6ecf3"/><text x="${pad.l - 8}" y="${Y(t) + 5}" text-anchor="end" font-size="14" fill="#60708a">${t.toFixed(t < 1 ? 2 : 1)}</text>`; }
          NS.forEach((n) => { s += `<text x="${X(n)}" y="${H - pad.b + 22}" text-anchor="middle" font-size="14" fill="#60708a">${n}</text>`; });
          const path = (key, col) => res.length ? `<path d="${res.map((r, i) => `${i ? 'L' : 'M'} ${X(r.n)} ${Y(r[key])}`).join(' ')}" fill="none" stroke="${col}" stroke-width="3.5"/>` + res.map((r) => `<circle cx="${X(r.n)}" cy="${Y(r[key])}" r="5" fill="${col}"/>`).join('') : '';
          s += path('t1', '#0b9d98') + path('t2', '#8b2d58');
          s += `<text x="${(W + pad.l) / 2}" y="${H - 8}" text-anchor="middle" font-size="15" font-weight="700" fill="#3c4d6b">n（矩陣邊長）</text>
            <text x="18" y="${(H - pad.b) / 2}" text-anchor="middle" font-size="15" font-weight="700" fill="#3c4d6b" transform="rotate(-90 18 ${(H - pad.b) / 2})">每次執行時間 (ms)</text>
            <rect x="${pad.l + 14}" y="${pad.t + 4}" width="14" height="14" fill="#0b9d98"/><text x="${pad.l + 34}" y="${pad.t + 16}" font-size="15" fill="#20314e">方法 1：二分 + 階梯</text>
            <rect x="${pad.l + 14}" y="${pad.t + 28}" width="14" height="14" fill="#8b2d58"/><text x="${pad.l + 34}" y="${pad.t + 40}" font-size="15" fill="#20314e">方法 2：Heap</text>`;
          svg.innerHTML = s;
        }
        chart([]);
        const time = (fn) => { let reps = 0; const t0 = performance.now(); let r; do { r = fn(); reps++; } while (performance.now() - t0 < 40 && reps < 200); return { ms: (performance.now() - t0) / reps, r }; };
        panel.querySelector('[data-a=run]').addEventListener('click', async (e) => {
          const btn = e.currentTarget; btn.disabled = true;
          const tb = tcard.querySelector('tbody'); tb.innerHTML = ''; const res = [];
          for (const n of NS) {
            if (!alive) return;
            panel.querySelector('.st').textContent = `執行中… n = ${n}`;
            await new Promise((r) => setTimeout(r, 20));
            const mat = window.ALGO.randomSortedMatrix(n, 1e6);
            const k = kMode === 'n2' ? n * n : kMode === 'half' ? Math.floor(n * n / 2) : n;
            const s1 = [], s2 = []; let v1, v2;
            for (let rep = 0; rep < 3; rep++) {
              const a = time(() => window.ALGO.method1(mat, k)), b = time(() => window.ALGO.method2(mat, k));
              s1.push(a.ms); s2.push(b.ms); v1 = a.r.value; v2 = b.r.value;
            }
            const med = (x) => x.sort((p, q) => p - q)[1];
            const row = { n, t1: med(s1), t2: med(s2), ok: v1 === v2 };
            res.push(row); chart(res);
            tb.insertAdjacentHTML('beforeend', `<tr class="new"><td>${n}</td><td>${row.t1.toFixed(3)}</td><td>${row.t2.toFixed(3)}</td><td>${row.ok ? '✓' : '✗'}</td></tr>`);
          }
          const L = res[res.length - 1];
          tcard.querySelector('.sum').innerHTML = `n = 300 時方法 2 約是方法 1 的 <b>${(L.t2 / L.t1).toFixed(1)} 倍</b>時間。<br>絕對數字和 LeetCode（Python）不同，看的是<b>趨勢</b>。`;
          panel.querySelector('.st').textContent = '完成！可以換一個 k 再跑一次';
          takeaway.innerHTML = kMode === 'n' ? `k = n 很小時，heap 只要 pop n 次，<b>反而比較快</b>：這就是 heap 的適用情況。` : `k 很大時，方法 2 要 pop k 次、成長接近 O(n² log n)；方法 1 是 O(n log R)，<b>n 越大差距越明顯</b>。`;
          btn.disabled = false;
        });
      } },

    /* 16 結論 ---------------------------------------------------------------- */
    { phase: 'phase-three', section: '11 · 結論', title: '結論',
      render(body) {
        add(body, `<div class="abs" style="${box(60, 125, 1160)};display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <div class="native-card tone-blue"><h2>🌊 換個角度看問題</h2><p>把矩陣想成 <b>3D 地形再放水</b>，「第 k 小」就變成「找最低的水位，讓淹沒格數 ≥ k」，可以用<b>二分搜尋</b>。</p></div>
          <div class="native-card tone-purple"><h2>🪜 利用排序的結構</h2><p>列和欄都排好序 → 水面邊界是<b>階梯形</b>，沿著邊緣走一次就能在 <b>O(n)</b> 內算出淹沒格數。</p></div>
          <div class="native-card tone-teal"><h2>⏱ 實測結果</h2><p>不用 heap 的方法 1 反而比較快：<b>3 ms 對 26 ms</b>，記憶體也比較少（O(1) 對 O(n)）。</p></div>
          <div class="native-card tone-gold"><h2>📈 n 變大時差距更明顯</h2><p>方法 1 是 O(n log R)，log R 最多約 31，<b>幾乎線性</b>；方法 2 最壞是 <b>O(n² log n)</b>。</p></div>
        </div>`);
        add(body, `<div class="native-card abs tone-green" data-lab="when-heap" style="${box(60, 410, 1160, 150)}">
          <h2>那 Heap 什麼時候比較好？</h2>
          <ul><li><b>k 很小</b>（只要前幾小）：O(k log n) 很快，而且不受數值範圍 R 影響。</li>
          <li>元素<b>不是整數</b>、或<b>無法對數值做二分</b>（浮點數、自訂比較方式）。</li></ul></div>`);
        add(body, `<div class="takeaway" style="top:626px">選演算法要看<b>輸入的特性</b>：k 的大小、數值範圍 R、元素能不能比大小以外的運算。</div>`);
      } },

    /* 17 參考文獻 ------------------------------------------------------------ */
    { phase: 'phase-three', section: '12 · 參考文獻', title: '參考文獻',
      render(body) {
        add(body, `<div class="native-card abs" style="${box(60, 135, 1160, 300)};padding:24px 30px"><ol class="ref-list">
          <li>LeetCode 378. Kth Smallest Element in a Sorted Matrix<a href="https://leetcode.com/problems/kth-smallest-element-in-a-sorted-matrix/" target="_blank" rel="noopener">https://leetcode.com/problems/kth-smallest-element-in-a-sorted-matrix/</a></li>
          <li>Python 官方文件 <code>heapq</code> — Heap queue algorithm<a href="https://docs.python.org/3/library/heapq.html" target="_blank" rel="noopener">https://docs.python.org/3/library/heapq.html</a></li>
          <li>Cormen, Leiserson, Rivest, Stein, <i>Introduction to Algorithms</i>, 4th ed., MIT Press, 2022 — Ch. 6 Heapsort（二元堆積）</li>
        </ol></div>`);
        add(body, `<div class="native-card abs tone-teal" style="${box(60, 460, 1160, 140)}"><h2>本簡報的互動元件</h2>
          <p>3D 地形與水位、走階梯動畫、二分搜尋追蹤、Heap 模擬、瀏覽器實測都用 JavaScript 即時計算，與報告中的 Python 程式邏輯相同（<code>implementation/solution.py</code>）。</p></div>`);
        add(body, `<div class="takeaway" style="top:626px">謝謝聆聽 · Q &amp; A</div>`);
      } }
  ];

  window.SLIDES = SLIDES;
  window.SlideKit = { makeGrid, drawStair, pyCode };
})();
