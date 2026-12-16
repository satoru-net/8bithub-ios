// 8BIT-HUB の ログインと 投稿 (2026-12-10)。サーバーは hub.cgi (/hub・/auth・/p/<ID>・/u/<ID>)
// ログインは BASIC-HUB と 共通の ID。8BIT-HUB の login.html で 入る (hub.cgi が api.cgi に 確かめを たのむ。ログインは サイトごとに 別)。投稿した ゲームは サーバーで ROM に して おき、遊ぶ ときは ROM だけを ゲーム機に 入れる
// (ページの JavaScript と しては 動かさない)。ソース 非公開の 作品の プログラムは、作者 本人に しか 返って こない
(() => {
  'use strict';
  const H = { me: null, list: [], more: false, cur: null, edit: null };
  window.HUB8 = H;
  const tt = s => (window.T ? T(s) : s);
  const ea = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const GEN = ['アクション', 'シューティング', 'パズル', 'RPG', 'スポーツ', 'アクション', '音楽', 'パズル'];   // 1・5・7 は 前の ジャンル (いまは まとめた 先の 名前)
  const GSEL = [0, 1, 2, 3, 4, 6], G5 = { 5: 0, 7: 2 };
  const LIC = { 'MIT': 'MIT', 'CC0-1.0': 'CC0', 'CC-BY-4.0': 'CC BY 4.0', 'CC-BY-SA-4.0': 'CC BY-SA 4.0' };
  const LICURL = { 'MIT': 'https://opensource.org/license/mit', 'CC0-1.0': 'https://creativecommons.org/publicdomain/zero/1.0/', 'CC-BY-4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC-BY-SA-4.0': 'https://creativecommons.org/licenses/by-sa/4.0/' };
  const COLS = ['#c8412f', '#d98a1f', '#d9b52a', '#3f9a4a', '#2f8fb5', '#3b5fc0', '#7a4bb8', '#b8478f', '#6b6f78', '#2b2f38', '#e3ddcf', '#8a5a34'];
  const api = async (q, body) => {
    const r = await fetch('/hub?' + new URLSearchParams(q), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { cache: 'no-store', credentials: 'same-origin' });
    let d = {}; try { d = await r.json(); } catch (_) { d = { error: tt('サーバーで エラーが 起きました') }; }
    d._status = r.status; return d;
  };
  // BASIC-HUB と 同じ アイコン (16×16 の 色番号、なければ ID から 作る)
  const PAL = ['#000000', '#5555ff', '#ff5555', '#ff55ff', '#55ff55', '#55ffff', '#ffff55', '#ffffff', '#1f2a6b', '#8b1a1a', '#7b4a26', '#ffb27a', '#1c7a3a', '#888888', '#c8c8c8', '#ff9a1f'];
  const avatar = (name, size, icon) => {
    if (/^[0-9a-f]{256}$/.test(icon || '')) { let r = '';
      for (let y = 0; y < 16; y++) for (let x = 0, w; x < 16; x += w) { const c = icon[y * 16 + x]; w = 1; while (x + w < 16 && icon[y * 16 + x + w] === c) w++; r += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${PAL[parseInt(c, 16)]}"/>`; }
      return `<svg class="av" width="${size}" height="${size}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`; }
    let h = 2166136261; for (const c of String(name)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    const fg = ['#5555ff', '#ff5555', '#ff55ff', '#55ff55', '#55ffff', '#ffff55', '#ffaa00'][h % 7]; let rects = '';
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) { h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; if (h & 1) { rects += `<rect x="${x + 1}" y="${y + 1}" width="1" height="1"/>`; if (x < 2) rects += `<rect x="${5 - x}" y="${y + 1}" width="1" height="1"/>`; } }
    return `<svg class="av" width="${size}" height="${size}" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true"><rect width="7" height="7" fill="#14130f"/><g fill="${fg}">${rects}</g></svg>`; };
  const loginUrl = (back, isNew) => '/login.html?' + new URLSearchParams(Object.assign({ back: back || (location.pathname + location.hash) }, isNew ? { new: '1' } : {}));

  // ───── ヘッダー: ログイン / 自分の アイコン ─────
  const mast = document.querySelector('.mast');
  const acct = document.createElement('div'); acct.id = 'acct'; mast.appendChild(acct);
  const lb = document.getElementById('langb'); if (lb) acct.appendChild(lb);
  const umenu = document.createElement('div'); umenu.id = 'umenu'; umenu.hidden = true; document.body.appendChild(umenu);
  function drawAcct() {
    const old = acct.querySelector('.who'); if (old) old.remove();
    const w = document.createElement(H.me ? 'button' : 'a'); w.className = 'who';
    if (H.me) { w.type = 'button'; w.setAttribute('aria-haspopup', 'true'); w.setAttribute('aria-expanded', 'false'); w.innerHTML = avatar(H.me.name, 22, H.me.icon) + '<span></span>'; w.querySelector('span').textContent = H.me.display || H.me.name; w.title = '@' + H.me.name;
      w.onclick = e => { e.stopPropagation(); const on = umenu.hidden; umenu.hidden = !on; w.setAttribute('aria-expanded', on); if (on) { const r = w.getBoundingClientRect(); umenu.style.top = (r.bottom + scrollY + 6) + 'px'; umenu.style.left = Math.max(8, r.right + scrollX - umenu.offsetWidth) + 'px'; } };
      umenu.innerHTML = `<a href="/u/${ea(H.me.name)}"><span>自分の ゲーム</span></a><button type="button" data-out="1"><span>ログアウト</span></button>`;
    } else { w.href = loginUrl(); w.textContent = 'ログイン'; w.onclick = () => saveDraft(); }
    acct.insertBefore(w, acct.firstChild);
    fitAcct();
  }
  // ヘッダーの メニューが 右上の ボタンに 重ならない ように、重なる 分だけ よける
  const inr = mast.querySelector('.in');
  function fitAcct() { const r = inr.getBoundingClientRect(), pad = parseFloat(getComputedStyle(inr).paddingRight) || 0;
    mast.style.setProperty('--acw', Math.max(0, Math.ceil(r.right - pad - acct.getBoundingClientRect().left + 10)) + 'px'); }
  addEventListener('resize', fitAcct); new ResizeObserver(fitAcct).observe(inr);
  umenu.onclick = async e => { const b = e.target.closest('[data-out]'); if (!b) return; await api({ a: 'logout' }, {}); location.reload(); };
  addEventListener('click', e => { if (!umenu.hidden && !umenu.contains(e.target)) { umenu.hidden = true; const w = acct.querySelector('.who'); if (w) w.setAttribute('aria-expanded', 'false'); } });

  // ───── 遊ぶ: みんなの ゲーム ─────
  const up = document.createElement('div'); up.id = 'uplay';
  up.innerHTML = '<div id="uhead" hidden></div><h2 class="gh"><span id="utitle">みんなのゲーム</span> <small class="ucount"></small></h2>' +
    '<p class="usub"><span>RE-8 で 作って 投稿された ゲームです。</span> <a href="/#make" class="upost"><span>＋ 作って 投稿する</span></a></p>' +
    '<p id="ufilt" role="tablist"></p><div id="ugames" class="gl"></div><p id="unone" hidden><span>まだ ありません。</span></p><p class="umore" hidden><button type="button" id="umore"><span>もっと 見る</span></button></p>';
  const pl = document.getElementById('playlist'); pl.appendChild(up);   // みんなの ゲームは 一覧の いちばん 下 (2026-12-10 持ち主の 指示)
  up.querySelector('.upost').onclick = e => { e.preventDefault(); tab('make', true); };
  const colorOf = s => { let n = 0; for (const ch of s) n = (n * 31 + ch.charCodeAt(0)) >>> 0; return COLS[n % COLS.length]; };
  const card = p => { const b = document.createElement('button'); b.type = 'button'; b.dataset.slug = p.id; b.dataset.t = p.pubat || p.created || 0; b.dataset.g = G5[p.genre] ?? p.genre; b.style.setProperty('--c', colorOf(p.id));
    b.innerHTML = `<img src="/uthumb/${ea(p.id)}.png?v=${p.thumb}" alt="" loading="lazy" width="256" height="240"><span><b class="ut"></b>` +
      /* ソース公開・ライセンスの リボンは 出さない (説明に 書く。2026-12-11) */
      `<em class="by">${avatar(p.name, 12, p.icon)}<span class="bn"></span></em></span><i class="gi" aria-hidden="true"></i>` +
      (p.ai ? `<i class="aib" title="${ea(tt('AI が 作りました') + ': ' + p.ai)}">AI</i>` : '') + (p.listed === 0 ? '<i class="stk"><span>非公開</span></i>' : p.listed === 2 ? '<i class="stk lim"><span>限定公開</span></i>' : '');
    if (p.ai) { b.dataset.ai = '1'; const w = p.ai.toLowerCase().split(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff]+/).filter(Boolean); b.dataset.tags = ['#ai', ...w.map(x => '#' + x), w.length > 1 ? '#' + w.join('') : ''].join(' '); }   /* #AI #muse で さがせる (2026-12-11) */ if (p.listed === 0) b.dataset.stock = '1'; if (p.listed === 2) b.dataset.lim = '1';
    b.querySelector('.ut').textContent = p.title; b.querySelector('.bn').textContent = p.name ? (p.display || p.name) : p.ai ? p.ai : tt(p.display || '名無し'); return b; };   /* AI の 作品は AI の 名前 (名無し に しない) */
  // しぼりこみ: all すべて・human 人・ai AI・pub 公開・stock ストック (自分の ページだけ)
  let ufilt = 'all';
  function drawFilt() { const f = document.getElementById('ufilt'), mine = !!(listUser && H.me && H.me.name === listUser);
    const items = mine ? [['all', 'すべて'], ['pub', '公開'], ['lim', '限定公開'], ['stock', '非公開']] : [];   /* 人と AI で 分けない (2026-12-11) */
    f.innerHTML = items.map(([k, t]) => `<button type="button" role="tab" data-f="${k}" aria-selected="${k === ufilt}"><span>${ea(tt(t))}</span></button>`).join('');
    f.hidden = !H.list.length || !items.length; if (!items.some(x => x[0] === ufilt)) ufilt = 'all'; applyFilt(); }
  function applyFilt() { document.querySelectorAll('#ugames button[data-slug]').forEach(b => { const ai = 'ai' in b.dataset, st = 'stock' in b.dataset;
      const lm = 'lim' in b.dataset;
      b.classList.toggle('fout', ufilt === 'human' ? ai : ufilt === 'ai' ? !ai : ufilt === 'pub' ? (st || lm) : ufilt === 'lim' ? !lm : ufilt === 'stock' ? !st : false); }); }
  document.getElementById('ufilt').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; ufilt = b.dataset.f; drawFilt(); };
  let listUser = null;
  async function loadList(more) {
    const q = { a: 'list', offset: more ? H.list.length : 0 }; if (listUser) q.user = listUser;
    const d = await api(q); if (!d.posts) return;
    H.list = more ? H.list.concat(d.posts) : d.posts; H.more = d.more;
    const g = document.getElementById('ugames'); if (!more) g.innerHTML = '';
    d.posts.forEach(p => g.appendChild(card(p)));
    up.querySelector('.ucount').textContent = '(' + H.list.length + (H.more ? '+' : '') + ')';
    document.getElementById('unone').hidden = H.list.length > 0; up.querySelector('.umore').hidden = !H.more;
    if (H.cur) mark(H.cur.id);
    drawFilt();
    if (window.h8fav) h8fav.mark();
    if (!listUser && typeof showGenre === 'function') { countTabs(); showGenre(curGenre); }   // 一覧の ジャンル・検索に 入れる
  }
  document.getElementById('umore').onclick = () => loadList(true);
  const mark = id => document.querySelectorAll('#ugames button').forEach(x => x.classList.toggle('cur', x.dataset.slug === id));
  document.getElementById('ugames').onclick = e => { const b = e.target.closest('button[data-slug]'); if (b) pickPost(b.dataset.slug, b).then(() => LAB.toTop && LAB.toTop()); };
  // 公開ゲームを えらんだら、こちらの 印は 消す
  document.getElementById('games').addEventListener('click', e => { if (e.target.closest('#ugames')) return; H.cur = null; mark(null); }, true);   /* #ugames は #games の 中に 入る (2026-12-11) */
  document.getElementById('menu').addEventListener('click', () => { H.cur = null; mark(null); }, true);

  // ───── 名無しの AI ストック (ログイン なし: Cookie の API キー) ─────
  //   AI が get_api_key で 発行した キーの うけとり リンク (/#k=…) を ひらくと、この ブラウザに 入る。ログイン すると その 人の ものに なる (サーバーが する)
  const kbox = document.createElement('div'); kbox.id = 'kstock'; kbox.hidden = true; up.insertBefore(kbox, up.querySelector('.gh'));
  async function keyStock(scroll) {
    if (H.me || listUser) { kbox.hidden = true; return null; }
    const d = await api({ a: 'keyposts' }); if (d.error) return null;
    kbox.innerHTML = '<h2 class="gh">🤖 <span>AI の ストック (この ブラウザ)</span> <small></small></h2>' +
      '<p class="s"><span>AI が 作った 作品です (まだ だれの ものでも ありません)。遊んで「公開する」か「削除」を えらべます。ログイン すると あなたの 作品に なって ずっと のこります。</span> <a class="kl"><span>ログイン / 登録</span></a></p><div id="kgames" class="gl"></div>';
    kbox.querySelector('small').textContent = '(' + d.posts.length + ')'; kbox.querySelector('.kl').href = loginUrl('/');
    const gl = kbox.querySelector('.gl'); d.posts.forEach(p => gl.appendChild(card(p)));
    gl.onclick = e => { const b = e.target.closest('button[data-slug]'); if (b) pickPost(b.dataset.slug, b).then(() => LAB.toTop && LAB.toTop()); };
    kbox.hidden = !d.posts.length; if (scroll && d.posts.length) kbox.scrollIntoView({ block: 'start' });
    return d;
  }
  // 入門 → AI と 作る: この ブラウザ専用の つなぐ URL (なければ 作る)。ログイン して いれば 自分の ページへ
  async function learnKey() {
    const u = document.getElementById('mcpu'); if (!u || u.dataset.done) return; u.dataset.done = '1';
    if (H.me) { const n = document.getElementById('mcpme'); if (n) { n.hidden = false; n.querySelector('a').href = '/u/' + H.me.name; } return; }
    let d = await api({ a: 'keyposts' }); let k = d.keys && d.keys[0];
    if (!k) { const r = await api({ a: 'mcpkey' }, {}); if (r.url) k = r; }
    if (k) u.textContent = k.url;
  }
  H.learnKey = learnKey;
  async function claimKey() {
    const m = /^#(p?)k=(h8k_[A-Za-z0-9_-]{20,64})$/.exec(location.hash); if (!m) return;
    try { history.replaceState(null, '', location.pathname); } catch (_) {}
    const d = await api({ a: 'mcpclaim' }, { k: m[2], browser: m[1] ? '1' : '0' }); if (d.error) return alert(tt(d.error));
    if (m[1]) return;   // #pk=: ストック管理ページから 遊ぶ だけ
    if (d.bound) { alert(tt('AI の 作品を あなたの ページに 入れました') + (d.moved ? ' (' + d.moved + ')' : '')); location.href = '/u/' + d.name; return; }
    tab('play', true); keyStock(true);
  }

  // 人の ページ (/u/ID)
  async function userPage(name) {
    document.body.classList.add('upage');
    const d = await api({ a: 'user', name }); const h = document.getElementById('uhead');
    if (d.error) { h.innerHTML = '<div class="uprof"><p class="uerr"></p><p><a href="/"><span>← みんなのゲーム</span></a></p></div>'; h.querySelector('.uerr').textContent = tt(d.error); h.hidden = false; document.getElementById('uplay').classList.add('ugone'); return; }
    const day = d.joined ? new Date(d.joined * 1000).toISOString().slice(0, 10) : '';
    h.innerHTML = `<div class="uprof big">${avatar(d.name, 72, d.icon)}<div class="ui"><h1 class="ud"></h1><small class="uid">@${ea(d.name)}</small>` +
      '<p class="ubio" hidden></p>' +
      `<p class="ustat"><span><b>${d.posts}</b> <span>8BIT-HUB の ゲーム</span></span>` + (d.basic_posts ? `<span><b>${d.basic_posts}</b> <span>BASIC-HUB の 作品</span></span>` : '') + (d.me && d.stock ? `<span><b>${d.stock}</b> <span>ストック (自分だけ)</span></span>` : '') + (day ? `<span><span>登録</span> ${day}</span>` : '') + '</p>' +
      '<p class="ulinks">' + (d.basic_posts ? `<a href="${ea(d.hub)}" target="_blank" rel="noopener"><span>BASIC-HUB の プロフィール</span></a>` : '') +   // BASIC-HUB で 作品を 出して いる 人だけ

      (d.me ? ' <a href="/#make" class="upost3"><span>＋ 作って 投稿する</span></a>' : '') + ' <a href="/" class="uall"><span>← みんなのゲーム</span></a></p></div></div>';
    h.querySelector('.ud').textContent = d.display;
    if (d.bio) { const b = h.querySelector('.ubio'); b.textContent = d.bio; b.hidden = false; }
    const pp = h.querySelector('.upost3'); if (pp) pp.onclick = e => { e.preventDefault(); tab('make', true); };
    if (d.me) aiPanel(h);
    h.hidden = false;
    document.getElementById('utitle').textContent = (window.LANG === 'en' ? 'Games by ' + d.display : d.display + ' さんの ゲーム');
    const none = document.getElementById('unone'); none.firstChild.textContent = tt(d.me ? 'まだ 投稿した ゲームは ありません。「作る」で 作って 投稿 できます。' : 'まだ 8BIT-HUB に 投稿した ゲームは ありません。');
    document.title = d.display + ' (@' + d.name + ') | 8BIT-HUB';
  }

  // 自分の ページ: AI (Meta の Muse など) と つなぐ。かぎ つきの MCP の URL を 作る。AI の 作品は ストックに 入り、ここで 遊んで 公開を えらぶ
  async function aiPanel(h) {
    if (!/(^\?|&)ai(=|&|$)/.test(location.search)) return;   // 表には 出さない (2026-12-13 持ち主の 指示)。機能は そのまま: /u/ID?ai で 出る
    const box = document.createElement('div'); box.className = 'aiconn'; h.appendChild(box);
    const draw = async (url) => { const k = await api({ a: 'mcpkey' }); if (k.error) return;
      box.innerHTML = `<h3>🤖 <span>AI と つなぐ (Muse など)</span></h3>
        <p><span>AI が 作った ゲームは、あなたの ストック (自分だけ 見える) に 入ります。下の 一覧で 遊んで、「公開する」を えらべます。AI の 作品には 🤖 AI の しるしが つきます。</span></p>
        <div class="aiurl" hidden><code></code> <button type="button" class="cp"><span>コピー</span></button><small><span>API キー 入りの URL です。今だけ 出ます。Muse の カスタム コネクタ (MCP) に 入れて ください。パスワードと 同じなので、ほかの 人には 見せないで ください。</span></small></div>
        <p class="aist"></p>
        <p class="aibtns"><button type="button" class="red mk"></button> <button type="button" class="off" hidden><span>つなぐのを やめる</span></button></p>
        <label class="aipub"><input type="checkbox"> <span>AI に「公開して」と たのんだ ときは、そのまま 公開して よい</span></label>`;
      box.querySelector('.mk').innerHTML = '<span></span>'; box.querySelector('.mk span').textContent = tt(k.has ? 'API キーを 作りなおす' : 'API キーを 作る (つなぐ URL)');
      box.querySelector('.off').hidden = !k.has; const cb = box.querySelector('.aipub input'); cb.checked = !!k.pub; cb.disabled = !k.has;
      box.querySelector('.aist').textContent = k.has ? tt('API キーが あります') + (k.used ? ' (' + tt('さいごに 使った 日') + ' ' + new Date(k.used * 1000).toISOString().slice(0, 10) + ')' : '') : tt('まだ つないで いません');
      if (url) { const u = box.querySelector('.aiurl'); u.hidden = false; u.querySelector('code').textContent = url;
        u.querySelector('.cp').onclick = () => navigator.clipboard.writeText(url).then(() => { u.querySelector('.cp span').textContent = '✓'; }, () => {}); }
      box.querySelector('.mk').onclick = async () => { if (k.has && !confirm(tt('前の API キーは 使えなく なります。作りなおしますか?'))) return; const r = await api({ a: 'mcpkey' }, { pub: cb.checked ? 1 : 0, regen: k.has ? 1 : 0 }); if (r.error) return alert(tt(r.error)); draw(r.url); };
      box.querySelector('.off').onclick = async () => { if (!confirm(tt('AI と つなぐのを やめますか? (API キーが 使えなく なります)'))) return; await api({ a: 'mcpkey' }, { off: 1 }); draw(); };
      cb.onchange = async () => { await api({ a: 'mcppub' }, { pub: cb.checked ? 1 : 0 }); }; };
    draw();
  }

  // ───── 作品を 遊ぶ ─────
  const VIS = { 1: '公開 (みんなの ゲームに ならぶ)', 2: '限定公開 (URL を 知る 人だけ)', 0: '非公開 (自分だけ)' };
  const showInfo = p => {
    const box = document.getElementById('howto'); box.classList.remove('man'); const lic = p.source_public ? (LIC[p.license] || p.license) : '';
    const by = p.name ? `<a class="uby" href="/u/${ea(p.name)}">${avatar(p.name, 16, p.icon)}<span class="bn"></span></a>` : '<span class="uby"><span class="bn"></span></span>';
    const kmine = p.mine && p.unbound;   // この ブラウザの 匿名の 作品 (API キーで 持って いる)
    box.innerHTML = '<h3 class="uh"></h3><p class="ua"></p>' +
      `<p class="s"><span class="ln"><span>作者:</span> ${by}</span>` + (p.ai ? '<span class="ln aiw">🤖 <span>AI が 作りました:</span> <b class="ain"></b></span><span class="ln"><span>タグ:</span> ' + ['AI', ...p.ai.split(/[^A-Za-z0-9\u3040-\u30ff\u4e00-\u9fff]+/).filter(Boolean)].map(t => `<a href="/search?q=${encodeURIComponent('#' + t)}">#${ea(t)}</a>`).join(' ') + '</span>' : '') +
      (p.mine ? `<span class="ln"><span>見える 人:</span> <b><span>${VIS[p.listed]}</span></b></span>` : '') +
      (p.from ? (p.from.deleted ? '<span class="ln"><span>元の 作品:</span> <span>(消されました)</span></span>' : `<span class="ln"><span>元の 作品:</span> <a href="/p/${ea(p.from.id)}" class="ufrom"></a> <small>@${ea(p.from.name)}</small></span>`) : '') +
      (p.source_public ? `<span class="ln"><span>ライセンス:</span> <a href="${LICURL[p.license] || '#'}" target="_blank" rel="noopener noreferrer">${ea(lic)}</a></span>` : '<span class="ln"><span>ソースは 非公開です (ROM だけ 遊べます)</span></span>') + '</p>' +
      '<div class="uact"></div><pre class="usrc" hidden></pre>' +
      (p.kids && p.kids.length ? '<p class="s ukids"><span>この 作品を 改造した ゲーム:</span> ' + p.kids.map(k => `<a href="/p/${ea(k.id)}"></a>`).join(' · ') + '</p>' : '');
    box.querySelector('.uh').textContent = p.title; box.querySelector('.ua').textContent = p.about || '';
    box.querySelector('.ua').hidden = !p.about; box.querySelectorAll('.ln b > span').forEach(x => { if (p.mine && x.textContent === VIS[p.listed]) x.textContent = tt(VIS[p.listed]); }); box.querySelector('.bn').textContent = p.name ? (p.display || p.name) + ' @' + p.name : p.ai ? p.ai : tt(p.display || '名無し');
    if (p.ai) box.querySelector('.ain').textContent = p.ai;
    if (p.from && !p.from.deleted) box.querySelector('.ufrom').textContent = p.from.title;
    if (p.kids) box.querySelectorAll('.ukids a').forEach((a, i) => { a.textContent = p.kids[i].title; });
    const act = box.querySelector('.uact'), btn = (label, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<span></span>'; b.firstChild.textContent = label; if (cls) b.className = cls; b.onclick = fn; act.appendChild(b); return b; };
    // 自分の 作品: 公開 / ストックを 1 回で 切りかえ
    if (p.mine) { const vb = document.createElement('p'); vb.className = 'uvis'; act.appendChild(vb);
      [[1, '公開'], [2, '限定公開'], [0, '非公開']].forEach(([v, t]) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<span></span>'; b.firstChild.textContent = tt(t);
        b.setAttribute('aria-pressed', String(p.listed === v)); if (p.listed === v) b.className = 'on';
        b.onclick = async () => { if (p.listed === v) return;
          if (v === 1 && !confirm(tt(kmine ? 'AI の 名前で 公開します。30 日で ★3 か 50 人の プレイに とどかないと 消えます。よろしいですか?' : 'だれでも 遊べる ように 公開します。よろしいですか?'))) return;
          b.disabled = true; const d = kmine ? await api({ a: 'keypub' }, { id: p.id, listed: String(v) }) : await api({ a: 'update' }, { id: p.id, listed: v }); b.disabled = false; if (d.error) return alert(tt(d.error));
          if (v === 2) { try { await navigator.clipboard.writeText(location.origin + '/p/' + p.id); alert(tt('限定公開に しました。URL を コピーしました')); } catch (_) {} } location.reload(); };
        vb.appendChild(b); });
      // 会員: 名前を 出す / かくす
      if (!kmine) { const nb = btn(p.hidden_name ? '名前を 出す' : '名前を かくす (名無し)', async () => { nb.disabled = true; const d = await api({ a: 'update' }, { id: p.id, anon: p.hidden_name ? '0' : '1' }); nb.disabled = false; if (d.error) return alert(tt(d.error)); location.reload(); }); }
      // 匿名: ログインで ずっと のこす
      if (kmine) { const n = document.createElement('p'); n.className = 's knote'; n.innerHTML = '<span>AI が 作った 作品です (この ブラウザだけ)。ログイン すると あなたの 作品に なって ずっと のこります。</span> '; const a = document.createElement('a'); a.href = loginUrl('/p/' + p.id); a.innerHTML = '<span>ログイン / 登録</span>'; n.appendChild(a); act.before(n); } }
    if (p.project) { const a = document.createElement('a'); a.className = 'ubtn'; a.href = '/editor.html#p=' + p.id; a.innerHTML = '<span>🎨 エディタで ひらく</span>'; act.appendChild(a); }
    if (p.code !== undefined && (p.source_public || p.mine)) {
      if (window.qsrc) qsrc(p.code, p.mine ? { open: c => openEditor(Object.assign({}, p, { code: c }), 'edit'), openLabel: '作る で 開いて 編集' } : p.source_public ? { open: c => openEditor(Object.assign({}, p, { code: c }), 'remix'), openLabel: '作る で 開いて 改造' } : {});
      const a = document.createElement('a'); a.className = 'ubtn'; a.href = '/hub?a=src&id=' + p.id; a.setAttribute('download', 're8-' + p.id + '.js'); a.innerHTML = '<span>ダウンロード (.js)</span>'; act.appendChild(a);
      if (p.mine && !kmine) btn('作る で 開いて 編集', () => openEditor(p, 'edit'), 'red');
      if (p.source_public && !p.mine) btn('作る で 開いて 改造', () => openEditor(p, 'remix'), 'red');
      if (p.source_public && p.mine) btn('作る で 開いて 改造', () => openEditor(p, 'remix'), kmine ? 'red' : '');
    }
    if (!(p.code !== undefined && (p.source_public || p.mine)) && window.qsrc) qsrc(null);
    if (p.mine) btn('削除', async () => { if (!confirm(tt('この ゲームを 消します。よろしいですか?'))) return; const d = await api({ a: kmine ? 'keydel' : 'delete' }, { id: p.id }); if (d.error) return alert(tt(d.error)); location.href = '/'; }, 'del');
    box.hidden = false;
  };
  const showTitle = p => { const g = document.getElementById('gtitle'), pp = document.querySelector('#player > p'); if (!g) return;
    g.querySelector('h2').textContent = p.title;
    // 題の 下は ジャンルだけ。作者・AI・ライセンス・公開の 状態は 下の 説明に 書く (2026-12-11)
    g.querySelector('.gm').innerHTML = '<span class="gg"></span>';
    g.querySelector('.gg').textContent = tt(GEN[p.genre] || '');
    g.hidden = false; if (pp) pp.hidden = true; };
  async function pickPost(id, b, fly = true) {
    const playing = !!(LAB.started && nes);
    markGame(null); H.cur = { id }; mark(id); if (window.h8played) h8played('p:' + id); document.getElementById('err').textContent = '';
    try { history.replaceState(null, '', '/p/' + id + (window.sortQ ? sortQ() : '')); } catch (_) {}
    const ani = fly && b ? insertCart(b) : null;
    try {
      const d = await api({ a: 'get', id }); if (d.error) throw new Error(tt(d.error)); H.cur = d;
      const r = await fetch('/hub?a=rom&id=' + id + '&v=' + d.updated); if (!r.ok) throw new Error(r.status);
      const u = new Uint8Array(await r.arrayBuffer()); await ani;
      document.title = d.title + ' | 8BIT-HUB'; showTitle(d); showInfo(d);
      if (d.listed === 1) api({ a: 'play' }, { id });
      const label = d.title; curRom = [u, label]; document.body.classList.add('rom-mode'); document.getElementById('toprog').hidden = false;
      const im = b ? b.querySelector('img') : '/uthumb/' + id + '.png?v=' + d.thumb;
      if (playing) runRom(u, label); else tapShow(() => runRom(u, label), im, label);
    } catch (x) { await ani; document.getElementById('err').textContent = tt('読みこめません:') + ' ' + x.message; }
  }

  // ───── 作る: 投稿・編集・改造 ─────
  const tool = document.querySelector('.ed-tool'), pb = document.createElement('button');
  pb.type = 'button'; pb.id = 'postbtn'; pb.innerHTML = '<span>⇪ 投稿する</span>'; tool.insertBefore(pb, document.getElementById('go2'));
  const ebar = document.createElement('div'); ebar.id = 'ebar'; ebar.hidden = true; const edw = document.getElementById('edwrap'); edw.parentNode.insertBefore(ebar, edw);
  const KEY = 'h8-edit', DRAFT = 'h8-draft';
  const setEdit = e => { H.edit = e; try { e ? sessionStorage.setItem(KEY, JSON.stringify(e)) : sessionStorage.removeItem(KEY); } catch (_) {} drawEbar(); };
  function drawEbar() { const e = H.edit; ebar.hidden = !e; pb.firstChild.textContent = tt(e && e.mode === 'edit' ? '⇪ 更新する' : '⇪ 投稿する'); if (!e) return;
    ebar.innerHTML = `<span class="em"></span> <a href="/p/${ea(e.mode === 'edit' ? e.id : e.from)}" class="et"></a> <button type="button" class="x" aria-label="${ea(tt('やめる'))}">×</button>`;
    ebar.querySelector('.em').textContent = tt(e.mode === 'edit' ? '編集中:' : '改造中 (元の 作品):'); ebar.querySelector('.et').textContent = e.title;
    ebar.querySelector('.x').onclick = () => setEdit(null); }
  function openEditor(p, mode) {
    tab('make', true); document.getElementById('src').value = p.code.replace(/\r\n/g, '\n'); showErr(''); srcN();
    setEdit(mode === 'edit' ? { mode, id: p.id, title: p.title, about: p.about, genre: p.genre, pub: p.source_public, license: p.license, listed: p.listed } : { mode, from: p.id, title: p.title, license: p.license, genre: p.genre });
  }
  function saveDraft() { try { if (document.body.classList.contains('t-make')) sessionStorage.setItem(DRAFT, document.getElementById('src').value); } catch (_) {} }
  // 投稿の 窓 (body に 置く: iPhone の Safari で 切れない ように)
  const dlg = document.createElement('div'); dlg.id = 'pdlg'; dlg.hidden = true; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); document.body.appendChild(dlg);
  let shot = null, shotTimer = 0;
  function close() { dlg.hidden = true; clearTimeout(shotTimer); document.body.classList.remove('pdlg-on'); }
  function needLogin() {
    dlg.innerHTML = `<div class="pw"><h3><span>投稿する には ログイン</span></h3><p><span>BASIC-HUB と 同じ ID で ログイン できます。プログラムは この 画面に 残ります。</span></p>
      <p class="pbtns"><a class="ubtn red" href="${ea(loginUrl('/#make'))}"><span>ログイン</span></a> <a class="ubtn" href="${ea(loginUrl('/#make', true))}"><span>ID を 作る</span></a></p>
      <p class="pbtns"><button type="button" class="pcancel"><span>やめる</span></button></p></div>`;
    dlg.querySelectorAll('a.ubtn').forEach(a => a.onclick = () => { saveDraft(); try { sessionStorage.setItem('h8-open', '1'); } catch (_) {} });
    dlg.querySelector('.pcancel').onclick = close; dlg.hidden = false;
  }
  const take = () => { try { const c = document.createElement('canvas'); c.width = 256; c.height = 240; c.getContext('2d').drawImage(cv, 0, 0, 256, 240); return c.toDataURL('image/png'); } catch (_) { return null; } };
  function openPost() {
    if (!H.me) return needLogin();
    // まず ▶ 実行 (書き方の まちがいは ここで わかる)。3 秒 たったら 画面を サムネイルに
    if (LAB.started) reset(); start();
    if (document.getElementById('err2').textContent) return;
    const e = H.edit || {}, ed = e.mode === 'edit', sa = e.mode === 'remix' && e.license === 'CC-BY-SA-4.0';
    const lic = ed ? (e.license || 'MIT') : sa ? 'CC-BY-SA-4.0' : 'MIT', pub = ed ? e.pub : true;
    dlg.innerHTML = `<form class="pw" novalidate><h3><span>${ed ? '作品を 更新する' : 'ゲームを 投稿する'}</span></h3>
      <label><span>題名</span> <input name="title" maxlength="60" required></label>
      <label><span>説明</span> <textarea name="about" maxlength="1000" rows="3" placeholder="${ea(tt('遊び方や 工夫した ところ'))}"></textarea></label>
      <label><span>ジャンル</span> <select name="genre">${GSEL.map(i => `<option value="${i}">${ea(tt(GEN[i]))}</option>`).join('')}</select></label>
      <fieldset><legend><span>ソース (プログラム)</span></legend>
        <label class="rad"><input type="radio" name="pub" value="1"> <span>公開する (オープンソース)。だれでも 見て、ダウンロード して、改造 できます</span></label>
        <label class="lic"><span>ライセンス</span> <select name="license"><option value="MIT">MIT (おすすめ)</option><option value="CC0-1.0">CC0 (権利を 主張しない)</option><option value="CC-BY-4.0">CC BY 4.0 (名前を 出せば 自由)</option><option value="CC-BY-SA-4.0">CC BY-SA 4.0 (改造も 同じ ライセンスで 公開)</option></select></label>
        <label class="rad"><input type="radio" name="pub" value="0"> <span>公開しない。ほかの 人は 遊ぶ だけ (ROM だけ 送ります)</span></label>
        ${e.mode === 'remix' ? `<p class="pnote"><span>${sa ? '元の 作品が CC BY-SA 4.0 なので、ソースを 公開して 同じ CC BY-SA 4.0 に します。' : '元の 作品への リンクが つきます。'}</span></p>` : ''}
      </fieldset>
      <fieldset><legend><span>見せる 人</span></legend>
        <label class="rad"><input type="radio" name="lst" value="1"> <span>公開。みんなの ゲームに ならびます</span></label>
        <label class="rad"><input type="radio" name="lst" value="2"> <span>限定公開。URL を 知って いる 人だけ 遊べます (一覧に 出ない)</span></label>
        <label class="rad"><input type="radio" name="lst" value="0"> <span>非公開。自分だけ 見える (あとで 公開 できます)</span></label>
      </fieldset>
      <div class="pshot"><img alt=""><div><span class="pst">画面を 撮って います…</span><br><button type="button" class="retake"><span>いまの 画面で 撮りなおす</span></button></div></div>
      ${ed ? '<label class="rad"><input type="checkbox" name="newshot" checked> <span>サムネイルも 新しく する</span></label>' : ''}
      <p class="perr" role="alert"></p>
      <p class="pbtns"><button type="submit" class="red psend"><span>${ed ? '更新する' : '投稿する'}</span></button> <button type="button" class="pcancel"><span>やめる</span></button></p></form>`;
    const f = dlg.querySelector('form');
    f.title.value = ed ? e.title : ''; f.about.value = ed ? (e.about || '') : ''; f.genre.value = String(G5[e.genre] ?? (e.genre || 0));
    f.license.value = lic; f.querySelector(`input[name=pub][value="${pub ? 1 : 0}"]`).checked = true;
    f.querySelector(`input[name=lst][value="${ed && (e.listed === 0 || e.listed === 2) ? e.listed : 1}"]`).checked = true;
    if (sa) { f.license.disabled = true; f.querySelector('input[name=pub][value="0"]').disabled = true; }
    const sync = () => { f.license.closest('.lic').classList.toggle('off', f.pub.value !== '1'); }; f.addEventListener('change', sync); sync();
    const im = dlg.querySelector('.pshot img'), st = dlg.querySelector('.pst');
    const snap = () => { shot = take(); if (shot) { im.src = shot; st.textContent = tt('この 絵が 一覧に 出ます'); } };
    shot = null; clearTimeout(shotTimer); shotTimer = setTimeout(snap, 3000);
    dlg.querySelector('.retake').onclick = snap; dlg.querySelector('.pcancel').onclick = close;
    f.onsubmit = async ev => { ev.preventDefault(); const er = dlg.querySelector('.perr'); er.textContent = '';
      if (!f.title.value.trim()) { er.textContent = tt('題名を 入れて ください'); f.title.focus(); return; }
      if (!shot) snap(); if (!shot) { er.textContent = tt('画面の 絵が 撮れません'); return; }
      const body = { title: f.title.value, about: f.about.value, genre: +f.genre.value, public: f.pub.value === '1' ? 1 : 0, listed: +f.lst.value, license: f.license.value, code: document.getElementById('src').value };
      if (!ed || (f.newshot && f.newshot.checked)) body.thumb = shot;
      if (ed) body.id = e.id; else if (e.mode === 'remix') body.from = e.from;
      const sb = dlg.querySelector('.psend'); sb.disabled = true; st.textContent = tt('送って います…');
      const d = await api({ a: ed ? 'update' : 'post' }, body); sb.disabled = false;
      if (d.code === 'login') { H.me = null; drawAcct(); return needLogin(); }
      if (d.code === 'build') { close(); edSub && edSub('ed'); showErr(d.error); return; }
      if (d.error) { er.textContent = tt(d.error); return; }
      setEdit(null); try { sessionStorage.removeItem(DRAFT); } catch (_) {}
      location.href = '/p/' + d.id;
    };
    dlg.hidden = false; document.body.classList.add('pdlg-on'); f.title.focus({ preventScroll: true });
  }
  pb.onclick = openPost;
  dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !dlg.hidden) close(); });

  // ───── お気に入り (★)。ログイン して いれば サーバーに、して いなければ この 端末に。ログインした ときに 端末の ★ を 引きつぐ ─────
  const FAV = new Set(), FKEY = 'h8-favs';
  const favKey = b => b && (b.dataset.slug ? 'p:' + b.dataset.slug : b.dataset.rom ? b.dataset.rom.split('/').pop().replace(/\.nes$/, '').replace(/_ja$/, '') : null);   // 日本語版と 元の 版は 同じ ★
  const curFavKey = () => { const b = document.querySelector('#games > button.cur, #ugames button.cur'); return b ? favKey(b) : H.cur ? 'p:' + H.cur.id : null; };
  const localFavs = () => { try { return JSON.parse(localStorage.getItem(FKEY) || '[]'); } catch (_) { return []; } };
  const markFavs = () => { document.querySelectorAll('#games > button, #ugames button').forEach(b => { const k = favKey(b); if (k && FAV.has(k)) b.dataset.fav = '1'; else delete b.dataset.fav; });
    if (typeof countTabs === 'function') { countTabs(); if (curGenre === 'fav') showGenre('fav'); } drawStar(); if (window.h8favSec) h8favSec(); };
  const star = document.createElement('button'); star.type = 'button'; star.id = 'favb'; star.hidden = true; star.textContent = '☆'; star.setAttribute('aria-pressed', 'x');
  function drawStar() { const g = document.getElementById('gtitle'), k = curFavKey(); if (!g) return;
    const fb = document.getElementById('lock') || document.getElementById('full') || document.getElementById('menub'); if (fb && star.nextElementSibling !== fb) fb.before(star);   // ☆ は UI セットの ロックの 左 (2026-12-10)
    const on = !!k && FAV.has(k), txt = on ? '★' : '☆';   // 変わる ときだけ さわる (MutationObserver が また よばれない ように)
    if (star.hidden !== !k) star.hidden = !k; if (star.textContent !== txt) star.textContent = txt;
    if (star.getAttribute('aria-pressed') !== String(on)) { star.setAttribute('aria-pressed', String(on)); star.title = tt(on ? 'お気に入りから 外す' : 'お気に入りに 入れる'); star.setAttribute('aria-label', star.title); } }
  // anchor を わたすと、その ボタンの 真下に 出す (ふきだし)。ないときは 画面の 下
  const toast = (msg, anchor, o) => { o = o || {}; let t = document.getElementById('h8toast'); if (!t) { t = document.createElement('div'); t.id = 'h8toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.classList.toggle('anch', !!anchor); t.style.top = t.style.left = ''; t.style.removeProperty('--ax');
    t.innerHTML = msg + (o.x ? '<button type="button" class="tx" aria-label="' + tt('閉じる') + '">×</button>' : ''); t.classList.toggle('hasx', !!o.x);
    if (o.x) t.querySelector('.tx').onclick = e => { e.stopPropagation(); t.classList.remove('on'); clearTimeout(t._t); };
    if (anchor) { const r = anchor.getBoundingClientRect(), w = Math.min(t.offsetWidth || 260, innerWidth - 16), cx = r.left + r.width / 2, l = Math.max(8, Math.min(cx - w / 2, innerWidth - w - 8));
      t.style.top = (r.bottom + 10) + 'px'; t.style.left = l + 'px'; t.style.setProperty('--ax', (cx - l) + 'px'); } t.classList.remove('on'); void t.offsetWidth; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), o.ms || 3200);
    // ページを スクロール したら 消す (ロック中は ページが 動かないので そのまま)。出た 直後の 自動の 動きは 待つ
    clearTimeout(t._s); removeEventListener('scroll', t._off || (() => {})); t._off = () => { t.classList.remove('on'); removeEventListener('scroll', t._off); };
    t._s = setTimeout(() => { if (t.classList.contains('on') && !(window.LAB && LAB.free === false)) addEventListener('scroll', t._off, { passive: true }); }, 450); };
  window.h8toast = toast;
  // ☆ を 押した ときの 音: 8 ビットらしい 矩形波の「キラリーン」(入れた とき)。外した ときは 短く「ポッ」
  // ☆ の 動き: 入れた ときは「ピヨーン」と 跳ねて くるっと 回り、着地で つぶれて もどる。外した ときは しょんぼり 小さく
  const hop = on => { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; star.style.display = 'inline-block';
    star.animate(on ? [   // クルクル 3 回転 (1080 度) しながら 跳ぶ
      { transform: 'translateY(0) scale(1,1) rotate(0)', easing: 'ease-out' },
      { transform: 'translateY(2px) scale(1.25,.7) rotate(0)', offset: .08, easing: 'cubic-bezier(.2,.8,.3,1)' },
      { transform: 'translateY(-30px) scale(.9,1.15) rotate(600deg)', offset: .4, easing: 'linear' },
      { transform: 'translateY(-34px) scale(1.15,1.15) rotate(800deg)', offset: .5, easing: 'cubic-bezier(.5,0,.8,.4)' },
      { transform: 'translateY(0) scale(1,1) rotate(1080deg)', offset: .8 },
      { transform: 'translateY(1px) scale(1.3,.7) rotate(1080deg)', offset: .87 },
      { transform: 'translateY(-3px) scale(.92,1.08) rotate(1080deg)', offset: .94 },
      { transform: 'translateY(0) scale(1,1) rotate(1080deg)' } ] : [
      { transform: 'scale(1)' }, { transform: 'scale(.6) rotate(-15deg)', offset: .35 }, { transform: 'scale(1.08) rotate(8deg)', offset: .7 }, { transform: 'scale(1) rotate(0)' } ],
      { duration: on ? 1000 : 380 }); };
  let kac = null;
  const kira = on => { try { kac = kac || new (window.AudioContext || window.webkitAudioContext)(); if (kac.state === 'suspended') kac.resume();
    const t0 = kac.currentTime + .01, out = kac.createGain(); out.gain.value = .11; out.connect(kac.destination);
    const tone = (f, t, d, v, type) => { const o = kac.createOscillator(), g = kac.createGain(); o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .02); };
    if (!on) { tone(660, t0, .07, .6); tone(440, t0 + .06, .09, .5); return; }
    const N = [1568, 2093, 2637, 3136, 4186];   // ソ ド ミ ソ ド (高い 音で 速く かけ上がる)
    N.forEach((f, i) => tone(f, t0 + i * .045, .09, .7));
    // 最後に「リーン」と のびて こだまする (だんだん 小さく)
    [0, .12, .24, .36].forEach((d, j) => { tone(4186, t0 + .23 + d, .32, .55 * Math.pow(.45, j)); tone(3136, t0 + .23 + d + .03, .28, .35 * Math.pow(.45, j)); });
  } catch (_) {} };
  star.onclick = async () => { const k = curFavKey(); if (!k) return; const on = !FAV.has(k); on ? FAV.add(k) : FAV.delete(k); markFavs(); kira(on); hop(on);
    toast(on ? `★ <span>${ea(tt('お気に入り'))}</span> <a href="/?g=fav" data-go="fav">${ea(tt('見る'))}</a>` : `☆ <span>${ea(tt('外しました'))}</span>`, star, { x: 1, ms: 2000 });   // ロックと 同じく × で 消せる。2 秒で 消える
    if (H.me) { const d = await api({ a: 'fav' }, { k, on: on ? 1 : 0 }); if (d.error) { on ? FAV.delete(k) : FAV.add(k); markFavs(); alert(tt(d.error)); } }
    else { try { localStorage.setItem(FKEY, JSON.stringify([...FAV])); } catch (_) {} } };
  async function loadFavs() { FAV.clear();
    if (H.me) { const loc = localFavs(); if (loc.length) { const d = await api({ a: 'fav' }, { keys: loc, on: 1 }); if (!d.error) try { localStorage.removeItem(FKEY); } catch (_) {} }
      const d = await api({ a: 'favs' }); (d.favs || []).forEach(k => FAV.add(k)); }
    else localFavs().forEach(k => FAV.add(k));
    markFavs(); markHist(); }
  { const gt = document.getElementById('gtitle'); if (gt) new MutationObserver(() => { drawStar(); if (window.h8favSec) h8favSec(); }).observe(gt, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }); }
  // ───── プレイ履歴 (この 端末だけ、新しい 順に 100 本) ─────
  const HKEY = 'h8-hist', hist = () => { try { return JSON.parse(localStorage.getItem(HKEY) || '[]').slice(0, 99); } catch (_) { return []; } };   /* 数は 2 けたまで (99 本。2026-12-11) */
  const played = k => { if (!k) return; const a = [k, ...hist().filter(x => x !== k)].slice(0, 99); try { localStorage.setItem(HKEY, JSON.stringify(a)); } catch (_) {} markHist(); };
  function markHist() { const a = hist(); document.querySelectorAll('#games > button, #ugames button').forEach(b => { const i = a.indexOf(favKey(b)); if (i >= 0) { b.dataset.hist = '1'; b.style.setProperty('--ho', String(i - 1000)); } else { delete b.dataset.hist; b.style.removeProperty('--ho'); } });
    if (typeof countTabs === 'function') { countTabs(); if (curGenre === 'hist') showGenre('hist'); } if (window.h8favSec) h8favSec(); }
  if (typeof window.pickGame === 'function') { const pg = window.pickGame; window.pickGame = function (b, ...r) { played(favKey(b)); return pg.call(this, b, ...r); }; }
  // ───── お気に入りの 枠: 一覧の いちばん 上に「★ お気に入り」の 見出しと ★ を つけた ゲームを ならべる (★ が ない ときは 出さない) ─────
  const fw = document.createElement('div'); fw.id = 'gfavw'; fw.hidden = true;
  fw.innerHTML = '<div class="gsec" id="sec-fav"><span class="fsw" role="tablist"><a role="tab" tabindex="0" data-m="hist">▶ <span>プレイした ゲーム</span></a><a role="tab" tabindex="0" data-m="fav">★ <span>お気に入り</span></a></span><span class="scount"></span></div><div id="gfav" class="gl"></div><p class="fnone" hidden></p>';
  { const gg = document.getElementById('games'); gg.insertBefore(fw, gg.firstChild); }
  const FM = 'h8-fsec2'; /* 2026-12-10: 「プレイした ゲーム」を さいしょに (前の 選び方は 使わない) */ let fmode = (() => { try { return localStorage.getItem(FM); } catch (_) { return null; } })();
  fw.querySelector('.fsw').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.target.click(); } });
  fw.querySelector('.fsw').addEventListener('click', e => { const t = e.target.closest('[data-m]'); if (!t) return; e.stopPropagation(); fmode = t.dataset.m; fexp = false; try { localStorage.setItem(FM, fmode); } catch (_) {} h8favSec(); }, true);
  fw.addEventListener('click', e => { const c = e.target.closest('#gfav button'); if (!c) return; e.preventDefault(); e.stopPropagation();
    const o = c.dataset.slug ? document.querySelector(`#ugames button[data-slug="${c.dataset.slug}"]`) : document.querySelector(`#games > button[data-rom="${c.dataset.rom}"]`); if (o) o.click(); }, true);
  window.h8favSec = () => { const box = document.getElementById('gfav'), q = (document.getElementById('gq') || {}).value || '', hl = hist();
    const show = (FAV.size > 0 || hl.length > 0) && typeof curGenre !== 'undefined' && curGenre === 'all' && !q.trim() && !document.body.classList.contains('upage');
    if (fw.hidden !== !show) fw.hidden = !show; if (!show) return;
    const m = fmode === 'fav' || (fmode !== 'hist' && !hl.length) ? 'fav' : 'hist';
    fw.querySelectorAll('.fsw [data-m]').forEach(x => x.setAttribute('aria-selected', String(x.dataset.m === m)));
    const ok = b => !('unlisted' in b.dataset) && !(typeof dupHidden === 'function' && dupHidden(b));
    let src = [...document.querySelectorAll(m === 'fav' ? '#games > button[data-fav], #ugames button[data-fav]' : '#games > button[data-hist], #ugames button[data-hist]')].filter(ok);
    const order = m === 'fav' ? [...FAV].reverse() : hl; src.sort((a, b) => order.indexOf(favKey(a)) - order.indexOf(favKey(b)));
    if (m === 'hist') src = src.slice(0, 24);
    const cur = document.querySelector('#games > button.cur, #ugames button.cur');
    box.replaceChildren(...src.map(b => { const c = b.cloneNode(true); c.removeAttribute('id'); c.hidden = false; c.style.visibility = ''; c.classList.toggle('cur', b === cur); return c; }));
    const none = fw.querySelector('.fnone'); none.hidden = src.length > 0; none.textContent = tt(m === 'fav' ? 'まだ ありません。遊んで いる ゲームの ☆ を 押すと 入ります。' : 'まだ ありません。');
    fw.querySelector('.scount').textContent = ' (' + src.length + ')'; fclamp(); };
  // スマホでは 1 列 (1 行) だけ 出し、のこりは「すべて 見る」で ひらく (2026-12-10)
  let fexp = false;
  const fclamp = () => { const box = document.getElementById('gfav'); if (!box) return; let more = fw.querySelector('.fmore');
    if (!more) { more = Object.assign(document.createElement('a'), { href: '#', className: 'fmore' }); more.onclick = e => { e.preventDefault(); fexp = !fexp; fclamp(); }; box.after(more); }
    // PC でも「プレイした ゲーム」は 1 行 (横に すべらせる。2026-12-16)。お気に入りは PC では 今まで どおり
    const isHist = (fw.querySelector('.fsw [aria-selected=true]') || {}).dataset?.m === 'hist';
    const cs = [...box.children], sp = (matchMedia('(max-width: 640px)').matches || isHist) && cs.length > 0;
    box.classList.toggle('fscroll', sp && !fexp);   // スマホ: 1 行で 横に すべらせて 見る
    box.classList.toggle('ffit', cs.length <= 4);   // 4 本 までは 下の 一覧と 同じ 幅・同じ 位置に そろえる (右が あまって 左に よって 見えない ように)
    if (!sp) { more.hidden = true; return; }
    const w = box.clientWidth, extra = fexp ? cs.filter(c => c.offsetTop > cs[0].offsetTop + 4).length : cs.filter(c => c.offsetLeft - box.offsetLeft + c.offsetWidth > w + 2).length;
    if (!extra && !fexp) { more.hidden = true; return; }
    more.hidden = false;
    more.textContent = fexp ? tt('▲ たたむ') : tt('▼ すべて 見る') + ' (+' + extra + ')'; };
  let frz; addEventListener('resize', () => { clearTimeout(frz); frz = setTimeout(fclamp, 150); });
  // ≡ メニューや 通知から: 一覧で お気に入り / プレイ履歴を 出す
  window.h8go = g => { if (typeof showGenre !== 'function' || document.body.classList.contains('upage')) { location.href = '/?g=' + g; return; }
    if (typeof tab === 'function' && !document.body.classList.contains('t-play')) tab('play', true);
    fmode = g; try { localStorage.setItem(FM, g); } catch (_) {} const q = document.getElementById('gq'); if (q && q.value) { q.value = ''; if (window.gqSync) gqSync(); }
    showGenre('all'); const w = document.getElementById('gfavw'); const to = w && !w.hidden ? w : document.getElementById('playlist');
    if (to) setTimeout(() => to.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };
  document.addEventListener('click', e => { const a = e.target.closest('[data-go]'); if (!a) return; e.preventDefault(); window.h8go(a.dataset.go); const sn = document.getElementById('sidenav'); if (sn && !sn.hidden) { const x = sn.querySelector('.sd-x'); if (x) x.click(); } });
  window.h8played = played;
  window.h8fav = { mark: () => { markFavs(); markHist(); } };

  // ───── はじめに ─────
  (async () => {
    try { H.edit = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (_) { H.edit = null; }
    drawEbar();
    // ログインから もどった とき: 書いて いた プログラムを もどす
    let reopen = false; try { const dr = sessionStorage.getItem(DRAFT); if (dr != null && location.hash === '#make') { document.getElementById('src').value = dr; srcN(); } sessionStorage.removeItem(DRAFT); reopen = sessionStorage.getItem('h8-open') === '1'; sessionStorage.removeItem('h8-open'); } catch (_) {}
    try { H.me = JSON.parse(localStorage.getItem('h8-me') || 'null'); } catch (_) {} drawAcct();
    const m = await api({ a: 'me' }); H.me = m.user || null; try { localStorage.setItem('h8-me', JSON.stringify(H.me)); } catch (_) {} drawAcct();
    const pu = /^\/u\/([a-z0-9][a-z0-9_-]{2,19})$/.exec(location.pathname); if (pu) { listUser = pu[1]; userPage(pu[1]); }
    await loadList(false); await loadFavs(); await claimKey(); keyStock();
    // 入門の AI タブを 見た ときに 自分用の URL を 用意
    { const ap = document.querySelector('#learn .lpane[data-p="ai"]'); if (ap) { const go = () => { if (!ap.hidden && document.body.classList.contains('t-learn')) learnKey(); };
      new MutationObserver(go).observe(ap, { attributes: true, attributeFilter: ['hidden'] }); new MutationObserver(go).observe(document.body, { attributes: true, attributeFilter: ['class'] }); go(); } }
    { const g = new URLSearchParams(location.search).get('g'); if (g === 'fav' || g === 'hist') window.h8go(g); }
    const pp = /^\/p\/([0-9a-f]{10})$/.exec(location.pathname);
    if (pp) { const b = document.querySelector(`#ugames button[data-slug="${pp[1]}"]`); pickPost(pp[1], b, false); }
    if (reopen && H.me && document.body.classList.contains('t-make')) openPost();
  })();
})();
