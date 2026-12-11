/* RE-8 の 仮想の 部品 (2026-12-09)。BASIC-HUB の 仮想 PC が I/O ポートで ページと 話すのと 同じ 考え方で、
   ゲーム機の 使われて いない 番地 $4018〜$401E に 部品を つなぐ。ゲーム機の 中の プログラムは 番地に 書いて 読むだけ。声・タッチ・保存は この ファイル (ページの 側) が する。
     $4018・$4019 書き … 引数 (下位・上位)。文字列の ときは その 番地 (UTF-8、0 で おわり)
     $401A 書き 1 うたを よみこむ・2 うたう・3 やめる          読み 0 なし・1 じゅんび・2 うたえる・3 うたって いる・4 うたいおわった   (つくよみちゃん、BASIC-HUB と 同じ utau.js)
     $401B 書き 1 しゃべる (文字列)・3 やめる                   読み 0 しずか・1 しゃべって いる                      (ずんだもん、BASIC-HUB と 同じ /voice.mp3)
     $401C 書き 部品の 命令 → 答えを $401D (下位)・$401E (上位) で 読む
        1 タッチの x (0〜255)・2 y (0〜239)・3 おして いるか (1/0)・4 前に 聞いてから おした 回数 (聞くと 0 に もどる)
        5 保存した 数を 読む (引数 = 番号 0〜63)・7 保存する 番号を えらぶ (引数)・6 えらんだ 番号に 引数を 保存
        8 ふるえる (引数 = コマ数)・9 声を 聞く (引数 = えらぶ ことばの 文字列「はい,いいえ」)・10 聞いた 答え (0 まだ・1〜 何番目・255 わからない)
        11 ずんだもん (引数 0 出さない・1 声の ときだけ・2 いつも)
        12・13・17 つぎの しゃべる 速さ (1〜30)・高さ (0〜20)・音量 (0〜10)。どれも 10 が ふつう。しゃべると 10 に もどる
        18 つぎに 聞く 秒 (1〜60、はじめ 10)
        14・15 スマホの かたむき よこ・たて (-90〜90 度)・16 マウスの 右ボタン (1/0)
        23 MIDI (引数 1) か レトロ (0)・24 楽器 (引数 = パート × 256 + GM の 番号 1〜128。パート 0〜2 は ゲーム機の 3 音、3〜8 は 拡張音源 VRC7 の 6 音)。どちらも midi.js
        19 保存の なまえを えらぶ (文字列、32 バイトまで)・20 その なまえで 読む・21 その なまえで 保存 (引数)
        25 画面の 固定 (引数 0 しない・1 1 人用・2 2 人用 左右)・26 いまの 固定 (✕ で 0)・27・28 左・右 半分の 指の y (0〜239、なければ -1 = $FFFF)・29・30 左・右 半分を さわった 回数 (聞くと 0)
   保存は この 端末の ブラウザの 中だけ (ROM ごとに 分ける)。 */
