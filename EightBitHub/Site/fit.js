// じっけんページ用: 本家と 同じ「フィット」と「固定 (ロック)」。
//   LAB.fit()  … たての スマホで、ボタンの 帯が 画面の 上に 来る 所まで 動かす。固定は しない (2026-12-09 から。固定は 🔒 ボタンで)
//   LAB.free   … true の あいだは 固定が はずれて いて、ページを スクロール できる。
//                 パッドの スティックと ボタンは 固定なし でも きく (2026-12-09 から)。パッドの すきまや 画面の 外を さわると スクロール
(function () {
  'use strict';
  const ICON = {
    lock: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2.5" y="7" width="11" height="7.5" rx="1"/><path d="M5 7V4.8a3 3 0 0 1 6 0V7"/></svg>',
    unlock: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2.5" y="7" width="11" height="7.5" rx="1"/><path d="M5 7V4.8a3 3 0 0 1 5.8-1"/></svg>'
  };
  const LAB = window.LAB = { free: true, started: false };
  const bar = document.querySelector('.bar'), btn = document.createElement('button');
  btn.type = 'button'; btn.id = 'lock'; btn.hidden = true;
  const css = document.createElement('style');
  // タップで 画面が 拡大・縮小 しない ように する (ダブルタップの ズームを 止める。スクロールと 2 本指の ズームは 残る)。
  // 下の #pad などの きまりの ほうが 強いので、パッドの 動きは 変わらない。
  css.textContent = 'html, body, body * { touch-action: manipulation; }' +
    '#lock { background: #ffd23f; color: #000; border-color: #ffd23f; padding: 8px 10px; line-height: 0; }' +
    '#lock[aria-pressed=true] { background: #3d3a34; color: #ffd23f; }' +
    'html.lab-lock, html.lab-lock body { overscroll-behavior: none; }' +
    'html.lab-lock #cv, html.lab-lock #scr, html.lab-lock #scr *, html.lab-lock #pad, html.lab-lock #pad * { touch-action: none; }' +
    'html:not(.lab-lock) #pad { touch-action: pan-y; }' +
    'html:not(.lab-lock) #pad .dp, html:not(.lab-lock) #pad .dp *, html:not(.lab-lock) #pad .ab, html:not(.lab-lock) #pad .ab *, html:not(.lab-lock) #pad button { touch-action: none; }';
  document.head.appendChild(css);
  const st = document.getElementById('st'); bar.insertBefore(btn, st);
  const paint = () => {
    btn.innerHTML = LAB.free ? ICON.unlock : ICON.lock;
    btn.title = LAB.free ? '画面を固定する (さわっても ページが うごかない)' : '画面の固定をはずす (ページをスクロールできる)';
    btn.setAttribute('aria-label', LAB.free ? '画面を固定する' : '画面の固定をはずす'); btn.setAttribute('aria-pressed', LAB.free);
    document.documentElement.classList.toggle('lab-lock', !LAB.free);
  };
  // ゲームの 題 (#gtitle) が 出て いれば、題が 見える 所まで で 止める (題まで 画面の 外に 出さない)
  // スマホで 画面が 帯より 上に ある 並び (2026-12-10 から) では、ゲーム画面の 上を 画面の いちばん 上に 合わせる
  const anchor = () => { const c = document.getElementById('cv'); if (c && c.offsetParent && c.getBoundingClientRect().top < bar.getBoundingClientRect().top) return c; const g = document.getElementById('gtitle'); return g && !g.hidden && g.offsetParent ? g : bar; };
  // ゲーム画面の ときは 枠の 内がわ (絵の 上の はし) を ぴったり 画面の 上に (上が 黒だけに なる)。題や 帯の ときは 4 ドット あける
  const gap = () => { const a = anchor(); return a.id === 'cv' ? (document.documentElement.classList.contains('scr-old') ? a.getBoundingClientRect().top - 6 : a.getBoundingClientRect().top + a.clientTop) : a.getBoundingClientRect().top - 4; };
  const scroll = () => { if (matchMedia('(max-width: 640px) and (orientation: portrait)').matches) { const top = gap(); if (Math.abs(top) > 1) scrollBy({ top, behavior: 'smooth' }); } };
  // プレイ画面まで かならず 動かす (画面の 大きさに よらない)。表示が 変わった あとに 位置を はかり、なめらかに 動かなかった ときは すぐ 合わせる
  LAB.toTop = () => { const go = smooth => { const top = gap(); if (Math.abs(top) > 1) scrollTo({ top: Math.max(0, scrollY + top), behavior: smooth ? 'smooth' : 'auto' }); };
    requestAnimationFrame(() => requestAnimationFrame(() => { go(true); setTimeout(() => go(false), 700); })); };
  LAB.setFree = on => { LAB.free = on; paint(); if (!on) scroll(); holdAt(); };
  // 固定 (ロック) の あいだは ページを 動かさない (2026-12-11): 画面の すきま・帯・余白を さわっても スクロールしない。
  // ブラウザの 都合 (アドレスバーの 出入り・キーボードなど) で ずれても、固定した 位置に もどす。メニューや 説明書の 窓の 中は 動かせる
  let lockY = null, holdT = 0;
  const holdAt = () => { clearTimeout(holdT); lockY = null; if (!LAB.free) holdT = setTimeout(() => { lockY = scrollY; }, 800); };   // なめらかに 動き おわって から 位置を おぼえる
  const SCROLLER = '#menu, #sharem, #sidenav, #howto.big, textarea, input, select, .ed-menu';
  document.addEventListener('touchmove', e => { if (LAB.free) return; if (e.target.closest && e.target.closest(SCROLLER)) return; if (e.cancelable) e.preventDefault(); }, { passive: false });
  addEventListener('scroll', () => { if (LAB.free || lockY === null || document.documentElement.classList.contains('lab-full')) return; if (Math.abs(scrollY - lockY) > .5) scrollTo(0, lockY); }, { passive: true });
  addEventListener('resize', () => { if (!LAB.free) { lockY = null; clearTimeout(holdT); holdT = setTimeout(() => { scroll(); holdAt(); }, 300); } });
  LAB.fit = () => { LAB.started = true; goLabel(); btn.hidden = false; LAB.free = true; paint(); scroll(); };
  // 実行ボタンは 実行と リセットの 切りかえ: 動いて いる あいだは「リセット」に なる (止める ボタンは ない)
  const goLabel = () => { const b = document.getElementById('go'); if (b) b.textContent = LAB.started ? '↺ リセット' : '▶ 実行'; };
  // 実行と リセットで ボタンの 幅が 変わらない ように、長い ほうの 幅に そろえる (字が 読みこまれた あとにも はかり直す)
  const goSize = () => {
    const b = document.getElementById('go'); if (!b) return;
    const keep = b.textContent; b.style.minWidth = ''; let w = 0;
    ['↺ リセット', '▶ 実行'].forEach(t => { b.textContent = t; w = Math.max(w, b.getBoundingClientRect().width); });
    b.textContent = keep; if (w) b.style.minWidth = Math.ceil(w) + 'px';
    b.style.textAlign = 'center';
  };
  goSize(); addEventListener('load', goSize);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(goSize);
  LAB.stop = () => { LAB.started = false; goLabel(); btn.hidden = true; LAB.free = true; paint(); holdAt(); };
  // 十字キー: 4 つの ボタンを 1 つの 面として あつかう。指を すべらせると 向きが 切りかわる (ななめも 入る)
  LAB.dpad = (dp, press) => {
    // バーチャルスティック: 丸い 台の 上で つまみが 指に ついて 動く。向きは 8 方向 (ななめも 入る)。キーボードで 押した ときも つまみが 動く
    const bs = [...dp.querySelectorAll('button')], U = bs[0], Lf = bs[1], R = bs[2], D = bs[3], held = new Set(); let pid = null;
    const knob = document.createElement('i'); knob.className = 'knob'; dp.classList.add('stick'); dp.appendChild(knob);
    if (!document.getElementById('stick-css')) { const c = document.createElement('style'); c.id = 'stick-css';
      c.textContent = '.dp.stick { position: relative; border-radius: 50%; background: radial-gradient(circle at 50% 50%, #2b2924 0 58%, #3d3a34 59% 100%); border: 2px solid #5a554b; box-sizing: border-box; touch-action: none; }' +
        '.dp.stick button { background: none !important; border: 0; color: #6f695d; font-size: 14px; pointer-events: none; }' +
        '.dp.stick button.on { color: #ffd23f !important; background: none !important; }' +
        '.dp.stick .knob { position: absolute; left: 50%; top: 50%; width: 38%; height: 38%; margin: -19% 0 0 -19%; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #8a8474, #4a463e 70%); border: 2px solid #a59e8c; box-sizing: border-box; box-shadow: 0 3px 8px rgba(0,0,0,.6); pointer-events: none; transition: transform .06s linear; will-change: transform; }' +
        '.dp.stick.act .knob { background: radial-gradient(circle at 35% 30%, #ffe680, #d9a900 70%); border-color: #ffd23f; transition: none; }';
      document.head.appendChild(c); }
    const move = (x, y) => { knob.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; };
    const set = want => { for (const b of bs) { const on = want.has(b); if (on !== held.has(b)) { on ? held.add(b) : held.delete(b); b.classList.toggle('on', on); press(b, on ? 1 : 0); } } };
    const at = e => { const r = dp.getBoundingClientRect(), rad = r.width / 2, lim = rad * 0.5; let x = e.clientX - (r.left + rad), y = e.clientY - (r.top + r.height / 2); const w = new Set(), d = Math.hypot(x, y);
      if (d > lim) { x *= lim / d; y *= lim / d; } move(x, y);
      if (d < rad * 0.28) return w;   // まん中は あそび (少し ずれても 入らない)
      // ななめは 入れない。上下左右の どれか 1 つだけ (いちばん 近い 向き)
      w.add(Math.abs(x) > Math.abs(y) ? (x > 0 ? R : Lf) : (y > 0 ? D : U)); return w; };
    // キーボードなどで ボタンが 光った ときは、その 向きへ つまみを たおす
    const byClass = () => { if (pid !== null) return; const on = b => b.classList.contains('on'), lim = dp.getBoundingClientRect().width * 0.25; let x = (on(R) ? 1 : 0) - (on(Lf) ? 1 : 0), y = (on(D) ? 1 : 0) - (on(U) ? 1 : 0); const n = Math.hypot(x, y) || 1;
      dp.classList.toggle('act', !!(x || y)); move(x / n * lim, y / n * lim); };
    new MutationObserver(byClass).observe(dp, { attributes: true, attributeFilter: ['class'], subtree: true });
    dp.addEventListener('pointerdown', e => { e.preventDefault(); pid = e.pointerId; dp.classList.add('act'); try { dp.setPointerCapture(pid); } catch (_) {} set(at(e)); });
    dp.addEventListener('pointermove', e => { if (e.pointerId === pid) set(at(e)); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => dp.addEventListener(t, e => { if (e.pointerId === pid) { pid = null; set(new Set()); dp.classList.remove('act'); move(0, 0); } }));
    dp.addEventListener('contextmenu', e => e.preventDefault());
  };
  // A・B: ボタンの ならびを 1 つの 面として あつかう。指を すべらせると 切りかわり、あいだに 置くと 両方 入る。指 2 本でも 使える
  LAB.slide = (zone, press) => {
    const bs = [...zone.querySelectorAll('button')], held = new Set(), pts = new Map();
    const hit = (x, y) => { const w = new Set(), M = 10; let near = null, nd = 1e9;
      for (const b of bs) { const r = b.getBoundingClientRect(); if (x >= r.left - M && x <= r.right + M && y >= r.top - M && y <= r.bottom + M) w.add(b);
        const d = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2); if (d < nd) { nd = d; near = b; } }
      if (!w.size && near) { const z = zone.getBoundingClientRect(); if (x >= z.left - 28 && x <= z.right + 28 && y >= z.top - 28 && y <= z.bottom + 28) w.add(near); }
      return w; };
    const apply = () => { const want = new Set(); for (const s of pts.values()) for (const b of s) want.add(b);
      for (const b of bs) { const on = want.has(b); if (on !== held.has(b)) { on ? held.add(b) : held.delete(b); b.classList.toggle('on', on); press(b, on ? 1 : 0); } } };
    zone.addEventListener('pointerdown', e => { e.preventDefault(); try { zone.setPointerCapture(e.pointerId); } catch (_) {} pts.set(e.pointerId, hit(e.clientX, e.clientY)); apply(); });
    zone.addEventListener('pointermove', e => { if (pts.has(e.pointerId)) { pts.set(e.pointerId, hit(e.clientX, e.clientY)); apply(); } });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => zone.addEventListener(t, e => { if (pts.delete(e.pointerId)) apply(); }));
    zone.addEventListener('contextmenu', e => e.preventDefault());
  };
  // 🔒 を 押したら、固定した こと / はずした ことを ふきだしで 少し 知らせる (2026-12-10)
  btn.onclick = () => { LAB.setFree(!LAB.free); const T = window.T || (x => x), say = window.h8toast; if (!say) return;
    clearTimeout(LAB.tipT); LAB.tipT = setTimeout(() => say(LAB.free ? T('🔓 ロックを はずしました。ページを スクロール できます') : '<b>' + T('🔒 画面を ロック しました') + '</b><br><small>' + T('画面が ずれません。はずす ときは もう 一度 押してね!') + '</small>', btn, { x: 1, ms: 2000 }), 350);
    // はずした ときの ふきだしは、ページを スクロール したら すぐ 消す
    if (LAB.free) setTimeout(() => { const off = () => { const t = document.getElementById('h8toast'); if (t) t.classList.remove('on'); removeEventListener('scroll', off); };
      addEventListener('scroll', off, { passive: true }); setTimeout(() => removeEventListener('scroll', off), 3500); }, 400); };
  paint();
  // 全画面: 実行の 帯・画面・パッドだけを 画面いっぱいに 出す。ブラウザの 全画面が 使えれば それも 使う (iPhone は 使えないので ページの 中で 広げる)
  const full = document.createElement('button'); full.type = 'button'; full.id = 'full';
  const FI = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/></svg>',
    FO = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 2v4H2M14 6h-4V2M10 14v-4h4M2 10h4v4"/></svg>';
  const css2 = document.createElement('style');
  css2.textContent = '#full { padding: 8px 10px; line-height: 0; }' +
    'html.lab-full, html.lab-full body { overflow: hidden; height: 100%; overscroll-behavior: none; }' +
    'html.lab-full .wrap { position: fixed; inset: 0; z-index: 40; max-width: none; margin: 0; padding: 6px; padding-bottom: max(6px, env(safe-area-inset-bottom)); box-sizing: border-box; background: #000; display: flex; flex-direction: column; align-items: center; overflow: hidden; touch-action: none; }' +
    'html.lab-full .wrap > *:not(.bar):not(#cv):not(#scr):not(#pad):not(#player) { display: none !important; }' +
    'html.lab-full .wrap > #player { display: contents !important; }' +   // emu の ページは 画面などを #player で 包んで いる (タブの ため)。全画面では 包みを ないものと して あつかう
    'html.lab-full #player > *:not(.bar):not(#cv):not(#scr):not(#pad):not(#tapgo) { display: none !important; }' +
    'html.lab-full .wrap > .bar, html.lab-full #player > .bar { width: 100%; margin: 0 0 6px; flex: none; }' +
    'html.lab-full #lock { display: none; }' +
    'html.lab-full #cv, html.lab-full #scr { flex: none; max-width: none; }' +
    'html.lab-full #pad { flex: 1; width: 100%; max-width: 560px; margin: 0; padding: 8px 6px; box-sizing: border-box; min-height: 0; }' +
    'html.lab-full:not(.lab-wide) #pad .ss { top: calc(50% + 70px); bottom: auto; }' + 'html.lab-full.lab-wide #pad { position: absolute; left: 0; right: 0; bottom: max(8px, env(safe-area-inset-bottom)); max-width: none; padding: 0 18px; opacity: .7; pointer-events: none; flex: none; }' +
    // スマホを 横に した とき: 画面は 高さ いっぱい、十字キーは 左、A・B は 右、セレクト・スタートは 右上、上の ボタンは 左上 (画面に かさならない)
    'html.lab-full.lab-wide .wrap { justify-content: center; padding: 0; }' + 'html.lab-full:not(.scr-old) .wrap { padding-left: 0; padding-right: 0; padding-top: 0; }' + 'html.lab-full:not(.scr-old) #cv { border-radius: 0 !important; box-shadow: none !important; }' + 'html.lab-full.lab-wide:not(.scr-old) #cv { border-radius: 0; box-shadow: none; }' +
    'html.lab-full.lab-wide .wrap > .bar, html.lab-full.lab-wide #player > .bar { position: absolute; top: max(6px, env(safe-area-inset-top)); left: max(8px, env(safe-area-inset-left)); width: auto; margin: 0; gap: 6px; z-index: 3; transform: scale(.82); transform-origin: 0 0; }' +
    'html.lab-full.lab-wide .bar #st { display: none; }' +
    'html.lab-full.lab-wide #pad { inset: 0; bottom: 0; padding: 0; opacity: 1; display: block; }' +
    'html.lab-full.lab-wide #pad .ss button { height: auto; }' +
    '@media (max-height: 400px) { html.lab-full.lab-wide #pad .dp { transform: scale(.82); transform-origin: 0 100%; } html.lab-full.lab-wide #pad .ab { transform: scale(.82); transform-origin: 100% 100%; } }' +
    'html.lab-full.lab-wide #pad .dp { position: absolute; left: max(16px, env(safe-area-inset-left)); bottom: max(18px, env(safe-area-inset-bottom)); margin: 0; }' +
    'html.lab-full.lab-wide #pad .ab { position: absolute; right: max(16px, env(safe-area-inset-right)); bottom: max(34px, env(safe-area-inset-bottom)); margin: 0; }' +
    'html.lab-full.lab-wide #pad .ss { position: absolute; right: max(14px, env(safe-area-inset-right)); top: max(10px, env(safe-area-inset-top)); bottom: auto; left: auto; height: auto; width: auto; display: flex; align-items: center; margin: 0; transform: scale(.85); transform-origin: 100% 0; }' +
    'html.lab-full.lab-wide #pad > * { pointer-events: auto; }' +
    '@media (hover: hover) and (pointer: fine) { html.lab-full.lab-wide #pad { display: none; } }';
  document.head.appendChild(css2);
  bar.insertBefore(full, st);
  const scrEl = () => document.getElementById('cv') || document.getElementById('scr');
  const wrap = document.querySelector('.wrap'); let isFull = false, wasFree = true;
  // 横向きの ときに 左右に とって おく 幅 (十字キーと A・B が 画面に かさならない ように、実際の 大きさから)
  const sideW = () => { let w = 150; ['#pad .dp', '#pad .ab'].forEach(q => { const e = document.querySelector(q); if (e) w = Math.max(w, e.getBoundingClientRect().width + 26); }); return Math.min(w, 260); };
  const size = () => { const el = scrEl(); if (!el) return;
    if (!isFull) { el.style.width = el.style.height = el.style.marginLeft = el.style.marginRight = ''; if (LAB.intPx) snap(el, el.getBoundingClientRect().width); return; }
    const old = document.documentElement.classList.contains('scr-old'), W0 = wrap.clientWidth - (old ? 12 : 0), wide = W0 > (wrap.clientHeight - bar.offsetHeight - 18) * 1.15, H = wide ? wrap.clientHeight - (document.documentElement.classList.contains('scr-old') ? 12 : 0) : wrap.clientHeight - bar.offsetHeight - 18, W = wide ? W0 - 2 * sideW() : W0, cs = getComputedStyle(el).aspectRatio.split('/'), cv = el.tagName === 'CANVAS';
    const ratio = cv ? el.width / el.height : (parseFloat(cs[0]) / parseFloat(cs[1] || 1) || 1.6);
    document.documentElement.classList.toggle('lab-wide', wide);
    // パソコン (マウス) の 横長 全画面は、上下に 少し 余裕を のこす (ぎりぎりだと 上が 見切れて 見える。2026-12-16)
    const pc = wide && matchMedia('(hover: hover) and (pointer: fine)').matches;
    const h = wide ? (pc ? Math.floor(H * 0.94) : H) : Math.max(120, H - 200), w = Math.floor(Math.min(W, h * ratio));
    el.style.width = w + 'px'; el.style.height = Math.floor(w / ratio) + 'px'; if (LAB.intPx) snap(el, w); };
  // ドットを そろえる (整数倍、自動): 画面の 1 ドットを 実際の 画面の 点 (デバイスピクセル) の 整数倍に する (2026-12-16)。
  // ふつうは 枠の 幅いっぱいに のばすので 2.37 倍 などに なり、ドットの 大きさが 2 点と 3 点で ばらつく (Linux の Firefox などで 目立つ)。
  // 入る いちばん 大きい 整数倍に 小さく して、まん中に おく。拡大率 (devicePixelRatio) が 1.25 などでも そろう
  const snap = (el, bw) => { const cv = el.tagName === 'CANVAS', W = cv ? el.width : 0, H = cv ? el.height : 0; if (!W || !H || !(bw > 0)) return;
    const st = getComputedStyle(el), num = v => parseFloat(v) || 0, bb = st.boxSizing === 'border-box';
    const bx = num(st.borderLeftWidth) + num(st.borderRightWidth) + num(st.paddingLeft) + num(st.paddingRight), by = num(st.borderTopWidth) + num(st.borderBottomWidth) + num(st.paddingTop) + num(st.paddingBottom);
    const dpr = devicePixelRatio || 1, r = ((bw - bx) * dpr + 0.01) / W, n = Math.floor(r);
    // 高解像度の 画面 (スマホ・Retina など 拡大率 2 以上) で 1 ドットが 4 点 以上 ある ときは ばらつきが 目に 見えないので そのまま。
    // 小さく しすぎる (2 割 より 多く) ときも そのまま
    if (n < 1 || (dpr >= 2 && r >= 4) || n / r < 0.8) return;
    const cw = n * W / dpr, ch = n * H / dpr, d = (bw - bx - cw) / 2;
    // 外がわの 余白は 今の 値 (スマホで はしまで 出す マイナスの 余白 など) に 半分ずつ 足して、まん中に そろえる
    const ml = num(st.marginLeft), mr = num(st.marginRight);
    el.style.width = (bb ? cw + bx : cw) + 'px'; el.style.height = (bb ? ch + by : ch) + 'px'; el.style.marginLeft = (ml + d) + 'px'; el.style.marginRight = (mr + d) + 'px'; };
  LAB.intPx = false;
  // 画面の 外がわ (#player) の 幅が 変わった ときも 合わせ直す (ゲームを 開いた・説明書を 出した など。窓の 大きさは 同じ でも 変わる)
  let roW = -1; const ro = window.ResizeObserver ? new ResizeObserver(es => { const w = es[0].contentRect.width; if (LAB.intPx && Math.abs(w - roW) > .5) { roW = w; size(); } }) : null;
  // 画面の ドット数 (256×224 と 256×240 など) が 変わった ときも
  const mo = new MutationObserver(() => { if (LAB.intPx) size(); });
  LAB.setInt = on => { LAB.intPx = !!on; document.documentElement.classList.toggle('int-px', LAB.intPx); const el = scrEl(), p = el && el.parentElement;
    if (ro && p) { ro.disconnect(); roW = -1; if (LAB.intPx) ro.observe(p); } mo.disconnect(); if (LAB.intPx && el) mo.observe(el, { attributes: true, attributeFilter: ['width', 'height'] }); size(); };
  LAB.sizeScr = () => size();
  LAB.setInt(true);   // いつも 自動で そろえる (メニューは 作らない。2026-12-16 持ち主の 指示)
  const paintFull = () => { full.innerHTML = isFull ? FO : FI; full.title = isFull ? '全画面を やめる' : '全画面に する'; full.setAttribute('aria-label', full.title); full.setAttribute('aria-pressed', isFull); };
  LAB.setFull = on => { if (on === isFull) return; isFull = on; const de = document.documentElement;
    de.classList.toggle('lab-full', on); if (!on) de.classList.remove('lab-wide');
    if (on) { wasFree = LAB.free; if (!LAB.free) LAB.setFree(true); if (LAB.started) LAB.setFree(false);   /* ロック中なら いったん はずして から 全画面 (2026-12-11) */ const rq = de.requestFullscreen || de.webkitRequestFullscreen; if (rq) { try { const p = rq.call(de); if (p && p.catch) p.catch(() => {}); } catch (_) {} } }
    else { const fe = document.fullscreenElement || document.webkitFullscreenElement, ex = document.exitFullscreen || document.webkitExitFullscreen; if (fe && ex) { try { const p = ex.call(document); if (p && p.catch) p.catch(() => {}); } catch (_) {} } if (!LAB.free) LAB.setFree(true); setTimeout(LAB.toTop, 60); }   /* もどった ときは ゲーム画面の 位置へ。 ときは ロック なし (2026-12-11) */
    paintFull(); size(); setTimeout(size, 250); };
  LAB.isFull = () => isFull;
  full.onclick = () => LAB.setFull(!isFull);
  let hadNative = false;
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(t => document.addEventListener(t, () => { const fe = document.fullscreenElement || document.webkitFullscreenElement; if (fe) hadNative = true; else if (hadNative) { hadNative = false; LAB.setFull(false); } size(); }));
  addEventListener('keydown', e => { if (e.key === 'Escape' && isFull) LAB.setFull(false); });
  addEventListener('resize', () => { if (isFull || LAB.intPx) size(); });
  { const f0 = LAB.fit; LAB.fit = () => { f0(); if (isFull) size(); }; }
  paintFull();
})();

