/* Learning Lab：點擊投影片上的卡片（data-lab）後，右側抽屜顯示的延伸教材。
   每個主題：{ title, explain: HTML, widget?: (el) => void, source: HTML } */
(function () {
  const { M, SORTED, count, columnHeights } = window.ALGO;
  const S = window.STATE;   // 簡報共用的範例矩陣
  const LC = `<a class="source-link" href="https://leetcode.com/problems/kth-smallest-element-in-a-sorted-matrix/" target="_blank" rel="noopener">LeetCode 378. Kth Smallest Element in a Sorted Matrix<small>題目敘述、限制條件與提交結果</small></a>`;
  const HEAPQ = `<a class="source-link" href="https://docs.python.org/3/library/heapq.html" target="_blank" rel="noopener">Python 官方文件：heapq<small>heapify O(n)、heappush / heappop O(log n)</small></a>`;
  const CLRS = `<div class="source-link">Cormen et al., <i>Introduction to Algorithms</i>, 4th ed.<small>Ch. 2.3 二分搜尋的迴圈不變量、Ch. 6 二元堆積</small></div>`;
  const fmt = (x) => Math.round(x).toLocaleString();

  function slider(el, label, min, max, val, fmtFn = (v) => v) {
    el.insertAdjacentHTML('beforeend', `<label>${label}：<span class="value"></span></label><input type="range" min="${min}" max="${max}" value="${val}">`);
    const inp = el.lastElementChild, out = inp.previousElementSibling.querySelector('.value');
    const get = () => +inp.value;
    const sync = () => { out.textContent = fmtFn(get()); };
    sync(); inp.addEventListener('input', sync);
    return { inp, get };
  }

  const LABS = {
    naive: {
      title: '為什麼不能「攤平 + 排序」？',
      explain: `<p>最直覺的做法：把 n² 個數全部放進一個陣列、排序、取第 k 個。</p>
        <pre><code>flat = sorted(x for row in matrix for x in row)
return flat[k - 1]</code></pre>
        <ul><li>時間：排序 n² 個數 → <b>O(n² log n)</b></li><li>空間：要多開 n² 的陣列 → <b>O(n²)</b></li></ul>
        <div class="quote">題目明確要求空間複雜度<b>優於 O(n²)</b>，所以這個做法不合格。而且它完全沒用到「列、欄都已排序」這個資訊。</div>
        <p>本報告的兩種方法：二元搜尋 空間 <b>O(1)</b>、Min-Heap 空間 <b>O(n)</b>，都符合要求。</p>`,
      widget(el) {
        const w = document.createElement('div'); w.className = 'widget'; el.appendChild(w);
        const n = slider(w, '矩陣邊長 n', 1, 300, 300);
        w.insertAdjacentHTML('beforeend', `<div class="mini-bars"></div>`);
        const bars = w.querySelector('.mini-bars');
        const upd = () => {
          const N = n.get(), rows = [['攤平排序 O(n²)', N * N], ['Min-Heap O(n)', N], ['二元搜尋 O(1)', 6]];
          const mx = N * N;
          bars.innerHTML = rows.map(([t, v], i) => `<div class="mini-bar"><span>${t}</span><i class="${i === 0 ? 'alt' : ''}" style="width:${Math.max(0.5, v / mx * 100)}%"></i><span>${fmt(v)} 個</span></div>`).join('');
        };
        n.inp.addEventListener('input', upd); upd();
        w.insertAdjacentHTML('beforeend', `<p style="margin:12px 0 0;color:#60708a;font-size:13px">額外需要存的元素個數（二元搜尋 只有 low、high、mid、c、i、j 幾個變數）</p>`);
      },
      source: LC
    },

    duplicates: {
      title: '重複的數字也要算',
      explain: `<p>「第 k 小」指的是<b>排序後的第 k 個元素</b>，重複的值會占好幾個名次。</p>
        <p>例如 8×8 範例中 15 出現 4 次，排序後占第 20、21、22、23 名，所以 k = 20～23 的答案都是 15。</p>
        <div class="quote">這也是為什麼二分搜尋的條件要寫成 <code>count(mid) ≥ k</code>（≤ mid 的個數至少 k 個），而不是「剛好等於 k」：count 會一次跳過好幾個名次。</div>`,
      widget(el) {
        const w = document.createElement('div'); w.className = 'widget'; el.appendChild(w);
        const k = slider(w, 'k', 1, 64, 20);
        w.insertAdjacentHTML('beforeend', `<div class="out" style="margin-top:12px"></div>`);
        const upd = () => {
          const kk = k.get(), a = SORTED[kk - 1], f = SORTED.indexOf(a) + 1, l = SORTED.lastIndexOf(a) + 1;
          w.querySelector('.out').innerHTML = `<div class="metric-result"><span>第 ${kk} 小</span><b class="value">${a}</b></div>
            <div class="metric-result"><span>${a} 占的名次</span><b>${f === l ? f : f + '–' + l}</b></div>
            <div class="metric-result"><span>count(${a} − 1)</span><b>${count(M, a - 1)} &lt; ${kk}</b></div>
            <div class="metric-result"><span>count(${a})</span><b>${count(M, a)} ≥ ${kk}</b></div>`;
        };
        k.inp.addEventListener('input', upd); upd();
      },
      source: LC
    },

    terrain: {
      title: '把數值當高度：3D 地形',
      explain: `<p>把 matrix[i][j] 當成第 (i, j) 格柱子的高度。因為列、欄都遞增，地形從左上角往右下角<b>一路變高</b>，像一片斜坡。</p>
        <p>倒水到高度 v：</p>
        <ul><li>柱子高度 ≤ v 的格子會被淹沒（藍色）</li><li>淹沒格數 = 矩陣中 ≤ v 的元素個數 = <code>count(v)</code></li></ul>
        <div class="quote">「第 k 小」⇔「最低的水位 v，使淹沒格數 ≥ k」。<br>於是「排序問題」變成「在數值上搜尋」的問題。</div>`,
      widget(el) {
        const w = document.createElement('div'); w.className = 'widget'; el.appendChild(w);
        const v = slider(w, '水位 v', 0, S.max + 1, S.answer);
        w.insertAdjacentHTML('beforeend', `<div class="out" style="margin-top:12px"></div>`);
        const upd = () => {
          const vv = v.get(), c = count(S.mat, vv);
          w.querySelector('.out').innerHTML = `<div class="metric-result"><span>淹沒格數 count(${vv})</span><b class="value">${c}</b></div>
            <div class="metric-result"><span>相當於「≤ ${vv} 的數」排序後的最後名次</span><b>${c ? '第 ' + c + ' 小' : '—'}</b></div>
            <div class="metric-result"><span>每欄淹沒高度</span><b>${columnHeights(S.mat, vv).join(' ')}</b></div>`;
        };
        v.inp.addEventListener('input', upd); upd();
      },
      source: LC
    },

    monotone: {
      title: 'count(v) 單調 → 可以二分搜尋',
      explain: `<p>水位 v₁ &lt; v₂ 時，所有 ≤ v₁ 的格子也都 ≤ v₂，所以 <b>count(v₁) ≤ count(v₂)</b>：count 是非遞減函數。</p>
        <p>因此「count(v) ≥ k」這個條件對 v 而言是：</p>
        <pre><code>否 否 否 … 否 是 是 … 是
                ↑ 答案：第一個「是」</code></pre>
        <p>這正是二分搜尋能處理的形狀（找第一個成立的位置）。</p>
        <h3>迴圈不變量</h3>
        <ul><li>一開始 low = 最小值、high = 最大值，答案一定在 [low, high]。</li>
        <li>count(mid) ≥ k：mid 已經夠了，答案 ≤ mid → <code>high = mid</code>。</li>
        <li>count(mid) &lt; k：mid 不夠，答案 &gt; mid → <code>low = mid + 1</code>。</li>
        <li>兩種情況都保持「答案 ∈ [low, high]」，範圍嚴格縮小，最後 low = high 就是答案。</li></ul>`,
      widget(el) {
        const w = document.createElement('div'); w.className = 'widget'; el.appendChild(w);
        const k = slider(w, 'k', 1, 64, S.k);
        w.insertAdjacentHTML('beforeend', `<div class="yn" style="display:flex;flex-wrap:wrap;gap:3px;margin-top:14px"></div><p style="margin:10px 0 0;font-size:13px;color:#60708a">v = 1 … ${S.max}：綠色 = count(v) ≥ k</p>`);
        const upd = () => {
          const kk = k.get();
          w.querySelector('.yn').innerHTML = Array.from({ length: S.max }, (_, i) => { const v = i + 1, ok = count(S.mat, v) >= kk, first = v === S.sorted[kk - 1];
            return `<span title="count(${v}) = ${count(S.mat, v)}" style="width:26px;height:24px;display:grid;place-items:center;border-radius:5px;font-size:12px;font-weight:700;background:${ok ? '#cdeedd' : '#f4f6f9'};color:${ok ? '#2f7d4c' : '#94a3b8'};${first ? 'outline:3px solid #f39a42' : ''}">${v}</span>`; }).join('');
        };
        k.inp.addEventListener('input', upd); upd();
      },
      source: CLRS + LC
    },

    staircase: {
      title: '為什麼水面邊界一定是樓梯？',
      explain: `<p>設 (i, j) 被淹，也就是 matrix[i][j] ≤ v。</p>
        <ul><li>同一列往左：matrix[i][j′] ≤ matrix[i][j] ≤ v（j′ ≤ j），也被淹。</li>
        <li>同一欄往上：matrix[i′][j] ≤ matrix[i][j] ≤ v（i′ ≤ i），也被淹。</li></ul>
        <p>所以每一欄被淹的格子是<b>最上面連續的一段</b>，長度記為 h<sub>j</sub>。而且 h<sub>j</sub> 隨 j 往右<b>不會增加</b>（右邊的數比較大，比較難淹）。</p>
        <div class="quote">h₀ ≥ h₁ ≥ … ≥ h<sub>n−1</sub>：把每欄的高度連起來，就是一條只往右、往上的樓梯線。<br>count(v) = h₀ + h₁ + … + h<sub>n−1</sub>。</div>`,
      widget(el) {
        const w = document.createElement('div'); w.className = 'widget'; el.appendChild(w);
        const v = slider(w, '水位 v', 0, S.max + 1, S.answer);
        w.insertAdjacentHTML('beforeend', `<div class="out" style="margin-top:12px"></div>`);
        const upd = () => {
          const hs = columnHeights(S.mat, v.get()), s = hs.reduce((a, b) => a + b, 0);
          w.querySelector('.out').innerHTML = `<div style="display:flex;align-items:flex-end;gap:5px;height:120px;border-bottom:2px solid #94a3b8;padding:0 4px">${hs.map((h) => `<div style="flex:1;height:${h / 8 * 100}%;background:#2f7be0;border-radius:4px 4px 0 0;color:#fff;font-size:12px;text-align:center;font-weight:700">${h || ''}</div>`).join('')}</div>
            <p style="margin:8px 0 0;font-size:13px;color:#60708a">每一欄的淹沒高度 h<sub>j</sub>（由左到右不增加）</p>
            <div class="metric-result"><span>h₀ + … + h₇</span><b class="value">${hs.join(' + ')} = ${s}</b></div>`;
        };
        v.inp.addEventListener('input', upd); upd();
      },
      source: LC
    },

    walk: {
      title: '爬樓梯：正確性與步數',
      explain: `<p>從左下角 (n−1, 0) 出發，目前在 (i, j)：</p>
        <ul><li><b>matrix[i][j] ≤ v</b>：因為這一欄往上都更小，第 j 欄的 0..i 全部被淹 → h<sub>j</sub> = i + 1，<code>c += i + 1</code>，處理完第 j 欄，<b>往右</b>。</li>
        <li><b>matrix[i][j] &gt; v</b>：這一格以及它右邊整列都不會被淹（往右更大），第 i 列不用再看，<b>往上</b>。</li></ul>
        <p>走到下一欄時 i 不必重設：因為 h<sub>j+1</sub> ≤ h<sub>j</sub>，下一欄的邊界不會比這一欄低。</p>
        <div class="quote">每一步不是 j + 1 就是 i − 1。j 最多加 n 次、i 最多減 n 次，所以最多 <b>2n − 1 步</b> → <b>O(n)</b>，空間 O(1)。</div>`,
      widget(el) {
        const w = document.createElement('div'); w.className = 'widget'; el.appendChild(w);
        const n = slider(w, 'n', 1, 300, 300);
        w.insertAdjacentHTML('beforeend', `<div class="out" style="margin-top:12px"></div>`);
        const upd = () => { const N = n.get();
          w.querySelector('.out').innerHTML = `<div class="metric-result"><span>逐格檢查（n²）</span><b>${fmt(N * N)} 次</b></div>
            <div class="metric-result"><span>每列二分（n log n）</span><b>${fmt(N * Math.max(1, Math.ceil(Math.log2(N))))} 次</b></div>
            <div class="metric-result"><span>爬樓梯（≤ 2n − 1）</span><b class="value">${fmt(2 * N - 1)} 步</b></div>`; };
        n.inp.addEventListener('input', upd); upd();
      },
      source: LC
    },

    loop50: {
      title: '為什麼固定跑 50 次就夠？',
      explain: `<p>每一輪二分把 [low, high] 的長度大約砍一半。設 <b>R = high − low = 右下角 − 左上角</b>（最大值 − 最小值，也就是水位一開始的搜尋範圍），需要約 <b>⌈log₂(R + 1)⌉</b> 輪範圍就縮成一個數。</p>
        <p>題目限制 −10⁹ ≤ 值 ≤ 10⁹，所以 R ≤ 2×10⁹，log₂(2×10⁹) ≈ 30.9 → <b>最多 31 輪</b>。</p>
        <div class="quote">收斂後 low = high，再跑下去 mid 一直等於 low，count(mid) ≥ k 成立，high = mid 不變。<br>多跑的輪數<b>不會改變答案</b>，只是多做幾次 count()。</div>
        <p>也可以寫成 <code>while low &lt; high</code>，一收斂就停；固定 50 次的寫法比較直觀，最壞多做 19 輪。</p>
        <p>Python 的 <code>//</code> 是無條件捨去（往負無限大），負數時 mid 也一定落在 [low, high)，不會卡住。</p>`,
      widget(el) {
        const w = document.createElement('div'); w.className = 'widget'; el.appendChild(w);
        const r = slider(w, '數值範圍 R = 10^x', 0, 93, 93, (x) => { const R = Math.pow(10, x / 10); return R >= 1e6 ? R.toExponential(1) : fmt(R); });
        w.insertAdjacentHTML('beforeend', `<div class="out" style="margin-top:12px"></div>`);
        const upd = () => { const R = Math.max(1, Math.round(Math.pow(10, r.get() / 10))), it = Math.ceil(Math.log2(R + 1));
          w.querySelector('.out').innerHTML = `<div class="metric-result"><span>需要的輪數 ⌈log₂(R+1)⌉</span><b class="value">${it}</b></div>
            <div class="metric-result"><span>程式固定跑</span><b>50</b></div><div class="metric-result"><span>多跑（不影響答案）</span><b>${Math.max(0, 50 - it)}</b></div>`; };
        r.inp.addEventListener('input', upd); upd();
      },
      source: CLRS + LC
    },

    'answer-in-matrix': {
      title: '二分找到的 v 一定在矩陣裡',
      explain: `<p>二分搜尋的是<b>數值</b>，不是位置，mid 可能是矩陣裡沒有的數（例如 8×8 範例的 mid = 18 就不在矩陣裡）。那最後回傳的值會不會也不在矩陣裡？</p>
        <p>不會。設 v* 是最後收斂的值，它是<b>讓 count(v) ≥ k 的最小 v</b>：</p>
        <ul><li>count(v*) ≥ k</li><li>count(v* − 1) &lt; k（否則 v* − 1 更小也成立，矛盾）</li></ul>
        <div class="quote">count(v*) − count(v* − 1) &gt; 0，代表「≤ v*」比「≤ v* − 1」多了幾個格子：那些格子的值<b>剛好等於 v*</b>。所以 v* 一定是矩陣中的元素，而且就是第 k 小。</div>
        <p>（這裡用到元素是<b>整數</b>：在 v* − 1 和 v* 之間沒有其他數。）</p>`,
      source: CLRS
    },

    complexity: {
      title: '兩種方法的複雜度比較',
      explain: `<table><tr><th></th><th>二元搜尋 + 爬樓梯</th><th>Min-Heap</th></tr>
        <tr><td>時間</td><td>O(n log R)</td><td>O(n + k log n)</td></tr>
        <tr><td>最壞</td><td>O(n log R)，與 k 無關</td><td>k = n² → O(n² log n)</td></tr>
        <tr><td>空間</td><td>O(1)</td><td>O(n)</td></tr>
        <tr><td>需要</td><td>元素是整數（可對數值二分）</td><td>只要能比大小</td></tr></table>
        <p>下面用 n、k 估算兩邊要做的基本運算次數（二元搜尋 以固定 50 輪計；Min-Heap 每次 pop + push 約 2 log₂n）。</p>`,
      widget(el) {
        const w = document.createElement('div'); w.className = 'widget'; el.appendChild(w);
        const n = slider(w, 'n', 2, 300, 300);
        const k = slider(w, 'k 占 n² 的比例 (%)', 0, 100, 100, (x) => x + '%');
        w.insertAdjacentHTML('beforeend', `<div class="mini-bars"></div><p class="res" style="margin:12px 0 0"></p>`);
        const upd = () => {
          const N = n.get(), K = Math.max(1, Math.round(N * N * k.get() / 100));
          const a = 50 * (2 * N - 1), b = N + 2 * K * Math.log2(N), mx = Math.max(a, b);
          w.querySelector('.mini-bars').innerHTML = `<div class="mini-bar"><span>二元搜尋</span><i style="width:${a / mx * 100}%"></i><span>${fmt(a)}</span></div>
            <div class="mini-bar"><span>Min-Heap（k=${fmt(K)}）</span><i class="alt" style="width:${b / mx * 100}%"></i><span>${fmt(b)}</span></div>`;
          w.querySelector('.res').innerHTML = a <= b ? `二元搜尋 少 <b class="value">${(b / a).toFixed(1)}</b> 倍` : `Min-Heap 少 <b class="value">${(a / b).toFixed(1)}</b> 倍（k 很小）`;
        };
        n.inp.addEventListener('input', upd); k.inp.addEventListener('input', upd); upd();
      },
      source: LC + HEAPQ
    },

    heap: {
      title: 'Min-Heap 方法的正確性',
      explain: `<p>把每一列看成一條排好序的串列，問題變成「<b>合併 n 條排序串列，取第 k 個</b>」。</p>
        <h3>不變量</h3>
        <p>每一列都只有「<b>下一個還沒取出的元素</b>」在 Min-Heap 裡。</p>
        <ul><li>任何還沒取出的元素 x，都 ≥ 它那一列在 Min-Heap 裡的代表（同一列往右遞增）。</li>
        <li>所以 Min-Heap 頂端 = 所有還沒取出的元素中最小的。</li>
        <li>每次 pop 出來的，就是「目前剩下最小的」→ 第 t 次 pop 是第 t 小。</li></ul>
        <div class="quote">用水位比喻：每 pop 一次，水位剛好抬到下一個最低的格子，<b>多淹一格</b>。第 k 次 pop 時淹了 k 格，水位就是答案。</div>
        <p>注意：這個方法只用到「每一列排好序」，沒用到「每一欄排好序」。</p>`,
      widget(el) {
        const w = document.createElement('div'); w.className = 'widget'; el.appendChild(w);
        const n = slider(w, 'n', 2, 300, 300);
        const k = slider(w, 'k', 1, 100, 100, (x) => x + '% of n²');
        w.insertAdjacentHTML('beforeend', `<div class="out" style="margin-top:12px"></div>`);
        const upd = () => { const N = n.get(), K = Math.max(1, Math.round(N * N * k.get() / 100));
          w.querySelector('.out').innerHTML = `<div class="metric-result"><span>heapify</span><b>O(n) ≈ ${fmt(N)}</b></div>
            <div class="metric-result"><span>pop 次數</span><b>${fmt(K)}</b></div>
            <div class="metric-result"><span>每次 pop / push</span><b>log₂${N} ≈ ${Math.log2(N).toFixed(1)}</b></div>
            <div class="metric-result"><span>總計約</span><b class="value">${fmt(N + 2 * K * Math.log2(N))}</b></div>`; };
        n.inp.addEventListener('input', upd); k.inp.addEventListener('input', upd); upd();
      },
      source: HEAPQ + CLRS
    },

    leetcode: {
      title: '怎麼看 LeetCode 的成績？',
      explain: `<p>LeetCode 顯示的是這次提交在所有 Python 提交中的排名（Beats %）。</p>
        <ul><li><b>Runtime</b>：二元搜尋 只要 3 ms，Min-Heap 要 26 ms，差約 9 倍。</li>
        <li><b>Memory</b>：兩者都約 23 MB，主要是 Python 直譯器與輸入矩陣本身；Min-Heap 多出來的 Min-Heap 最多只有 n = 300 個 tuple，所以差距很小。</li></ul>
        <div class="quote">LeetCode 的計時會受伺服器負載影響，同一份程式多交幾次 Runtime 會有些許差異，但「二元搜尋 明顯比較快」這個趨勢是穩定的。</div>
        <p>測資裡很多是 k 接近 n² 的情況，對 Min-Heap 方法最不利（要 pop 接近 n² 次）。</p>`,
      source: LC
    },

    'when-heap': {
      title: 'Min-Heap 方法什麼時候比較好？',
      explain: `<h3>1. k 很小</h3>
        <p>只需要前幾小時，Min-Heap 方法是 O(n + k log n)。例如 k ≤ n，就是 O(n log n)，而且還可以改成只放 min(n, k) 列進 Min-Heap。</p>
        <h3>2. 數值範圍 R 很大或不是整數</h3>
        <p>二元搜尋 的輪數是 log R，而且「答案一定在矩陣裡」的證明用到了整數。若元素是浮點數、字串或自訂物件，就沒辦法對數值做二分，Min-Heap 方法只需要能比較大小。</p>
        <h3>3. 可以再改進的地方</h3>
        <ul><li>二元搜尋：用 <code>while low &lt; high</code> 取代固定 50 輪。</li>
        <li>Min-Heap：k 很大時改找第 (n² − k + 1) 大（從右下角用 max-heap）。</li>
        <li>更進一步：Frederickson &amp; Johnson 的演算法可以做到 O(n)，但實作複雜很多。</li></ul>`,
      source: LC + HEAPQ + `<div class="source-link">G. N. Frederickson, D. B. Johnson, “Generalized selection and ranking: sorted matrices,” <i>SIAM J. Computing</i> 13(1), 1984.<small>有序矩陣選擇問題的 O(n) 演算法</small></div>`
    }
  };

  window.LABS = LABS;
})();