(() => {
  'use strict';
  const C = window.RE8CHIP = {};
  let nes = null, getAc = () => null, key = '', arg = 0, res = 0, slot = 0, gen = 0, cv = null;
  const ctx = () => getAc();
  const str = a => { const b = []; for (let i = 0; i < 1024; i++) { const v = nes.cpu.mem[(a + i) & 0xFFFF]; if (!v) break; b.push(v); } return new TextDecoder().decode(new Uint8Array(b)); };

  /* ---- タッチ・カーソル (画面の 座標に なおす) ---- */
  const T = { x: 0, y: 0, down: 0, count: 0, right: 0, used: false };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // 画面は 切りかえられる (入門の 小さな 画面 → 本体の 画面)。同じ 画面に 2 回 つないでも 1 回分。いま つないで いない 画面の 指は 読まない
  C.bindCanvas = c => {
    cv = c; if (c.__re8bound) return; c.__re8bound = true;
    const pos = e => { const r = c.getBoundingClientRect(); T.x = clamp(Math.floor((e.clientX - r.left) / r.width * 256), 0, 255); T.y = clamp(Math.floor((e.clientY - r.top) / r.height * 240), 0, 239); };
    c.addEventListener('contextmenu', e => { if (cv === c && T.used) e.preventDefault(); });
    c.addEventListener('pointerdown', e => { if (cv !== c) return; pos(e); if (e.button === 2) { T.right = 1; return; } T.down = 1; T.count = Math.min(255, T.count + 1); if (T.used) { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (_) {} } });
    c.addEventListener('pointermove', e => { if (cv === c) pos(e); });
    ['pointerup', 'pointercancel'].forEach(t => c.addEventListener(t, e => { if (cv !== c) return; pos(e); if (e.button === 2) T.right = 0; else T.down = 0; }));
  };
  // タッチを 使う プログラムの ときだけ、画面の 上で 指を うごかしても ページが うごかない ように する
  C.usesTouch = () => T.used;   // タッチを 読む プログラムの ときは、画面の タップで スタートを 押さない (index.html)
  const useTouch = () => { if (!T.used) { T.used = true; if (cv) cv.style.touchAction = 'none'; } };

  /* ---- 画面の 固定 (touch.lock) と 左右 べつべつの 指 (touch.ly・ry・ltap・rtap) (2026-12-09) ----
     固定は プログラムが たのんだ ときだけ。スマホ・タブレットで 画面を ページの 上に 大きく 出し、ページが うごかない ように する。
     iPhone は 全画面が 使えないので body に 置いた 固定の 板で 広げる (スクロールする 箱の 中だと 切れる ため)。✕ で もとの ページに もどる。
     左右の 指は pointerId ごとに おぼえる (2 人が 同時に さわれる)。固定 1 (1 人用) の ときは どこを さわっても 左 (1 人目)。
     パソコン (マウス) では 画面は 固定しない (touch.lock() は 0 の まま)。左右の 読みは どちらでも きく */
  const LK = { mode: 0, side: 0, ov: null, x: null, home: null, phome: null, css: '', fs: false, fsAgain: false, ptr: new Map(), tap: [0, 0] };
  const touchDev = () => { try { return matchMedia('(hover: none) and (pointer: coarse)').matches; } catch (_) { return false; } };
  const lkY = e => { const r = cv.getBoundingClientRect(); return clamp(Math.floor((e.clientY - r.top) / r.height * 240), 0, 239); };
  const lkSide = e => { if (LK.side === 1) return 0; if (LK.mode) return e.clientX < innerWidth / 2 ? 0 : 1; const r = cv.getBoundingClientRect(); return e.clientX < r.left + r.width / 2 ? 0 : 1; };
  const lkHit = t => !!cv && (t === cv || (!!LK.mode && LK.ov.contains(t) && !LK.x.contains(t)));
  addEventListener('pointerdown', e => { if (!lkHit(e.target) || (e.pointerType === 'mouse' && e.button !== 0)) return; const s = lkSide(e); LK.ptr.set(e.pointerId, { s, y: lkY(e), t: performance.now() }); LK.tap[s] = Math.min(255, LK.tap[s] + 1); }, true);
  addEventListener('pointermove', e => { const p = LK.ptr.get(e.pointerId); if (p) { p.y = lkY(e); p.t = performance.now(); } }, true);
  ['pointerup', 'pointercancel'].forEach(t => addEventListener(t, e => LK.ptr.delete(e.pointerId), true));
  addEventListener('blur', () => LK.ptr.clear());
  const lkRead = s => { let b = null; for (const p of LK.ptr.values()) if (p.s === s && (!b || p.t > b.t)) b = p; return b ? b.y : 0xFFFF; };   // その がわの 指 (いちばん 新しく うごいた もの) の y、なければ -1
  const stop = e => { if (e.cancelable) e.preventDefault(); };
  const stopTouch = e => { if (LK.x && LK.x.contains(e.target)) return; stop(e); };
  const lkFit = () => { if (!LK.mode) return; const vv = window.visualViewport, W = vv ? vv.width : innerWidth, H = vv ? vv.height : innerHeight, s = Math.min(W / 256, H / 240);
    Object.assign(cv.style, { width: Math.floor(256 * s) + 'px', height: Math.floor(240 * s) + 'px', maxWidth: 'none', border: '0', borderRadius: '0', margin: '0' }); };
  const lkResize = () => requestAnimationFrame(lkFit);   // 全画面 (fit.js) の 大きさあわせの あとに 合わせる
  const lkBuild = () => {
    if (LK.ov) return;
    const s = document.createElement('style');
    s.textContent = 'html.re8-tlock, html.re8-tlock body { overflow: hidden !important; overscroll-behavior: none; }' +
      'html.re8-tlock #pad { visibility: hidden; }' +
      '#re8-tlock { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; background: #000; touch-action: none; overscroll-behavior: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }' +
      '#re8-tlock canvas { touch-action: none; flex: none; }' +
      '#re8-tlock .x { position: absolute; z-index: 5; top: max(8px, env(safe-area-inset-top)); right: max(8px, env(safe-area-inset-right)); width: 34px; height: 34px; padding: 0; border: 1px solid #fff6; border-radius: 50%; background: rgba(0, 0, 0, .55); color: #fff; font: 700 16px/1 system-ui, sans-serif; opacity: .75; cursor: pointer; touch-action: manipulation; }';
    document.head.appendChild(s);
    const o = LK.ov = document.createElement('div'); o.id = 're8-tlock';
    const x = LK.x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '✕'; x.setAttribute('aria-label', '画面の 固定を やめる'); x.title = '画面の 固定を やめる';
    x.addEventListener('click', e => { e.stopPropagation(); lkOff(); });   // プログラムには touch.lock() が 0 に なって 伝わる
    o.appendChild(x);
    o.addEventListener('touchstart', stopTouch, { passive: false });   // iPhone の ダブルタップの 拡大・長おしの メニューを 止める
    o.addEventListener('pointerdown', e => { if (!LK.x.contains(e.target) && !LK.fs && !LK.fsAgain) { LK.fsAgain = true; lkFull(); } });   // 全画面に できなかった ときは 1 回だけ さわった ときに もう 一度
  };
  const lkOrient = () => { try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch (_) {} };
  const lkFull = () => {   // Android: 全画面と よこ向き。だめでも かまわない (iPhone は 全画面が ない)
    const de = document.documentElement, rq = de.requestFullscreen || de.webkitRequestFullscreen;
    if (document.fullscreenElement || document.webkitFullscreenElement) { lkOrient(); return; }
    if (!rq) return;
    try { const p = rq.call(de, { navigationUI: 'hide' }); if (p && p.then) p.then(() => { LK.fs = true; if (LK.mode) lkOrient(); else lkExitFull(); }, () => {}); else LK.fs = true; } catch (_) {}
  };
  const lkExitFull = () => { if (!LK.fs) return; LK.fs = false; try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); } catch (_) {}
    const fe = document.fullscreenElement || document.webkitFullscreenElement, ex = document.exitFullscreen || document.webkitExitFullscreen;
    if (fe && ex && !(window.LAB && LAB.isFull && LAB.isFull())) { try { const p = ex.call(document); if (p && p.catch) p.catch(() => {}); } catch (_) {} } };
  const lkOn = n => {
    if (!cv) return;
    lkBuild(); useTouch(); LK.mode = n;
    if (LK.ov.isConnected) return;
    LK.home = [cv.parentNode, cv.nextSibling]; LK.css = cv.style.cssText; LK.fsAgain = false;
    const pm = document.getElementById('pausemsg'); LK.phome = pm ? [pm, pm.parentNode, pm.nextSibling] : null;   // 一時停止の 字も いっしょに 板へ
    document.body.appendChild(LK.ov); LK.ov.insertBefore(cv, LK.x); if (pm) LK.ov.insertBefore(pm, LK.x);
    document.documentElement.classList.add('re8-tlock');
    document.addEventListener('touchmove', stop, { passive: false }); document.addEventListener('gesturestart', stop, { passive: false });
    addEventListener('resize', lkResize); if (window.visualViewport) visualViewport.addEventListener('resize', lkResize);
    lkFit(); lkFull(); dispatchEvent(new Event('resize'));
  };
  const lkOff = () => {
    LK.mode = 0;
    if (!LK.ov || !LK.ov.isConnected) return;
    const [p, nx] = LK.home; p.insertBefore(cv, nx && nx.parentNode === p ? nx : null); cv.style.cssText = LK.css;
    if (LK.phome) { const [pm, pp, pn] = LK.phome; pp.insertBefore(pm, pn && pn.parentNode === pp ? pn : null); }
    LK.ov.remove(); document.documentElement.classList.remove('re8-tlock');
    document.removeEventListener('touchmove', stop); document.removeEventListener('gesturestart', stop);
    removeEventListener('resize', lkResize); if (window.visualViewport) visualViewport.removeEventListener('resize', lkResize);
    lkExitFull(); dispatchEvent(new Event('resize'));
  };
  const lockSet = n => { n = Math.min(2, n); LK.side = n; if (n && touchDev()) lkOn(n); else lkOff(); };
  C.unlock = () => { lkOff(); LK.side = 0; LK.ptr.clear(); LK.tap = [0, 0]; };   // ほかの ゲーム・プログラムを 動かす とき (reset から も 呼ぶ)
  C.locked = () => LK.mode;
  addEventListener('keydown', e => { if (e.key === 'Escape' && LK.mode) lkOff(); });

  /* ---- スマホの かたむき (RE-BASIC の STICK(7)・STICK(8))。よこ -90〜90・たて -90〜90 度。iPhone は 画面を さわった ときに 許可を もとめる ---- */
  const TL = { x: 0, y: 0, on: false, ask: false };
  const tiltOn = () => {
    if (TL.on) return; TL.on = true;
    const go = () => addEventListener('deviceorientation', e => { TL.x = Math.round(clamp(e.gamma || 0, -90, 90)); TL.y = Math.round(clamp(e.beta || 0, -90, 90)); });
    const D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === 'function') { const ask = () => { removeEventListener('pointerup', ask, true); D.requestPermission().then(r => r === 'granted' && go()).catch(() => {}); }; addEventListener('pointerup', ask, true); }
    else go();
  };

  /* ---- うた (つくよみちゃん)。utau.js は 使う ときに はじめて 読む ---- */
  let utauP = null, singLoading = 0;
  const utau = () => utauP || (utauP = new Promise((ok, ng) => {
    if (window.HUB && HUB.utau) return ok(HUB.utau);
    const s = document.createElement('script'); s.src = '/utau.js?r=1'; s.onload = () => (window.HUB && HUB.utau ? ok(HUB.utau) : ng(new Error('utau'))); s.onerror = () => { utauP = null; ng(new Error('utau')); }; document.head.appendChild(s);
  }));
  const U = () => (window.HUB && HUB.utau) || null;
  const sing = v => {
    if (v === 1) { const text = str(arg), g = gen; singLoading = 1; utau().then(u => { if (g !== gen) return; const c = ctx(); if (c) u.load(text, c); }).catch(() => {}).then(() => { if (g === gen) singLoading = 0; }); }
    else if (v === 2) { const u = U(); if (u) u.go(); }
    else if (v === 3) { const u = U(); if (u) u.stop(); }
  };
  const singState = () => { if (singLoading) return 1; const u = U(); if (!u) return 0; const v = u.state(); return v === 3 && u.over() ? 4 : v; };

  /* ---- 読み上げ (ずんだもん、VOICEVOX)。文の はじめに [なみだめ] などで 声の タイプ ---- */
  const STYLE = { 'あまあま': 1, 'ツンツン': 7, 'ささやき': 22, 'ヒソヒソ': 38, 'ヘロヘロ': 75, 'なみだめ': 76 };
  // しぐさ: [いいね] (または [やった]) で 両手を あげて にこにこ。[ざんねん] (または [だめ]) で うでを 組んで なみだ顔 (えーん)。声は ふつう
  const ACT = { 'いいね': 'yay', 'やった': 'yay', 'ざんねん': 'oops', 'だめ': 'oops' };
  const tag = t => { const m = t.normalize('NFC').match(/^\s*\[([^\]]{2,8})\]\s*/), k = m && m[1].normalize('NFKC').replace(/\s/g, ''); return { m, v: k && STYLE[k], a: k && ACT[k] }; };
  const queue = []; let talking = null;
  const split = t => { const r = []; for (let x of t.match(/[^。!?！？]+[。!?！？]*/g) || []) { x = x.trim(); if (!/[\p{L}\p{N}]/u.test(x)) continue; if (r.length && r[r.length - 1].length < 6) r[r.length - 1] += x; else for (; x; x = x.slice(80)) r.push(x.slice(0, 80)); } return r; };
  const urls = (text, vp) => { const t = text.normalize('NFC'), { m, v, a } = tag(t), body = v || a ? t.slice(m[0].length) : t;
    return split(body).map(x => '/voice.mp3?' + new URLSearchParams(Object.assign({ a: 'voice', t: x, s: String(vp.s), p: String(vp.p) }, v ? { v: String(v) } : {}, { c: '1' }))); };
  let an = null, anBuf = null, talkStyle = 0, talkAct = '', talkEnd = 0;
  const VP = { s: 10, p: 10, v: 10 };   // つぎの talk の 速さ 1〜30・高さ 0〜20・音量 0〜10
  const analyser = c => { if (!an || an.context !== c) { an = c.createAnalyser(); an.fftSize = 1024; an.connect(c.destination); anBuf = null; } return an; };
  const talkLevel = () => { if (!an || !talking) return 0; if (!anBuf) anBuf = new Float32Array(an.fftSize); an.getFloatTimeDomainData(anBuf); let q = 0; for (let i = 0; i < anBuf.length; i++) q += anBuf[i] * anBuf[i]; return Math.sqrt(q / anBuf.length); };