// 状態の セーブ・ロード・再開 (じっけんページ 共通)。
//   LAB.state({ page, every, ready, save, load, quick }) … ページが 1 回 よぶ。quick: true なら、自動の 保存 (クイックセーブ) と「前に 遊んだ つづきが あります」は、≡ の「クイックセーブ」を オンに した ゲームだけ (ゲームごとに この 端末に おぼえる)。save() は しまう データ (Promise でも よい)、load(データ) は もどす。
//   LAB.stateOpen(key) … プログラムや ゲームを 始めた ときに よぶ。key は 中身から 決めた 名前 (null なら ボタンを かくす)。
// しまう 場所は ブラウザの 中 (IndexedDB) だけ。m・m2〜m5 = セーブの 5 つの 場所、a = 自動 (ページを はなれる とき。every が あれば その 間かくでも)。
(function () {
  'use strict';
  const LAB = window.LAB, bar = document.querySelector('.bar');
  if (!LAB || !bar) return;
  const mk = (tag, id, text) => { const e = document.createElement(tag); e.id = id; if (text) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
  const svb = mk('button', 'svb', 'セーブ…'), ldb = mk('button', 'ldb', 'ロード…'), qsb = mk('button', 'qsb', '');
  svb.insertAdjacentHTML('afterbegin', '<svg width="11" height="11" viewBox="0 0 11 11" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true" style="vertical-align:-1px;margin-right:8px"><rect x="0" y="0" width="10" height="1"/><rect x="0" y="1" width="1" height="1"/><rect x="2" y="1" width="5" height="1"/><rect x="10" y="1" width="1" height="1"/><rect x="0" y="2" width="1" height="1"/><rect x="2" y="2" width="3" height="1"/><rect x="6" y="2" width="1" height="1"/><rect x="10" y="2" width="1" height="1"/><rect x="0" y="3" width="1" height="1"/><rect x="2" y="3" width="5" height="1"/><rect x="10" y="3" width="1" height="1"/><rect x="0" y="4" width="1" height="1"/><rect x="10" y="4" width="1" height="1"/><rect x="0" y="5" width="1" height="1"/><rect x="2" y="5" width="7" height="1"/><rect x="10" y="5" width="1" height="1"/><rect x="0" y="6" width="1" height="1"/><rect x="2" y="6" width="1" height="1"/><rect x="8" y="6" width="1" height="1"/><rect x="10" y="6" width="1" height="1"/><rect x="0" y="7" width="1" height="1"/><rect x="2" y="7" width="1" height="1"/><rect x="8" y="7" width="1" height="1"/><rect x="10" y="7" width="1" height="1"/><rect x="0" y="8" width="1" height="1"/><rect x="2" y="8" width="1" height="1"/><rect x="8" y="8" width="1" height="1"/><rect x="10" y="8" width="1" height="1"/><rect x="0" y="9" width="1" height="1"/><rect x="2" y="9" width="1" height="1"/><rect x="8" y="9" width="1" height="1"/><rect x="10" y="9" width="1" height="1"/><rect x="0" y="10" width="11" height="1"/></svg>'); ldb.insertAdjacentHTML('afterbegin', '<svg width="11" height="11" viewBox="0 0 11 11" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true" style="vertical-align:-1px;margin-right:8px"><rect x="0" y="1" width="4" height="1"/><rect x="0" y="2" width="11" height="1"/><rect x="0" y="3" width="1" height="1"/><rect x="10" y="3" width="1" height="1"/><rect x="0" y="4" width="1" height="1"/><rect x="10" y="4" width="1" height="1"/><rect x="0" y="5" width="1" height="1"/><rect x="10" y="5" width="1" height="1"/><rect x="0" y="6" width="1" height="1"/><rect x="10" y="6" width="1" height="1"/><rect x="0" y="7" width="1" height="1"/><rect x="10" y="7" width="1" height="1"/><rect x="0" y="8" width="1" height="1"/><rect x="10" y="8" width="1" height="1"/><rect x="0" y="9" width="11" height="1"/><rect x="5" y="4" width="1" height="1"/><rect x="4" y="5" width="3" height="1"/><rect x="5" y="6" width="1" height="1"/><rect x="5" y="7" width="1" height="1"/></svg>');   // 独自の ドット絵 アイコン (2026-12-16)。文字は 別の テキストに 残す (英語の おきかえ用)
  const slots = mk('div', 'slots');
  const res = mk('div', 'resume'), rest = mk('span', 'rest'), resb = mk('button', 'resb', 'つづきから 再開'), resx = mk('button', 'resx', '×'), msg = mk('div', 'smsg');
  qsb.hidden = res.hidden = msg.hidden = true; svb.disabled = ldb.disabled = true;   // セーブ・ロードは いつも 見せる (ゲームの 前は おせない) slots.setAttribute('role', 'dialog'); resx.setAttribute('aria-label', 'とじる');
  const resimg = document.createElement('img'); resimg.alt = ''; resimg.hidden = true;
  res.append(resimg, rest, resb, resx);
  // セーブと ロードは ≡ の メニューの 中に 置く。メニューが ない ページでは、ここで ≡ と メニューを 作る (body に 置く: iPhone で 切れない ように)。
  let menu = document.getElementById('menu'), menub = document.getElementById('menub'), own = false;
  if (!menu || !menub) {
    own = true;
    menub = mk('button', 'menub', '≡'); menub.setAttribute('aria-label', 'メニュー'); menub.setAttribute('aria-haspopup', 'true'); menub.setAttribute('aria-expanded', 'false'); menub.hidden = true;
    bar.insertBefore(menub, document.getElementById('lock') || document.getElementById('st'));
    menu = mk('div', 'menu'); menu.hidden = true; document.body.appendChild(menu);
  }
  // ≡ は 全画面ボタンの すぐ 右に 置く
  { const fb = document.getElementById('full'); if (fb && fb.parentNode === bar) fb.insertAdjacentElement('afterend', menub); else bar.insertBefore(menub, document.getElementById('st')); }
  // ロードと セーブは メニューの 一番 上に 置く (ロード → セーブ の 順、2026-12-11)。下の 項目とは 線で 分ける
  const mhead = mk('div', 'smh', 'つづき'); mhead.className = 'mh mh0'; mhead.hidden = false;
  if (own) menu.append(mhead, ldb, svb, qsb);
  else { const sep = mk('div', 'smsep'); sep.style.cssText = 'border-top:1px solid #5a554b;margin:4px 0'; sep.setAttribute('aria-hidden', 'true'); menu.prepend(mhead, ldb, svb, qsb, sep); }
  const menuShow = on => {
    menu.hidden = !on; menub.setAttribute('aria-expanded', on);
    if (on && own) { const r = menub.getBoundingClientRect(); menu.style.top = (r.bottom + scrollY + 4) + 'px'; menu.style.left = Math.max(8, Math.min(r.left + scrollX, scrollX + innerWidth - menu.offsetWidth - 8)) + 'px'; }
  };
  if (own) {
    menub.addEventListener('click', e => { e.stopPropagation(); menuShow(menu.hidden); });
    addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) menuShow(false); });
  }
  // セーブ・ロードの 一覧と お知らせは、画面の 上に 浮いた ウィンドウで 出す (ページの ならびを 動かさない)。body に 置く。
  const back = mk('div', 'slotback'); back.hidden = true; back.appendChild(slots); slots.hidden = false;
  // 「前に 遊んだ つづきが あります」も 浮かせる (ページの ならびを 動かさない)。15 秒で 自分で 消える。
  document.body.append(res, back, msg);
  const css = document.createElement('style');
  css.textContent = '#slotback { position: fixed; inset: 0; z-index: 2147483000; background: rgba(0,0,0,.55); display: flex; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box; } #slotback[hidden] { display: none; }' +
    '#slots { width: min(320px, 100%); background: #2b2924; border: 1px solid #ffd23f; border-radius: 12px; padding: 12px; box-shadow: 0 10px 30px rgba(0,0,0,.7); font-size: 14px; display: flex; flex-direction: column; gap: 6px; box-sizing: border-box; }' +
    '#slots .pic { width: 64px; height: 60px; flex: none; border-radius: 4px; background: #000; object-fit: contain; image-rendering: pixelated; border: 1px solid #5a554b; box-sizing: border-box; } #slots span.pic { background: none; border-color: transparent; } #slots button { padding: 6px 12px 6px 6px !important; } #resume img { width: 48px; height: 45px; border-radius: 4px; background: #000; object-fit: contain; image-rendering: pixelated; } #resume img[hidden] { display: none; }' +
    '#slots .none { color: #cfc8b8; font-size: 13px; line-height: 1.6; } #slots b { color: #ffd23f; margin-bottom: 2px; } #slots button { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; padding: 10px 12px; font-weight: 700; } #slots button small { color: #cfc8b8; font-weight: 400; margin-left: auto; } #slots button:disabled { opacity: .45; } #slots #slotx { justify-content: center; font-weight: 400; margin-top: 4px; }' +
    '#smsg { position: fixed; left: 50%; top: 14px; transform: translateX(-50%); z-index: 2147483001; background: #2b2924; color: #f1ecdf; border: 1px solid #ffd23f; border-radius: 999px; padding: 8px 16px; font-size: 13px; box-shadow: 0 6px 18px rgba(0,0,0,.6); white-space: nowrap; pointer-events: none; }' +
    '#resume { position: fixed; left: 50%; top: 58px; transform: translateX(-50%); z-index: 2147482999; width: min(360px, calc(100vw - 16px)); box-sizing: border-box; background: #2b2924; color: #f1ecdf; border: 1px solid #ffd23f; border-radius: 12px; padding: 8px 10px; font-size: 13px; box-shadow: 0 8px 24px rgba(0,0,0,.7); }' +
    '#resume:not([hidden]) { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; } #resume button { padding: 6px 10px; } #resume #rest { flex: 1 1 0; min-width: 0; } #resume #resb { margin-left: auto; }' +
    '#resb { background: #ffd23f; color: #000; border-color: #ffd23f; }' +
    (own ? '#menub { font-size: 18px; line-height: 1; padding: 7px 12px; }' +
      '#menu { position: absolute; z-index: 50; width: min(300px, calc(100vw - 16px)); max-height: 70vh; overflow-y: auto; background: #2b2924; border: 1px solid #ffd23f; border-radius: 10px; padding: 6px; box-shadow: 0 8px 24px rgba(0,0,0,.6); box-sizing: border-box; }' +
      '#menu button { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; border: 0; background: none; font-weight: 400; padding: 9px 10px; border-radius: 6px; }' +
      '#menu button:hover, #menu button:active { background: #3d3a34; }' +
      '#menu .mh { color: #ffd23f; font-size: 12px; padding: 8px 10px 2px; }' : '') +
    '#menu [hidden] { display: none !important; }';
  document.head.appendChild(css);
  let h = null, key = null, wait = null, open = false, token = 0, msgT = 0, resT = 0;
  const db = (mode, f) => new Promise((ok, ng) => {
    let r; try { r = indexedDB.open('lab-state', 1); } catch (e) { ng(e); return; }
    r.onupgradeneeded = () => r.result.createObjectStore('s');
    r.onerror = () => ng(r.error);
    r.onsuccess = () => { const d = r.result, t = d.transaction('s', mode), q = f(t.objectStore('s')); t.oncomplete = () => { d.close(); ok(q && q.result); }; t.onerror = t.onabort = () => { d.close(); ng(t.error); }; };
  });
  const name = slot => h.page + ':' + key + ':' + slot;
  const ok = () => !!(h && key && (!h.ready || h.ready()));
  const say = m => { msg.textContent = m; msg.hidden = false; clearTimeout(msgT); msgT = setTimeout(() => { msg.hidden = true; }, 2500); };
  const close = () => { open = false; res.hidden = true; clearTimeout(resT); };
  // セーブの 場所は 5 つ。名前は m (1 番)、m2 〜 m5。しまった 時こくは 小さい 表 (t) に べつに 持つ (大きい データを 読まずに 一覧を 出す ため)。
  const SLOTS = ['m', 'm2', 'm3', 'm4', 'm5'];
  // その 時の 画面を 小さい 絵に する (表 t に いっしょに しまう)
  const shot = () => {
    try {
      const c = document.getElementById('cv') || document.querySelector('#scr canvas'); if (!c || !c.width || !c.height) return '';
      const o = document.createElement('canvas'); o.width = 128; o.height = Math.max(1, Math.round(128 * c.height / c.width));
      const x = o.getContext('2d'); x.imageSmoothingEnabled = c.width > 256; x.fillStyle = '#000'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 0, 0, o.width, o.height);
      return o.toDataURL('image/png');
    } catch (_) { return ''; }
  };
  const info = v => (v && typeof v === 'object') ? v : { t: v || 0, img: '' };
  const when = t => { if (!t) return 'あり'; const d = new Date(t), z = n => (n < 10 ? '0' : '') + n; return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + z(d.getMinutes()); };
  const hideSlots = () => { back.hidden = true; };
  back.addEventListener('click', e => { if (e.target === back) hideSlots(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !back.hidden) { e.stopPropagation(); hideSlots(); } }, true);
  const showSlots = saving => {
    if (!ok() && !(wait && key && !saving)) return; const k = key; close();
    Promise.all([db('readonly', s => s.get(name('t'))), db('readonly', s => s.getAllKeys())]).then(r => {
      if (k !== key) return;
      const times = r[0] || {}, have = new Set(r[1]);
      slots.textContent = ''; const head = document.createElement('b'); head.textContent = saving ? 'どこに セーブ しますか?' : 'どれを ロード しますか?'; slots.appendChild(head);
      // ロードで 1 つも セーブが ない ときは、ない ことを 知らせる
      if (!saving && !SLOTS.some(sl => have.has(name(sl)))) {
        head.textContent = 'セーブした データは ありません'; const note = document.createElement('span'); note.className = 'none'; note.textContent = '≡ の「セーブ…」で しまうと、ここから もどせます。';
        const c = mk('button', 'slotx', 'とじる'); c.onclick = hideSlots; slots.append(note, c); back.hidden = false; return;
      }
      SLOTS.forEach((sl, i) => {
        const used = have.has(name(sl)), b = mk('button', 'slot' + (i + 1), String(i + 1)), sm = document.createElement('small');
        const inf = info(times[sl]), pic = document.createElement(used && inf.img ? 'img' : 'span'); pic.className = 'pic';
        if (used && inf.img && /^data:image\/png;base64,/.test(inf.img)) { pic.src = inf.img; pic.alt = ''; }
        b.insertBefore(pic, b.firstChild); sm.textContent = used ? when(inf.t) : 'データ なし'; b.appendChild(sm); b.disabled = !saving && !used;
        b.onclick = () => { hideSlots(); if (saving) save(sl).then(x => say(x ? (i + 1) + ' 番に セーブ しました' : 'セーブ できません でした')); else { if (wait) { const go = wait; wait = null; go(); token++; close(); }   // 始める 前なら、ゲームを 始めて から ロード (「つづきが あります」は 出さない)
          load(sl).then(x => say(x ? (i + 1) + ' 番を ロード しました' : 'ロード できません でした')); } };
        slots.appendChild(b);
      });
      const x = mk('button', 'slotx', 'やめる'); x.onclick = hideSlots; slots.appendChild(x);
      back.hidden = false;
    }).catch(() => say('セーブの 場所を 開けません でした'));
  };
  const save = slot => {
    if (!ok()) return Promise.resolve(false);
    const n = name(slot);
    const tn = name('t'), img = shot();
    return Promise.resolve().then(() => h.save()).then(j => db('readwrite', s => { s.put({ v: 1, t: Date.now(), j: j }, n); const q = s.get(tn); q.onsuccess = () => { const o = q.result || {}; o[slot] = { t: Date.now(), img: img }; s.put(o, tn); }; })).then(() => true, () => false);
  };
  const load = slot => {
    if (!ok()) return Promise.resolve(false);
    const k = key;
    return db('readonly', s => s.get(name(slot))).then(d => { if (!d || k !== key || !ok()) return false; return Promise.resolve(h.load(d.j)).then(() => true); }).catch(() => false);
  };
  // クイックセーブの オン・オフ (quick の ページだけ)。はじめは オフ
  const QK = () => 'lab-quick:' + (h && h.page) + ':' + key;
  const quickOn = () => { if (!h || !h.quick) return true; try { return localStorage.getItem(QK()) === '1'; } catch (_) { return false; } };
  const qsLabel = () => { qsb.textContent = 'クイックセーブ: ' + (quickOn() ? 'オン' : 'オフ'); qsb.setAttribute('aria-pressed', quickOn()); };
  const auto = () => { if (!open && quickOn()) save('a'); };
  LAB.state = o => { h = o; if (o.every) setInterval(() => { if (!document.hidden) auto(); }, o.every); };
  // ゲームを 始める 前 (タップで スタート を 待つ 間) でも ロード できる ように する。go は ゲームを 始める 関数 (2026-12-11)
  LAB.stateWait = (k, go) => { key = k || null; wait = key ? go : null; ++token; close(); hideSlots(); svb.disabled = true; ldb.disabled = !key; qsb.hidden = true; if (own) menub.hidden = !key; };
  LAB.stateOpen = k => {
    key = k || null; wait = null; const id = ++token; close(); hideSlots(); svb.disabled = ldb.disabled = !key; qsb.hidden = !key || !(h && h.quick); if (key) qsLabel(); if (own) { menub.hidden = !key; if (!key) menuShow(false); }
    if (!h || !key || !quickOn()) return;
    Promise.all([db('readonly', s => s.getKey(name('a'))), db('readonly', s => s.get(name('t')))]).then(r => {
      if (r[0] === undefined || id !== token) return;
      const inf = info((r[1] || {}).a), m = inf.t ? Math.max(0, Math.round((Date.now() - inf.t) / 60000)) : -1;
      rest.textContent = '前に 遊んだ つづきが あります' + (m < 0 ? '' : ' (' + (m < 1 ? 'たった今' : m < 60 ? m + ' 分前' : m < 1440 ? Math.round(m / 60) + ' 時間前' : Math.round(m / 1440) + ' 日前') + ')');
      const ok2 = inf.img && /^data:image\/png;base64,/.test(inf.img); resimg.hidden = !ok2; if (ok2) resimg.src = inf.img;
      open = true; res.hidden = false; clearTimeout(resT); resT = setTimeout(close, 15000);
    }).catch(() => {});
  };
  // 中身から 名前を 決める (中身が 変わると 古い 状態は 使われない)
  LAB.stateKey = a => { let x = 0; const n = a.length, str = typeof a === 'string'; for (let i = 0; i < n; i++) x = (x * 31 + (str ? a.charCodeAt(i) : a[i])) | 0; return n + '-' + (x >>> 0).toString(36); };
  // メニューの 中の ボタン: ページ側の メニューの 処理に わたさず、ここで メニューを とじる
  const pick = (b, fn) => b.addEventListener('click', e => { e.stopPropagation(); menuShow(false); fn(); });
  pick(svb, () => showSlots(true));
  pick(qsb, () => { const on = !quickOn(); try { if (on) localStorage.setItem(QK(), '1'); else localStorage.removeItem(QK()); } catch (_) {} qsLabel();
    if (on) { save('a'); say('クイックセーブ オン: つぎに 開くと つづきから 遊べます'); }
    else { if (ok()) db('readwrite', s => s.delete(name('a'))).catch(() => {}); close(); say('クイックセーブ オフ'); } });
  pick(ldb, () => showSlots(false));
  resb.onclick = () => load('a').then(r => { close(); say(r ? 'つづきから 再開 しました' : '再開 できません でした'); });
  resx.onclick = close;
  document.addEventListener('visibilitychange', () => { if (document.hidden) auto(); });
  addEventListener('pagehide', auto);
  try { indexedDB.deleteDatabase('re8-state'); } catch (_) {}
})();
