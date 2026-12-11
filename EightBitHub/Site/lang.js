// 英語 / 日本語の 切りかえ。index.html の ゲーム一覧の 前で 読む (この 時点で 上の 部品は できて いる)
// 決め方: localStorage 're8-lang' (自分で えらんだ 言語) → なければ DEF (ブラウザの 言語)
// 日本語の 文字を そのまま 鍵に して、英語に おきかえる。あとから 出る 文字も MutationObserver で おきかえる
(() => {
  const DEF = (/^ja\b/i.test(navigator.language || '') ? 'ja' : 'en');   // ブラウザの 言語で 自動: 日本語なら 日本語、それ以外は 英語 (2026-12-10、持ち主の 指示)。自分で えらんだら そちらが 優先
  let L = DEF; try { L = localStorage.getItem('re8-lang') || DEF; } catch (_) {}
  window.LANG = L;
  const EN = window.EN_UI || {}, RX = window.EN_RX || [];
  Object.assign(EN, window.EN_GAMES || {});
  const T = s => { if (L !== 'en' || typeof s !== 'string') return s; const k = s.trim(); if (!k) return s;
    let v = EN[k]; if (v === undefined) { for (const [r, f] of RX) { const m = k.match(r); if (m) { v = f.replace(/\$(\d)/g, (_, i) => T(m[i])); break; } } }
    return v === undefined ? s : s.replace(k, v); };
  window.T = T;
  document.documentElement.lang = L;
  // ≡ の サイドメニュー (2026-12-10): 日本語 / English の 切りかえと 主な リンク。ボタンの id は 前の まま langb (hub.js が ログインの 横に 動かす)
  const h1 = document.querySelector('.mast') || document.querySelector('h1');
  if (h1) {
    const J = L !== 'en', b = document.createElement('button'); b.id = 'langb'; b.type = 'button'; b.className = 'sideb';
    b.setAttribute('aria-label', J ? 'メニュー' : 'Menu'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'sidenav');
    b.innerHTML = '<svg width="20" height="16" viewBox="0 0 20 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true" style="display:block;flex:none;align-self:center"><path d="M2 2.5h16M2 8h16M2 13.5h16"/></svg>';   // 3 本線は SVG (span を CSS で 描くと 古い iPhone の WebView で 幅が 0 に なって 見えない。2026-12-11)
    const d = document.createElement('div'); d.id = 'sidenav'; d.hidden = true;
    // メニューの ドット絵 アイコン (11×11、1 ドット = 1px。2026-12-11)
    const PX = {fav: '<rect x="5" y="0" width="1" height="1"/><rect x="5" y="1" width="1" height="1"/><rect x="4" y="2" width="3" height="1"/><rect x="4" y="3" width="3" height="1"/><rect x="0" y="4" width="11" height="1"/><rect x="1" y="5" width="9" height="1"/><rect x="2" y="6" width="7" height="1"/><rect x="2" y="7" width="7" height="1"/><rect x="1" y="8" width="4" height="1"/><rect x="6" y="8" width="4" height="1"/><rect x="1" y="9" width="3" height="1"/><rect x="7" y="9" width="3" height="1"/><rect x="1" y="10" width="1" height="1"/><rect x="9" y="10" width="1" height="1"/>', hist: '<rect x="3" y="0" width="5" height="1"/><rect x="2" y="1" width="1" height="1"/><rect x="8" y="1" width="1" height="1"/><rect x="1" y="2" width="1" height="1"/><rect x="5" y="2" width="1" height="1"/><rect x="9" y="2" width="1" height="1"/><rect x="0" y="3" width="1" height="1"/><rect x="5" y="3" width="1" height="1"/><rect x="10" y="3" width="1" height="1"/><rect x="0" y="4" width="1" height="1"/><rect x="5" y="4" width="1" height="1"/><rect x="10" y="4" width="1" height="1"/><rect x="0" y="5" width="1" height="1"/><rect x="5" y="5" width="3" height="1"/><rect x="10" y="5" width="1" height="1"/><rect x="0" y="6" width="1" height="1"/><rect x="10" y="6" width="1" height="1"/><rect x="0" y="7" width="1" height="1"/><rect x="10" y="7" width="1" height="1"/><rect x="1" y="8" width="1" height="1"/><rect x="9" y="8" width="1" height="1"/><rect x="2" y="9" width="1" height="1"/><rect x="8" y="9" width="1" height="1"/><rect x="3" y="10" width="5" height="1"/>', about: '<rect x="3" y="0" width="5" height="1"/><rect x="2" y="1" width="7" height="1"/><rect x="1" y="2" width="4" height="1"/><rect x="6" y="2" width="4" height="1"/><rect x="0" y="3" width="11" height="1"/><rect x="0" y="4" width="4" height="1"/><rect x="6" y="4" width="5" height="1"/><rect x="0" y="5" width="5" height="1"/><rect x="6" y="5" width="5" height="1"/><rect x="0" y="6" width="5" height="1"/><rect x="6" y="6" width="5" height="1"/><rect x="0" y="7" width="5" height="1"/><rect x="6" y="7" width="5" height="1"/><rect x="1" y="8" width="3" height="1"/><rect x="7" y="8" width="3" height="1"/><rect x="2" y="9" width="7" height="1"/><rect x="3" y="10" width="5" height="1"/>', play: '<rect x="1" y="2" width="9" height="1"/><rect x="0" y="3" width="11" height="1"/><rect x="0" y="4" width="2" height="1"/><rect x="3" y="4" width="5" height="1"/><rect x="9" y="4" width="2" height="1"/><rect x="0" y="5" width="1" height="1"/><rect x="4" y="5" width="3" height="1"/><rect x="8" y="5" width="1" height="1"/><rect x="10" y="5" width="1" height="1"/><rect x="0" y="6" width="2" height="1"/><rect x="3" y="6" width="4" height="1"/><rect x="8" y="6" width="3" height="1"/><rect x="0" y="7" width="11" height="1"/><rect x="0" y="8" width="4" height="1"/><rect x="7" y="8" width="4" height="1"/><rect x="1" y="9" width="2" height="1"/><rect x="8" y="9" width="2" height="1"/>', learn: '<rect x="1" y="1" width="3" height="1"/><rect x="7" y="1" width="3" height="1"/><rect x="0" y="2" width="1" height="1"/><rect x="4" y="2" width="1" height="1"/><rect x="6" y="2" width="1" height="1"/><rect x="10" y="2" width="1" height="1"/><rect x="0" y="3" width="1" height="1"/><rect x="2" y="3" width="1" height="1"/><rect x="4" y="3" width="1" height="1"/><rect x="6" y="3" width="1" height="1"/><rect x="8" y="3" width="1" height="1"/><rect x="10" y="3" width="1" height="1"/><rect x="0" y="4" width="1" height="1"/><rect x="4" y="4" width="1" height="1"/><rect x="6" y="4" width="1" height="1"/><rect x="10" y="4" width="1" height="1"/><rect x="0" y="5" width="1" height="1"/><rect x="2" y="5" width="1" height="1"/><rect x="4" y="5" width="1" height="1"/><rect x="6" y="5" width="1" height="1"/><rect x="8" y="5" width="1" height="1"/><rect x="10" y="5" width="1" height="1"/><rect x="0" y="6" width="1" height="1"/><rect x="4" y="6" width="1" height="1"/><rect x="6" y="6" width="1" height="1"/><rect x="10" y="6" width="1" height="1"/><rect x="0" y="7" width="1" height="1"/><rect x="2" y="7" width="1" height="1"/><rect x="4" y="7" width="1" height="1"/><rect x="6" y="7" width="1" height="1"/><rect x="8" y="7" width="1" height="1"/><rect x="10" y="7" width="1" height="1"/><rect x="0" y="8" width="1" height="1"/><rect x="4" y="8" width="1" height="1"/><rect x="6" y="8" width="1" height="1"/><rect x="10" y="8" width="1" height="1"/><rect x="1" y="9" width="4" height="1"/><rect x="6" y="9" width="4" height="1"/><rect x="4" y="10" width="3" height="1"/>', make: '<rect x="8" y="0" width="2" height="1"/><rect x="7" y="1" width="4" height="1"/><rect x="6" y="2" width="1" height="1"/><rect x="8" y="2" width="3" height="1"/><rect x="5" y="3" width="1" height="1"/><rect x="7" y="3" width="1" height="1"/><rect x="9" y="3" width="1" height="1"/><rect x="4" y="4" width="1" height="1"/><rect x="6" y="4" width="1" height="1"/><rect x="8" y="4" width="1" height="1"/><rect x="3" y="5" width="1" height="1"/><rect x="5" y="5" width="1" height="1"/><rect x="7" y="5" width="1" height="1"/><rect x="2" y="6" width="1" height="1"/><rect x="4" y="6" width="1" height="1"/><rect x="6" y="6" width="1" height="1"/><rect x="1" y="7" width="2" height="1"/><rect x="5" y="7" width="1" height="1"/><rect x="1" y="8" width="3" height="1"/><rect x="0" y="9" width="4" height="1"/>', credits: '<rect x="1" y="1" width="3" height="1"/><rect x="7" y="1" width="3" height="1"/><rect x="0" y="2" width="5" height="1"/><rect x="6" y="2" width="5" height="1"/><rect x="0" y="3" width="11" height="1"/><rect x="0" y="4" width="11" height="1"/><rect x="0" y="5" width="11" height="1"/><rect x="1" y="6" width="9" height="1"/><rect x="2" y="7" width="7" height="1"/><rect x="3" y="8" width="5" height="1"/><rect x="4" y="9" width="3" height="1"/><rect x="5" y="10" width="1" height="1"/>', source: '<rect x="0" y="0" width="11" height="1"/><rect x="0" y="1" width="1" height="1"/><rect x="10" y="1" width="1" height="1"/><rect x="0" y="2" width="1" height="1"/><rect x="2" y="2" width="1" height="1"/><rect x="10" y="2" width="1" height="1"/><rect x="0" y="3" width="1" height="1"/><rect x="3" y="3" width="1" height="1"/><rect x="10" y="3" width="1" height="1"/><rect x="0" y="4" width="1" height="1"/><rect x="4" y="4" width="1" height="1"/><rect x="10" y="4" width="1" height="1"/><rect x="0" y="5" width="1" height="1"/><rect x="3" y="5" width="1" height="1"/><rect x="10" y="5" width="1" height="1"/><rect x="0" y="6" width="1" height="1"/><rect x="2" y="6" width="1" height="1"/><rect x="5" y="6" width="3" height="1"/><rect x="10" y="6" width="1" height="1"/><rect x="0" y="7" width="1" height="1"/><rect x="10" y="7" width="1" height="1"/><rect x="0" y="8" width="11" height="1"/><rect x="4" y="9" width="3" height="1"/><rect x="2" y="10" width="7" height="1"/>', basic: '<rect x="0" y="0" width="11" height="1"/><rect x="0" y="1" width="1" height="1"/><rect x="10" y="1" width="1" height="1"/><rect x="0" y="2" width="1" height="1"/><rect x="2" y="2" width="6" height="1"/><rect x="10" y="2" width="1" height="1"/><rect x="0" y="3" width="1" height="1"/><rect x="2" y="3" width="2" height="1"/><rect x="6" y="3" width="2" height="1"/><rect x="10" y="3" width="1" height="1"/><rect x="0" y="4" width="1" height="1"/><rect x="2" y="4" width="6" height="1"/><rect x="10" y="4" width="1" height="1"/><rect x="0" y="5" width="1" height="1"/><rect x="2" y="5" width="2" height="1"/><rect x="6" y="5" width="2" height="1"/><rect x="10" y="5" width="1" height="1"/><rect x="0" y="6" width="1" height="1"/><rect x="2" y="6" width="2" height="1"/><rect x="6" y="6" width="2" height="1"/><rect x="10" y="6" width="1" height="1"/><rect x="0" y="7" width="1" height="1"/><rect x="2" y="7" width="6" height="1"/><rect x="10" y="7" width="1" height="1"/><rect x="0" y="8" width="1" height="1"/><rect x="10" y="8" width="1" height="1"/><rect x="0" y="9" width="11" height="1"/>'};
    const px = k => `<svg width="11" height="11" viewBox="0 0 11 11" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true" style="vertical-align:-1px;margin-right:8px">${PX[k]}</svg>`;
    // テーマの 切りかえは 2026-12-11 に やめた (ダーク 1 つ)。下の data-theme の しくみは もう 使われない
    const TH = [['white', 'ホワイト', 'White'], ['dark', 'ダーク', 'Dark'], ['pink', 'ピンク', 'Pink'], ['term', 'ターミナル', 'Terminal']];
    const thNow = () => { try { return localStorage.getItem('re8-theme') || 'white'; } catch (_) { return 'white'; } };
    const ln = (code, name) => `<button type="button" data-lang="${code}" aria-pressed="${L === code}">${name}</button>`;
    d.innerHTML = `<div class="sd-bg"></div><nav class="sd" aria-label="${J ? 'メニュー' : 'Menu'}"><button type="button" class="sd-x" aria-label="${J ? '閉じる' : 'Close'}">×</button>` +
      `<h3>${J ? '言語' : 'Language'}</h3><div class="sd-lang">${ln('ja', '日本語')}${ln('en', 'English')}</div>` +
      `<h3>${J ? 'マイ リスト' : 'My lists'}</h3><a href="/?g=fav" data-go="fav">${px('fav')}${J ? 'お気に入り' : 'Favorites'}</a><a href="/?g=hist" data-go="hist">${px('hist')}${J ? 'プレイした ゲーム' : 'Played'}</a>` +
      `<h3>${J ? 'メニュー' : 'Menu'}</h3><a href="/about.html">${px('about')}${J ? '8BIT-HUB とは' : 'About 8BIT-HUB'}</a><a href="/">${px('play')}${J ? '遊ぶ' : 'Play'}</a><a href="/#learn">${px('learn')}${J ? '入門' : 'Learn'}</a><a href="/#make"><span aria-hidden="true" style="display:inline-block;width:11px;margin-right:8px;text-align:center">＋</span>${J ? '作る' : 'Make'}</a>` +
      `<a href="/credits.html">${px('credits')}${J ? 'クレジット' : 'Credits'}</a><a href="https://git.satoru.net/8bit-hub/source/">${px('source')}${J ? 'ソース' : 'Source'}</a></nav>`.replace('</nav>', `<h3>${J ? '姉妹サイト' : 'Sister site'}</h3><a href="https://basic-hub.satoru.net/">${px('basic')}BASIC-HUB<small>${J ? 'BASIC の コードが 集まる 場所' : 'The hub for BASIC code'}</small></a></nav>`);
    document.body.appendChild(d);   // iPhone の Safari は スクロールする 箱の 中の fixed を 切るので body に 置く
    const open = o => { d.hidden = !o; b.setAttribute('aria-expanded', String(o)); document.documentElement.classList.toggle('sd-open', o); if (o) d.querySelector('.sd-x').focus(); else b.focus(); };
    b.onclick = () => open(d.hidden);
    d.onclick = e => { const t = e.target;
      if (t.closest('[data-theme]')) { const v = t.closest('[data-theme]').dataset.theme, h = document.documentElement; try { localStorage.setItem('re8-theme', v); } catch (_) {}
        TH.forEach(([k]) => h.classList.toggle('th-' + k, k === v && k !== 'white')); d.querySelectorAll('[data-theme]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.theme === v))); return; }
      if (t.closest('[data-lang]')) { const v = t.closest('[data-lang]').dataset.lang; if (v !== L) { try { localStorage.setItem('re8-lang', v); } catch (_) {} location.reload(); } else open(false); return; }
      if (t.classList.contains('sd-bg') || t.classList.contains('sd-x') || t.closest('a')) open(false); };
    addEventListener('keydown', e => { if (e.key === 'Escape' && !d.hidden) open(false); });
    h1.appendChild(b);
  }
  if (L !== 'en') return;
  if (window.EN_TITLE) document.title = window.EN_TITLE;
  // まとまった 文 (中に code や a が ある もの) は data-en の HTML に 入れかえる。下の スクリプトが 動く 前 なので 部品の つなぎは こわれない
  document.querySelectorAll('[data-en]').forEach(e => { e.innerHTML = e.dataset.en; });
  const ATTR = ['placeholder', 'aria-label', 'title'];
  const fix = root => {
    if (root.nodeType === 3) { const v = T(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; return; }
    if (root.nodeType !== 1 || root.closest('textarea, script, style, #src')) return;
    for (const a of ATTR) { const o = root.getAttribute(a); if (o) { const v = T(o); if (v !== o) root.setAttribute(a, v); } }
    const w = document.createTreeWalker(root, 5); let n; const list = [];
    while ((n = w.nextNode())) list.push(n);
    for (const x of list) { if (x === root) continue; if (x.nodeType === 3) { if (x.parentNode && x.parentNode.closest('textarea, script, style')) continue; const v = T(x.nodeValue); if (v !== x.nodeValue) x.nodeValue = v; }
      else for (const a of ATTR) { const o = x.getAttribute(a); if (o) { const v = T(o); if (v !== o) x.setAttribute(a, v); } } }
  };
  fix(document.body);
  new MutationObserver(ms => { for (const m of ms) {
    if (m.type === 'childList') m.addedNodes.forEach(fix);
    else if (m.type === 'characterData') fix(m.target);
    else if (m.type === 'attributes') { const o = m.target.getAttribute(m.attributeName); if (o) { const v = T(o); if (v !== o) m.target.setAttribute(m.attributeName, v); } }
  } }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
  // confirm も 英語に
  const c0 = window.confirm.bind(window); window.confirm = m => c0(T(m));
})();

// アプリ (iPhone): <html class="in-app"> の とき、任天堂の 名前 (NES・ファミコン など) を 画面に 出さない。サイトでは 何も しない (2026-12-11)
// 後読み (?<=) は 使わない (iOS 16.3 以前で 止まる)
(() => {
  const H = document.documentElement; if (!H.classList.contains('in-app')) return;
  const R = [
    [/Famicom Disk System/g, 'Disk System'], [/Famicom|FAMICOM/g, ''],
    [/ファミコン\s*本体の/g, '本体の'], [/ファミコンの/g, '本体の'], [/ファミコン/g, ''],
    [/the 3 NES voices/g, 'the 3 built-in voices'], [/of the NES itself/g, 'of the console itself'],
    [/JezNES/g, 'Jez'], [/NESert Golfing/g, 'Golfing'], [/NESMaze/g, 'Maze'], [/NESnake/g, 'Snake'], [/openNES[ -]?/g, ''],
    [/NES(?=[迷へ])/g, ''], [/オープンネス\s*/g, ''], [/ジェズネス/g, 'ジェズ'], [/\s*ネス(?=[)）])/g, ''],
    [/[ -]NES\b/g, ''], [/\bNES[ -]/g, ''], [/\bNES\b/g, 'RE-8'],
    [/任天堂|ニンテンドー|Nintendo/g, ''],
  ];
  const Q = /NES|Famicom|FAMICOM|ファミコン|任天堂|ニンテンドー|Nintendo|ネス/;
  const fix = s => { if (!s || !Q.test(s)) return s; for (const [a, b] of R) s = s.replace(a, b); return s; };
  const SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1 }, ATTR = ['title', 'alt', 'aria-label', 'placeholder', 'data-en'];
  const txt = n => { const p = n.parentNode; if (p && SKIP[p.nodeName]) return; const v = fix(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; };
  const att = e => { for (const a of ATTR) { const o = e.getAttribute(a); if (o) { const v = fix(o); if (v !== o) e.setAttribute(a, v); } } };
  const walk = r => { if (r.nodeType === 3) return txt(r); if (r.nodeType !== 1 || SKIP[r.nodeName]) return; att(r);
    const w = document.createTreeWalker(r, 5); let n; while ((n = w.nextNode())) n.nodeType === 3 ? txt(n) : att(n); };
  const ttl = () => { const v = fix(document.title); if (v !== document.title) document.title = v; };
  walk(document.body || H); ttl();
  new MutationObserver(ms => { for (const m of ms) {
    if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') txt(m.target); else att(m.target);
  } ttl(); }).observe(H, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
})();
