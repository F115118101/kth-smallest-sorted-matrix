/* 換頁、縮放、頁面總覽、Learning Lab 抽屜 */
(function () {
  const $ = (id) => document.getElementById(id);
  const slideEl = $('slide'), frame = $('slideFrame');
  let cur = 0, leaveFns = [], labLeave = [];

  window.SlideApp = { onLeave: (fn) => leaveFns.push(fn) };
  const slides = window.SLIDES;
  const total = slides.length;
  const PHASE = { 'phase-one': '#59317b', 'phase-two': '#8b2d58', 'phase-three': '#38602a' };

  function fit() { slideEl.style.transform = `scale(${frame.clientWidth / 1280})`; }
  new ResizeObserver(fit).observe(frame);

  function go(n) {
    leaveFns.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    leaveFns = [];
    closeDrawer();
    cur = Math.max(0, Math.min(total - 1, n));
    const s = slides[cur];
    slideEl.innerHTML = '';
    slideEl.className = 'slide ' + (s.phase || '');
    slideEl.dataset.number = cur + 1;
    if (!s.cover) slideEl.insertAdjacentHTML('beforeend',
      `<div class="slide-top-rule"></div><p class="slide-section-label">${s.section}</p><h1 class="slide-header-title">${s.title}</h1>`);
    const body = document.createElement('div'); body.className = 'slide-body';
    slideEl.appendChild(body);
    try { s.render(body); } catch (e) { console.error(e); body.insertAdjacentHTML('beforeend', `<p style="position:absolute;left:60px;top:200px;color:#c2434a">此頁載入失敗：${e.message}</p>`); }
    if (s.source) slideEl.insertAdjacentHTML('beforeend', `<p class="native-source">${s.source}</p>`);
    if (!s.cover) slideEl.insertAdjacentHTML('beforeend', `<span class="page-num">${cur + 1} / ${total}</span>`);
    slideEl.querySelectorAll('[data-lab]').forEach((el) => {
      if (!window.LABS[el.dataset.lab]) return;
      el.classList.add('interactive'); el.tabIndex = 0; el.setAttribute('role', 'button');
      el.addEventListener('click', (e) => { if (e.target.closest('input,button,select,a')) return; openLab(el.dataset.lab, el); });
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLab(el.dataset.lab, el); } });
    });
    $('pageLabel').textContent = `${cur + 1} / ${total}`;
    $('prevBtn').disabled = cur === 0; $('nextBtn').disabled = cur === total - 1;
    $('progressBar').style.width = `${(cur + 1) / total * 100}%`;
    $('progressTrack').setAttribute('aria-valuenow', cur + 1);
    history.replaceState(null, '', '#' + (cur + 1));
    fit();
  }

  /* ---- Learning Lab ---- */
  const drawer = $('drawer'), overlay = $('overlay'), dBody = $('drawerBody');
  let lab = null, tab = 'explain', srcEl = null;
  function renderTab() {
    labLeave.forEach((f) => f()); labLeave = [];
    dBody.innerHTML = '';
    drawer.querySelectorAll('.drawer-tabs button').forEach((b) => {
      const on = b.dataset.tab === tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on);
      if (b.dataset.tab === 'widget') b.disabled = !lab.widget;
    });
    if (tab === 'explain') dBody.innerHTML = lab.explain;
    else if (tab === 'widget') lab.widget(dBody);
    else dBody.innerHTML = lab.source || '<p>—</p>';
    dBody.scrollTop = 0;
  }
  function openLab(key, el) {
    lab = window.LABS[key]; tab = 'explain';
    slideEl.querySelectorAll('.selected').forEach((x) => x.classList.remove('selected'));
    srcEl = el; if (el) el.classList.add('selected');
    $('drawerTitle').textContent = lab.title;
    renderTab();
    drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); overlay.hidden = false;
    $('closeDrawer').focus();
  }
  function closeDrawer() {
    if (!drawer.classList.contains('open')) return;
    drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); overlay.hidden = true;
    if (srcEl) { srcEl.classList.remove('selected'); srcEl.focus({ preventScroll: true }); srcEl = null; }
  }
  drawer.querySelectorAll('.drawer-tabs button').forEach((b) => b.addEventListener('click', () => { if (b.disabled) return; tab = b.dataset.tab; renderTab(); }));
  $('closeDrawer').addEventListener('click', closeDrawer);
  overlay.addEventListener('click', closeDrawer);

  /* ---- 頁面總覽 ---- */
  const ov = $('overview');
  $('overviewTitle').textContent = `全部 ${total} 頁`;
  function openOverview() {
    $('overviewGrid').innerHTML = slides.map((s, i) => `<button data-i="${i}" class="${i === cur ? 'current' : ''}" style="--phase:${PHASE[s.phase]}"><small>${String(i + 1).padStart(2, '0')} · ${s.section}</small><span>${s.title}</span></button>`).join('');
    ov.hidden = false;
  }
  $('overviewGrid').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; ov.hidden = true; go(+b.dataset.i); });
  $('overviewBtn').addEventListener('click', openOverview);
  $('closeOverview').addEventListener('click', () => { ov.hidden = true; });
  ov.addEventListener('click', (e) => { if (e.target === ov) ov.hidden = true; });

  /* ---- 換頁控制 ---- */
  $('prevBtn').addEventListener('click', () => go(cur - 1));
  $('nextBtn').addEventListener('click', () => go(cur + 1));
  $('progressTrack').addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    go(Math.floor((e.clientX - r.left) / r.width * total));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!ov.hidden) ov.hidden = true; else closeDrawer(); return; }
    if (e.target.closest('input,select,textarea') || drawer.classList.contains('open') || !ov.hidden) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(cur + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(cur - 1); }
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(total - 1);
  });
  window.addEventListener('hashchange', () => { const n = parseInt(location.hash.slice(1), 10); if (n && n - 1 !== cur) go(n - 1); });

  go((parseInt(location.hash.slice(1), 10) || 1) - 1);
})();
