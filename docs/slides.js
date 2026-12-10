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
    const view = { th: 225 * Math.PI / 180, tilt: 0.56 };
    const mat = opts.mat || M, n = mat.length, half = n / 2, maxV = mat[n - 1][n - 1] + 1;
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
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) bars.push({ i, j, h: mat[i][j], d: P(j + 0.5, i + 0.5, 0).d });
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

  /** 程式碼 + 框出區段，右邊標上複雜度 */
  function framedCode(body, src, frames, { x, y, width, size }) {
    const wrap = add(body, `<div class="abs" style="${box(x, y, width)}">${pyCode(src, { size })}</div>`);
    const lh = size * 1.6, pad = 16, right = x + width + 20, bw = 1220 - right;
    let prevBottom = -Infinity;
    frames.forEach((f) => {
      const top = pad + (f.from - 1) * lh - 3, h = (f.to - f.from + 1) * lh + 6;
      const fr = html(`<div class="cframe" style="top:${top}px;height:${h}px;border-color:${f.color}"></div>`);
      wrap.appendChild(fr);
      const b = add(body, `<div class="cbadge native-card abs" ${f.lab ? `data-lab="${f.lab}"` : ''} style="left:${right}px;width:${bw}px;border-left:6px solid ${f.color}"><b style="color:${f.color}">${f.big}</b><p>${f.note}</p></div>`);
      const t = Math.max(y + top, prevBottom + 10); b.style.top = t + 'px'; prevBottom = t + b.offsetHeight;
      b.addEventListener('mouseenter', () => fr.classList.add('hot'));
      b.addEventListener('mouseleave', () => fr.classList.remove('hot'));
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
        add(body, `<p class="cover-sub">把矩陣想成一片 3D 地形、往裡面放水：<br>「第 k 小」就是「讓淹沒格數 ≥ k 的最低水位」。</p>`);
        add(body, `<div class="cover-meta"><span class="lc">LeetCode 378</span><span class="tag">Medium</span><span>Min-Heap</span><span>二元搜尋</span><span>報告人：＿＿＿＿</span></div>`);
        const g = makeGrid(window.STATE.mat, { c: 46, g: 5, axes: false });
        g.style.position = 'absolute'; g.style.left = '770px'; g.style.top = '160px';
        body.appendChild(g);
        add(body, `<p class="cover-cap">滑過格子：比它小或相等的格子會一起亮起來</p>`);
        g.each((el, i, j, v) => {
          el.addEventListener('mouseenter', () => g.each((e2, a, b, w) => e2.className = 'mcell' + (w < v ? ' wet' : w === v ? ' eq' : '')));
          el.addEventListener('mouseleave', () => g.each((e2) => e2.className = 'mcell'));
        });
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

    /* 3 思路一：什麼是 Min-Heap ---------------------------------------------- */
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
          a = [9, 5, 7, 1, 8, 3]; hot = new Set();
          for (let p = (a.length >> 1) - 1; p >= 0; p--) { let i = p; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < a.length && a[l] < a[m]) m = l; if (r < a.length && a[r] < a[m]) m = r; if (m === i) break; swap(i, m); i = m; } }
          msg.innerHTML = 'heapify [9, 5, 7, 1, 8, 3] → 最小的 1 跑到頂端'; draw();
        }
        panel.querySelector('[data-a=push]').addEventListener('click', () => {
          let v; do { v = 1 + Math.floor(Math.random() * 30); } while (a.includes(v));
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

    /* 4 思路一：從最小的開始數（可以玩） ------------------------------------------ */
    { phase: 'phase-two', section: '02 · 思路一：Min-Heap', title: '從最小的開始數：每一列都從最左邊取',
      render(body) {
        const S = window.STATE, mat = S.mat, n = S.n;
        const g = makeGrid(mat, { c: 50, g: 5 });
        g.style.position = 'absolute'; g.style.left = '110px'; g.style.top = '172px';
        body.appendChild(g);
        add(body, `<div class="legend abs" style="${box(88, 630, 480)}"><span><i style="background:#2f7be0"></i>已取出</span><span><i style="background:#fff3cd;border-color:#c99a27"></i>在 Min-Heap 裡</span><span><i style="background:#f6c445"></i>下一個要取的（頂端）</span></div>`);
        const panel = add(body, `<div class="abs" style="${box(600, 118, 620)}">
          <div class="native-card">
            <div class="ctrl"><label for="k4">k</label><input id="k4" type="range" min="1" max="${n * n}" value="${S.k}"><output>${S.k}</output></div>
            <div class="btn-row" style="margin-top:12px"><button class="btn primary" data-a="step">pop →</button><button class="btn" data-a="play">▶ 自動播放</button><button class="btn" data-a="all">直接跑完</button><button class="btn" data-a="reset">重設</button></div>
          </div>
          <div class="native-card" style="margin-top:12px;padding:8px 12px">
            <p style="color:#60708a;font-size:15px">Min-Heap：每一列一個候選（數字下面是列號）</p>
            <svg class="heap-svg" viewBox="0 0 590 200" width="590" height="200"></svg></div>
          <div class="native-card log" style="margin-top:12px;height:150px;overflow:auto;padding:10px 16px;font-size:16px;line-height:1.65"></div>
        </div>`);
        const inp = panel.querySelector('input'), log = panel.querySelector('.log'), svg = panel.querySelector('svg');
        let heap, taken, last;
        const pl = player(() => step(), 500);
        const playBtn = panel.querySelector('[data-a=play]');
        pl.onchange = () => { playBtn.textContent = pl.on ? '⏸ 暫停' : '▶ 自動播放'; };
        function paint() {
          const inH = new Set(heap.a.map((e) => e[1] + ',' + e[2])), top = heap.a[0], done = taken.length >= +inp.value;
          g.each((el, i, j) => {
            const key = i + ',' + j, isTop = !done && top && top[1] === i && top[2] === j;
            el.className = 'mcell' + (taken.some((t) => t[1] === i && t[2] === j) ? ' wet' : isTop ? ' eq' : inH.has(key) ? ' inheap' : ' dim') + (last && last[1] === i && last[2] === j ? ' cur' : '');
          });
          heapTree(svg, heap.a, { W: 590, H: 200, r: 21, sub: (e) => '列' + e[1] });
        }
        function reset() {
          pl.stop(); S.k = +inp.value; panel.querySelector('output').textContent = inp.value;
          heap = new MinHeap(mat.map((r, i) => [r[0], i, 0])); taken = []; last = null;
          log.innerHTML = `<span style="color:#60708a">每一列最小的在最左邊 → 把第 0 欄的 ${n} 個數 heapify。</span>`;
          paint();
        }
        function step() {
          const k = +inp.value;
          if (taken.length >= k) return false;
          last = heap.pop(); taken.push(last);
          const [v, i, j] = last;
          if (j + 1 < n) heap.push([mat[i][j + 1], i, j + 1]);
          log.insertAdjacentHTML('beforeend', `<div>${taken.length}. pop <b>${v}</b>（列 ${i}）→ ${j + 1 < n ? `push 同一列下一個 ${mat[i][j + 1]}` : `列 ${i} 取完了`}</div>`);
          if (taken.length === k) log.insertAdjacentHTML('beforeend', `<div class="hl-teal">第 ${k} 次 pop 出來的 ${v} 就是答案</div>`);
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

    /* 4 思路一：程式碼與複雜度 ------------------------------------------------- */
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
          { from: 6, to: 10, color: '#c99a27', big: 'k 次 × O(log n)', note: 'pop 最小、push 同一列下一個；Min-Heap 最多 n 個', lab: 'Min-Heap' }
        ], { x: 60, y: 150, width: 730, size: 17 });
        add(body, `<div class="takeaway" style="top:560px">時間 <b>O(n + k log n)</b>，最壞 k = n² → O(n² log n)　·　空間 <b>O(n)</b></div>`);
      } },

    /* 6 思路二：隨機 k ------------------------------------------------------- */
    { phase: 'phase-three', section: '03 · 思路二：觀察', title: '代一個 k 看看：前 k 小都擠在左上角',
      render(body) {
        const S = window.STATE;
        const holder = add(body, `<div class="abs" style="left:110px;top:172px"></div>`);
        const panel = add(body, `<div class="abs" style="${box(600, 118, 620)}">
          <div class="native-card">
            <div class="ctrl"><label for="k6">k</label><input id="k6" type="range" min="1" max="64" value="${S.k}"><output>${S.k}</output></div>
            <div class="btn-row" style="margin-top:12px"><button class="btn primary" data-a="k">🎲 隨機 k</button><button class="btn" data-a="m">重新生成矩陣</button></div>
            <div style="display:flex;align-items:baseline;gap:12px;margin-top:16px">
              <span style="font-size:var(--fs-body)">第 <b class="kk">${S.k}</b> 小 =</span><b class="ans" style="font-size:44px;color:#a37812;line-height:1"></b></div>
          </div>
          <div class="native-card" style="margin-top:14px">
            <p style="font-size:var(--fs-label);color:#60708a;margin-bottom:8px">全部 64 個數排序後（前 k 個上色）</p>
            <div class="strip"></div></div>
        </div>`);
        const inp = panel.querySelector('input'), strip = panel.querySelector('.strip');
        let g;
        function build() { holder.innerHTML = ''; g = makeGrid(S.mat, { c: 50, g: 5 }); holder.appendChild(g); }
        function draw() {
          S.k = +inp.value;
          const k = S.k, ans = S.answer;
          panel.querySelector('output').textContent = k; panel.querySelector('.kk').textContent = k; panel.querySelector('.ans').textContent = ans;
          g.each((el, i, j, v) => el.className = 'mcell' + (v < ans ? ' wet' : v === ans ? ' eq' : ''));
          drawStair(g, columnHeights(S.mat, ans));
          strip.innerHTML = S.sorted.map((v) => `<span class="${v < ans ? 'lt' : v === ans ? 'eq k' : ''}">${v}</span>`).join('');
        }
        inp.addEventListener('input', draw);
        panel.querySelector('[data-a=k]').addEventListener('click', () => { inp.value = 1 + Math.floor(Math.random() * 64); draw(); });
        panel.querySelector('[data-a=m]').addEventListener('click', () => { S.regenerate(); build(); draw(); });
        build(); draw();
      } },

    /* 7 思路二：放水 --------------------------------------------------------- */
    { phase: 'phase-three', section: '03 · 思路二：放水', title: '把數值當高度，往矩陣裡倒水',
      render(body) {
        const S = window.STATE, mat = S.mat, top = S.max + 1;
        const cv = add(body, `<canvas width="1440" height="1080" style="position:absolute;${box(40, 112, 720, 540)};cursor:grab;touch-action:none"></canvas>`);
        const panel = add(body, `<div class="abs" style="${box(790, 118, 430)}">
          <div class="native-card">
            <div class="ctrl"><label for="k7">k</label><input id="k7" type="range" min="1" max="64" value="${S.k}"><output>${S.k}</output></div>
            <div class="ctrl" style="margin-top:10px"><label for="w7">水位</label><input id="w7" type="range" min="0" max="${top}" value="${Math.round(top / 3)}"><output></output></div>
            <div style="display:flex;align-items:baseline;gap:12px;margin-top:14px"><span style="font-size:var(--fs-body)">淹沒格數</span>
              <span class="cnt" style="font-size:52px;font-weight:800;color:#2160c0;line-height:1"></span><span class="vs" style="font-size:var(--fs-secondary)"></span></div>
            <div class="btn-row" style="margin-top:12px"><button class="chip-btn" data-reset>重設視角</button></div>
          </div>
          <div class="native-card tone-blue" data-lab="terrain" style="margin-top:14px">
            <p>水位 = 數值　·　淹沒的格子 = <b>≤ 水位的數</b></p>
            <p>試著找出：<b>剛好淹到 k 格的最低水位</b>是多少？</p></div>
          <p class="status" style="margin-top:10px">🖱 拖曳地形可以旋轉</p>
        </div>`);
        const t = terrain(cv, { level: Math.round(top / 3), mat });
        const [kin, win] = panel.querySelectorAll('input'), [kout, wout] = panel.querySelectorAll('output');
        const upd = () => {
          S.k = +kin.value; kout.textContent = S.k;
          const v = +win.value, c = count(mat, v);
          wout.textContent = v; panel.querySelector('.cnt').textContent = c;
          panel.querySelector('.vs').innerHTML = c >= S.k ? `<span class="hl-water">≥ k = ${S.k} ✓</span>` : `<span class="hl-red">&lt; k = ${S.k}，不夠</span>`;
          t.set(v);
        };
        kin.addEventListener('input', upd); win.addEventListener('input', upd);
        panel.querySelector('[data-reset]').addEventListener('click', () => t.reset());
        upd();
        add(body, `<div class="takeaway" style="top:626px">問題變成：<b>找最低的水位，讓淹沒格數 ≥ k</b>。水位越高淹越多 → 可以<b>二元搜尋</b>水位。</div>`);
      } },

    /* 7 思路二：二元搜尋水位 ---------------------------------------------------- */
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
          tk.innerHTML = `${S.n}×${S.n}、k = ${kk}：<b>${tr.rows.length - 1} 輪</b>就收斂。每一輪都要數「淹了幾格」→ 下一頁`;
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
        const tk = add(body, `<div class="takeaway" style="top:626px"></div>`);
        reset();
      } },


    /* 8 思路二：爬樓梯 ------------------------------------------------------- */
    { phase: 'phase-three', section: '04 · 思路二：爬樓梯', title: '怎麼快速數淹了幾格？沿著樓梯爬',
      render(body) {
        const S = window.STATE, mat = S.mat, n = S.n;
        const g = makeGrid(mat, { c: 50, g: 5 });
        g.style.position = 'absolute'; g.style.left = '110px'; g.style.top = '182px';
        body.appendChild(g);
        const panel = add(body, `<div class="abs" style="${box(600, 130, 620)}">
          <div class="native-card">
            <div class="ctrl"><label for="w8">水位 v</label><input id="w8" type="range" min="0" max="${S.max + 1}" value="${S.answer}"><output>${S.answer}</output></div>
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
        const pl = player(() => step(), 600);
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


    /* 9 思路二：程式碼與複雜度 ------------------------------------------------- */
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
        for i in range(50):          # 二元搜尋水位
            mid = (low + high) // 2
            if count(mid) >= k:
                high = mid
            else:
                low = mid + 1
        return mid`, [
          { from: 4, to: 13, color: '#4777cb', big: 'O(n)', note: '只往右或往上，最多走 2n − 1 步', lab: 'walk' },
          { from: 14, to: 14, color: '#8b62c6', big: 'R = high − low', note: '水位的範圍 = 右下角 − 左上角（最大值 − 最小值）' },
          { from: 15, to: 20, color: '#c99a27', big: '× log₂R 次', note: '每次範圍砍一半。題目 R ≤ 2×10⁹ → 最多 31 次，寫 50 次保險', lab: 'loop50' }
        ], { x: 60, y: 116, width: 720, size: 14 });
        add(body, `<div class="takeaway" style="top:630px">時間 O(n) × log R = <b>O(n log R)</b>　·　空間 <b>O(1)</b>（只用幾個變數）</div>`);
      } },

    /* 10 LeetCode 成績 ------------------------------------------------------- */
    { phase: 'phase-four', section: '05 · 比較', title: 'LeetCode 實測：二元搜尋比 Min-Heap 快',
      source: '截圖：LeetCode 提交結果（Python）',
      render(body) {
        add(body, `<div class="abs" style="${box(60, 118, 560)}"><p style="font-weight:750;color:#8b2d58;margin:0 0 6px;font-size:var(--fs-secondary)">思路一：Min-Heap</p><img class="shot" src="assets/method2-score.jpg" alt="Min-Heap 解法 LeetCode 成績：26 ms、22.96 MB"></div>`);
        add(body, `<div class="abs" style="${box(660, 118, 560)}"><p style="font-weight:750;color:#38602a;margin:0 0 6px;font-size:var(--fs-secondary)">思路二：二元搜尋 + 爬樓梯</p><img class="shot" src="assets/method1-score.jpg" alt="二元搜尋解法 LeetCode 成績：3 ms、22.80 MB"></div>`);
        add(body, `<div class="native-card abs" data-lab="leetcode" style="${box(60, 452, 1160, 160)};padding:6px 16px">
          <table class="tbl">
            <tr><th></th><th>Runtime</th><th>Memory</th><th>時間複雜度</th><th>空間複雜度</th></tr>
            <tr><td><b>思路一：Min-Heap</b></td><td>26 ms（贏過 28.71%）</td><td>22.96 MB（贏過 40.20%）</td><td>O(n + k log n)</td><td>O(n)</td></tr>
            <tr><td><b>思路二：二元搜尋 + 爬樓梯</b></td><td class="hl-teal">3 ms（贏過 70.94%）</td><td class="hl-teal">22.80 MB（贏過 85.98%）</td><td>O(n log R)</td><td>O(1)</td></tr>
          </table></div>`);
        add(body, `<div class="takeaway" style="top:620px">Runtime 差約 <b>9 倍</b>；記憶體差不多，因為 Min-Heap 最多只多存 n = 300 個元素。</div>`);
      } },


    /* 11 瀏覽器實測 ---------------------------------------------------------- */
    { phase: 'phase-four', section: '05 · 比較', title: '自己跑一次：n 變大時誰比較快？',
      render(body) {
        const panel = add(body, `<div class="abs" style="${box(60, 118, 1160)};display:flex;gap:18px;align-items:center">
          <span style="font-size:var(--fs-secondary);font-weight:700">k =</span>
          <div class="btn-row">${[['n2', 'n²（最壞）'], ['half', 'n² / 2'], ['n', 'n（很小）']].map(([v, t], i) => `<button class="chip-btn${i ? '' : ' on'}" data-k="${v}">${t}</button>`).join('')}</div>
          <button class="btn primary" data-a="run">▶ 執行實驗</button><span class="status st">n = 50…300，每個 n 隨機產生排序矩陣，各跑數次取中位數（JavaScript，在你的瀏覽器裡）</span></div>`);
        const svg = add(body, `<svg class="abs" style="${box(60, 170, 700, 440)}" viewBox="0 0 700 440"></svg>`);
        const tcard = add(body, `<div class="native-card abs" style="${box(790, 170, 430, 440)};padding:8px 14px">
          <table class="tbl" style="font-size:16px"><thead><tr><th>n</th><th>二元搜尋 (ms)</th><th>Min-Heap (ms)</th><th>結果一致</th></tr></thead><tbody></tbody></table>
          <p class="sum" style="margin-top:10px;font-size:16px;color:#52637c"></p></div>`);
        const takeaway = add(body, `<div class="takeaway" style="top:626px">按「執行實驗」：k = n² 時 Min-Heap 要 pop n² 次，曲線會往上翹；二元搜尋幾乎是一條直線。</div>`);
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
            <rect x="${pad.l + 14}" y="${pad.t + 4}" width="14" height="14" fill="#0b9d98"/><text x="${pad.l + 34}" y="${pad.t + 16}" font-size="15" fill="#20314e">二元搜尋</text>
            <rect x="${pad.l + 14}" y="${pad.t + 28}" width="14" height="14" fill="#8b2d58"/><text x="${pad.l + 34}" y="${pad.t + 40}" font-size="15" fill="#20314e">Min-Heap</text>`;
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
          tcard.querySelector('.sum').innerHTML = `n = 300 時 Min-Heap 約是二元搜尋的 <b>${(L.t2 / L.t1).toFixed(1)} 倍</b>時間。<br>絕對數字和 LeetCode（Python）不同，看的是<b>趨勢</b>。`;
          panel.querySelector('.st').textContent = '完成！可以換一個 k 再跑一次';
          takeaway.innerHTML = kMode === 'n' ? `k = n 很小時，Min-Heap 只要 pop n 次，<b>反而比較快</b>：這就是 Min-Heap 的適用情況。` : `k 很大時，Min-Heap 要 pop k 次、成長接近 O(n² log n)；二元搜尋是 O(n log R)，<b>n 越大差距越明顯</b>。`;
          btn.disabled = false;
        });
      } },


    /* 12 結論 ---------------------------------------------------------------- */
    { phase: 'phase-four', section: '06 · 結論', title: '結論',
      render(body) {
        add(body, `<div class="abs" style="${box(60, 130, 1160)};display:grid;grid-template-columns:1fr 1fr;gap:18px">
          <div class="native-card tone-gold" style="min-height:150px"><h2>思路一：Min-Heap</h2>
            <p>從最小的開始數，每列從最左邊取。直覺、好寫。</p><p>O(n + k log n) 時間 · O(n) 空間</p></div>
          <div class="native-card tone-blue" style="min-height:150px"><h2>思路二：放水 + 二元搜尋 + 爬樓梯</h2>
            <p>找淹沒 ≥ k 格的最低水位；沿樓梯 O(n) 數格子。</p><p>O(n log R) 時間 · O(1) 空間</p></div>
        </div>`);
        add(body, `<div class="native-card abs tone-teal" style="${box(60, 308, 1160, 90)}"><p style="font-size:var(--fs-body)">實測：二元搜尋 <b>3 ms</b>、Min-Heap <b>26 ms</b>。n 越大差距越明顯，因為 log R 最多約 31，幾乎是線性。</p></div>`);
        add(body, `<div class="native-card abs tone-green" data-lab="when-heap" style="${box(60, 416, 1160, 90)}"><p style="font-size:var(--fs-body)">Min-Heap 適合：<b>k 很小</b>，或元素<b>不是整數</b>、沒辦法對數值做二元搜尋的情況。</p></div>`);
      } },

    /* 13 參考文獻 ------------------------------------------------------------ */
    { phase: 'phase-four', section: '07 · 參考文獻', title: '參考文獻',
      render(body) {
        add(body, `<div class="native-card abs" style="${box(60, 135, 1160, 300)};padding:24px 30px"><ol class="ref-list">
          <li>LeetCode 378. Kth Smallest Element in a Sorted Matrix<a href="https://leetcode.com/problems/kth-smallest-element-in-a-sorted-matrix/" target="_blank" rel="noopener">https://leetcode.com/problems/kth-smallest-element-in-a-sorted-matrix/</a></li>
          <li>Python 官方文件 <code>heapq</code> — Heap queue algorithm<a href="https://docs.python.org/3/library/heapq.html" target="_blank" rel="noopener">https://docs.python.org/3/library/heapq.html</a></li>
          <li>Cormen, Leiserson, Rivest, Stein, <i>Introduction to Algorithms</i>, 4th ed., MIT Press, 2022 — Ch. 6 Heapsort（二元堆積）</li>
        </ol></div>`);
        add(body, `<div class="native-card abs tone-teal" style="${box(60, 460, 1160, 140)}"><h2>本簡報的互動元件</h2>
          <p>3D 地形與水位、Min-Heap 取數、隨機 k、爬樓梯動畫、二元搜尋追蹤、瀏覽器實測都用 JavaScript 即時計算，與報告中的 Python 程式邏輯相同（<code>implementation/solution.py</code>）。</p></div>`);
        add(body, `<div class="takeaway" style="top:626px">謝謝聆聽 · Q &amp; A</div>`);
      } }
  ];

  window.SLIDES = SLIDES;
  window.SlideKit = { makeGrid, drawStair, pyCode };
})();