const pump = async () => {
    if (talking || !queue.length) return;
    const me = talking = { src: null, alive: true }, g = gen;
    const q = queue.shift(), text = q.text, tg = tag(text); talkStyle = tg.v || 0; talkAct = tg.a || '';
    const list = urls(text, q);
    for (const u of list) {
      if (!me.alive || g !== gen) break;
      try {
        const c = ctx(); if (!c) break;
        const r = await fetch(u); if (!r.ok) break;
        const buf = await c.decodeAudioData(await r.arrayBuffer());
        if (!me.alive || g !== gen) break;
        await new Promise(done => { const s = me.src = c.createBufferSource(); s.buffer = buf; const gn = c.createGain(); gn.gain.value = q.v / 10; s.connect(gn); gn.connect(analyser(c)); s.onended = done; s.start(); });
      } catch (_) { break; }
    }
    if (talking === me) { talking = null; talkEnd = performance.now(); }
    pump();
  };
  const talk = v => {
    if (v === 1) { queue.push({ text: str(arg), s: VP.s, p: VP.p, v: VP.v }); VP.s = VP.p = VP.v = 10; pump(); }
    else if (v === 3) { queue.length = 0; if (talking) { talking.alive = false; try { talking.src && talking.src.stop(); } catch (_) {} talking = null; } }
  };

  /* ---- 音声入力 (LISTEN$ と 同じ): えらぶ ことばを コンマで 区切って おくる → 何番目か (1〜)。聞きとれなければ 255。マイクは はじめの 1 回だけ ことわる ---- */
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let heard = 0, micOk = null, rec = null, lsec = 10;
  const fold = t => t.normalize('NFKC').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[\s、。,.!?！？ー〜~]/g, '').toLowerCase();
  const kana = t => fetch('/kana.json?text=' + encodeURIComponent(t)).then(r => r.json()).then(j => j.kana || t).catch(() => t);
  const listen = async g => {
    const words = str(arg).split(/[,、]/).map(x => x.trim()).filter(Boolean);
    heard = 0;
    if (!Rec || !words.length) { heard = 255; return; }
    if (micOk === null) micOk = confirm('この プログラムが マイクで 声を 聞こうと して います。マイクを 使いますか？ (声は ブラウザの 音声認識に 送られます)');
    if (!micOk) { heard = 255; return; }
    // ずんだもんの 声を 自分で 拾わない ように、しゃべりおわって 0.6 びょう たってから 聞く (BASIC-HUB の LISTEN$ も しゃべりおわるまで まつ)
    while (g === gen && (talking || queue.length || performance.now() - talkEnd < 600)) await new Promise(r => setTimeout(r, 50));
    if (g !== gen) return;
    // 聞いて いる あいだは 無音に する (ゲームの 音も 読み上げも とめる)。マイクが ずんだもんや BGM を 拾わない ように
    talk(3); C.muted = true;
    const r = rec = new Rec(); r.lang = 'ja-JP'; r.maxAlternatives = 10; r.interimResults = false; r.continuous = false;
    let got = false;
    const done = v => { if (g === gen && !heard) { heard = v; C.muted = false; } };
    r.onresult = async e => {
      got = true;
      if (talking) return done(255);   // しゃべって いる あいだに 聞いた ものは 使わない
      let alts = Array.from(e.results[0], a => a.transcript.trim());
      try { alts = alts.concat(await Promise.all(alts.map(kana))); } catch (_) {}
      const f = alts.map(fold), w = words.map(fold);
      let k = w.findIndex(x => f.includes(x)); if (k < 0) k = w.findIndex(x => f.some(a => a.includes(x)));
      done(k < 0 ? 255 : k + 1);
    };
    r.onerror = () => done(255);
    r.onend = () => { if (!got) done(255); };
    const ms = lsec * 1000; lsec = 10;
    setTimeout(() => { try { r.stop(); } catch (_) {} }, ms);
    setTimeout(() => done(255), ms + 4000);
    try { r.start(); } catch (_) { done(255); }
  };

  /* ---- ずんだもん (BASIC-HUB と 同じ zunda.js と 絵)。歌う・しゃべる あいだ、画面の 右下に 出て 口を うごかす ----
     zunda(0) 出さない・zunda(1) 声の ときだけ (はじめは これ)・zunda(2) いつも 出す (だまって いる ときは まばたき) */
  let zmode = 1, zkind = '', zoffT = 0, zjs = null;
  const zlib = () => zjs || (zjs = new Promise((ok, ng) => { const s = document.createElement('script'); s.src = '/zunda.js?r=4'; s.onload = () => (window.HUB && HUB.zundaFig ? ok(HUB.zundaFig) : ng()); s.onerror = () => { zjs = null; ng(); }; document.head.appendChild(s); }));
  // ずんだもんは 元の 絵の 大きさ (1 コマ 204×298) で 出す。zunda.js は 渡した 要素の 高さの 0.8 倍に する ので、
  // 画面 (cv) の 右下に そろえた 高さ 373 の 見えない 要素を 渡す (画面が 大きくても 引きのばさない)
  let zh = null;
  const zhost = () => {
    if (!zh) { zh = document.createElement('div'); zh.setAttribute('aria-hidden', 'true'); Object.assign(zh.style, { position: 'absolute', height: '373px', visibility: 'hidden', pointerEvents: 'none' }); }
    if (zh.parentNode !== cv.parentNode || zh.previousSibling !== cv) cv.parentNode.insertBefore(zh, cv.nextSibling);
    const r = cv.getBoundingClientRect(), op = zh.offsetParent, b = op && getComputedStyle(op).position !== 'static' ? op.getBoundingClientRect() : { left: -scrollX, top: -scrollY };
    zh.style.width = r.width + 'px'; zh.style.left = r.left - b.left - (op && op !== document.body ? op.clientLeft : 0) + 'px'; zh.style.top = r.bottom - 373 - b.top - (op && op !== document.body ? op.clientTop : 0) + 'px';
    return zh;
  };
  const zfig = () => {
    if (cv && zkind) zhost();
    const u = U(), singing = !!(u && u.state() === 3 && !u.over()), talk = !!(talking || queue.length);
    const k = !zmode || !cv ? '' : talk ? 'talk' + talkStyle + talkAct : singing ? 'sing' : zmode === 2 ? 'idle' : '';
    if (k === zkind) { clearTimeout(zoffT); zoffT = 0; return; }
    if (!k) { if (!zoffT && zkind) zoffT = setTimeout(() => { zoffT = 0; zkind = ''; zlib().then(z => z.hide()).catch(() => {}); }, zmode ? 700 : 0); return; }   // 文と 文の あいだで ちらつかない ように すこし まつ
    clearTimeout(zoffT); zoffT = 0; zkind = k;
    zlib().then(z => { if (zkind !== k) return;
      const host = zhost();
      if (k === 'sing') z.show(() => (u && u.level ? u.level() : 0), 0, true, host);
      else if (k === 'idle') z.show(() => 0, 0, false, host);
      else z.show(talkLevel, talkStyle, false, host, talkAct); }).catch(() => {});
  };
  setInterval(() => { if (nes) zfig(); }, 150);

  /* ---- 保存 (この 端末の 中、ROM ごとに 64 こ) ---- */
  const KK = () => 're8-keep:' + key;
  let kname = '';
  const KN = () => 're8-keep:' + key + ':name';
  const keepNamed = () => { try { const o = JSON.parse(localStorage.getItem(KN()) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (_) { return {}; } };
  const keepAll = () => { try { const a = JSON.parse(localStorage.getItem(KK()) || '[]'); return Array.isArray(a) ? a : []; } catch (_) { return []; } };

  const dev = v => {
    const s16 = x => (x << 16) >> 16;
    if (v === 22) { xon = true; return; }
    if (v === 23) { if (window.RE8MIDI) RE8MIDI.set(arg & 1); return; }                                   // sound.midi(1/0)
    if (v === 24) { if (window.RE8MIDI) RE8MIDI.inst(arg >> 8 & 0xFF, arg & 0xFF); return; }              // sound.inst(パート, GM の 番号)
    if (v === 1) { useTouch(); res = T.x; }
    else if (v === 2) { useTouch(); res = T.y; }
    else if (v === 3) { useTouch(); res = T.down; }
    else if (v === 4) { useTouch(); res = T.count; T.count = 0; }
    else if (v === 5) { const a = keepAll(); res = (a[arg & 63] | 0) & 0xFFFF; }
    else if (v === 7) slot = arg & 63;
    else if (v === 6) { const a = keepAll(); while (a.length < 64) a.push(0); a[slot] = s16(arg); try { localStorage.setItem(KK(), JSON.stringify(a)); } catch (_) {} }
    else if (v === 11) { zmode = Math.min(2, arg & 0xFF); zfig(); if (zmode) zlib().then(z => z.preload && z.preload(0)).catch(() => {}); }
    else if (v === 12) VP.s = clamp(s16(arg), 1, 30);
    else if (v === 13) VP.p = clamp(s16(arg), 0, 20);
    else if (v === 17) VP.v = clamp(s16(arg), 0, 10);
    else if (v === 18) lsec = clamp(s16(arg), 1, 60);
    else if (v === 14) { tiltOn(); res = TL.x & 0xFFFF; }
    else if (v === 15) { tiltOn(); res = TL.y & 0xFFFF; }
    else if (v === 16) { useTouch(); res = T.right; }
    else if (v === 25) lockSet(arg & 0xFF);                                   // touch.lock(0〜2)
    else if (v === 26) res = LK.mode;                                         // touch.lock() … いまの 固定 (✕ で 0 に もどる)
    else if (v === 27 || v === 28) { useTouch(); res = lkRead(v - 27); }      // touch.ly()・touch.ry() … 左・右 半分の 指の y (0〜239)、なければ -1
    else if (v === 29 || v === 30) { useTouch(); res = LK.tap[v - 29]; LK.tap[v - 29] = 0; }   // touch.ltap()・touch.rtap() … 左・右 半分を さわった 回数 (聞くと 0)
    else if (v === 19) kname = str(arg).slice(0, 32);
    else if (v === 20) res = (keepNamed()[kname] | 0) & 0xFFFF;
    else if (v === 21) { const o = keepNamed(); o[kname] = s16(arg); try { localStorage.setItem(KN(), JSON.stringify(o)); } catch (_) {} }
    else if (v === 9) listen(gen);
    else if (v === 10) res = heard;
    else if (v === 8) { try { navigator.vibrate && navigator.vibrate(Math.min(2000, (arg & 0xFFFF) * 17)); } catch (_) {} }
  };

  /* ---- 音を ふやす 部品 (ナムコの N163 の まね) ----
     カセットの 中に あった 音の 部品。128 バイトの 中の メモリに 波の 形 (4 ビット) と、チャンネルごとの 音の 高さ・音量を 置く。
     $F800 に 番地 (+$80 で 書くたびに 番地が 進む)、$4800 で 読み書き。$7F の 上位 4〜6 ビットが 使う チャンネル数 - 1。
     チャンネルは 7 番から 下へ 使い、15 クロックごとに 1 チャンネルずつ 順番に 鳴らす (だから 数を ふやすと 1 つずつの 速さが 下がる) */
  let xon = false;   // 拡張音源を 使う ROM か (プログラムが 知らせた とき だけ true)
  const N = { ram: new Uint8Array(128), adr: 0, inc: false, ph: new Float64Array(8) };
  const nWrite = v => { const a = N.adr; N.ram[a] = v; if (a >= 0x40 && (a & 7) === 5) { const b = a - 5; N.ph[(b - 0x40) >> 3] = (N.ram[b + 5] << 16 | N.ram[b + 3] << 8 | N.ram[b + 1]); } if (N.inc) N.adr = (a + 1) & 0x7F; };
  const n163 = sr => {
    const r = N.ram, nch = (r[0x7F] >> 4 & 7) + 1, step = 1789773 / (15 * nch) / sr; let out = 0;
    for (let c = 8 - nch; c < 8; c++) {
      const b = 0x40 + c * 8, vol = r[b + 7] & 15; if (!vol) continue;
      const f = r[b] | r[b + 2] << 8 | (r[b + 4] & 3) << 16, len = 256 - (r[b + 4] & 0xFC), span = len * 65536;
      let ph = N.ph[c] + f * step; if (ph >= span) ph %= span; N.ph[c] = ph;
      const i = (r[b + 6] + Math.floor(ph / 65536)) & 255, smp = r[i >> 1] >> ((i & 1) * 4) & 15;
      out += (smp - 7.5) * vol;
    }
    return out / 4 / 112 * 0.25;
  };

  /* ---- VRC6 (コナミ) の まね: 矩形波 2 つ (幅 8 段) と のこぎり波 1 つ。$9000〜$9002・$A000〜$A002・$B000〜$B002 ---- */
  const V6 = { r: [new Uint8Array(3), new Uint8Array(3), new Uint8Array(3)], ph: [0, 0, 0] };
  const vrc6 = sr => {
    let out = 0;
    for (let c = 0; c < 3; c++) {
      const r = V6.r[c]; if (!(r[2] & 0x80)) continue;
      const P = r[1] | (r[2] & 15) << 8, steps = 1789773 / (P + 1) / sr;
      if (c < 2) { V6.ph[c] = (V6.ph[c] + steps) % 16; const d = r[0] >> 4 & 7; out += (r[0] & 0x80 || Math.floor(V6.ph[c]) <= d) ? (r[0] & 15) : 0; }
      else { V6.ph[c] = (V6.ph[c] + steps) % 14; out += ((r[0] & 63) * Math.floor(Math.floor(V6.ph[c]) / 2) & 255) >> 3; }
    }
    return out / 15 * 0.09;
  };

  /* ---- VRC7 (コナミ) の まね: ヤマハの FM 音源 (OPLL) を 小さく した もの。2 オペレーター、6 チャンネル。$9010 に 番地、$9030 に 値 ----
     音色は 8 バイト (0: モジュレーター 1: キャリア の AM・ビブラート・持続・KSR・倍率 / 2: KSL・モジュレーターの 大きさ / 3: 波の 半分 切り・フィードバック / 4〜7: アタック・ディケイ・サスティン・リリース)。
     @0 は ゲームが 書く 自前の 音色 ($00〜$07)、@1〜@15 は 部品の 中に 焼いて ある 音色 (本物の 部品から 読み出された 値) */
  const V7ROM = [null, [3, 0x21, 5, 6, 0xE8, 0x81, 0x42, 0x27], [0x13, 0x41, 0x14, 0x0D, 0xD8, 0xF6, 0x23, 0x12], [0x11, 0x11, 8, 8, 0xFA, 0xB2, 0x20, 0x12], [0x31, 0x61, 0x0C, 7, 0xA8, 0x64, 0x61, 0x27],
    [0x32, 0x21, 0x1E, 6, 0xE1, 0x76, 1, 0x28], [2, 1, 6, 0, 0xA3, 0xE2, 0xF4, 0xF4], [0x21, 0x61, 0x1D, 7, 0x82, 0x81, 0x11, 7], [0x23, 0x21, 0x22, 0x17, 0xA2, 0x72, 1, 0x17], [0x35, 0x11, 0x25, 0, 0x40, 0x73, 0x72, 1],
    [0xB5, 1, 0x0F, 0x0F, 0xA8, 0xA5, 0x51, 2], [0x17, 0xC1, 0x24, 7, 0xF8, 0xF8, 0x22, 0x12], [0x71, 0x23, 0x11, 6, 0x65, 0x74, 0x18, 0x16], [1, 2, 0xD3, 5, 0xC9, 0x95, 3, 2], [0x61, 0x63, 0x0C, 0, 0x94, 0xC0, 0x33, 0xF6], [0x21, 0x72, 0x0D, 0, 0xC1, 0xD5, 0x56, 6]];
  const MUL = [0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 12, 12, 15, 15];
  const V7 = { adr: 0, reg: new Uint8Array(64), t: 0, ch: [] };
  const v7op = () => ({ ph: 0, att: 96, st: 'r' });
  const v7reset = () => { V7.adr = 0; V7.reg.fill(0); V7.t = 0; V7.ch = Array.from({ length: 6 }, () => ({ m: v7op(), c: v7op(), f1: 0, f2: 0, key: 0 })); };
  v7reset();
  const v7patch = c => { const i = V7.reg[0x30 + c] >> 4; return i ? V7ROM[i] : V7.reg.subarray(0, 8); };
  const v7write = v => { const a = V7.adr; if (a > 0x3F) return; const was = V7.reg[a]; V7.reg[a] = v;
    if (a >= 0x20 && a <= 0x25) { const ch = V7.ch[a - 0x20], on = v & 0x10; if (on && !(was & 0x10)) { ch.m.st = ch.c.st = 'a'; ch.m.ph = ch.c.ph = 0; ch.f1 = ch.f2 = 0; } else if (!on && was & 0x10) ch.m.st = ch.c.st = 'r'; } };
  // 時間 (秒): アタックは 0 → 最大、ディケイ・リリースは 96dB 下がる まで
  const atime = r => r === 0 ? Infinity : r === 15 ? 0 : 2.826 / Math.pow(2, r - 1), dtime = r => r === 0 ? Infinity : 39.28 / Math.pow(2, r - 1);
  const env = (o, ar, dr, sl, rr, hold, sr, sus) => {
    if (o.st === 'a') { const t = atime(ar); if (t === 0) o.att = 0; else if (t !== Infinity) o.att -= 96 / (t * sr); if (o.att <= 0) { o.att = 0; o.st = 'd'; } }
    else if (o.st === 'd') { const t = dtime(dr); if (t !== Infinity) o.att += 96 / (t * sr); if (o.att >= sl) { o.att = sl; o.st = 's'; } }
    else if (o.st === 's') { if (!hold) { const t = dtime(rr); if (t !== Infinity) o.att += 96 / (t * sr); } }
    else { const t = dtime(sus ? 5 : (hold ? rr : 7)); if (t !== Infinity) o.att += 96 / (t * sr); }
    if (o.att > 96) o.att = 96;
  };
  const db = a => a >= 96 ? 0 : Math.pow(10, -a / 20), TAU = Math.PI * 2;
  const vrc7 = sr => {
    const R = V7.reg; V7.t += 1 / sr; let out = 0;
    const am = (1 + Math.sin(TAU * 3.7 * V7.t)) * 0.5 * 1.0, vib = 1 + 0.004 * Math.sin(TAU * 6.4 * V7.t);
    for (let c = 0; c < 6; c++) {
      const ch = V7.ch[c]; if (ch.m.st === 'r' && ch.c.att >= 96) continue;
      const P = v7patch(c), hi = R[0x20 + c], fnum = R[0x10 + c] | (hi & 1) << 8, blk = hi >> 1 & 7, f = fnum * 49716 / Math.pow(2, 19 - blk), sus = hi & 0x20;
      const fm = f * MUL[P[0] & 15] * (P[0] & 0x40 ? vib : 1), fc = f * MUL[P[1] & 15] * (P[1] & 0x40 ? vib : 1);
      env(ch.m, P[4] >> 4, P[4] & 15, (P[6] >> 4) * 3, P[6] & 15, P[0] & 0x20, sr, sus);
      env(ch.c, P[5] >> 4, P[5] & 15, (P[7] >> 4) * 3, P[7] & 15, P[1] & 0x20, sr, sus);
      ch.m.ph = (ch.m.ph + fm / sr) % 1; ch.c.ph = (ch.c.ph + fc / sr) % 1;
      const fbk = P[3] & 7, fb = fbk ? (ch.f1 + ch.f2) * 0.5 * Math.PI * Math.pow(2, fbk - 6) : 0;
      let m = Math.sin(TAU * ch.m.ph + fb); if (P[3] & 8 && m < 0) m = 0;
      m *= db(ch.m.att + (P[2] & 63) * 0.75 + (P[0] & 0x80 ? am : 0)); ch.f2 = ch.f1; ch.f1 = m;
      let o = Math.sin(TAU * ch.c.ph + m * TAU); if (P[3] & 16 && o < 0) o = 0;
      out += o * db(ch.c.att + (R[0x30 + c] & 15) * 3 + (P[1] & 0x80 ? am : 0));
    }
    return out * 0.14;
  };
  /* ---- ディスクシステム (FDS) の まね: 64 こ (6 ビット) の 波の 形を 1 チャンネルで 鳴らす。$4040〜$407F 波、$4080 音量、$4082・$4083 高さ、$4089 書きこみ と 全体の 音量 ----
     本物に ある うねり (モジュレーション) は まだ まねて いない */
  const FD = { w: new Uint8Array(64), r: new Uint8Array(0x4B), ph: 0 };
  const fds = sr => {
    const r = FD.r, F = r[2] | (r[3] & 15) << 8;
    if (r[3] & 0x80 || r[9] & 0x80 || !F) return 0;
    FD.ph = (FD.ph + 1789773 * F / 65536 / sr) % 64;
    const g = Math.min(32, r[0] & 63), mv = [1, 2 / 3, 2 / 4, 2 / 5][r[9] & 3];
    return FD.w[Math.floor(FD.ph)] * g * mv / 2016 * 0.12;
  };
  // 4 つの 部品の 音を 合わせ、直流を ぬく
  let dcx = 0, dcy = 0;
  C.ext = sr => { const x = n163(sr) + vrc6(sr) + vrc7(sr) + fds(sr), y = x - dcx + 0.995 * dcy; dcx = x; dcy = y; return y; };

  /* ---- ゲーム機に つなぐ ---- */
  C.reset = () => { if (window.RE8MIDI) RE8MIDI.reset(); xon = false; N.ram.fill(0); N.ph.fill(0); N.adr = 0; N.inc = false; V6.r.forEach(r => r.fill(0)); V6.ph = [0, 0, 0]; v7reset(); FD.w.fill(0); FD.r.fill(0); FD.ph = 0; dcx = dcy = 0; VP.s = VP.p = VP.v = 10; lsec = 10; T.right = 0; C.muted = false; zmode = 1; gen++; heard = 0; try { rec && rec.abort(); } catch (_) {} sing(3); talk(3); singLoading = 0; arg = res = slot = 0; T.count = 0; T.down = 0; C.unlock(); T.used = false; if (cv) cv.style.touchAction = ''; };
  C.attach = (n, k, ac) => {
    nes = n; key = k; getAc = ac;
    const mm = n.mmap, w0 = mm.write.bind(mm), l0 = mm.load.bind(mm); mm.__w0 = w0;
    if (window.RE8MIDI) RE8MIDI.attach(n, ac);
    mm.write = (a, v) => {
      if (a <= 0x400B && a >= 0x4000 && window.RE8MIDI && RE8MIDI.on && RE8MIDI.write(a, v)) return;   // MIDI の ときは 曲の 音を 楽器の 録音で 鳴らす (midi.js)
      // 拡張音源の 番地は、プログラムが「拡張音源を 使う」と 知らせた ($401C に 22) ときだけ 横取りする。
      // ふつうに 読みこんだ ROM は 同じ 番地 ($8000〜 など) で カセットの 中身を 切りかえる ので、そのまま 通す
      if (xon) {
        if (a >= 0xF800) { N.adr = v & 0x7F; N.inc = !!(v & 0x80); return; }
        if (a === 0x9010) { V7.adr = v; return; }
        if (a >= 0x4040 && a <= 0x407F) { if (FD.r[9] & 0x80) FD.w[a - 0x4040] = v & 63; return; }
        if (a >= 0x4080 && a <= 0x408A) { FD.r[a - 0x4080] = v; return; }
        if (a === 0x9030) { if (window.RE8MIDI && RE8MIDI.on && RE8MIDI.v7(V7.adr, v)) return; return v7write(v); }   // MIDI の ときは 楽器の 録音で (midi.js)
        if (a >= 0x9000 && a <= 0xB002 && (a & 0xFFF) <= 2) { V6.r[(a >> 12) - 9][a & 3] = v; return; }
        if (a >= 0x4800 && a < 0x5000) return nWrite(v);
      }
      if (a < 0x4018 || a > 0x401E) return w0(a, v);
      if (a === 0x4018) arg = (arg & 0xFF00) | v;
      else if (a === 0x4019) arg = (arg & 0xFF) | v << 8;
      else if (a === 0x401A) sing(v);
      else if (a === 0x401B) talk(v);
      else if (a === 0x401C) dev(v);
    };
    mm.load = a => {
      if (xon && a >= 0x4800 && a < 0x5000) { const v = N.ram[N.adr]; if (N.inc) N.adr = (N.adr + 1) & 0x7F; return v; }
      if (a < 0x401A || a > 0x401E) return l0(a);
      if (a === 0x401A) return singState();
      if (a === 0x401B) return talking || queue.length ? 1 : 0;
      if (a === 0x401D) return res & 0xFF;
      if (a === 0x401E) return res >> 8 & 0xFF;
      return 0;
    };
  };
})();
