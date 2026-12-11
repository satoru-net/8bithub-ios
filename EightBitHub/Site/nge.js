// 8BIT-HUB エディタ (NesGameEditor): エディタの データ (キャラ・タイル・シーン・スクリプト) から、fcjs の JS を 作る。
//   NGE.gen(プロジェクト) → { code: 文字列, map: [ [場所, 行], ... ] (作った JS の 行 → もとの スクリプトの 場所) }
// スクリプトは ActionScript に にた 書き方: on(load) { ... } / on(enterFrame) { ... } (onClipEvent も 可)
//   this.x・this.y・this.なまえ (キャラごとの 変数)・this.hitTest("キャラ")・other.〜・this.remove()・spawn("キャラ", x, y)・gotoScene("シーン")・Key.isDown(Key.LEFT)
(function (root) {
  'use strict';
  const KEYS = { RIGHT: 1, LEFT: 2, DOWN: 4, UP: 8, START: 16, SELECT: 32, B: 64, A: 128, SPACE: 128, ENTER: 16 };
  const BUILT = { x: 'IX', _x: 'IX', y: 'IY', _y: 'IY', flip: 'IFL', vy: 'IVY', ground: 'IG' };
  // 動き方 (キャラごとに えらぶ): 0 なし (スクリプトだけ)・1 十字キー (上から 見た 形)・2 アクション (左右と A で ジャンプ)・3 落ちる だけ・4 行ったり 来たり
  const MOVES = 14, DIRS = ['l', 'r', 'u', 'd'];
  const METHODS = ['hitTest', 'remove', 'removeMovieClip', 'gotoAndStop', 'gotoAndPlay', 'stop', 'play', 'face'];

  // on(名前) { ... } (onClipEvent でも よい) を 取り出す。なければ ぜんぶ enterFrame
  function handlers(src, where) {
    const out = {}, re = /\b(?:onClipEvent|on)\s*\(\s*(\w+)\s*\)\s*\{/g; let m, found = false;
    while ((m = re.exec(src))) {
      found = true; let d = 1, i = re.lastIndex;
      for (; i < src.length && d; i++) { const c = src[i]; if (c === '{') d++; else if (c === '}') d--; else if (c === '"' || c === "'") { const q = c; for (i++; i < src.length && src[i] !== q; i++) if (src[i] === '\\') i++; } else if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; } }
      if (d) throw new Error(where + ': on(' + m[1] + ') の { } が 閉じて いません');
      const line = src.slice(0, re.lastIndex).split('\n').length;
      (out[m[1]] = out[m[1]] || []).push({ body: src.slice(re.lastIndex, i - 1), line });
      re.lastIndex = i;
    }
    if (!found && src.trim()) out.enterFrame = [{ body: src, line: 1 }];
    return out;
  }

  // 曲 (作曲 エディタ): { name, tempo, bars, parts: [[{ s: 何ステップめ, p: 高さ (O4C = 48), l: 長さ }], …] }。1 ステップは 16 分音符
  const LENS = [[16, '1'], [12, '2.'], [8, '2'], [6, '4.'], [4, '4'], [3, '8.'], [2, '8'], [1, '16']];
  const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const lenParts = n => { const o = []; for (const [k, t] of LENS) while (n >= k) { o.push(t); n -= k; } return o; };
  function songMML(sg) {
    const tempo = Math.max(40, Math.min(300, sg.tempo | 0 || 120)), total = Math.max(1, Math.min(32, sg.bars | 0 || 4)) * 16;
    const parts = (sg.parts || []).slice(0, 3).map(pt => {
      const ns = (pt || []).filter(n => n.s >= 0 && n.s < total && n.l > 0).sort((a, b) => a.s - b.s); let out = 'T' + tempo, c = 0;
      const rest = n => { for (const t of lenParts(n)) out += 'R' + t; };
      ns.forEach((n, k) => { if (n.s < c) return; if (n.s > c) rest(n.s - c);
        const end = Math.min(n.s + n.l, k + 1 < ns.length ? ns[k + 1].s : total, total), p = Math.max(0, Math.min(95, n.p | 0));
        out += 'O' + Math.floor(p / 12) + lenParts(end - n.s).map(t => NOTE[p % 12] + t).join('&'); c = end; });
      if (c < total) rest(total - c);
      return out; });
    while (parts.length > 1 && !(sg.parts[parts.length - 1] || []).length) parts.pop();
    return parts;
  }
  function gen(p) {
    const N = Math.max(4, Math.min(40, p.max || 20));
    const syms = p.syms, scenes = p.scenes, symId = {}, sceneId = {};
    syms.forEach((s, i) => { symId[s.name] = i + 1; });
    const songs = (p.songs || []).filter(sg => sg && sg.name), songId = {}; songs.forEach((sg, i) => { songId[sg.name] = i + 1; }); scenes.forEach((s, i) => { sceneId[s.name] = i; });
    const L = [], map = [];
    const add = (s, where, line) => { for (const x of String(s).split('\n')) { L.push(x); map.push(where ? [where, line] : null); if (where) line++; } };
    const props = new Set(); let useFace = false;
    // スクリプトの 1 かたまりを fcjs の JS に 書きかえる (行の 数は かえない)
    const tr = (body, where, line, self) => {
      const ln = k => line + body.slice(0, k).split('\n').length - 1;
      const bad = (k, m) => { const e = new Error(where + ' ' + ln(k) + ' 行目: ' + m); e.where = where; e.line = ln(k); throw e; };
      let s = body.replace(/\b_root\./g, '');
      s = s.replace(/\bKey\.(isDown|isPressed)\s*\(/g, (_, f) => f === 'isDown' ? 'Q_kd(' : 'Q_kp(');
      s = s.replace(/\bKey\.([A-Z]+)\b/g, (m0, k, at) => { if (!(k in KEYS)) bad(at, 'Key.' + k + ' は ありません (LEFT・RIGHT・UP・DOWN・A・B・START・SELECT)'); return String(KEYS[k]); });
      s = s.replace(/\bspawn\s*\(\s*(["'])([^"']*)\1/g, (m0, q, n, at) => { if (!symId[n]) bad(at, '「' + n + '」と いう キャラは ありません'); return 'Q_spawn(' + symId[n]; });
      s = s.replace(/\bplaySong\s*\(\s*(["'])([^"']*)\1\s*\)/g, (m0, q, n, at) => { if (!(n in songId)) bad(at, '「' + n + '」と いう 曲は ありません'); return 'Q_song(' + songId[n] + ')'; });
      s = s.replace(/\bstopSong\s*\(\s*\)/g, 'Q_song(0)');
      s = s.replace(/\bcount\s*\(\s*(["'])([^"']*)\1\s*\)/g, (m0, q, n, at) => { if (!symId[n]) bad(at, '「' + n + '」と いう キャラは ありません'); return 'Q_cnt(' + symId[n] + ')'; });
      s = s.replace(/\bcamera\s*\(/g, 'Q_setcam(');
      s = s.replace(/\bsceneIs\s*\(\s*(["'])([^"']*)\1\s*\)/g, (m0, q, n, at) => { if (!(n in sceneId)) bad(at, '「' + n + '」と いう シーンは ありません'); return '(Q_scene === ' + sceneId[n] + ')'; });
      s = s.replace(/\bnextScene\s*\(\s*\)/g, '(Q_next = (Q_scene + 1) % ' + scenes.length + ')');
      s = s.replace(/\bgotoScene\s*\(\s*(["'])([^"']*)\1\s*\)/g, (m0, q, n, at) => { if (!(n in sceneId)) bad(at, '「' + n + '」と いう シーンは ありません'); return '(Q_next = ' + sceneId[n] + ')'; });
      s = s.replace(/\b(this|other)\s*\.\s*([A-Za-z_]\w*)(\s*\()?/g, (m0, who, k, call, at) => {
        if (who === 'this' && !self) bad(at, 'ここでは this は 使えません (キャラの スクリプトの 中だけ)');
        const ix = who === 'this' ? 'Q_i' : 'Q_o';
        if (call) {
          if (k === 'hitTest') return 'Q_hit(' + ix + ', ';
          if (k === 'remove' || k === 'removeMovieClip') return 'Q_rm(' + ix;
          if (k === 'gotoAndStop') return 'Q_gs(' + ix + ', 0, ';
          if (k === 'gotoAndPlay') return 'Q_gs(' + ix + ', 1, ';
          if (k === 'stop') return 'Q_pl(' + ix + ', 0';
          if (k === 'play') return 'Q_pl(' + ix + ', 1';
          // this.face(): プレイヤーの ほうを むいて、すぐ 画面に 出す (絵が 3 まい: まえ・うしろ・よこ)
          if (k === 'face') { useFace = true; return 'Q_face(' + ix; }
          bad(at, who + '.' + k + '() は ありません');
        }
        if (k === '_currentframe') return '(IF[' + ix + '] + 1)';
        if (BUILT[k] && (PG || (k !== 'vy' && k !== 'ground'))) return BUILT[k] + '[' + ix + ']';
        if (METHODS.includes(k)) bad(at, who + '.' + k + ' は ( ) を つけて 呼びます');
        props.add(k); return 'P_' + k + '[' + ix + ']';
      });
      // hitTest("名前") の 名前を 番号に。Q_hit(Q_i, "coin") → Q_hit(Q_i, 3)
      s = s.replace(/Q_hit\((Q_[io]), \s*(["'])([^"']*)\2\s*\)/g, (m0, ix, q, n, at) => { if (!symId[n]) bad(at, '「' + n + '」と いう キャラは ありません'); return 'Q_hit(' + ix + ', ' + symId[n] + ')'; });
      // Q_gs(Q_i, 0, ) のように 引数が ない ときは 1 コマめ
      s = s.replace(/Q_gs\((Q_[io]), ([01]), \s*\)/g, 'Q_gs($1, $2, 1)');
      return s;
    };

    // パレット
    const pal = p.pal || {};
    if (pal.bg) add('palette.bg([' + pal.bg.join(', ') + ']);');
    if (pal.spr) add('palette.sprite([' + [].concat(...pal.spr).join(', ') + ']);');
    // タイル (背景): タイル k は 番号 k + 1
    const rows8 = (px, w, ox, oy) => { const r = []; for (let y = 0; y < 8; y++) { let t = ''; for (let x = 0; x < 8; x++) t += px[(oy + y) * w + ox + x] || '0'; r.push('"' + t + '"'); } return '[' + r.join(', ') + ']'; };
    // 16×16 の タイルは 8×8 の 4 まい (左上・右上・左下・右下)。マップの 数は タイルの 番号 + 256 × 何まいめ
    const tb = []; let tn = 1;
    (p.tiles || []).forEach(t => { tb.push(tn); if (t.size === 16) for (const [ox, oy] of [[0, 0], [8, 0], [0, 8], [8, 8]]) add('tile.set(' + tn++ + ', ' + rows8(t.px, 16, ox, oy) + ');'); else add('tile.set(' + tn++ + ', ' + rows8(t.px, 8, 0, 0) + ');'); });
    if (tn > 200) throw new Error('背景の タイルが 多すぎます (8×8 で 199 まいまで)');
    const chrOf = v => { const t = (v | 0) & 255, q = (v | 0) >> 8, o = p.tiles[t - 1]; return !t || !o ? 0 : tb[t - 1] + (o.size === 16 ? q & 3 : 0); };
    // キャラの 絵: 16 ドットの 絵は 左上・右上・左下・右下の 4 まい
    let sp = 1; const base = [], per = [];
    // 大きい キャラは 8×8 を 横・たて に ならべる (左上から 右へ、下の 行へ)
    const sz = s => [8, 16, 24, 32].includes(s.size) ? s.size : 8;
    syms.forEach(s => { base.push(sp); const c = sz(s) / 8; per.push(c * c);
      s.frames.forEach(f => { for (let r = 0; r < c; r++) for (let q = 0; q < c; q++) add('sprite.set(' + sp++ + ', ' + rows8(f, c * 8, q * 8, r * 8) + ');'); }); });
    if (sp > 256) throw new Error('キャラの 絵が 多すぎます (8 ドットの 絵で 255 まいまで)');
    // 変わらない 表は ROM の バイト表 (メモリを 使わない)。0〜255 だけ
    const arr = (n, a) => add('const ' + n + ' = bytes([' + (a.length ? a : [0]).map(v => Math.max(0, Math.min(255, v | 0))).join(', ') + ']);');
    arr('SB', base); arr('SQ', per); arr('SW', syms.map(sz)); arr('SP', syms.map(s => s.pal & 3));
    arr('HE', syms.map(s => /\b(?:onClipEvent|on)\s*\(\s*enterFrame\s*\)/.test(s.script || '') ? 1 : 0)); arr('SXL', syms.map(s => 256 - sz(s)));
    arr('SA', syms.map(s => s.anim | 0)); arr('SL', syms.map(s => s.loop | 0)); arr('NF', syms.map(s => s.frames.length));
    // 動き方・かべ・となりの シーンを 使う ときだけ、その ための 配列を 作る (メモリが 1024 バイトしか ない)
    const mv = s => { const m = s.move | 0; return m > 0 && m < MOVES ? m : 0; };
    const useWall = /\bisWall\s*\(/.test([p.global || ''].concat(syms.map(s => s.script || ''), scenes.map(s => s.script || '')).join('\n'));
    const PH = syms.some(mv) || useWall, PG = syms.some(s => mv(s) >= 2 && mv(s) <= 4); // PG: 重力を 使う キャラが いる
    // AI: 5 おいかける 6 にげる 7 ついてくる 8 まねする 9 うろうろ 10 下へ 11 上へ 12 向きへ (10〜12 は かべや 画面の はしで きえる)
    const BK = syms.some(s => s.block);
    const PA = syms.some(s => mv(s) >= 5), PW = syms.some(s => mv(s) === 9 || mv(s) === 13);
    const IA = ['IX', 'IY', 'IS', 'IF', 'IT', 'IL', 'IPL', 'IFL'].concat(PG ? ['IVY', 'IYS', 'IG'] : [], PW ? ['IAI'] : []);
    for (const a of IA) add('const ' + a + ' = new Array(' + N + ').fill(0);');
    if (PH) {
      arr('SM', syms.map(mv)); if (BK) arr('SBK', syms.map(s => s.block ? 1 : 0)); arr('SS', syms.map(s => Math.max(1, Math.min(4, s.speed || 2)))); if (PG) arr('SJ', syms.map(s => Math.max(1, Math.min(5, s.jump || 3)) + 3));
      add('const BIT = bytes([1, 2, 4, 8, 16, 32, 64, 128]);');
      const nb = []; scenes.forEach(sc => DIRS.forEach(d => { const n = sc.next && sc.next[d]; nb.push(n && n in sceneId ? sceneId[n] : -1); }));
      if (nb.length > 127) throw new Error('となりの シーンを 使う ときは、シーンは 31 こ まで です');
      arr('NB', nb.map(v => v + 1)); // 0 は なし
    }
    const propAt = L.length; // キャラの 変数は あとで ここに 入れる
    // マップは ROM の 表に 入れる。たて 1 列ずつ 「何マス・タイル」の くりかえし (MAPD)。MAPO は 各列の 始まり、WALLD は 各列の かべ (4 バイト = 30 マス)
    const md = [], mo = [], wd = [], sceneCols = [], sceneBase = [], sceneWall = [];
    scenes.forEach(sc => { sceneWall.push((sc.map || []).some(v => { const t = (v | 0) & 255; return t && p.tiles[t - 1] && p.tiles[t - 1].wall; }) ? 1 : 0); const W = Math.max(1, Math.min(8, sc.w | 0 || 1)), C = W * 32, mp = sc.map || []; sceneCols.push(C); sceneBase.push(mo.length / 2);
      for (let x = 0; x < C; x++) { mo.push(md.length & 255, md.length >> 8); let y = 0, wb = [0, 0, 0, 0];
        while (y < 30) { const t = chrOf(mp[y * C + x]); let n = 1; while (y + n < 30 && chrOf(mp[(y + n) * C + x]) === t) n++; md.push(n, t); y += n; }
        for (let y2 = 0; y2 < 30; y2++) { const tt = (mp[y2 * C + x] | 0) & 255; if (tt && p.tiles[tt - 1] && p.tiles[tt - 1].wall) wb[y2 >> 3] |= 1 << (y2 & 7); }
        wd.push(...wb); } });
    if (md.length > 60000) throw new Error('マップが 大きすぎます');
    const hex = a => a.map(v => v.toString(16).padStart(2, '0')).join('');
    add('const MAPD = bytes("' + hex(md) + '");'); add('const MAPO = bytes("' + hex(mo) + '");'); if (PH) add('const WALLD = bytes("' + hex(wd) + '");');
    // 動く 背景: 1 左へ 2 右へ 3 上へ 4 下へ。速さは 1/4 ドット 単位。上の Q_hud 行は 止める (hud)
    const BGM = { l: 1, r: 2, u: 3, d: 4 }, bgOf = sc => ((sc.w | 0) > 1 ? 0 : BGM[sc.bgmove] || 0), BGS = [0, 1, 2, 4, 8];
    const MV = scenes.some(sc => bgOf(sc)), HU = scenes.some(sc => (sc.hud | 0) > 0);
    add('let Q_nw = 1, Q_bgm = 0, Q_bgs = 0, Q_sx = 0, Q_sy = 0, Q_sf = 0, Q_hud = 0, Q_cadd = 0;');
    add('let Q_cam = 0, Q_cols = 32, Q_xmax = 255, Q_mo = 0, Q_cl = 0, Q_cr = 0, Q_fol = 1, Q_defer = 0, Q_cx = 0, Q_cy = 0, Q_cn = 0, Q_ct = 0, Q_cb = 0;');
    if (PA) add('let Q_mvx = 0, Q_mvy = 0;');
    if (PH) add('let Q_pi = -1, Q_ox = 0;');
    if (PH) add('let Q_tn = -1, Q_ts = 0, Q_tx = 0, Q_ty = 0, Q_tf = 0, Q_tv = 0, Q_m = 0, Q_wd = 0, Q_sp = 0, Q_e = 0, Q_dx = 0, Q_dy = 0, Q_r = 0, Q_a = 0, Q_b = 0, Q_hx = 0, Q_hy = 0, Q_te = 0;');
    add('let Q_d1 = 0, Q_d2 = 0, Q_d3 = 0;');
    add('let Q_next = -1, Q_o = 0, Q_pad = 0, Q_padw = 0, Q_k = 0, Q_s = 0, Q_t = 0, Q_c = 0, Q_n = 0, Q_last = 0, Q_scene = 0, Q_top = 0, Q_x = 0, Q_y = 0, Q_w = 0, Q_k2 = 0, Q_a2 = 0;');
    // ゲーム全体の スクリプト (変数・関数)。いちばん 外に そのまま
    // on(start) (はじめに 1 回)・on(enterFrame) (どの シーンでも 毎コマ)・on(sceneStart) (シーンが はじまる たび) は 取り出して、のこりを そのまま
    let gsrc = p.global || ''; const GH = gsrc.trim() ? handlers(gsrc, 'ゲーム全体') : {};
    if (!/\b(?:onClipEvent|on)\s*\(/.test(gsrc)) { for (const k in GH) delete GH[k]; }
    else for (const k in GH) if (!['start', 'enterFrame', 'sceneStart'].includes(k)) throw new Error('ゲーム全体: on(' + k + ') は ありません (start・enterFrame・sceneStart)');
    { const G = p.global || ''; let out = '', i = 0; const re = /\b(?:onClipEvent|on)\s*\(\s*\w+\s*\)\s*\{/g; let m;
      if (Object.keys(GH).length) { while ((m = re.exec(G))) { out += G.slice(i, m.index); let d = 1, j = re.lastIndex; for (; j < G.length && d; j++) { const c = G[j]; if (c === '{') d++; else if (c === '}') d--; } out += G.slice(m.index, j).replace(/[^\n]/g, ' '); i = j; re.lastIndex = j; } out += G.slice(i); gsrc = out; } else gsrc = G; }
    if (gsrc.trim()) add(tr(gsrc, 'ゲーム全体', 1, false), 'ゲーム全体', 1);
    const gfn = (name, ev) => { add('function ' + name + '() {'); (GH[ev] || []).forEach(h => add(tr(h.body, 'ゲーム全体', h.line, false), 'ゲーム全体', h.line)); add('  return 0;\n}'); };
    add(`function Q_kd(k) { return (Q_pad & k) !== 0 ? 1 : 0; }
function Q_kp(k) { return (Q_pad & k) !== 0 && (Q_padw & k) === 0 ? 1 : 0; }
function Q_spawn(s, x, y) {
  for (let j = 0; j < ${N}; j++) if (!IS[j]) { IS[j] = s; IX[j] = x; IY[j] = y; IF[j] = 0; IT[j] = 0; IL[j] = 1; IPL[j] = 1; IFL[j] = 0;@PHCLR@@PROPCLR@ if (j >= Q_top) Q_top = j + 1; return j; }
  return -1;
}
function Q_rm(i) { IS[i] = 0; return 0; }
function Q_setcam(x) { Q_fol = 0; Q_cam = x; return 0; }
function Q_cnt(s) { let n = 0; for (let j = 0; j < Q_top; j++) if (IS[j] === s) n++; return n; }
function Q_gs(i, pl, f) { IF[i] = f - 1; IT[i] = 0; IPL[i] = pl; return 0; }@FACEFN@
function Q_pl(i, pl) { IPL[i] = pl; return 0; }
function Q_hit(i, s) {
  let w = SW[IS[i] - 1], v = SW[s - 1], x0 = IX[i] - v, y0 = IY[i] - v, x1 = IX[i] + w, y1 = IY[i] + w, a = 0;
  for (let j = 0; j < Q_top; j++) if (IS[j] === s) { a = IX[j];
    if (a > x0) if (a < x1) { a = IY[j]; if (a > y0) if (a < y1) if (j !== i) { Q_o = j; return 1; } } }
  return 0;
}`);
    if (PH) add(`// かべ: 0 なし、1 かべの タイル、2 画面の はし
function isWall(x, y) {
  if (x < 0) return 0; if (x > Q_xmax) return 0; if (y < 0) return 0; if (y > 239) return 0;
  return (WALLD[((Q_mo + (x >> 3)) << 2) + (y >> 6)] & BIT[(y >> 3) & 7]) !== 0 ? 1 : 0;
}
function Q_solid(x0, x1, y0, y1) {
  if (x0 < 0) return 2; if (x1 > Q_xmax) return 2; if (y0 < 8) return 2; if (y1 > 231) return 2;
  if (Q_nw === 0) return 0;
  x0 = x0 >> 3; x1 = x1 >> 3; y0 = y0 >> 3; y1 = y1 >> 3;
  for (let tx = x0; tx <= x1; tx++) { Q_b = (Q_mo + tx) << 2; for (let ty = y0; ty <= y1; ty++) if (WALLD[Q_b + (ty >> 3)] & BIT[ty & 7]) return 1; }
  return 0;
}
// 動かして、かべに ぶつかったら かべの 手前で 止める (1 コマで 8 ドットより 少ない 動き)
@BUMPFN@function Q_mx(i) {
  Q_hx = 0; if (Q_dx === 0) return 0;
  if (Q_dx > 0) { Q_a = IX[i] + Q_wd - 1 + Q_dx; Q_r = Q_solid(Q_a, Q_a, IY[i], IY[i] + Q_wd - 1);
    if (Q_r === 0) { IX[i] += Q_dx;@BX@ return 0; } Q_hx = 1; if (Q_r === 2) { Q_e = 2; IX[i] = Q_xmax + 1 - Q_wd; } else IX[i] = ((Q_a >> 3) << 3) - Q_wd; return 0; }
  Q_a = IX[i] + Q_dx; Q_r = Q_solid(Q_a, Q_a, IY[i], IY[i] + Q_wd - 1);
  if (Q_r === 0) { IX[i] = Q_a;@BX2@ return 0; } Q_hx = 1; if (Q_r === 2) { Q_e = 1; IX[i] = 0; } else IX[i] = ((Q_a >> 3) + 1) << 3; return 0;
}
function Q_my(i) {
  Q_hy = 0; if (Q_dy === 0) return 0;
  if (Q_dy > 0) { Q_a = IY[i] + Q_wd - 1 + Q_dy; Q_r = Q_solid(IX[i], IX[i] + Q_wd - 1, Q_a, Q_a);
    if (Q_r === 0) { IY[i] += Q_dy;@BY@ return 0; } Q_hy = 1; if (Q_r === 2) { Q_e = 4; IY[i] = 232 - Q_wd; } else IY[i] = ((Q_a >> 3) << 3) - Q_wd; return 0; }
  Q_a = IY[i] + Q_dy; Q_r = Q_solid(IX[i], IX[i] + Q_wd - 1, Q_a, Q_a);
  if (Q_r === 0) { IY[i] = Q_a;@BY2@ return 0; } Q_hy = 1; if (Q_r === 2) { Q_e = 3; IY[i] = 8; } else IY[i] = ((Q_a >> 3) + 1) << 3; return 0;
}
function Q_phys(i) {
  Q_m = SM[Q_w - 1]; Q_wd = SW[Q_w - 1]; Q_sp = SS[Q_w - 1]; Q_e = 0; Q_dx = 0; Q_dy = 0;
  if (Q_m <= 2) { if (Q_pad & 2) { Q_dx = -Q_sp; IFL[i] = 1; } else if (Q_pad & 1) { Q_dx = Q_sp; IFL[i] = 0; }@MV1@ }
  if (Q_m === 1) {
    if (Q_pad & 8) Q_dy = -Q_sp; else if (Q_pad & 4) Q_dy = Q_sp;@MV2@
    Q_mx(i); Q_my(i);
  }@AI@@G1@ else {
    if (Q_m === 4) { if (IFL[i]) Q_dx = -Q_sp; else Q_dx = Q_sp; }
    if (Q_m === 2) {
      if (IG[i]) if (Q_kp(128)) { IVY[i] = 0 - (SJ[Q_w - 1] << 4); IYS[i] = 0; }
      if ((Q_pad & 128) === 0) if (IVY[i] < -24) IVY[i] = -24;
    }
    Q_mx(i); if (Q_m === 4) if (Q_hx) IFL[i] = 1 - IFL[i];
    IVY[i] += 6; if (IVY[i] > 96) IVY[i] = 96;
    Q_a = IYS[i] + IVY[i];
    while (Q_a >= 16) { Q_a -= 16; Q_dy++; }
    while (Q_a < 0) { Q_a += 16; Q_dy--; }
    IYS[i] = Q_a;
    Q_my(i);
    if (Q_hy) { IVY[i] = 0; IYS[i] = 0; }
    IG[i] = Q_solid(IX[i], IX[i] + Q_wd - 1, IY[i] + Q_wd, IY[i] + Q_wd) !== 0 ? 1 : 0;
    if (IG[i]) if (IVY[i] > 0) { IVY[i] = 0; IYS[i] = 0; }
  }@G2@
  // キーで 動く キャラが 画面の はしに 来たら、となりの シーンへ
  if (Q_e) if (Q_m <= 2) if (Q_tn < 0) { Q_a = NB[(Q_scene << 2) + Q_e - 1] - 1; if (Q_a >= 0) {
    Q_tn = Q_a; Q_ts = Q_w; Q_tx = IX[i]; Q_ty = IY[i]; Q_tf = IFL[i]; Q_te = Q_e;@G3@
    if (Q_e === 2) Q_tx = 0; if (Q_e === 3) Q_ty = 232 - Q_wd; if (Q_e === 4) Q_ty = 8;@PROPSAVE@
  } }
  return 0;
}
// となりの シーンへ: 絵を かく 前に キャラを 置いて、カメラを 合わせてから かく
function Q_enter() {
  Q_defer = 1; Q_goto(Q_tn); Q_defer = 0; Q_tn = -1; Q_a = -1;
  if (Q_te === 1) Q_tx = Q_xmax + 1 - SW[Q_ts - 1];
  for (let j = 0; j < Q_top; j++) if (Q_a < 0) if (IS[j] === Q_ts) Q_a = j;
  if (Q_a < 0) Q_a = Q_spawn(Q_ts, 0, 0);
  if (Q_a >= 0) { IX[Q_a] = Q_tx; IY[Q_a] = Q_ty; IFL[Q_a] = Q_tf;@G4@ IL[Q_a] = 0;@PROPLOAD@ }
  Q_show();
  return 0;
}`);
    // 曲: 同じ 曲が 鳴って いれば そのまま。0 は 止める
    add('let Q_sg = 0;\nfunction Q_song(k) {\n  if (k === Q_sg) return 0;\n  Q_sg = k;\n  if (k === 0) bgm.stop();');
    songs.forEach((sg, i) => add('  if (k === ' + (i + 1) + ') bgm(' + songMML(sg).map(m => JSON.stringify(m)).join(', ') + ', true);'));
    add('  return 0;\n}');
    // キャラの load と enterFrame
    const H = syms.map((s, i) => { try { return handlers(s.script || '', 'キャラ「' + s.name + '」'); } catch (e) { e.where = 'キャラ「' + s.name + '」'; throw e; } });
    for (const ev of ['load', 'enterFrame']) {
      add('function Q_' + ev + '(Q_i) {\n  Q_w = IS[Q_i];');
      let first = true;
      syms.forEach((s, i) => { const hs = H[i][ev]; if (!hs) return; const w = 'キャラ「' + s.name + '」';
        add('  ' + (first ? '' : 'else ') + 'if (Q_w === ' + (i + 1) + ') {'); first = false;
        hs.forEach(h => add(tr(h.body, w, h.line, true), w, h.line)); add('  }'); });
      add('  return 0;\n}');
    }
    // シーン: 背景を かいて、キャラを 置いて、シーンの load
    const SH = scenes.map(s => handlers(s.script || '', 'シーン「' + s.name + '」'));
    scenes.forEach((sc, k) => {
      add('function Q_scene' + k + '() {');
      add('  Q_mo = ' + sceneBase[k] + '; Q_cols = ' + sceneCols[k] + '; Q_xmax = ' + (sceneCols[k] * 8 - 1) + ';');
      // シーンの 背景色 (bgc)。どれかの シーンに あれば、ほかの シーンは いつもの 色に もどす
      if (!(sc.op && p.opening && p.opening.chr)) if (scenes.some(x => x.bgc != null && x.bgc !== '')) add('  color(0, ' + ((sc.bgc != null && sc.bgc !== '' ? +sc.bgc : (p.pal && p.pal.bg ? p.pal.bg[0] : 15)) & 63) + ');');
      add('  Q_bgm = ' + bgOf(sc) + '; Q_bgs = ' + BGS[Math.max(1, Math.min(4, sc.bgspd | 0 || 2))] + '; Q_sx = 0; Q_sy = 0; Q_sf = 0; Q_hud = ' + Math.max(0, Math.min(4, sc.hud | 0)) + '; Q_nw = ' + (bgOf(sc) ? 0 : sceneWall[k]) + ';');
      (sc.objs || []).forEach(o => { if (syms[o.s]) add('  Q_spawn(' + (o.s + 1) + ', ' + (o.x | 0) + ', ' + (o.y | 0) + ');'); });
      const w = 'シーン「' + sc.name + '」';
      if (sc.bgm === '-') add('  Q_song(0);'); else if (sc.bgm && songId[sc.bgm]) add('  Q_song(' + songId[sc.bgm] + ');');
      // オープニングの 絵の シーン: 絵を 出して、ボタンで つぎの シーンへ
      // opKeys: すすむ ボタン、opTime: 自動で すすむ 秒、opNext: つぎの シーン
      if (sc.op && p.opening && p.opening.chr) { const nx = sc.opNext && sc.opNext in sceneId ? sceneId[sc.opNext] : (k + 1) % scenes.length;
        add('  opening(' + ((sc.opKeys | 0) & 255 || 0xD0) + ', ' + Math.max(0, Math.min(600, sc.opTime | 0)) * 60 + ', ' + Math.max(0, Math.min(4, sc.opSlide | 0)) + '); Q_next = ' + nx + ';'); }
      add('  return 0;\n}');
    });
    // シーンの load は 絵を かいた あと (print が 消されない ように)
    // 文字の 中の {変数}: その 場所に 数を 出す。かわったら 自動で かきなおす ({なまえ} の 字数ぶんの はば)
    const segs = t => { const out = [], re = /\{([A-Za-z_$][\w$]*)\}/g; let m, last = 0; const str = String(t.t || '');
      while ((m = re.exec(str))) { if (m.index > last) out.push({ x: (t.x | 0) + [...str.slice(0, last)].length, lit: str.slice(last, m.index) }); out.push({ x: (t.x | 0) + [...str.slice(0, m.index)].length, v: m[1], w: m[0].length }); last = m.index + m[0].length; }
      if (last < str.length) out.push({ x: (t.x | 0) + [...str.slice(0, last)].length, lit: str.slice(last) }); return out; };
    const TV = []; // [シーン, x, y, 変数, はば]
    scenes.forEach((sc, k) => { if ((sc.w | 0) > 1) return; (sc.texts || []).forEach(t => segs(t).forEach(g => { if (g.v) TV.push([k, g.x, t.y | 0, g.v, Math.max(1, Math.min(g.w, 32 - g.x))]); })); });
    if (TV.length) add('let ' + TV.map((_, i) => 'Q_tv' + i + ' = 0').join(', ') + ';');
    const blank = w => JSON.stringify(' '.repeat(w));
    gfn('Q_gstart', 'start'); gfn('Q_gframe', 'enterFrame'); gfn('Q_gscene', 'sceneStart');
    add('function Q_sload() {');
    if (GH.sceneStart) add('  Q_gscene();');
    scenes.forEach((sc, k) => { const hs = SH[k].load || [], tx = (sc.w | 0) > 1 ? [] : (sc.texts || []).filter(t => t && t.t); if (!hs.length && !tx.length && !TV.some(v => v[0] === k)) return; const w = 'シーン「' + sc.name + '」';
      add('  if (Q_scene === ' + k + ') {');
      // エディタで 置いた 文字
      tx.forEach(t => segs(t).forEach(g => { if (g.lit) { if (g.lit.trim()) add('    print(' + g.x + ', ' + (t.y | 0) + ', ' + JSON.stringify(g.lit) + ');', w, 0); } }));
      TV.forEach(([kk, x, y, v, wd], i) => { if (kk === k) add('    Q_tv' + i + ' = ' + v + '; print(' + x + ', ' + y + ', ' + blank(wd) + '); print(' + x + ', ' + y + ', ' + v + ');', w, 0); });
      hs.forEach(h => add(tr(h.body, w, h.line, false), w, h.line)); add('  }'); });
    add('  return 0;\n}');
    // 横に 長い シーンの 文字: 列を かく たびに、その 列の 字も かく (スクロールで 消えない ように)
    const WT = []; scenes.forEach((sc, k) => { if ((sc.w | 0) <= 1) return; const C = Math.min(8, sc.w | 0) * 32, by = {};
      (sc.texts || []).forEach(t => segs(t).forEach(g => { if (g.lit) [...g.lit].forEach((ch, i) => { const x = g.x + i; if (x < C && ch !== ' ') (by[x] = by[x] || []).push([t.y | 0, ch]); }); }));
      if (Object.keys(by).length) WT.push([k, by]); });
    if (WT.length) { add('function Q_tcol(c) {');
      WT.forEach(([k, by]) => { add('  if (Q_scene === ' + k + ') {'); Object.keys(by).forEach(x => add('    if (c === ' + x + ') { ' + by[x].map(([y, ch]) => 'print(' + (x & 63) + ' + Q_cadd, ' + y + ', ' + JSON.stringify(ch) + ');').join(' ') + ' }')); add('  }'); });
      add('  return 0;\n}'); }
    add('function Q_frameScene() {');
    scenes.forEach((sc, k) => { const hs = SH[k].enterFrame || [], tv = TV.map((v, i) => [v, i]).filter(([v]) => v[0] === k); if (!hs.length && !tv.length) return; const w = 'シーン「' + sc.name + '」';
      add('  if (Q_scene === ' + k + ') {');
      tv.forEach(([[, x, y, v, wd], i]) => add('    if (' + v + ' !== Q_tv' + i + ') { Q_tv' + i + ' = ' + v + '; print(' + x + ', ' + y + ', ' + blank(wd) + '); print(' + x + ', ' + y + ', ' + v + '); }', w, 0));
      hs.forEach(h => add(tr(h.body, w, h.line, false), w, h.line)); add('  }'); });
    add('  return 0;\n}');
    add(`function Q_goto(k) {
  for (let j = 0; j < ${N}; j++) IS[j] = 0;
  Q_top = 0;@HUD0@
  for (let j = 0; j < 64; j++) sprite.hide(j);
  Q_scene = k; Q_next = -1; Q_cam = 0; Q_fol = 1;
${scenes.map((s, k) => '  if (k === ' + k + ') Q_scene' + k + '();').join('\n')}
  if (Q_defer === 0) Q_show();
  return 0;
}
// カメラ: 横に 長い シーンでは キーで 動く キャラを 追いかける
@FINDFN@function Q_camera() {
  if (Q_cols <= 32) { Q_cam = 0; return 0; }
  if (Q_fol) {@CAMFOL@ }
  if (Q_cam < 0) Q_cam = 0; if (Q_cam > Q_xmax - 255) Q_cam = Q_xmax - 255;
  return 0;
}
// たて 1 列 (マップの c 列め) を 画面 (64 列の 輪) に かく
function Q_col(c) {
  Q_cb = (Q_mo + c) << 1; Q_cb = MAPO[Q_cb] + (MAPO[Q_cb + 1] << 8); Q_cx = (c & 63) + Q_cadd; Q_cy = 0;
  while (Q_cy < 30) { Q_cn = MAPD[Q_cb]; Q_ct = MAPD[Q_cb + 1]; Q_cb += 2; while (Q_cn > 0) { tile.put(Q_cx, Q_cy, Q_ct); Q_cy++; Q_cn--; } }@TCOL@
  return 0;
}
function Q_show() {
  @FINDPL2@Q_camera(); Q_cl = Q_cam >> 3; Q_cr = Q_cl + 32; if (Q_cr > Q_cols - 1) Q_cr = Q_cols - 1;
  for (let c = Q_cl; c <= Q_cr; c++) Q_col(c);
  // 横に 流れる 背景は となりの 画面にも 同じ 絵を (つなぎ目なく くり返す)
  if (Q_bgm === 1 || Q_bgm === 2) { Q_cadd = 32; for (let c = 0; c < 32; c++) Q_col(c); Q_cadd = 0; }
@HUDSHOW@
  scroll(Q_cam, 0); Q_sload();
  return 0;
}
// 動く 背景: 1 コマに Q_bgs / 4 ドット。横は 256、たては 240 で くり返す
function Q_bgStep() {
  Q_sf += Q_bgs;
  while (Q_sf >= 4) { Q_sf -= 4;
    if (Q_bgm === 1) { Q_sx++; if (Q_sx > 255) Q_sx = 0; } else if (Q_bgm === 2) { Q_sx--; if (Q_sx < 0) Q_sx = 255; }
    else if (Q_bgm === 3) { Q_sy++; if (Q_sy > 239) Q_sy = 0; } else { Q_sy--; if (Q_sy < 0) Q_sy = 239; } }
  scroll(Q_sx, Q_sy);
  return 0;
}
// 動いた 分だけ 新しい 列を かく
function Q_scrollStep() {
  if (Q_cols <= 32) return 0;
  Q_camera(); Q_a2 = Q_cam >> 3;
  while (Q_cr < Q_a2 + 32) { if (Q_cr >= Q_cols - 1) break; Q_cr++; Q_col(Q_cr); if (Q_cr - Q_cl > 63) Q_cl = Q_cr - 63; }
  while (Q_cl > Q_a2) { Q_cl--; Q_col(Q_cl); if (Q_cr - Q_cl > 63) Q_cr = Q_cl + 63; }
  scroll(Q_cam);
  return 0;
}
function Q_draw() {
  Q_n = 0; if (Q_hud) Q_n = 1;
  for (let j = 0; j < Q_top; j++) { Q_s = IS[j]; if (Q_s) {
    Q_s--; Q_x = IX[j] - Q_cam;
    if (Q_x < 0) continue; if (SXL[Q_s] < Q_x) continue;
    Q_t = IF[j]; Q_y = IY[j]; Q_c = SP[Q_s];
    // うごく 絵: SA コマごとに 次の 絵へ
    // SL: 0 くり返す、1 さいごの 絵で 止まる、2 さいごまで 動いたら きえる (エフェクト)
    if (IPL[j]) { Q_d1 = SA[Q_s]; if (Q_d1) { Q_d2 = IT[j] + 1; if (Q_d2 >= Q_d1) { Q_d2 = 0; Q_t++;
      if (NF[Q_s] <= Q_t) { Q_d3 = SL[Q_s]; if (Q_d3 === 2) { IS[j] = 0; continue; } if (Q_d3 === 1) { Q_t--; IPL[j] = 0; } else Q_t = 0; }
      IF[j] = Q_t; } IT[j] = Q_d2; } }
    if (NF[Q_s] <= Q_t) { Q_t = 0; IF[j] = 0; }
    if (SQ[Q_s] === 1) { Q_t += SB[Q_s]; if (IFL[j]) Q_c += 64; if (Q_n < 64) { sprite.put(Q_n, Q_t, Q_x, Q_y, Q_c); Q_n++; } }
@BIGDRAW@    else if (Q_n < 61) { Q_t = SB[Q_s] + (Q_t << 2);
      if (IFL[j]) Q_c += 64; sprite.put16(Q_n, Q_t, Q_x, Q_y, Q_c); Q_n += 4;
    }
  } }
  for (let j = Q_n; j < Q_last; j++) sprite.hide(j);
  Q_last = Q_n;
  return 0;
}
@OPEN@@GSTART@Q_goto(0);
while (true) {
  Q_padw = Q_pad; Q_pad = pad();@FINDPL@
  for (Q_k = 0; Q_k < Q_top; Q_k++) if (IS[Q_k]) { if (IL[Q_k]) { IL[Q_k] = 0; Q_load(Q_k); } Q_w = IS[Q_k]; if (Q_w) {@PHCALL@ if (HE[Q_w - 1]) Q_enterFrame(Q_k); } }
  Q_frameScene();@GFRAME@
  Q_scrollStep();@BGSTEP@
  Q_draw();
  if (Q_next >= 0) Q_goto(Q_next);@PHENTER@
  vsync();
}`);
    // キャラごとの 変数 (this.なまえ): 配列を 1 本ずつ
    const pl = [...props];
    L.splice(propAt, 0, ...pl.map(k => 'const P_' + k + ' = new Array(' + N + ').fill(0);')); map.splice(propAt, 0, ...pl.map(() => null));
    let code = L.join('\n').replace('@PROPCLR@', pl.map(k => ' P_' + k + '[j] = 0;').join(''))
      .replace('@BIGDRAW@', syms.some(x => sz(x) > 16) ? '    else if (SQ[Q_s] > 4) { Q_w = SW[Q_s] >> 3; Q_t = SB[Q_s] + Q_t * SQ[Q_s]; if (IFL[j]) { Q_c += 64; Q_x += SW[Q_s] - 8; }\n      for (let r = 0; r < Q_w; r++) { Q_k2 = Q_x; for (let q = 0; q < Q_w; q++) { if (Q_n < 64) { sprite.put(Q_n, Q_t, Q_k2, Q_y, Q_c); Q_n++; } Q_t++; if (IFL[j]) Q_k2 -= 8; else Q_k2 += 8; } Q_y += 8; } }\n' : '')
      .replace('@PHCLR@', (PG ? ' IVY[j] = 0; IYS[j] = 0; IG[j] = 0;' : '') + (PW ? ' IAI[j] = rnd(5);' : ''))
      .replace('@FINDFN@', PH ? '// キーで 動く キャラ (プレイヤー) を さがす\nfunction Q_findpl() {\n  Q_pi = -1; for (Q_k = 0; Q_k < Q_top; Q_k++) if (IS[Q_k]) { Q_w = SM[IS[Q_k] - 1]; if (Q_w > 0) if (Q_w <= 2) { Q_pi = Q_k; return 0; } }\n  return 0;\n}\n' : '')
      .replace('@HUDSHOW@', HU ? '  if (Q_hud) for (let y = 0; y < Q_hud; y++) for (let x = 32; x < 64; x++) tile.put(x, y, 0);\n  hud(Q_hud);' : '')
      .replace('@OPEN@', p.opening && p.opening.chr && !scenes.some(x => x.op) ? 'opening(); ' : '')
      .replace('@GSTART@', GH.start ? 'Q_gstart(); ' : '').replace('@GFRAME@', GH.enterFrame ? ' Q_gframe();' : '')
      .replace('@TCOL@', WT.length ? ' Q_tcol(c);' : '')
      .replace('@HUD0@', HU ? ' if (Q_hud) { Q_hud = 0; hud(0); }' : '')
      .replace('@BGSTEP@', MV ? ' if (Q_bgm) Q_bgStep();' : '')
      .replace('@FINDPL@', PH ? ' Q_findpl();' : '').replace('@FINDPL2@', PH ? 'Q_findpl(); ' : '')
      .replace('@CAMFOL@', PH ? ' if (Q_pi >= 0) Q_cam = IX[Q_pi] + (SW[IS[Q_pi] - 1] >> 1) - 128;' : '')
      .replace('@PHCALL@', PH ? ' Q_m = SM[Q_w - 1]; if (Q_m) { if (Q_m <= 2) Q_phys(Q_k); else if (Q_m >= 10) if (Q_m <= 12) Q_phys(Q_k); else { Q_ox = IX[Q_k] - Q_cam; if (Q_ox > -64) if (Q_ox < 320) Q_phys(Q_k); } else { Q_ox = IX[Q_k] - Q_cam; if (Q_ox > -64) if (Q_ox < 320) Q_phys(Q_k); } }' : '')
      // ぶつかる キャラ (block) どうしは かさならない。はじめから かさなって いる ときは うごける
      .replace('@BUMPFN@', BK ? 'function Q_bump(i) {\n  for (let j = 0; j < Q_top; j++) if (j !== i) if (IS[j]) if (SBK[IS[j] - 1]) { Q_a2 = SW[IS[j] - 1];\n    if (IX[i] + Q_wd > IX[j]) if (IX[j] + Q_a2 > IX[i]) if (IY[i] + Q_wd > IY[j]) if (IY[j] + Q_a2 > IY[i]) return 1; }\n  return 0;\n}\n// うごいて かさなったら もどす (はじめから かさなって いた ときは そのまま)\nfunction Q_bkx(i) {\n  if (Q_bump(i)) { IX[i] -= Q_dx; if (Q_bump(i)) IX[i] += Q_dx; else Q_hx = 1; }\n  return 0;\n}\nfunction Q_bky(i) {\n  if (Q_bump(i)) { IY[i] -= Q_dy; if (Q_bump(i)) IY[i] += Q_dy; else Q_hy = 1; }\n  return 0;\n}\n' : '')
      .replace('@BX@', BK ? ' if (SBK[Q_w - 1]) Q_bkx(i);' : '').replace('@BX2@', BK ? ' if (SBK[Q_w - 1]) Q_bkx(i);' : '')
      .replace('@BY@', BK ? ' if (SBK[Q_w - 1]) Q_bky(i);' : '').replace('@BY2@', BK ? ' if (SBK[Q_w - 1]) Q_bky(i);' : '')
      .replace('@FACEFN@', useFace ? '\n// プレイヤーの ほうを むく: 絵 1 まえ 2 うしろ 3 よこ (左は 反転)。絵が 3 まい ない ときは 左右 だけ\nfunction Q_face(i) {\n' + (PH ? '  Q_findpl(); if (Q_pi < 0) return 0;\n  Q_a = IX[Q_pi] - IX[i]; Q_b = IY[Q_pi] - IY[i]; Q_w = IS[i];\n  if (Math.abs(Q_a) > Math.abs(Q_b) || NF[Q_w - 1] < 3) { IFL[i] = Q_a < 0 ? 1 : 0; if (NF[Q_w - 1] >= 3) IF[i] = 2; }\n  else { IFL[i] = 0; IF[i] = Q_b > 0 ? 0 : 1; }\n  IT[i] = 0; IPL[i] = 0; Q_draw();\n' : '') + '  return 0;\n}' : '')
      .replace('@PHENTER@', PH ? '\n  else if (Q_tn >= 0) Q_enter();' : '')
      .replace('@PROPSAVE@', pl.map(k => ' Q_tp_' + k + ' = P_' + k + '[i];').join(''))
      .replace('@PROPLOAD@', pl.map(k => ' P_' + k + '[Q_a] = Q_tp_' + k + ';').join(''));
    if (PH) { code = code.replace('@G3@', PG ? ' Q_tv = IVY[i];' : '').replace('@G4@', PG ? ' IVY[Q_a] = Q_tv;' : '');
      const AI = `
  else if (Q_m >= 5) {
    if (Q_m <= 8) { if (Q_pi >= 0) {
      if (Q_m === 8) { Q_dx = Q_mvx; Q_dy = Q_mvy; }
      else { Q_a = IX[Q_pi] - IX[i]; Q_b = IY[Q_pi] - IY[i];
        if (Q_m === 7) if (Q_a > -24) if (Q_a < 24) if (Q_b > -24) if (Q_b < 24) { Q_a = 0; Q_b = 0; }
        if (Q_a > Q_sp) Q_dx = Q_sp; else if (Q_a < 0 - Q_sp) Q_dx = 0 - Q_sp; else Q_dx = Q_a;
        if (Q_b > Q_sp) Q_dy = Q_sp; else if (Q_b < 0 - Q_sp) Q_dy = 0 - Q_sp; else Q_dy = Q_b;
        if (Q_m === 6) { Q_dx = 0 - Q_dx; Q_dy = 0 - Q_dy; } } } }@WANDER@
    else if (Q_m === 10) Q_dy = Q_sp; else if (Q_m === 11) Q_dy = 0 - Q_sp; else if (Q_m === 12) { if (IFL[i]) Q_dx = 0 - Q_sp; else Q_dx = Q_sp; }
    if (Q_m !== 12) { if (Q_dx < 0) IFL[i] = 1; else if (Q_dx > 0) IFL[i] = 0; }
    Q_mx(i); Q_my(i);@WANDER2@
    if (Q_m >= 10) if (Q_m <= 12) { if (Q_hx) IS[i] = 0; if (Q_hy) IS[i] = 0; }
  }`, WANDER = `
    else if (Q_m === 9) { if (rnd(64) === 0) IAI[i] = rnd(5); Q_a = IAI[i];
      if (Q_a === 1) Q_dx = Q_sp; else if (Q_a === 2) Q_dx = 0 - Q_sp; else if (Q_a === 3) Q_dy = Q_sp; else if (Q_a === 4) Q_dy = 0 - Q_sp; }
    // 13 のんびり うろうろ (村人): 4 コマに 1 ドット、よく 立ちどまる
    else if (Q_m === 13) { if (rnd(128) === 0) IAI[i] = rnd(9); Q_a = IAI[i]; if ((frame() & 3) !== 0) Q_a = 0;
      if (Q_a === 1) Q_dx = 1; else if (Q_a === 2) Q_dx = -1; else if (Q_a === 3) Q_dy = 1; else if (Q_a === 4) Q_dy = -1; }`, WANDER2 = `
    if (Q_m === 9) { if (Q_hx) IAI[i] = rnd(5); if (Q_hy) IAI[i] = rnd(5); }
    if (Q_m === 13) { if (Q_hx) IAI[i] = rnd(9); if (Q_hy) IAI[i] = rnd(9);
      // 絵が 3 まい (まえ・うしろ・よこ) なら 歩く むきの 絵に
      if (NF[Q_w - 1] >= 3) { if (Q_dx !== 0) IF[i] = 2; else if (Q_dy > 0) IF[i] = 0; else if (Q_dy < 0) IF[i] = 1; } }`;
      code = code.replace('@AI@', PA ? AI.replace('@WANDER@', PW ? WANDER : '').replace('@WANDER2@', PW ? WANDER2 : '') : '')
        .replace('@MV1@', PA ? ' Q_mvx = Q_dx; Q_mvy = 0;' : '').replace('@MV2@', PA ? ' Q_mvy = Q_dy;' : '');
      if (!PG) code = code.slice(0, code.indexOf('@G1@')) + code.slice(code.indexOf('@G2@') + 4); else code = code.replace('@G1@', '').replace('@G2@', ''); }
    if (PH && pl.length) code = code.replace('let Q_tn = -1,', 'let ' + pl.map(k => 'Q_tp_' + k + ' = 0').join(', ') + ';\nlet Q_tn = -1,');
    return { code, map, opening: p.opening && p.opening.chr ? p.opening : null };
  }
  // fcjs の エラー (「12 行目: …」) を、もとの スクリプトの 場所に 直す
  function where(msg, map) {
    const m = /^(\d+) 行目: ([\s\S]*)$/.exec(msg) || /^([\s\S]*?)\s*\((\d+):\d+\)$/.exec(msg);
    if (!m) return { msg };
    const n = /^\d+$/.test(m[1]) ? +m[1] : +m[2], text = /^\d+$/.test(m[1]) ? m[2] : m[1], o = map[n - 1];
    return o ? { msg: o[0] + ' ' + o[1] + ' 行目: ' + text, where: o[0], line: o[1] } : { msg: '(作った JS の ' + n + ' 行目) ' + text };
  }
  // はじめての 人の ための 見本: 十字キーで 動く ネコ、コインを ひろう、おばけに あたると タイトルへ
  // 見本の 曲: ド ミ ソ ミ … (8 分音符) と ベース
  function theme() {
    const mel = [], bass = [], P = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    'CEGE CEGE DFAF DFAF EGBG EGBG CEGc CEGc'.replace(/ /g, '').split('').forEach((c, k) => mel.push({ s: k * 2, p: c === 'c' ? 72 : 60 + P[c], l: 2 }));
    'C C D D E E C C'.split(' ').forEach((c, k) => bass.push({ s: k * 8, p: 36 + P[c], l: 8 }));
    return { name: 'テーマ', tempo: 150, bars: 4, parts: [mel, bass, []] };
  }
  // RPG の オープニングの 曲 (オリジナル)。高さは O4C = 48
  function opSong() {
    const seq = (notes, start) => { let t = start || 0; return notes.map(([p, l]) => { const o = { s: t, p, l }; t += l; return o; }).filter(o => o.p > 0); };
    const mel = seq([[55, 4], [60, 4], [64, 4], [67, 4], [65, 6], [64, 2], [62, 4], [60, 4], [62, 4], [64, 4], [65, 4], [69, 4], [67, 16],
      [69, 4], [67, 4], [65, 4], [64, 4], [65, 4], [64, 4], [62, 4], [60, 4], [62, 6], [64, 2], [62, 4], [59, 4], [60, 16]]);
    const bass = seq([[36, 8], [43, 8], [41, 8], [36, 8], [41, 8], [38, 8], [43, 8], [31, 8], [41, 8], [36, 8], [41, 8], [43, 8], [43, 16], [36, 16]]);
    const harm = seq([[52, 16], [57, 8], [55, 8], [57, 16], [59, 16], [60, 16], [57, 8], [55, 8], [55, 16], [52, 16]]);
    return { name: 'オープニング', tempo: 112, bars: 8, parts: [mel, bass, harm] };
  }
  // 見本の 絵 (どの 見本でも 使う)
  const g = rows => rows.join('');
  // ネコ: 右むき (左へ うごく ときは 左右 反転 して 左むきに なる)
  const cat0 = g(["0000000000000000","0000000001000010","0000000001100110","0000000001111110","0100000011111111","0110000011311311","0010000011311311","0011000011111111",
    "0001111111112211","0001111111111110","0001111111111100","0001111111111100","0001111111111100","0001100110011000","0011001100110000","0000000000000000"]);
  const cat1 = g(["0000000000000000","0000000001000010","0000000001100110","0000000001111110","0100000011111111","0110000011311311","0010000011311311","0011000011111111",
    "0001111111112211","0001111111111110","0001111111111100","0001111111111100","0001111111111100","0000110011001100","0001100110011000","0000000000000000"]);
  const coin0 = g(["00222200","02111120","21131112","21131112","21131112","21131112","02111120","00222200"]);
  const coin1 = g(["00022000","00211200","00231200","00231200","00231200","00231200","00211200","00022000"]);
  const ghost = g(["0000011111100000","0001111111111000","0011111111111100","0111111111111110","0113311111331110","0113311111331110","1111111111111111","1111111111111111",
    "1111122222211111","1111111111111111","1111111111111111","1111111111111111","1111111111111111","1101110110111011","1000100100010001","0000000000000000"]);
  // ドア: 1 コマめ しまって いる、2 コマめ あいて いる
  const door0Rows = ["0002222222222000","0022222222222200","0221111111111220","0221222222221220","0221222222221220","0221222222221220","0221111111111220","0221222222221220",
    "0221222222231220","0221222222221220","0221111111111220","0221222222221220","0221222222221220","0221222222221220","0221111111111220","0222222222222220"];
  const door0 = g(door0Rows);
  const doorStep = k => g(door0Rows.map((row, y) => y < 2 || y > 14 ? row : row.slice(0, 3) + [...row.slice(3, 13)].map((c, x) => x >= 10 - k * 3 ? '3' : c).join('') + row.slice(13)));
  const doorA = doorStep(1), doorB = doorStep(2);
  const door1 = g(["0002222222222000","0022222222222200","0223333333333220","0223333333333220","0223333333333220","0223333333333220","0223333333333220","0223333333333220",
    "0223333333333220","0223333333333220","0223333333333220","0223333333333220","0223333333333220","0223333333333220","0223333333333220","0222222222222220"]);
  // エフェクト (動き方「1 回で きえる」): 点で かく。f(x, y) が 色を かえす
  const fx = f => { const r = []; for (let y = 0; y < 16; y++) { let t = ''; for (let x = 0; x < 16; x++) t += f(x - 7.5, y - 7.5); r.push(t); } return g(r); };
  // パン (はじける): 線が 外へ 広がる
  const pop = [2, 4, 6].map(R => fx((x, y) => { const d = Math.hypot(x, y), a = Math.atan2(y, x) * 8 / Math.PI; return Math.abs(d - R) < 1.1 && Math.abs(a - Math.round(a)) < 0.3 ? (R < 5 ? '3' : '1') : '0'; }));
  // ドカン (ばくはつ): まるい 火が ふくらんで 散る
  const boom = [3, 5.5, 7].map((R, k) => fx((x, y) => { const d = Math.hypot(x, y); if (d > R) return '0';
    if (k === 2) { const a = Math.atan2(y, x) * 4 / Math.PI + 0.5; return d > 4.5 && Math.abs(a - Math.round(a)) < 0.22 ? '1' : d < 2 ? '2' : '0'; } return d < R - 2.5 ? '3' : d < R - 1 ? '2' : '1'; }));
  // キラキラ: 十字の 光が 大きく なって 消える
  const twinkle = [2, 4, 6, 3].map(R => fx((x, y) => { const ax = Math.abs(x), ay = Math.abs(y); return (ax < 1 && ay < R) || (ay < 1 && ax < R) ? (ax + ay < 2 ? '3' : '2') : (ax < R / 2 && ay < R / 2 && Math.abs(ax - ay) < 0.6 ? '1' : '0'); }));
  const star = g(["0000000220000000","0000002112000000","0000002112000000","0000021331200000","2222221331222222","2111111331111112","0211113333111120","0021113333111200",
    "0002113333112000","0002111331112000","0021111221111200","0021112002111200","0211120000211120","0211200000021120","0222000000002220","0000000000000000"]);
  const shot = g(["00111100","01233210","12333321","13333331","13333331","12333321","01233210","00111100"]);
  const block = g(["33333332","31111112","31111112","31111112","31111112","31111112","31111112","22222222"]);
  const grass = g(["11111111","11111111","22122212","22222222","22222222","22222222","22222222","22222222"]);
  function sample() {
    const map = new Array(960).fill(0);
    for (let x = 0; x < 32; x++) { map[3 * 32 + x] = 1; map[27 * 32 + x] = 2; map[28 * 32 + x] = 2; }
    for (let y = 3; y < 28; y++) { map[y * 32] = 1; map[y * 32 + 31] = 1; }
    for (let x = 8; x < 14; x++) map[12 * 32 + x] = 1;
    for (let x = 18; x < 24; x++) map[19 * 32 + x] = 1;
    // ステージ2: 階段の ような 足場
    const map2 = new Array(960).fill(0);
    for (let x = 0; x < 32; x++) { map2[3 * 32 + x] = 1; map2[27 * 32 + x] = 2; map2[28 * 32 + x] = 2; }
    for (let y = 3; y < 28; y++) { map2[y * 32] = 1; map2[y * 32 + 31] = 1; }
    for (const [x0, x1, y] of [[4, 9, 22], [11, 16, 17], [18, 23, 12], [24, 29, 20], [6, 11, 9]]) for (let x = x0; x < x1; x++) map2[y * 32 + x] = 1;
    const tmap = new Array(960).fill(0);
    for (let x = 0; x < 32; x++) { tmap[27 * 32 + x] = 2; tmap[28 * 32 + x] = 2; }
    return {
      v: 1, name: 'ネコと コイン', max: 20,
      pal: { bg: [0x21, 0x2A, 0x17, 0x30], spr: [[0x21, 0x27, 0x16, 0x30], [0x21, 0x28, 0x27, 0x30], [0x21, 0x30, 0x0F, 0x10], [0x21, 0x14, 0x24, 0x30]] },
      tiles: [{ name: 'ブロック', px: block, wall: true }, { name: 'じめん', px: grass, wall: true }],
      syms: [
        { name: 'ネコ', size: 16, pal: 0, anim: 8, frames: [cat0, cat1], move: 1, speed: 2, script:
`// 動き方は 上の「動き方」で えらぶ。ここには ぶつかった ときの ことを 書く
on(enterFrame) {
  if (this.hitTest("コイン")) {
    spawn("キラキラ", other.x - 4, other.y - 4);
    other.remove();
    score += 1;
    print(8, 1, score);
    beep(80);
  }
  // スター (アイテム) を とると B で タマが うてる
  if (this.hitTest("スター")) {
    other.remove();
    power = 1;
    print(16, 1, "B で タマ!");
    beep(120);
  }
  // 左右を むく: this.flip = 1 で 左むき、0 で 右むき
  // (動き方が「キー」の ときは 自動で むく。自分で 動かす ときは こう 書く)
  if (Key.isDown(Key.LEFT)) {
    dir = -1;
    this.flip = 1;
  }
  if (Key.isDown(Key.RIGHT)) {
    dir = 1;
    this.flip = 0;
  }
  if (power == 1 && Key.isPressed(Key.B) && count("タマ") == 0) {
    spawn("タマ", this.x + 4, this.y + 4);
    beep(60);
  }
  if (this.hitTest("オバケ")) {
    beep(900);
    gotoScene("タイトル");
  }
}` },
        { name: 'コイン', size: 8, pal: 1, anim: 10, frames: [coin0, coin1], script: '' },
        { name: 'ドア', size: 16, pal: 1, anim: 0, frames: [door0, doorA, doorB, door1], script:
`// さわると 次の シーンへ (いつでも あいて いる ドア)
on(load) {
  this.gotoAndStop(4);
}
on(enterFrame) {
  if (this.hitTest("ネコ")) {
    beep(300);
    nextScene();
  }
}` },
        { name: 'カギドア', size: 16, pal: 1, anim: 6, loop: 1, frames: [door0, doorA, doorB, door1], script:
`// コインを ぜんぶ とると ひらく ドア。
// アニメは「1 回で 止まる」: gotoAndPlay(1) で ひらく 動きを 1 回 見せて、あいた 絵で 止まる
on(load) {
  this.gotoAndStop(1);
  this.open = 0;
}
on(enterFrame) {
  if (this.open == 0 && count("コイン") == 0) {
    this.open = 1;
    this.gotoAndPlay(1);
    print(9, 2, "ドアが ひらいた!");
    beep(150);
  }
  if (this.open == 1 && this.hitTest("ネコ")) nextScene();
}` },
        { name: 'オバケ', size: 16, pal: 2, anim: 0, frames: [ghost], script:
`on(load) {
  this.vx = 1;
  this.vy = 1;
}
on(enterFrame) {
  this.x += this.vx;
  this.y += this.vy;
  if (this.x < 8 || this.x > 232) this.vx = -this.vx;
  if (this.y < 32 || this.y > 200) this.vy = -this.vy;
}` },
        { name: 'スター', size: 16, pal: 1, anim: 0, frames: [star], script: '' },
        { name: 'タマ', size: 8, pal: 3, anim: 0, frames: [shot], script:
`// ネコが うつ タマ。オバケに 当たると たおす
on(load) {
  this.vx = dir * 4;
}
on(enterFrame) {
  this.x += this.vx;
  if (this.x < 8 || this.x > 240) this.remove();
  if (this.hitTest("オバケ")) {
    spawn("ドカン", other.x, other.y);
    other.remove();
    this.remove();
    score += 5;
    print(8, 1, score);
    beep(400);
  }
}` },
        // エフェクト: 絵の アニメを 1 回 見せて きえる (アニメの「くり返し」で えらぶ)
        { name: 'キラキラ', size: 16, pal: 1, anim: 4, loop: 2, frames: twinkle, script: '' },
        { name: 'ドカン', size: 16, pal: 0, anim: 5, loop: 2, frames: boom, script: '' }],
      scenes: [
        { name: 'タイトル', bgm: '-', map: tmap, objs: [{ s: 0, x: 120, y: 200 }], script:
`on(load) {
  print(10, 10, "ネコと コイン");
  print(8, 16, "A ボタンで スタート");
}
on(enterFrame) {
  if (Key.isPressed(Key.A) || Key.isPressed(Key.START)) gotoScene("ステージ1");
}` },
        { name: 'ステージ1', bgm: 'テーマ', map, objs: [{ s: 0, x: 40, y: 180 }, { s: 1, x: 80, y: 60 }, { s: 1, x: 120, y: 60 }, { s: 1, x: 200, y: 120 }, { s: 1, x: 160, y: 180 }, { s: 1, x: 60, y: 140 }, { s: 4, x: 150, y: 80 }, { s: 2, x: 216, y: 200 }, { s: 5, x: 96, y: 72 }], script:
`on(load) {
  score = 0;
  power = 0;
  print(2, 1, "コイン");
  print(8, 1, score);
}` },
        { name: 'ステージ2', bgm: 'テーマ', map: map2, objs: [{ s: 0, x: 16, y: 200 }, { s: 1, x: 52, y: 160 }, { s: 1, x: 108, y: 120 }, { s: 1, x: 164, y: 80 }, { s: 1, x: 212, y: 140 }, { s: 1, x: 68, y: 56 },
          { s: 4, x: 120, y: 60 }, { s: 4, x: 200, y: 170 }, { s: 3, x: 216, y: 144 }], script:
`on(load) {
  print(2, 1, "コイン");
  print(8, 1, score);
  print(16, 1, "ぜんぶ とると ドアが ひらく");
}` },
        { name: 'クリア', bgm: '-', map: tmap, objs: [{ s: 0, x: 120, y: 200 }], script:
`on(load) {
  print(12, 10, "クリア!");
  print(9, 13, "コイン");
  print(16, 13, score);
  print(6, 17, "A ボタンで タイトルへ");
  beep(200);
}
on(enterFrame) {
  if (Key.isPressed(Key.A) || Key.isPressed(Key.START)) gotoScene("タイトル");
}` }],
      songs: [theme()],
      global: `// ゲーム全体の 変数と 関数
let score = 0;
let power = 0;  // 1 に なると タマが うてる
let dir = 1;    // ネコの 向き (-1 左、1 右)
` };
  }
  // ---- ジャンル別の 見本 ----
  // 16×16 の 絵を 2 倍 (32×32) に
  const big2 = px => { let o = ''; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) o += px[(y >> 1) * 16 + (x >> 1)]; return o; };
  // 人の 形 (色を かえて 使う): 1 ふく、2 はだ、3 目・くつ
  const human = g(["0000001111000000","0000011111100000","0000111111110000","0000222222220000","0000232222320000","0000222222220000","0000022222200000","0001111111111000",
    "0011111111111100","0021111111111200","0021111111111200","0001111111111000","0000333003330000","0000333003330000","0000330000330000","0000000000000000"]);
  const human1 = g(["0000001111000000","0000011111100000","0000111111110000","0000222222220000","0000232222320000","0000222222220000","0000022222200000","0001111111111000",
    "0011111111111100","0021111111111200","0021111111111200","0001111111111000","0000333003330000","0000333000000000","0000330000000000","0000000000000000"]);
  const titleScene = (name, title, sub, next, objs) => ({ name, bgm: '-', map: new Array(960).fill(0), objs: objs || [], script:
`on(load) {
  print(${Math.max(1, 16 - Math.ceil(title.length))}, 9, "${title}");
  print(${Math.max(1, 16 - Math.ceil(sub.length / 2))}, 13, "${sub}");
  print(8, 18, "A ボタンで スタート");
}
on(enterFrame) {
  if (Key.isPressed(Key.A) || Key.isPressed(Key.START)) gotoScene("${next}");
}` });
  // マップを 作る 道具 (w は 横の 画面の 数)
  const mapper = (w = 1) => { const C = 32 * w, m = new Array(30 * C).fill(0);
    return { m, set: (x, y, v) => { if (x >= 0 && x < C && y >= 0 && y < 30) m[y * C + x] = v; },
      rect(x0, y0, x1, y1, v) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, v); } }; };
  const WAIT = `
// メッセージ: 下の まどを けす
function mclear() {
  for (let y = 22; y < 29; y++) print(1, y, "                              ");
  return 0;
}
// A を おして はなすまで まつ (その あいだ ゲームは 止まる)
function waitA() {
  while ((pad() & 128) != 0) vsync();
  while ((pad() & 128) == 0) vsync();
  while ((pad() & 128) != 0) vsync();
  return 0;
}
`;

  // アクション: 横スクロール、ふんで たおす、ゴールの 旗
  function sampleAction() {
    const crab = g(["0000000000000000","0000300000030000","0000200000020000","0110100000010110","1001111111111001","1001111111111001","0111111111111110","0001111111111000",
      "0011111111111100","0111111111111110","0111111111111110","0011111111111100","0101000000001010","1001000000001001","1000100000010001","0000000000000000"]);
    const crab1 = g(["0000000000000000","0000300000030000","0000200000020000","0110100000010110","1001111111111001","1001111111111001","0111111111111110","0001111111111000",
      "0011111111111100","0111111111111110","0111111111111110","0011111111111100","0010100000010100","0100100000010010","0100010000100010","0000000000000000"]);
    const flag = g(["0003000000000000","0003222222000000","0003222222220000","0003222222222200","0003222222220000","0003222222000000","0003000000000000","0003000000000000",
      "0003000000000000","0003000000000000","0003000000000000","0003000000000000","0003000000000000","0003000000000000","0033300000000000","0333330000000000"]);
    const M = mapper(3);
    M.rect(0, 27, 95, 28, 2); M.rect(30, 27, 32, 28, 0); M.rect(58, 27, 60, 28, 0);
    for (const [x0, x1, y] of [[8, 13, 21], [18, 23, 16], [36, 41, 20], [44, 47, 15], [52, 56, 20], [64, 69, 18], [74, 77, 13], [80, 85, 21]]) M.rect(x0, y, x1, y, 1);
    M.rect(26, 23, 27, 26, 1); M.rect(70, 22, 71, 26, 1);
    const coins = [[80, 150], [100, 150], [160, 110], [176, 110], [300, 140], [360, 100], [440, 140], [530, 130], [600, 120], [616, 120], [700, 150]].map(([x, y]) => ({ s: 1, x, y }));
    // クリアの 画面にも じめん (ネコが 落ちて「ミス」に ならない ように)
    const CL = mapper(1); CL.rect(0, 26, 31, 29, 2);
    return {
      v: 1, name: 'ネコの ぼうけん', max: 24,
      pal: { bg: [0x21, 0x2A, 0x17, 0x30], spr: [[0x21, 0x27, 0x16, 0x30], [0x21, 0x28, 0x27, 0x30], [0x21, 0x16, 0x0F, 0x30], [0x21, 0x30, 0x1A, 0x0F]] },
      tiles: [{ name: 'ブロック', px: block, wall: true }, { name: 'じめん', px: grass, wall: true }],
      syms: [
        { name: 'ネコ', size: 16, pal: 0, anim: 8, frames: [cat0, cat1], move: 2, speed: 2, jump: 4, script:
`// 動き方は「アクション」(左右と A で ジャンプ)
on(enterFrame) {
  if (this.hitTest("コイン")) {
    spawn("キラキラ", other.x - 4, other.y - 4);
    other.remove();
    score += 1;
    beep(80);
  }
  // カニに 上から のると たおせる (this.vy が + なら 落ちて いる)
  if (this.hitTest("カニ")) {
    if (this.vy > 0) {
      spawn("パン", other.x, other.y);
      other.remove();
      this.vy = -60;
      score += 5;
      beep(400);
    } else {
      beep(900);
      gotoScene("ミス");
    }
  }
  if (this.hitTest("ゴール")) gotoScene("クリア");
  // あなに 落ちた
  if (this.y > 204) {
    beep(900);
    gotoScene("ミス");
  }
}` },
        { name: 'コイン', size: 8, pal: 1, anim: 10, frames: [coin0, coin1], script: '' },
        { name: 'カニ', size: 16, pal: 2, anim: 12, frames: [crab, crab1], move: 4, speed: 1, script: '' },
        { name: 'ゴール', size: 16, pal: 3, anim: 0, frames: [flag], script: '' },
        { name: 'キラキラ', size: 16, pal: 1, anim: 4, loop: 2, frames: twinkle, script: '' },
        { name: 'パン', size: 16, pal: 2, anim: 4, loop: 2, frames: pop, script: '' }],
      scenes: [
        titleScene('タイトル', 'ネコの ぼうけん', 'じゅうじキーと A で ジャンプ', 'ステージ'),
        { name: 'ステージ', bgm: 'テーマ', w: 3, map: M.m, objs: [{ s: 0, x: 24, y: 200 }].concat(coins, [{ s: 2, x: 200, y: 200 }, { s: 2, x: 400, y: 200 }, { s: 2, x: 540, y: 200 }, { s: 2, x: 640, y: 200 }, { s: 3, x: 740, y: 200 }]), script:
`// 3 画面 ぶんの 長い ステージ (シーンの「広さ」)。画面は ネコを 追いかける
on(load) {
  score = 0;
}` },
        { name: 'ミス', bgm: '-', map: new Array(960).fill(0), objs: [], script:
`on(load) {
  print(13, 11, "ミス!");
  print(7, 16, "A ボタンで もう いちど");
}
on(enterFrame) {
  if (Key.isPressed(Key.A)) gotoScene("ステージ");
}` },
        { name: 'クリア', bgm: '-', map: CL.m, objs: [{ s: 0, x: 120, y: 192 }], script:
`on(load) {
  print(12, 8, "ゴール!");
  print(10, 12, "てんすう");
  print(19, 12, score);
  print(6, 20, "A ボタンで タイトルへ");
}
on(enterFrame) {
  if (Key.isPressed(Key.A)) gotoScene("タイトル");
}` }],
      songs: [theme()],
      global: `// ゲーム全体の 変数と 関数
let score = 0;
` };
  }

  // シューティング: 上へ うつ、下へ くる 敵、おいかけて くる 敵
  function sampleShooter() {
    const ship = g(["0000000110000000","0000000110000000","0000001111000000","0000001221000000","0000011221100000","0000011111100000","0030111111110300","0031111111111300",
      "0311111111111130","3111112112111113","3111111111111113","3110011111100113","3100001111000013","0000003333000000","0000000330000000","0000000000000000"]);
    const shot = g(["00011000","00122100","00122100","00122100","00122100","00011000","00000000","00000000"]);
    const ufo = g(["0000000000000000","0000011111100000","0001111111111000","0011133113311100","0111133113311110","1111111111111111","1222222222222221","1111111111111111",
      "0110110110110110","0100100000010010","0000000000000000","0000000000000000","0000000000000000","0000000000000000","0000000000000000","0000000000000000"]);
    const eye = g(["0000000110000000","0001000110001000","0000111111110000","0001111111111000","0011113333111100","1111133223311111","1111133223311111","0011113333111100",
      "0001111111111000","0000111111110000","0001000110001000","0000000110000000","0000000000000000","0000000000000000","0000000000000000","0000000000000000"]);
    const star1 = g(["00000000","00000000","00000000","00030000","00000000","00000000","00000000","00000000"]);
    const star2 = g(["00000000","00000000","00000000","00000000","00000000","00000100","00000000","00000000"]);
    const M = mapper(1); let r = 7;
    for (let k = 0; k < 80; k++) { r = (r * 73 + 41) % 1021; M.set(r % 32, (r >> 5) % 30, 1 + (k & 1)); }
    return {
      v: 1, name: 'スター シューター', max: 24,
      pal: { bg: [0x0F, 0x10, 0x00, 0x30], spr: [[0x0F, 0x30, 0x21, 0x16], [0x0F, 0x28, 0x27, 0x30], [0x0F, 0x2A, 0x1A, 0x30], [0x0F, 0x24, 0x14, 0x30]] },
      tiles: [{ name: 'ほし', px: star1 }, { name: 'ほし2', px: star2 }],
      syms: [
        { name: 'ジキ', size: 16, pal: 0, anim: 0, frames: [ship], move: 1, speed: 2, script:
`// A か B で タマを うつ (画面に 3 こ まで)
on(enterFrame) {
  if (Key.isPressed(Key.A) || Key.isPressed(Key.B)) {
    if (count("タマ") < 3) {
      spawn("タマ", this.x + 4, this.y - 6);
      beep(60);
    }
  }
  if (muteki > 0) muteki -= 1;
  if (muteki == 0) {
    if (this.hitTest("テキ")) hit = 1;
    if (this.hitTest("ホーミング")) hit = 1;
    if (hit == 1) {
      hit = 0;
      other.remove();
      life -= 1;
      muteki = 90;
      print(27, 1, life);
      beep(900);
      if (life == 0) gotoScene("ゲームオーバー");
    }
  }
}` },
        { name: 'タマ', size: 8, pal: 1, anim: 0, frames: [shot], move: 11, speed: 4, script:
`// 動き方「まっすぐ 上へ」: 画面の はしで きえる
on(enterFrame) {
  if (this.hitTest("テキ")) {
    spawn("ドカン", other.x, other.y);
    other.remove();
    this.remove();
    score += 10;
    print(8, 1, score);
    beep(300);
  } else if (this.hitTest("ホーミング")) {
    spawn("ドカン", other.x, other.y);
    other.remove();
    this.remove();
    score += 30;
    print(8, 1, score);
    beep(200);
  }
}` },
        { name: 'テキ', size: 16, pal: 2, anim: 0, frames: [ufo], move: 10, speed: 1, script: '' },
        { name: 'ホーミング', size: 16, pal: 3, anim: 0, frames: [eye], move: 5, speed: 1, script: '' },
        { name: 'ドカン', size: 16, pal: 1, anim: 5, loop: 2, frames: boom, script: '// エフェクト: アニメを 1 回 見せて きえる' }],
      scenes: [
        Object.assign(titleScene('タイトル', 'スター シューター', 'じゅうじキーで うごく、A で うつ', 'ゲーム'), { map: M.m.slice() }),
        { name: 'ゲーム', bgm: 'テーマ', map: M.m, objs: [{ s: 0, x: 120, y: 190 }], bgmove: 'd', bgspd: 2, hud: 2, script:
`// 背景は「動く 背景: 下へ」で 宇宙が 流れる。上の 2 行は 止まる (スコア)
// 敵を じゅんばんに 出す (spawn)
on(load) {
  score = 0;
  life = 3;
  muteki = 0;
  print(2, 1, "スコア");
  print(8, 1, score);
  print(22, 1, "のこり");
  print(27, 1, life);
}
on(enterFrame) {
  t1 += 1;
  if (t1 >= 45) {
    t1 = 0;
    spawn("テキ", 16 + rnd(208), 16);
  }
  t2 += 1;
  if (t2 >= 200) {
    t2 = 0;
    spawn("ホーミング", 16 + rnd(208), 16);
  }
}` },
        { name: 'ゲームオーバー', bgm: '-', map: new Array(960).fill(0), objs: [], script:
`on(load) {
  print(11, 10, "ゲームオーバー");
  print(10, 13, "スコア");
  print(17, 13, score);
  print(6, 19, "A ボタンで もう いちど");
}
on(enterFrame) {
  if (Key.isPressed(Key.A)) gotoScene("ゲーム");
}` }],
      songs: [theme()],
      global: `// ゲーム全体の 変数と 関数
let score = 0;
let life = 3;
let muteki = 0;  // ぶつかった あと しばらく 平気
let hit = 0;
let t1 = 0;
let t2 = 0;
` };
  }

  // 横シューティング: 雲が 左へ 流れる (動く 背景)。右へ うつ
  function sampleSideShooter() {
    const jet = g(["0000000000000000","0000000000000000","0110000000000000","0111000000000000","0111100011110000","0111111122211000","0111111112221100","3311111111111111",
      "3311111111111111","0111111111111100","0111100000000000","0111000000000000","0110000000000000","0000000000000000","0000000000000000","0000000000000000"]);
    const beam = g(["00000000","00000000","00000000","22222333","22222333","00000000","00000000","00000000"]);
    const bird = g(["0000000000000000","0000000000000000","0001000000000000","0001100000000000","0001110000000000","0000111100000000","0011111111100000","1131111111111100",
      "1111111111111110","0001111111110000","0000011111000000","0000001110000000","0000000110000000","0000000010000000","0000000000000000","0000000000000000"]);
    const bal = g(["0000011111000000","0001111111110000","0011211111111000","0112211111111100","0112111111111100","0111111111111100","0111111111111100","0011111111111000",
      "0001111111110000","0000111111100000","0000011111000000","0000001110000000","0000000300000000","0000000300000000","0000003330000000","0000003330000000"]);
    const c1 = g(["00000000","00000333","00033333","00333333","03333333","33333333","33333333","22222222"]);
    const c2 = g(["00000000","33300000","33333000","33333300","33333330","33333333","33333333","22222222"]);
    const c3 = g(["00033333","03333333","33333333","33333333","33333333","33333333","33333333","22222222"]);
    const c4 = g(["33333000","33333330","33333333","33333333","33333333","33333333","33333333","22222222"]);
    const sea = g(["11111111","11111111","11111111","11221111","11111111","11111111","11111112","11111111"]);
    const M = mapper(1);
    // 雲 (小さい 2x1 と 大きい 4x2)
    const small = (x, y) => { M.set(x, y, 1); M.set(x + 1, y, 2); };
    const big = (x, y) => { M.set(x + 1, y, 1); M.set(x + 2, y, 2); M.set(x, y + 1, 3); M.set(x + 1, y + 1, 3); M.set(x + 2, y + 1, 4); M.set(x + 3, y + 1, 4); };
    big(3, 5); small(14, 4); big(22, 8); small(9, 12); big(17, 15); small(28, 14); big(1, 19); small(24, 21);
    M.rect(0, 26, 31, 29, 5);
    return {
      v: 1, name: 'そらの パトロール', max: 24,
      pal: { bg: [0x21, 0x11, 0x3C, 0x30], spr: [[0x21, 0x30, 0x16, 0x27], [0x21, 0x28, 0x27, 0x30], [0x21, 0x07, 0x17, 0x30], [0x21, 0x15, 0x30, 0x0F]] },
      tiles: [{ name: 'くも1', px: c1 }, { name: 'くも2', px: c2 }, { name: 'くも3', px: c3 }, { name: 'くも4', px: c4 }, { name: 'うみ', px: sea }],
      syms: [
        { name: 'ヒコウキ', size: 16, pal: 0, anim: 0, frames: [jet], move: 1, speed: 2, script:
`// A か B で 右へ うつ (画面に 3 こ まで)
on(enterFrame) {
  if (Key.isPressed(Key.A) || Key.isPressed(Key.B)) {
    if (count("ビーム") < 3) {
      spawn("ビーム", this.x + 12, this.y + 4);
      beep(60);
    }
  }
  if (this.y < 24) this.y = 24;
  py = this.y;
  if (muteki > 0) muteki -= 1;
  if (muteki == 0) {
    if (this.hitTest("トリ")) hit = 1;
    if (this.hitTest("フウセン")) hit = 1;
    if (hit == 1) {
      hit = 0;
      other.remove();
      life -= 1;
      muteki = 90;
      print(27, 1, life);
      beep(900);
      if (life == 0) gotoScene("ゲームオーバー");
    }
  }
}` },
        { name: 'ビーム', size: 8, pal: 1, anim: 0, frames: [beam], script:
`// 右へ まっすぐ。画面の はしで きえる
on(enterFrame) {
  this.x += 5;
  if (this.x > 244) this.remove();
  if (this.hitTest("トリ")) {
    spawn("ドカン", other.x, other.y);
    other.remove();
    this.remove();
    score += 10;
    print(8, 1, score);
    beep(300);
  } else if (this.hitTest("フウセン")) {
    // フウセンは われる (パンの アニメ)
    spawn("パン", other.x, other.y);
    other.remove();
    this.remove();
    score += 30;
    print(8, 1, score);
    beep(200);
  }
}` },
        { name: 'トリ', size: 16, pal: 2, anim: 0, frames: [bird], script:
`// 左へ 飛ぶ。上下に ゆれる
on(load) {
  this.vy = 1;
}
on(enterFrame) {
  this.x -= 2;
  if ((frame() & 31) == 0) this.vy = 0 - this.vy;
  this.y += this.vy;
  if (this.x < 4) this.remove();
}` },
        { name: 'フウセン', size: 16, pal: 3, anim: 0, frames: [bal], script:
`// ゆっくり 左へ。ヒコウキの 高さへ 近づく
on(enterFrame) {
  if ((frame() & 1) == 0) this.x -= 1;
  if ((frame() & 3) == 0) {
    if (this.y < py) this.y += 1;
    if (this.y > py) this.y -= 1;
  }
  if (this.x < 4) this.remove();
}` },
        { name: 'パン', size: 16, pal: 3, anim: 4, loop: 2, frames: pop, script: '// エフェクト: アニメを 1 回 見せて きえる' },
        { name: 'ドカン', size: 16, pal: 1, anim: 5, loop: 2, frames: boom, script: '' }],
      scenes: [
        titleScene('タイトル', 'そらの パトロール', 'じゅうじキーで うごく、A で うつ', 'ゲーム'),
        { name: 'ゲーム', bgm: 'テーマ', map: M.m, objs: [{ s: 0, x: 32, y: 110 }], bgmove: 'l', bgspd: 3, hud: 2, script:
`// 背景は「動く 背景: 左へ」で 雲が 流れる。上の 2 行は 止まる (スコア)
on(load) {
  score = 0;
  life = 3;
  muteki = 0;
  print(2, 1, "スコア");
  print(8, 1, score);
  print(22, 1, "のこり");
  print(27, 1, life);
}
on(enterFrame) {
  t1 += 1;
  if (t1 >= 50) {
    t1 = 0;
    spawn("トリ", 232, 32 + rnd(160));
  }
  t2 += 1;
  if (t2 >= 180) {
    t2 = 0;
    spawn("フウセン", 232, 32 + rnd(160));
  }
}` },
        { name: 'ゲームオーバー', bgm: '-', map: new Array(960).fill(0), objs: [], script:
`on(load) {
  print(11, 10, "ゲームオーバー");
  print(10, 13, "スコア");
  print(17, 13, score);
  print(6, 19, "A ボタンで もう いちど");
}
on(enterFrame) {
  if (Key.isPressed(Key.A)) gotoScene("ゲーム");
}` }],
      songs: [theme()],
      global: `// ゲーム全体の 変数と 関数
let score = 0;
let life = 3;
let muteki = 0;
let hit = 0;
let t1 = 0;
let t2 = 0;
let py = 100;   // ヒコウキの 高さ (フウセンが 追う)
` };
  }

  // RPG: むら と そと、ついてくる なかま、うろうろ する 人、たたかい (menu)
  function sampleRPG() {
    const slime = g(["0000000000000000","0000000000000000","0000000000000000","0000000000000000","0000000000000000","0000000000000000","0000001111000000","0000111111110000",
      "0001111111111000","0012211111111100","0011113113111100","0111113113111110","0111111111111110","0111111111111110","0011111111111100","0000000000000000"]);
    const tree = g(["00111100","01111110","11111111","11111111","01111110","00122100","00022000","00022000"]);
    const path = g(["22222222","22222222","22222122","22222222","22222222","21222222","22222222","22222222"]);
    const brick = g(["22212221","22212221","11111111","21222122","21222122","11111111","22212221","22212221"]);
    const V = mapper(1);
    V.rect(0, 2, 31, 3, 1); V.rect(0, 2, 1, 21, 1); V.rect(0, 20, 31, 21, 1); V.rect(30, 2, 31, 21, 1); V.rect(30, 10, 31, 13, 0);
    V.rect(4, 5, 9, 8, 3); V.rect(20, 5, 26, 8, 3); V.rect(4, 14, 9, 17, 3); V.rect(2, 11, 31, 12, 2); V.rect(14, 4, 15, 19, 2);
    const F = mapper(2);
    F.rect(0, 2, 63, 3, 1); F.rect(0, 20, 63, 21, 1); F.rect(62, 2, 63, 21, 1); F.rect(0, 2, 1, 9, 1); F.rect(0, 14, 1, 21, 1);
    let r = 3; for (let k = 0; k < 40; k++) { r = (r * 97 + 13) % 997; const x = 6 + r % 54, y = 5 + (r >> 4) % 13; if (y < 10 || y > 13) F.rect(x, y, x + 1, y, 1); }
    F.rect(2, 11, 20, 12, 2);
    const bigSlime = big2(slime);
    // うしろ むき・よこ むき (右)。村人が 歩く むきや 話す あいてを むく
    const humanB = g(["0000001111000000","0000011111100000","0000111111110000","0000111111110000","0000111111110000","0000111111110000","0000011111100000","0001111111111000",
      "0011111111111100","0021111111111200","0021111111111200","0001111111111000","0000333003330000","0000333003330000","0000330000330000","0000000000000000"]);
    const humanS = g(["0000011110000000","0000111111000000","0001111111100000","0001122222200000","0001122223200000","0001122222220000","0000022222200000","0000111111100000",
      "0001111111110000","0001111111110000","0001112111110000","0000111111100000","0000033303330000","0000033303330000","0000033000330000","0000000000000000"]);
    // まどの わく (しろ)
    const wTL = g(["00000000","00000000","00000000","00033333","00030000","00030000","00030000","00030000"]);
    const wT = g(["00000000","00000000","00000000","33333333","00000000","00000000","00000000","00000000"]);
    const wTR = g(["00000000","00000000","00000000","33333000","00003000","00003000","00003000","00003000"]);
    const wL = g(["00030000","00030000","00030000","00030000","00030000","00030000","00030000","00030000"]);
    const wR = g(["00003000","00003000","00003000","00003000","00003000","00003000","00003000","00003000"]);
    const wBL = g(["00030000","00030000","00030000","00030000","00033333","00000000","00000000","00000000"]);
    const wB = g(["00000000","00000000","00000000","00000000","33333333","00000000","00000000","00000000"]);
    const wBR = g(["00003000","00003000","00003000","00003000","33333000","00000000","00000000","00000000"]);
    // なまえの 画面: まど 2 つ (タイル 4〜11 が わく)
    const NM = mapper(1), win = (x0, y0, x1, y1) => { NM.rect(x0 + 1, y0, x1 - 1, y0, 5); NM.rect(x0 + 1, y1, x1 - 1, y1, 10); NM.rect(x0, y0 + 1, x0, y1 - 1, 7); NM.rect(x1, y0 + 1, x1, y1 - 1, 8);
      NM.rect(x0, y0, x0, y0, 4); NM.rect(x1, y0, x1, y0, 6); NM.rect(x0, y1, x0, y1, 9); NM.rect(x1, y1, x1, y1, 11); };
    win(6, 2, 25, 7); win(2, 9, 29, 26);
    const KROWS = ['あいうえおかきくけこ', 'さしすせそたちつてと', 'なにぬねのはひふへほ', 'まみむめもやゆよわん', 'らりるれろがぎぐげご', 'ざじずぜぞゃゅょっー'];
    const sp = t => [...t].map((ch, i) => ch + (i === 4 ? '   ' : i < 9 ? ' ' : '')).join('');
    const ntexts = [{ x: 9, y: 3, t: 'なまえを いれてください' }].concat(KROWS.map((t, k) => ({ x: 5, y: 11 + k * 2, t: sp(t) })), [{ x: 5, y: 24, t: 'けす' }, { x: 17, y: 24, t: 'おわり' }]);
    const chest0 = g(["0000000000000000","0000000000000000","0033333333333300","0311111111111130","3111111111111113","3111111111111113","3333333333333333","3122222332222213",
      "3111111223111113","3111111333111113","3111111111111113","3111111111111113","3111111111111113","3333333333333333","0000000000000000","0000000000000000"]);
    const chest1 = g(["0033333333333300","0311111111111130","3111111111111113","3122222222222213","3133333333333313","3333333333333333","0000000000000000","3333333333333333",
      "3111111223111113","3111111333111113","3111111111111113","3111111111111113","3111111111111113","3333333333333333","0000000000000000","0000000000000000"]);
    return {
      v: 1, name: 'ちいさな ぼうけん', max: 16,
      pal: { bg: [0x2A, 0x0A, 0x17, 0x30], spr: [[0x2A, 0x16, 0x36, 0x0F], [0x2A, 0x12, 0x36, 0x0F], [0x2A, 0x21, 0x36, 0x0F], [0x2A, 0x30, 0x36, 0x0F]] },
      tiles: [{ name: 'き', px: tree, wall: true }, { name: 'みち', px: path }, { name: 'かべ', px: brick, wall: true },
        { name: 'わく1', px: wTL }, { name: 'わく2', px: wT }, { name: 'わく3', px: wTR }, { name: 'わく4', px: wL }, { name: 'わく5', px: wR }, { name: 'わく6', px: wBL }, { name: 'わく7', px: wB }, { name: 'わく8', px: wBR }],
      syms: [
        { name: 'ユウシャ', size: 16, pal: 0, anim: 10, frames: [human, human1], move: 1, speed: 2, block: true, script:
`// スライムに ぶつかると たたかい。A で コマンド (はなす・どうぐ・しらべる・つよさ)
on(load) {
  // たたかいから もどった ときは、もとの 場所へ
  if (back == 1) {
    this.x = rx;
    this.y = ry;
    back = 0;
    muteki = 90;
  }
}
on(enterFrame) {
  px = this.x;
  py = this.y;
  // まえの コマで だれも こたえなかった (cmd が のこって いる)
  if (cmd == 1) {
    cmd = 0;
    mclear();
    print(2, 23, "まわりに だれも いない。");
    waitA();
    mclear();
  }
  if (cmd == 3) {
    cmd = 0;
    mclear();
    print(2, 23, "なにも みつからなかった。");
    waitA();
    mclear();
  }
  if (Key.isPressed(Key.A)) {
    mclear();
    c = menu(2, 22, "はなす,どうぐ,しらべる,つよさ");
    mclear();
    // はなす・しらべる は まわりの キャラが こたえる (cmd を みる)
    if (c == 0) cmd = 1;
    if (c == 1) useItem();
    if (c == 2) cmd = 3;
    if (c == 3) {
      // なまえ (showName は ゲーム全体の 関数)
      showName(2, 23);
      print(8, 23, "HP");
      print(11, 23, hp);
      print(14, 23, "/ 20");
      print(2, 25, "たおした かず");
      print(16, 25, win);
      print(2, 27, "やくそう");
      print(11, 27, herb);
      waitA();
      mclear();
    }
  }
  if (muteki > 0) muteki -= 1;
  if (muteki == 0) if (this.hitTest("スライム")) {
    rx = this.x;
    ry = this.y;
    beep(500);
    gotoScene("たたかい");
  }
}` },
        { name: 'なかま', size: 16, pal: 1, anim: 10, frames: [human, human1], move: 7, speed: 2, script: '' },
        { name: 'むらびと', size: 16, pal: 2, anim: 0, frames: [human, humanB, humanS], move: 13, speed: 1, block: true, script:
`// のんびり うろうろ (動き方)。絵が 3 まい (まえ・うしろ・よこ) なので 歩く むきを むく
// 「はなす」で this.face() … こちらを むいて から 話す
on(enterFrame) {
  if (cmd == 1) if (near(this.x, this.y) == 1) {
    cmd = 0;
    this.face();
    print(2, 23, "みぎの そとには");
    print(2, 25, "スライムが いるよ。");
    print(2, 27, "たからばこも さがしてみて。");
    waitA();
    mclear();
  }
}` },
        { name: 'ちょうろう', size: 16, pal: 3, anim: 0, frames: [human, humanB, humanS], block: true, script:
`on(enterFrame) {
  if (cmd == 1) if (near(this.x, this.y) == 1) {
    cmd = 0;
    this.face();
    if (win >= 3) {
      print(2, 23, "スライムを 3 びき たおしたか!");
      print(2, 25, "おまえこそ ゆうしゃじゃ、");
      showName(2, 27);
      waitA();
      gotoScene("おわり");
    } else {
      hp = 20;
      print(2, 23, "よく きたな、");
      n = showName(9, 23);
      print(9 + n, 23, "よ。");
      print(2, 25, "HP を かいふく したぞ。");
      print(2, 27, "スライムを 3 びき たおすのじゃ。");
      waitA();
      mclear();
    }
  }
}` },
        { name: 'たからばこ', size: 16, pal: 0, anim: 0, frames: [chest0, chest1], block: true, script:
`// ちかくで「しらべる」を えらぶと あく (いちど だけ)
on(load) {
  if (box == 1) this.gotoAndStop(2);
}
on(enterFrame) {
  if (cmd == 3) if (near(this.x, this.y) == 1) {
    cmd = 0;
    if (box == 0) {
      box = 1;
      herb += 2;
      this.gotoAndStop(2);
      beep(150);
      mclear();
      print(2, 23, "やくそうを 2 こ みつけた!");
      waitA();
      mclear();
    } else {
      mclear();
      print(2, 23, "からっぽだ。");
      waitA();
      mclear();
    }
  }
}` },
        { name: 'スライム', size: 16, pal: 2, anim: 0, frames: [slime], move: 9, speed: 1, script: '' },
        { name: 'おおスライム', size: 32, pal: 2, anim: 0, frames: [bigSlime], script: '' }],
      scenes: [
        titleScene('タイトル', 'ちいさな ぼうけん', 'じゅうじキーで あるく、A で コマンド', 'なまえ'),
        { name: 'なまえ', bgm: '-', bgc: 0x0F, map: NM.m, objs: [], texts: ntexts, script:
`// なまえを きめる。じゅうじキーで えらんで A。B で 1 もじ けす
on(load) {
  nl = 0;
  cx = 0;
  cy = 0;
  for (let i = 0; i < 4; i++) print(14 + i, 5, "・");
  curXY();
  print(qx, qy, "→");
}
on(enterFrame) {
  // カーソル: よこ cx (0〜9)、たて cy (0〜5 が 字、6 が けす・おわり)
  ox = qx;
  oy = qy;
  if (Key.isPressed(Key.RIGHT)) cx += 1;
  if (Key.isPressed(Key.LEFT)) cx += 9;
  if (Key.isPressed(Key.DOWN)) cy += 1;
  if (Key.isPressed(Key.UP)) cy += 6;
  cx = cx % 10;
  cy = cy % 7;
  curXY();
  if (qx != ox || qy != oy) {
    print(ox, oy, " ");
    print(qx, qy, "→");
  }
  if (Key.isPressed(Key.A)) {
    if (cy < 6) {
      if (nl < 4) {
        NMS[nl] = cy * 10 + cx;
        putch(14 + nl, 5, "${KROWS.join('')}", NMS[nl]);
        nl += 1;
        beep(400);
      }
    } else if (cx < 5) backName();
    else if (nl > 0) gotoScene("むら");
    else beep(900);
  }
  if (Key.isPressed(Key.B)) backName();
}` },
        { name: 'むら', bgm: 'テーマ', map: V.m, next: { r: 'そと' }, objs: [{ s: 0, x: 120, y: 120 }, { s: 1, x: 96, y: 120 }, { s: 2, x: 40, y: 80 }, { s: 2, x: 200, y: 140 }, { s: 3, x: 176, y: 72 }, { s: 4, x: 40, y: 144 }], script:
`// 右の はしから「そと」へ (となりの シーン)
on(load) {
  print(2, 1, "むら");
}` },
        { name: 'そと', bgm: 'テーマ', w: 2, map: F.m, next: { l: 'むら' }, objs: [{ s: 0, x: 24, y: 88 }, { s: 1, x: 8, y: 88 }, { s: 5, x: 160, y: 64 }, { s: 5, x: 260, y: 130 }, { s: 5, x: 380, y: 70 }, { s: 5, x: 440, y: 140 }], script: '' },
        { name: 'たたかい', bgm: '-', bgc: 0x0F, map: new Array(960).fill(0), objs: [{ s: 6, x: 112, y: 56 }], texts: [{ x: 2, y: 15, t: 'HP' }, { x: 20, y: 15, t: 'てき' }], script:
`// menu(x, y, "えらぶ もの") で えらぶ。何番めを えらんだか (0 から) が かえる
on(load) {
  ehp = 4 + rnd(4);
  bt = 0;
  print(9, 3, "スライムが あらわれた!");
}
on(enterFrame) {
  // さいしょの 1 コマは キャラを かく だけ (menu の あいだは 画面が 止まる)
  if (bt == 0) {
    bt = 1;
    return;
  }
  print(5, 15, "   ");
  print(5, 15, hp);
  print(25, 15, "   ");
  print(25, 15, ehp);
  sel = menu(3, 17, "たたかう,どうぐ,にげる");
  // えらんだら メニューを けす
  for (let y = 17; y < 22; y++) print(3, y, "            ");
  mclear();
  if (sel == 1) {
    useItem();
    return;
  }
  if (sel == 0) {
    d = 1 + rnd(3);
    ehp -= d;
    beep(300);
    print(2, 23, "こうげき!");
    print(2, 25, d);
    print(4, 25, "の ダメージ");
    waitA();
    mclear();
    if (ehp <= 0) {
      win += 1;
      print(2, 23, "スライムを たおした!");
      waitA();
      back = 1;
      gotoScene("そと");
    } else {
      d = rnd(4);
      hp -= d;
      beep(800);
      print(2, 23, "スライムの こうげき!");
      print(2, 25, d);
      print(4, 25, "の ダメージ");
      waitA();
      mclear();
      if (hp <= 0) gotoScene("ゲームオーバー");
    }
  } else {
    print(2, 23, "うまく にげた!");
    waitA();
    back = 1;
    gotoScene("そと");
  }
}` },
        { name: 'ゲームオーバー', bgm: '-', map: new Array(960).fill(0), objs: [], script:
`on(load) {
  print(11, 11, "ゲームオーバー");
  print(6, 17, "A ボタンで タイトルへ");
}
on(enterFrame) {
  if (Key.isPressed(Key.A)) gotoScene("タイトル");
}` },
        { name: 'おわり', bgm: '-', map: new Array(960).fill(0), objs: [{ s: 0, x: 104, y: 120 }, { s: 1, x: 128, y: 120 }], script:
`on(load) {
  print(11, 8, "おしまい");
  print(6, 20, "A ボタンで タイトルへ");
}
on(enterFrame) {
  if (Key.isPressed(Key.A)) gotoScene("タイトル");
}` }],
      songs: [theme(), opSong()],
      global: `// ゲーム全体の 変数と 関数
let hp = 20;     // HP
let win = 0;     // たおした 数
let back = 0;    // たたかいから もどる とき 1
let rx = 0;
let ry = 0;
let muteki = 0;
let ehp = 0;     // てきの HP
let d = 0;
let sel = 0;
let bt = 0;
let px = 0;      // ユウシャの 場所 (near で つかう)
let py = 0;
let cmd = 0;     // 1 はなす 3 しらべる (まわりの キャラが こたえると 0 に もどす)
let c = 0;
let herb = 1;    // やくそうの かず
let box = 0;     // たからばこを あけた
let n = 0;
// なまえ: NMS に 字の 番号 (4 もじ まで)、nl が 字の かず
let NMS = new Array(4).fill(0);
let nl = 0;
let cx = 0;
let cy = 0;
let qx = 0;
let qy = 0;
let ox = 0;
let oy = 0;
// なまえを 出す。出した 字の かずを かえす
function showName(x, y) {
  for (let i = 0; i < nl; i++) putch(x + i, y, "${KROWS.join('')}", NMS[i]);
  return nl;
}
// なまえの 画面: カーソルの 場所 (qx, qy)
function curXY() {
  if (cy < 6) {
    qx = 4 + cx * 2;
    if (cx >= 5) qx += 2;
    qy = 11 + cy * 2;
  } else {
    // けす (左 半分) と おわり (右 半分)
    qx = 4;
    if (cx >= 5) qx = 16;
    qy = 24;
  }
  return 0;
}
// 1 もじ けす
function backName() {
  if (nl > 0) {
    nl -= 1;
    print(14 + nl, 5, "・");
    beep(200);
  }
  return 0;
}
// ユウシャの ちかく (たて よこ 24 ドット いない) なら 1
function near(x, y) {
  if (Math.abs(x - px) < 24 && Math.abs(y - py) < 24) return 1;
  return 0;
}
// どうぐ: やくそうで HP を 10 かいふく
function useItem() {
  mclear();
  print(2, 23, "やくそう");
  print(11, 23, herb);
  print(14, 23, "こ");
  t = menu(18, 23, "つかう,やめる");
  mclear();
  if (t == 0) {
    if (herb > 0) {
      herb -= 1;
      hp += 10;
      if (hp > 20) hp = 20;
      beep(200);
      mclear();
      print(2, 23, "HP が かいふく した!");
      waitA();
      mclear();
    } else {
      mclear();
      print(2, 23, "やくそうが ない。");
      waitA();
      mclear();
    }
  }
  return 0;
}
let t = 0;
` + WAIT };
  }

  // パズル: ハコを おして ゴールへ (1 マス 16 ドット)
  function samplePuzzle() {
    const box = g(["2222222222222222","2111111111111112","2121111111111212","2112111111112112","2111211111121112","2111121111211112","2111112112111112","2111111221111112",
      "2111111221111112","2111112112111112","2111121111211112","2111211111121112","2112111111112112","2121111111111212","2111111111111112","2222222222222222"]);
    const goal = g(["0000000000000000","0000000000000000","0000011111100000","0001100000011000","0010000000000100","0010000000000100","0100000000000010","0100000000000010",
      "0100000000000010","0100000000000010","0010000000000100","0010000000000100","0001100000011000","0000011111100000","0000000000000000","0000000000000000"]);
    const wall = g(["11111112","11111112","11111112","22222222","11121111","11121111","11121111","22222222"]);
    // # かべ、$ ハコ、. ゴール、@ ヒト
    const level = rows => { const M = mapper(1), you = [], boxes = [], goals = [];
      rows.forEach((row, r) => [...row].forEach((c, k) => { const x = k * 16, y = (r + 1) * 16;
        if (c === '#') M.rect(k * 2, (r + 1) * 2, k * 2 + 1, (r + 1) * 2 + 1, 1);
        if (c === '@') you.push({ s: 0, x, y }); if (c === '$') boxes.push({ s: 1, x, y }); if (c === '.') goals.push({ s: 2, x, y }); }));
      return { map: M.m, objs: you.concat(boxes, goals) }; };
    const L1 = level(["################", "################", "###          ###", "###  .   $   ###", "###          ###", "###  .   $   ###", "###      @   ###", "###  .   $   ###", "###          ###", "################"]);
    const L2 = level(["################", "################", "#####.    ######", "#####   # ######", "#####.$   ######", "#####  $  ######", "#####   @ ######", "################"]);
    const stage = (name) => `// ハコが ぜんぶ ゴールに のったら クリア。ゴールが ok を ふやす
on(load) {
  steps = 0;
  clr = 0;
  print(2, 1, "ほすう");
  print(8, 1, steps);
  print(2, 25, "B で やりなおし");
}
on(enterFrame) {
  // ぜんぶ のって 1 コマ たってから (ハコが 画面に かかれて から)
  if (ok == count("ゴール")) clr += 1; else clr = 0;
  if (clr == 2) {
    beep(200);
    print(11, 22, "クリア!");
    waitA();
    nextScene();
  }
  ok = 0;
  if (Key.isPressed(Key.B)) gotoScene("${name}");
}`;
    return {
      v: 1, name: 'ハコ おし', max: 12,
      pal: { bg: [0x0F, 0x00, 0x10, 0x30], spr: [[0x0F, 0x16, 0x36, 0x30], [0x0F, 0x27, 0x17, 0x37], [0x0F, 0x2A, 0x1A, 0x30], [0x0F, 0x30, 0x10, 0x00]] },
      tiles: [{ name: 'かべ', px: wall, wall: true }],
      syms: [
        { name: 'ヒト', size: 16, pal: 0, anim: 0, frames: [human], script:
`// 1 マス (16 ドット) ずつ 動く。動き方は「なし」で、ここで 動かす
on(enterFrame) {
  // ハコが うごけなかったら もどる
  if (back == 1) {
    this.x -= mx;
    this.y -= my;
    back = 0;
    steps -= 1;
    print(8, 1, "   ");
    print(8, 1, steps);
  }
  mx = 0;
  my = 0;
  if (Key.isPressed(Key.LEFT)) mx = -16;
  else if (Key.isPressed(Key.RIGHT)) mx = 16;
  else if (Key.isPressed(Key.UP)) my = -16;
  else if (Key.isPressed(Key.DOWN)) my = 16;
  if (mx != 0 || my != 0) {
    if (isWall(this.x + mx, this.y + my) == 0) {
      this.x += mx;
      this.y += my;
      steps += 1;
      print(8, 1, steps);
      beep(100);
    } else {
      mx = 0;
      my = 0;
    }
  }
}` },
        { name: 'ハコ', size: 16, pal: 1, anim: 0, frames: [box], script:
`// ヒトが 重なったら、同じ ほうへ おされる。かべか ハコが あれば もどす
on(enterFrame) {
  if (this.hitTest("ヒト")) {
    this.x += mx;
    this.y += my;
    if (isWall(this.x, this.y) || this.hitTest("ハコ")) {
      this.x -= mx;
      this.y -= my;
      back = 1;
    }
  }
}` },
        { name: 'ゴール', size: 16, pal: 2, anim: 0, frames: [goal], script:
`on(enterFrame) {
  if (this.hitTest("ハコ")) ok += 1;
}` }],
      scenes: [
        titleScene('タイトル', 'ハコ おし', 'ハコを おして ○ に のせる', 'パズル1'),
        { name: 'パズル1', bgm: 'テーマ', map: L1.map, objs: L1.objs, script: stage('パズル1') },
        { name: 'パズル2', bgm: 'テーマ', map: L2.map, objs: L2.objs, script: stage('パズル2') },
        { name: 'クリア', bgm: '-', map: new Array(960).fill(0), objs: [], script:
`on(load) {
  print(8, 10, "ぜんぶ クリア!");
  print(6, 18, "A ボタンで タイトルへ");
}
on(enterFrame) {
  if (Key.isPressed(Key.A)) gotoScene("タイトル");
}` }],
      songs: [theme()],
      global: `// ゲーム全体の 変数と 関数
let mx = 0;     // 今 動いた ぶん
let my = 0;
let back = 0;   // 1 なら ヒトが もどる
let ok = 0;     // ハコが のって いる ゴールの 数
let steps = 0;
let clr = 0;
` + WAIT };
  }

  // アドベンチャー: コマンドを えらんで すすむ (いどう・みる・とる・つかう・もちもの)。上に 場所の 絵、下に 文
  function sampleAdventure() {
    const tree = g(["00111100","01111110","11111111","11131111","11111111","01111110","00011000","00011000"]);
    const grass = g(["00000000","00000000","00100000","01010000","00000000","00000100","00001010","00000000"]);
    const water = g(["22222222","22222222","22232222","22222222","22222222","22222322","22222222","22222222"]);
    const rock = g(["22222220","23222220","22222220","22222220","22223220","22222220","22222220","00000000"]);
    const star = g(["00000000","00000000","00030000","00333000","00030000","00000000","00000000","00000000"]);
    const line = g(["00000000","00000000","00000000","33333333","33333333","00000000","00000000","00000000"]);
    const side = g(["00011000","00011000","00011000","00011000","00011000","00011000","00011000","00011000"]);
    const big = g(["0000000330000000","0000000330000000","0000003333000000","0000003333000000","3333333333333333","0333333333333330","0033333333333300","0003333333333000",
      "0000333333330000","0000333333330000","0003333003333000","0003330000333000","0033300000033300","0033000000003300","0030000000000300","0000000000000000"]);
    const fly = g(["00000000","00000000","00011000","00133100","00133100","00011000","00000000","00000000"]);
    // 絵の わく: 0 行と 12 行、左右の はし (かべ にして ホタルが 文の 所へ 出ない ように)
    const pic = () => { const M = mapper(1); M.rect(0, 0, 31, 0, 6); M.rect(0, 12, 31, 12, 6); M.rect(0, 1, 0, 11, 7); M.rect(31, 1, 31, 11, 7); return M; };
    const A = pic(); for (let x = 1; x < 31; x++) for (let y = 1; y < 12; y++) { const e = Math.abs(x - 15.5) - (y - 1) * 0.6; if (e > 4 && (x + y) % 2 === 0) A.set(x, y, 1); else if (e <= 4 && e > 0 && (x * 3 + y) % 5 === 0) A.set(x, y, 2); }
    const B = pic(); for (let x = 1; x < 31; x++) { A; B.set(x, 1 + (x % 3), 1); } B.rect(7, 6, 24, 10, 3); for (let x = 2; x < 30; x += 4) B.set(x, 8 + (x % 2), 2);
    const C = pic(); C.rect(1, 1, 30, 11, 4); C.rect(11, 4, 20, 11, 0); C.rect(13, 3, 18, 3, 0);
    const D = pic(); for (let k = 0; k < 18; k++) D.set(2 + (k * 11) % 28, 1 + (k * 7) % 6, 5); for (let x = 1; x < 31; x++) { const h = 9 - Math.round(2 * Math.sin(x / 5)); for (let y = h; y < 12; y++) D.set(x, y, 2); D.set(x, h, 1); }
    const T = mapper(1); for (let k = 0; k < 40; k++) T.set((k * 13 + 5) % 32, (k * 7 + 3) % 30, 5);
    const room = (name, map, look, cmd, objs) => ({ name, bgm: 'テーマ', map: map.m, objs: objs || [], script:
`on(load) {
${look.map((t, i) => `  print(1, ${14 + i}, "${t}");`).join('\n')}
}
on(enterFrame) {
  mclear();
  c = menu(2, 19, "いどう,みる,とる,つかう,もちもの");
${cmd}
  if (c == 4) {
    tclear();
    print(1, 14, "もちもの:");
    if (lamp == 1) print(3, 15, "ランタン (ひかって いない)");
    if (lamp == 2) print(3, 15, "ひかる ランタン");
    if (piece == 1) print(3, 16, "ほしの かけら");
    if (lamp + piece == 0) print(3, 15, "なにも ない");
  }
}` });
    const said = (lines) => 'tclear();\n' + lines.map((t, i) => `print(1, ${14 + i}, "${t}");`).join('\n');
    const ind = (s, n) => s.split('\n').map(l => ' '.repeat(n) + l).join('\n');
    return {
      v: 1, name: 'ほしの おちた もり', max: 10,
      pal: { bg: [0x0F, 0x1A, 0x12, 0x38], spr: [[0x0F, 0x38, 0x28, 0x30], [0x0F, 0x28, 0x38, 0x30], [0x0F, 0x16, 0x27, 0x30], [0x0F, 0x21, 0x30, 0x0F]] },
      tiles: [{ name: 'き', px: tree }, { name: 'くさ', px: grass }, { name: 'みず', px: water }, { name: 'いわ', px: rock }, { name: 'ほし', px: star },
        { name: 'わく', px: line, wall: true }, { name: 'わく2', px: side, wall: true }],
      syms: [{ name: 'ホタル', size: 8, pal: 0, anim: 0, frames: [fly], move: 9, speed: 1, script: '' },
        { name: 'おおきな ほし', size: 16, pal: 1, anim: 0, frames: [big], script: '// さいごに 空へ のぼる\non(enterFrame) {\n  if (this.y > 16) this.y -= 1;\n}' }],
      scenes: [
        Object.assign(titleScene('タイトル', 'ほしの おちた もり', 'コマンドを えらんで すすむ', 'いりぐち'), { map: T.m }),
        room('いりぐち', A, ['もりの いりぐち。', 'ゆうべ ほしが ひとつ', 'この もりに おちたと いう。', 'ふるい ランタンが ころがって いる。'],
`  if (c == 0) {
    t = menu(16, 19, "いずみ,ほらあな,おか,やめる");
    if (t == 0) gotoScene("いずみ");
    if (t == 1) gotoScene("ほらあな");
    if (t == 2) gotoScene("おか");
  }
  if (c == 1) {
${ind(said(['みちが みっつに わかれて いる。', 'いずみ、ほらあな、おか。']), 4)}
    if (lamp == 0) print(1, 16, "あしもとに ランタンが ある。");
  }
  if (c == 2) {
    t = menu(16, 19, "ランタン,やめる");
    if (t == 0) {
      if (lamp == 0) {
        lamp = 1;
${ind(said(['ランタンを とった。', 'あぶらが なくて ひかって いない。']), 8)}
        beep(300);
      } else {
${ind(said(['もう もって いる。']), 8)}
      }
    }
  }
  if (c == 3) {
${ind(said(['ここでは つかえない。']), 4)}
  }`),
        room('いずみ', B, ['しずかな いずみ。', 'ホタルが たくさん とんで いる。'],
`  if (c == 0) {
    t = menu(16, 19, "いりぐち,やめる");
    if (t == 0) gotoScene("いりぐち");
  }
  if (c == 1) {
${ind(said(['みずは すんで いる。', 'ホタルが ひかりながら', 'こちらを みて いる。']), 4)}
  }
  if (c == 2) {
${ind(said(['ホタルは すばやくて', 'てで つかまえられない。']), 4)}
  }
  if (c == 3) {
    t = menu(16, 19, "ランタン,かけら,やめる");
    if (t == 0) {
      if (lamp == 1) {
        lamp = 2;
${ind(said(['ランタンの ふたを あけると', 'ホタルが なかへ はいった。', 'ランタンが ひかりだした!']), 8)}
        beep(150);
      } else if (lamp == 2) {
${ind(said(['ランタンは もう ひかって いる。']), 8)}
      } else {
${ind(said(['ランタンを もって いない。']), 8)}
      }
    }
    if (t == 1) {
${ind(said(['ここでは つかえない。']), 6)}
    }
  }`, [{ s: 0, x: 80, y: 32 }, { s: 0, x: 160, y: 48 }, { s: 0, x: 200, y: 24 }]),
        room('ほらあな', C, ['くらい ほらあなの まえ。', 'なかから かすかに', 'ひかりが もれて いる。'],
`  if (c == 0) {
    t = menu(16, 19, "いりぐち,やめる");
    if (t == 0) gotoScene("いりぐち");
  }
  if (c == 1) {
    if (lamp == 2) {
      if (piece == 0) {
${ind(said(['ランタンで てらすと', 'おくに ほしの かけらが', 'おちて いた!']), 8)}
        found = 1;
      } else {
${ind(said(['もう なにも ない。']), 8)}
      }
    } else {
${ind(said(['まっくらで なにも みえない。', 'あかりが ほしい。']), 6)}
    }
  }
  if (c == 2) {
    t = menu(16, 19, "かけら,やめる");
    if (t == 0) {
      if (found == 1 && piece == 0) {
        piece = 1;
${ind(said(['ほしの かけらを ひろった。', 'あたたかく ひかって いる。']), 8)}
        beep(120);
      } else if (piece == 1) {
${ind(said(['もう もって いる。']), 8)}
      } else {
${ind(said(['くらくて てさぐりでは', 'みつからない。']), 8)}
      }
    }
  }
  if (c == 3) {
${ind(said(['ここでは つかえない。']), 4)}
  }`),
        room('おか', D, ['ほしの よく みえる おか。', 'そらに ひとつ', 'ぽっかり あなが あいて いる。'],
`  if (c == 0) {
    t = menu(16, 19, "いりぐち,やめる");
    if (t == 0) gotoScene("いりぐち");
  }
  if (c == 1) {
${ind(said(['ほしが ひとつ たりない。', 'おちた ほしは どこだろう。']), 4)}
  }
  if (c == 2) {
${ind(said(['なにも ない。']), 4)}
  }
  if (c == 3) {
    t = menu(16, 19, "ランタン,かけら,やめる");
    if (t == 0) {
${ind(said(['あたりが すこし あかるく なった。']), 6)}
    }
    if (t == 1) {
      if (piece == 1) {
        gotoScene("おしまい");
        return;
      } else {
${ind(said(['かけらを もって いない。']), 8)}
      }
    }
  }`),
        { name: 'おしまい', bgm: '-', map: D.m, objs: [{ s: 1, x: 120, y: 80 }], script:
`on(load) {
  print(1, 14, "かけらを たかく かかげると");
  print(1, 15, "ひかりが そらへ のぼって いった。");
  print(1, 17, "ほしは もとの ばしょに もどった。");
  print(1, 19, "おしまい");
  print(1, 22, "A ボタンで タイトルへ");
}
on(enterFrame) {
  if (Key.isPressed(Key.A)) {
    lamp = 0;
    piece = 0;
    found = 0;
    gotoScene("タイトル");
  }
}` }],
      songs: [theme()],
      global: `// フラグ: もちものや できごとを おぼえる 変数
let lamp = 0;   // 0 もって いない 1 もって いる 2 ひかって いる
let piece = 0;  // ほしの かけらを もって いる
let found = 0;  // ほらあなで かけらを みつけた
let c = 0;      // えらんだ コマンド
let t = 0;      // えらんだ あいて

// 文の まど (14〜17 行) と コマンドの まど (19〜28 行) を けす
function tclear() {
  for (let y = 14; y < 18; y++) print(1, y, "                              ");
  return 0;
}
function mclear() {
  for (let y = 19; y < 29; y++) print(1, y, "                              ");
  return 0;
}
` };
  }
  // おちもの パズル: 3 つ ぶんの ブロックが おちて くる。よこ 1 れつ そろうと きえる (オリジナル)
  function sampleFall() {
    const wall = g(["33333333","32222223","32111123","32111123","32111123","32111123","32222223","33333333"]);
    // ブロック: c の 色、左上に 光 (3)、右と 下は すきま
    const blk = c => g([0, 1, 2, 3, 4, 5, 6, 7].map(y => [0, 1, 2, 3, 4, 5, 6, 7].map(x => x === 7 || y === 7 ? '0' : (x === 1 && y > 0 && y < 4) || (y === 1 && x > 0 && x < 4) ? (c === '3' ? '2' : '3') : c).join('')));
    const M = mapper(1);
    M.rect(10, 3, 10, 24, 1); M.rect(21, 3, 21, 24, 1); M.rect(10, 24, 21, 24, 1);
    return {
      v: 1, name: 'ブロック おとし', max: 4,
      pal: { bg: [0x0F, 0x16, 0x2A, 0x30], spr: [[0x0F, 0x30, 0x10, 0x00], [0x0F, 0x28, 0x18, 0x30], [0x0F, 0x21, 0x11, 0x30], [0x0F, 0x16, 0x27, 0x30]] },
      tiles: [{ name: 'わく', px: wall, wall: true }, { name: 'あか', px: blk('1') }, { name: 'みどり', px: blk('2') }, { name: 'しろ', px: blk('3') }],
      syms: [],
      scenes: [
        titleScene('タイトル', 'ブロック おとし', 'よこ 1 れつ そろえると きえる', 'ゲーム'),
        { name: 'ゲーム', bgm: 'テーマ', map: M.m, objs: [], texts: [{ x: 23, y: 5, t: 'スコア' }, { x: 23, y: 7, t: '0' }, { x: 23, y: 10, t: 'ライン' }, { x: 23, y: 12, t: '0' }], script:
`// ばんめんは B1・B2 (よこ 10 × たて 20)。0 は から、ほかは タイルの 番号
// ← → で うごかす、A で まわす、↓ で はやく おとす
on(load) {
  for (let i = 0; i < 100; i++) {
    B1[i] = 0;
    B2[i] = 0;
  }
  score = 0;
  lines = 0;
  newPiece();
}
on(enterFrame) {
  // 左右
  if (Key.isPressed(Key.LEFT)) tryMove(-1, 0, 0);
  if (Key.isPressed(Key.RIGHT)) tryMove(1, 0, 0);
  // まわす
  if (Key.isPressed(Key.A)) tryMove(0, 0, 1);
  // おちる (↓ で はやく)
  t += 1;
  wait = 30;
  if (Key.isDown(Key.DOWN)) wait = 3;
  if (t >= wait) {
    t = 0;
    if (tryMove(0, 1, 0) == 0) land();
  }
}` },
        { name: 'ゲームオーバー', bgm: '-', map: new Array(960).fill(0), objs: [], script:
`on(load) {
  print(11, 10, "ゲームオーバー");
  print(10, 13, "スコア");
  print(17, 13, score);
  print(6, 19, "A ボタンで もう いちど");
}
on(enterFrame) {
  if (Key.isPressed(Key.A)) gotoScene("ゲーム");
}` }],
      songs: [theme()],
      global: `// ゲーム全体の 変数と 関数
// ばんめん (よこ 10 × たて 20 = 200 マス)。配列は 127 こ までなので 上と 下に わける
let B1 = new Array(100).fill(0);
let B2 = new Array(100).fill(0);
function getB(i) {
  if (i < 100) return B1[i];
  return B2[i - 100];
}
function setB(i, v) {
  if (i < 100) B1[i] = v;
  else B2[i - 100] = v;
  return 0;
}
// ブロックの かたち: (しゅるい × 4 + むき) × 3 + なんこめ。よこ (SX) と たて (SY) の ずれ
// しゅるい 0 は まっすぐ、1 は かぎ がた
const SX = [0, 1, 2, 1, 1, 1, 0, 1, 2, 1, 1, 1,  0, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 0];
const SY = [1, 1, 1, 0, 1, 2, 1, 1, 1, 0, 1, 2,  0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1];
let k = 0;   // しゅるい
let r = 0;   // むき
let px = 0;  // ばしょ
let py = 0;
let col = 2; // いろ (タイルの 番号)
let t = 0;
let wait = 30;
let score = 0;
let lines = 0;
let n = 0;
let full = 0;

// その ばしょに おけるか (1 おける)
function fits(x, y, rr) {
  for (let i = 0; i < 3; i++) {
    let j = (k * 4 + rr) * 3 + i;
    let cx = x + SX[j];
    let cy = y + SY[j];
    if (cx < 0 || cx > 9 || cy > 19) return 0;
    if (cy >= 0) if (getB(cy * 10 + cx) != 0) return 0;
  }
  return 1;
}
// いまの ブロックを かく (c は タイルの 番号。0 で けす)
function drawPiece(c) {
  for (let i = 0; i < 3; i++) {
    let j = (k * 4 + r) * 3 + i;
    let cy = py + SY[j];
    if (cy >= 0) tile.put(11 + px + SX[j], 4 + cy, c);
  }
  return 0;
}
// うごかす (まわす ときは dr = 1)。うごけたら 1
function tryMove(dx, dy, dr) {
  let nr = (r + dr) % 4;
  if (fits(px + dx, py + dy, nr) == 0) return 0;
  drawPiece(0);
  px += dx;
  py += dy;
  r = nr;
  drawPiece(col);
  return 1;
}
// あたらしい ブロック。おけなければ ゲームオーバー
function newPiece() {
  k = rnd(2);
  r = 0;
  px = 4;
  py = -1;
  col = 2 + rnd(3);
  if (fits(px, py, r) == 0) {
    gotoScene("ゲームオーバー");
    return 0;
  }
  drawPiece(col);
  return 0;
}
// ついた: ばんめんに のこして、そろった れつを けす
function land() {
  for (let i = 0; i < 3; i++) {
    let j = (k * 4 + r) * 3 + i;
    let cy = py + SY[j];
    if (cy >= 0) setB(cy * 10 + px + SX[j], col);
  }
  n = 0;
  for (let y = 19; y >= 0; y--) {
    full = 1;
    for (let x = 0; x < 10; x++) if (getB(y * 10 + x) == 0) full = 0;
    if (full == 1) {
      // 上の れつを 1 つ ずつ 下へ
      for (let yy = y; yy > 0; yy--) for (let x = 0; x < 10; x++) setB(yy * 10 + x, getB(yy * 10 - 10 + x));
      for (let x = 0; x < 10; x++) B1[x] = 0;
      n += 1;
      y += 1;
    }
  }
  if (n > 0) {
    lines += n;
    score += n * n * 10;
    beep(200);
    // ばんめんを かきなおす
    for (let y = 0; y < 20; y++) for (let x = 0; x < 10; x++) tile.put(11 + x, 4 + y, getB(y * 10 + x));
    print(23, 7, score);
    print(23, 12, lines);
  } else {
    beep(80);
  }
  newPiece();
  return 0;
}
` };
  }
  // 見本の 決まった 文字 (on(load) の はじめに ならぶ print(数, 数, "文字")) を シーンの「文字」(エディタで 置く 文字) に うつす
  // 見本: はじめの「タイトル」シーンを オープニングの 絵の シーンに (絵と タイトルが かぶらない)
  function opTitle(P) { const t = P.scenes[0]; if (P.opening && t && t.name === 'タイトル') { t.op = true; t.map = new Array(960).fill(0); t.objs = []; t.script = ''; delete t.texts; } return P; }
  function uiTexts(P) {
    const drop = new Set();
    P.scenes.forEach(sc => { if (!sc.script) return;
      const L = sc.script.split('\n'), i = L.findIndex(l => /^on\(load\)\s*\{\s*$/.test(l)); if (i < 0) return;
      let e = i + 1; while (e < L.length && !/^\}\s*$/.test(L[e])) e++;
      const body = L.slice(i + 1, e), lit = /^  print\((\d+), (\d+), "([^"\\]*)"\);\s*$/;
      // 文字を けす かも しれない 行 (print と かんたんな 代入 いがい) が あれば うつさない
      if (!body.every(l => /^\s*(\/\/.*)?$/.test(l) || /^  (print|beep)\(.*\);\s*$/.test(l) || /^  [\w.]+ (=|\+=|-=) ([^()]|rnd\([^()]*\))*;\s*$/.test(l))) return;
      // print(x, y, 変数) は {変数} の 文字に (かわると 自動で かきなおす)
      const vr = /^  print\((\d+), (\d+), ([A-Za-z_$][\w$]*)\);\s*$/, isT = l => lit.test(l) || vr.test(l);
      const tx = body.filter(isT).map(l => { const m = l.match(lit) || l.match(vr); return { x: +m[1], y: +m[2], t: lit.test(l) ? m[3] : '{' + m[3] + '}' }; });
      if (!tx.length) return;
      // ほかの スクリプトで 同じ 所に 同じ 変数を かいて いる 行は いらない
      body.filter(l => vr.test(l)).forEach(l => drop.add(l.trim()));
      const rest = body.filter(l => !isT(l));
      if (rest.some(l => l.trim() && !/^\s*\/\//.test(l))) L.splice(i + 1, e - i - 1, ...rest);
      else { L.splice(i, e - i + 1); while (L.length && L[0] === '') L.shift(); }
      sc.script = L.join('\n'); sc.texts = (sc.texts || []).concat(tx.filter(t => t.t.trim())); if (!sc.texts.length) delete sc.texts; });
    // ぜんぶ うつした あとで、同じ 所に 同じ 変数を かく 行を けす (文字が 自動で かきなおす)
    if (drop.size) P.syms.concat(P.scenes).forEach(o => { if (o.script) o.script = o.script.split('\n').filter(x => !drop.has(x.trim())).join('\n'); });
    return P;
  }
  // 見本の オープニングの 絵 (見本の キャラと タイルから 作った もの。作りなおす 道具は 作業 フォルダの mkop.js)
  const SAMPLE_OP = {"first":{"pal":[33,15,39,40,33,16,39,48,33,42,48,23,33,15,42,48],"chr":"AAAAAAAAAAAAAAAAAAAAAAAA////////AAAAAAAAAAD//////////wAAAAAAAAAA//////////8DA///AAAAAP//////////AADw8DAwwMD//////////wAA//8AAAAA//////////8AAPz8DAwMDP//////////DAwMDAwMDw///////////wAAAADw8AAA//////////8AAAAAAAAPD///////////DAwwMMDAwMD///////////DwDAwAAAAA//////////8AAAAAAAAMDP//////////Dw/z8wMDAAD//////////zAwDAwAAAAA//////////8AAAAA//8AAP//////////DAwMDPz8AAD//////////zAwwMA/PwAA//////////8AAAAA/PwAAP//////////8PAAAAAAAAD//////////8DAwMDAwAAA//////////8AAAMDPDwAAM/PPz//////MDDAwAAAAAD///////8AAAAAAAAAAAAA////////AwMAAAAAAAADA///////////AAAAAAAA///////////AwAAAAAAAAMDAAx8fHx8fHx8DHx8fHx8fH////////////////4GBgYH//////////////////////////////////////Pz8/P///////////////w8PDw/A+Pj4+Pj4+MD4+Pj4+Pj4Hx////////8fH///////////////////gYH///////////////////z8//////////////////8PD/////////j4////////+Pj///////////////////7+/v////////////////8AAAD/////////////////f39//////////////////P/////////8/////////3//////////f//////////H/////////8f/////////4//////////j//////////7//////////v////////8//////////z/8/ODg4AAAAPz84ODgAAAAf38ODg4AAAB/fw4ODgAAAMfHBwcHAAAAx8cHBwcAAADj4wAAAAAAAOPjAAAAAAAA/v5wcHAAAAD+/nBwcAAAAD8/BwcHAAAAPz8HBwcAAAAAAAAAAAAAAAAAAAAAAwMDAAAAAAAAAAAAAH5+fv///wAAAAAAAAAAAAAAAADAwMAAAAAAAAAAAAMDAwMDAwMDcHBwcHBwcHD//////////wAAAAAAAAAAwMDAwMDAwMAAAAAAAAAAAAAAAAAAAAMDAAAAAAAAAAAAAAAAAADw8AAAAAAAAAAAAAAAAAAADw8AAAAAAAAAAAAAAAAAAMDAAAAAAAAAAAADAwMDAwMDAHBwcHAAAAAA/////////34AAAAAAAAAAMDAwMDAwMAAAAAAAAAAAADw8PDw/////wAAAAAAAAAAAAAAAMDAwMAAAAAAAAAAAAAAAAADAwMDAAAAAAAAAAAPDw8P/////wAAAAAAAAAAfn4AAAAAAAAAAAAAAAAAAP//////////AAAAAAAAAADAwP///////wAAAAAAAAAAAwP///////8AAAAAAAAAAAAAAAAPDw8PAAAAAP///////////////wAAAAAAAAAAAAAAAPDw8PAAAAAAAAAAAPDw8PDw8P//AAAAAAAADw///////////wAAAAAAAMDA//////////8AAAAAAAADA///////////AAAAAAAA8PD//////////w8PDw8PDw8P///////////w8PDw8PDw8P//////////AAAAAAAAAAADAwMDAAAAAAAAAAAAAAAA/////w8PDw/AwMDAwMDAwP//////////AwMDAwMDAwP//////////wAAAAAAAAAADw8PDw8PDw8PDwAAAAAAAP//////////wMAAAAAAAAD//////////wMDAAAAAAAA///////////w8AAAAAAAAP//////////AAAAAAAAAAAPDw8PAAAAAP////8AAAAA//////////8AAAAAAAAAAPDw8PAAAAAAAAAAAAAAAAA/Pz8/Pz8/PwAAAAAAAAAA////////wMAAAAAAAAAAAP/////w8PDwAAAAAAAAAADAwMDAAAAAAAAAAAAAAAAA8PDw8PDw8PAAAAAAAAAAAP////////z8AAAAAAAAAAD///////8AAAAAAAAAAAAA////////Pz8AAAAAAAAAAPDw8PDw8AAAAAAAAAAAAAA/Pz8//////wAAAAAAAAAA/Pz8/AAAAAAPDwAAAAAAAA8PAAAAAAAA//8AAAAAAAD//wAAAAAAAAAAPz8/Pz8////AwMDAwMADA///////////AwMDAwMDPz8/Pz8////AwMDAwMD/////////////AwMDAwMD///AwMDA//////////8AAAAAAwMDA//////8/Pz8AAAAAP//////////AwcMDA8MDAD//////////wCAwMDAwMAA//////////8BDwEFBQkDAP//////////QuMESyAhBgD//////////wziIKBAgQYA//////////8ADwEiQoIBAP//////////AOAAoAAAwAD//////////wAHAAAAAwwA//////////8Cw0RLgEEmAP//////////AOAop0CAAAD//////////wICAuMCAgIA//////////8AAACAYAAAAP/////AwP//AAAAAP//AAD/////AwP//wAAAAD8/AAA///AwMDAwMD/////////////AwMDAwMD/Pz8/Pz8/PwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==","nt":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAgICAgICAgICAwQFBgcIAgIFBgkKCwwCAgICAgICAgICAgICAgICAgINDg8QERICAg8QExQVFgICAgICAgICAhcXFxcXFxcXFxcXFxcXFxcXFxcXFxcYGRkZGRoXFxcXAAAAAAAAAAAAAAAAAAAAAAAAAAAAABscHR4fIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAISIdIyQlAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAdJicnKB0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACkqKywtLgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALzAxMjM0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA1NjcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg5OgAAAAAAAAAAAAAAAAAAADs8AAA9PgAAAAAAAAAAP0BBAAAAAAAAAAAAAAAAAAAAOEJDREU6AAAAAAAAAAAARgAAAAAAAAAAAAAAAAAAAAA4R0hJRzoAAABKS0tMAAAAAAAAAAAAAAAAADhNPgAAAEdOT1BRRwAAAEdSHVMAAAAAAAAAAAAAAAAAVFU6AAAAR1JWV1NHAAAAR1IdUwAAAAAAAAAAAAAAAAAAWEgAAABHWVpbXEcAAABdXl5fAAAAAAAAAAAAAAAAAAAAYEdHR0dHR0dHYQAAAAAAAAAAAAAAAAAAAAAAAAAAAABgR0dHR0dHR2JjAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGBHR0dHR0dHZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYGVmZ2VmZ2VoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEppakppakppagAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAa2wAa2wAa2wAAAAAAAAAAAAAAAAAAAAAAABtbm1ubW5tbm1ubW5tbm1ubW5tbm1ubW5tbm1ubW5tbm9wb3BvcHFycXJxcnFycXJxcnFycXJxcnFyb3BvcG9wbW5tbm1uAgICAnN0dXZ3eHl6e3x9fgICAgJtbm1ubW5vcG9wb3B/gH+Af4B/gH+Af4B/gH+Af4B/gG9wb3BvcG1ubW5tboGCgYKBgoGCgYKBgoGCgYKBgoGCbW5tbm1uAAAAAAAAAAAAAAAAAExfAAAAAAAATF8AAAAAAAAABAAAAABVAAEAAAAAAAAAAAAAqur6+vr6uqoKDg8PDw8LCg=="},"action":{"pal":[33,23,15,42,33,39,15,48,33,23,15,42,33,23,15,42],"chr":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAAAAAAAAAP//////////AAAAAAMD/////////PwAAAAAAAAAAPDw////////Dw8AAAAAAAD//////////wAAAAAAAAAA/Pz///////8DAwAAAAAAAD8/////////wMAAAAAAz8/AwP////8wMD8/AAAAAMzMwMD/////MzM/PwAAAAA/PwAA/////8DA//8AAAAA8PAAAP////8PD///AAAAAMDAz8//////Pz8wMAAAAADAwPz8/////z8/AwMAAAAAAwMDA//////8/Pz8AAAAAA8P8/P/////8PAMDDAwwMAwMAwMz88/P8/P8/MMDAwMDAwMDPPz8/Pz8/Pzw8PDw8zM8PA8PDw8MzMPD8/PwMDPz/DwMDA/PzAwDw/8/MDAwMDw8AMDPz8/Pw8PPz/AwAAAAADAwD8///////DwDAwMDPDwDw/z8/PzDw/AwMDAwMDAwD8/Pz8/Pz8/DAwPDzAwMDDz8/Dwz8/PzwAAAADMzMzM/////zMzMzMDAwAAAAAAAPz8//////////8AAAAAAAAAAP////////z8AAAAAAAAAwP////////w8AAAAAAAAA8P////////z88AAAAAAAAwMP///////8zMAAAAAAAAMzP///////8PDwAAAAAAAPDw////////wMAAAAAAAAA/P////////zAwAAAAAAAAz8////////8AAAAAAAAAAP//AAAAAAAAAAAAAAAAAAAPDw8PDw8PDwAAAAD/////AAAAAP///////////////////////////////wAAAAD/////AAAAAAAAAAAAAA8PAAAAAAAAAAAAAAAAAADAwAAAAAAAAAAAAAAAAAAAPz8AAAAAAAAAAA8PDw8PDw8PAAAAAAAAAADAwMDA/////wAAAAAAAAAAAAAAAA8PDw8AAAAAAAAAAD8/Pz//////AAAAAAAAAAAAAAAAAAAAAAAAAAAPDw8PAAAAAAAAAADw8PDw////////////////AAAAAAAAAAAAAP///////wAAAAAAAAAADw////////8AAAAAAAAAAMDAwMDAwP//AAAAAAAAAAADAwMDAwMDAwAAAAAAAAAA//////////8AAAAAAAA/P///////////AAAAAAAADw///////////wAAAAAAAMDA/Pz8/Pz8/PwAAAAAAAAAAA8PDw8AAAAAAAAAAAAAAAD/////Pz8/PwAAAAAAAAAA//////////8/Pz8/Pz8/P///////////Dw8PDw8PDw///////////8DAwMDAwMDAPz8/Pz8/Pz8AAAAAAAAAAAAA/Pz8/Pz8AAAAAAAAAAD//////////z8/AAAAAAAA//////////8PDwAAAAAAAP//////////wMAAAAAAAAD8/Pz8/Pz//wMDAwMDAwAAPz8/Pz8////AwMDAwMAAAPz8/Pz8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMDAAAAAAAAAAAAAAAAAACAgAAAAAAAAAAAAAAAAAAAHBz/////wMDAwAAAAAAAAAAAAAcHBzg4ODgAAAAAAAAAAADj4+MfHx8fAwAAAAAAAAAAgICA/////4AAAAAAAAAAAAAAAP////8AAAAAAAAAAAAcHBz/////HAAAAAAAAAAAfn5+gYGBgQAAAAAAAAAAAAAAAMDAwMAAAAAAAAAAAMDAwMDAwMDAAAAAAAAAAAA4OAcHBwAAAAAAAAAAAAAAHx////8fHx8AAAAAAAAAAIGB/v7+gICAAAAAAAAAAADAwAAAAAAAAAAAAAAAAAAA////////8PAAAAAAAAAAAP///////wAAAAAAAAAAAADAwMDAwMAAAAAAAAAAAAAAAAAABwcHBwcAAAAAAAAAAPDw8P7+/v7+AAAAAAAAAAAAAAAAPz8/PwAAAAAAAAAA//////z8/PwAAAAAAAAAAPDw8PAAAAAAAAAAAAAAAAAHAAAABwcHOAAAAAAAAAAA/////xwcHBwAAAAAAAAAAP////8AAAAAAAAAAAAAAAD/////AwMDAwAAAAAAAAAA/vDw8I6OjoEAAAAAAAAAAAAAAAAAAADAAAAAAAAAAAA/PwAAAAAAAAAAAAAAAAAA/PwAAAAAAAAAAAAAAAAAADg4ODg4AAAAAAAAAAAAAAAcHAMDAwAAAAAAAAAAAAAAAACAgIAAAAAAAAAAAAAAAAMDHBwcAAAAAAAAAAAAAACBgQEBAQAAAAAAAAAAAAAAwMDAwMAAAAAAAAAAAAAAAP///////////////wwMAAD/////AAAAAAAAAAD/////AAAAAAAAAAD8+PPz8PPz/wAAAAAAAAAA/38/Pz8/P/8AAAAAAAAAAP7w/vr69vz/AAAAAAAAAAC9HPu03975/wAAAAAAAAAA8x3fX79++f8AAAAAAAAAAP/w/t29ff7/AAAAAAAAAAD/H/9f//8//wAAAAAAAAAA//j////88/8AAAAAAAAAAP08u7R/vtn/AAAAAAAAAAD/H9dYv3///wAAAAAAAAAA/f39HP39/f8AAAAAAAAAAP///3+f////AAAAAP//////////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==","nt":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQICAgICAgICAwQFBgcEAgIICQoLDA0OAgICAgICAgICAgICAgICAgIPEAIREhECAhMUFRYXFxgZAgICAgICAgICAgICAgICAhoCGxwaHQICHh8gAhoCISICAgICAgICAiMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACQlJSUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJCYmJiYlAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAkJiYmJwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAkAAAAAAAAAAAAAAAAAAAAKCkAACoAAAAAAAAAAAAAACQAAAAAAAAAAAAAAAAAAAArLAAtLgAAAAAAAAAAAAAvAjAAAAAAAAAAAAAAAAAAACsxMjMxAAAAAAAAAAAAAAAAAAAAAAAAAAAAKzQAAAA1MTYxNzg5AAAAAAAAAAAAAAAAAAAAAAAAAAA6OwAAADUxPDE9PjkAAAAAAAAAAAAAAAAAAAAAAAAAAAA/QAAANTFBMUJDOQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAxMTExMTFEBUVGAAAAAAAAR0gASQAAAAAAAAAAAAAAADExMTExMTExSgAAAAAAAEtMTU5PUFEAAAAAAAAAAAAAMTExMTExMTFSAAAAAAAAU1QxMTFVVgAAAAAAAAAAAAAxV1gxV1gxV1kAAAAAAABaMTExMVsAAAAAAAAAAAAAXF1eXF1eXF1eAAAAAAAAAF9gYWFiY2QAAAAAAAAAAABlZgBlZgBlZgAAAAAAAAAAZ2hpAGprbAAAAABtbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbTExMTExMW5ubm5ubm5ubm5ubm5ubm5ubm5uMTExMTExbW1tbW1tAgICAm9wcXJzdHV2d3h5egICAgJtbW1tbW0xMTExMTF7e3t7e3t7e3t7e3t7e3t7e3t7ezExMTExMW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tbW1tAABQEFBQAAAAAAUBBQUAAAAAAAAAAAAAAABEVAAAAAAAUVVVAAAAAABUVVUAAAAAAAAAAAAAAAAAAAAAAAAAAA=="},"shooter":{"pal":[15,56,42,48,15,40,36,48,15,48,22,40,15,48,42,36],"chr":"wMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAQAAAAAAgAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAABAAAAAACAAAAAAAAAAIAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAgAAAAABAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAPDwAEAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAwMAwMPDz8/AAAAAAAAPz8PD////////wAAAAAAAMDAAwP8/P////8AAAAAAAAAAAAAAAAAAMDAAAAAAAAAAAADAwMDAAAAAAAAAAAAAAAA/////z8/Dw/w8PDwPz8AAP//////////8PDw8MDAAAD//////////wAAAAAAAAAA/Pz8/MDAAAAAAAAAAAAAAAAAAAAABwcHAAAAAAAAAAAAAAAAAP///wAAAAAAAAAAAAAAAAD+/v4AAAAAAAAAAAMDDAwAAAAAAAAAAAAAAAD//w8PDw8AAAAAAAAAAAAA/PwDAwAAAAAABgYAAAAAAAEHBw8PD39/AAAABwcHBwf//////////wAAAODg4ODg//////////8AAAB+fn5+fv//////////AAAAAAAAAAD4+Pj//////wAAAAAAAAAAAAAAAAAA4OAAAAAAAAAAGAAAAAAAAAAYAAAAAAwMAAAAAAAAAAAAAAAAAAAAAAAAAAMDAwMDAwMAAAAAAAAAAH//////////BwAAAAAAAAD//////////+AAAAAAAAAA//////////9+AAAAAAAAAP//////////AAAAAAAAAAD//////////wAAAAAAAAAA4Pz8/Pz8/PwYAAAAAAAAABgAAAAAAAAAAAAAAABgYAAAAAAAAGBgAAAAMDAAAAAAAAAwMAAAAADAwAAAAAAAAAMDAAAAAAAAAAAAAAAAAAD//35+fnBwcAAAAAAAAAAA//8/Pz84ODgAAAAAAAAAAP//Hx8fAAAAAAAAAAAAAAD//4+PjwEBAQAAAAAAAAMD///Hx8fAw8MAAAAAAAAAAPz84ODg4ODgAAAAAQEAAAAAAAABAQAAAAAAAICAAAAAAAAAgIAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAHBwf//wAAAAAAAAAAAAAA//////8AAAAAAAAAAAAAAP7+/v//AAAAAAAAAAAAAAAAAAD4+AAAAAAAAAAAAAAAAAAAAAMAAAAAAAAAAAEPDw9/f3//AAcHBwcHBwD//////////wDg4ODg4OAA//////////8Afn5+fn5+AP//////////AAAAAAAAAAD4/////////wAAAAAAAAAAAAAAAODg4PwAAAAAAAAAAAMDAwMDAwMDAAAAAAAAAAD8/Pz8/Pz8/AAAAAAAAAAAfn5+cHBwAAAAAAAAAAAAAD8/Pzg4OAAAAAAAAAAAAAAfHx8AAAAAAAAAAAAAAAAAj4+PAQEBAAAAAAAAAAAAAMfHx8DAwAAAAAAAAAAAAADg4ODg4OAAAAAADw8PDw8PAAAPDw8PDw8AAPDw8PDw8AAA8PDw8PDwDw////////8PD/////////Dw////////8PD///////8AAAAAAAADAwAAAAAAAAMD/////////////////////wAAAAAAAA8PAADw8PDw8PAAAAAAAADw8AAADw8PDw8PAAYGAAAAAAAABgYAAAAAAAAAAAAAAA8PAAAPDw8P8PAPD/////////DwAAAAAAAA8PD///////8PDwAAAAAAAAAAAAAAAPDwAADw8PDwDw8PDw8PDw8PD/Dw8PDw8PDw////////8PAAAAAAAAAAAP///////w8P////////Dw/////////w8P////////Dw////////Dw8AAAAAAAAAAPDw8PDw8PDwDw8PDw8PDw8PDw8PDw8AAPDw8PDw8AAA8PAAAAAAAAAAAAAAAAAAAA8PAAAAQAAAAAAAAAAAAAD///////8AAAAAAAAAAP//Dw8AAAAAAAAAAAAAAAAAAPDw8PDw8AAADw8PDw8PAAAAAAAAAAAMDAAAAAAAAAAAAAAAAAAAPDwAAAAAAAA8PD8/AAAAAAAAAAAAAAAAAADw8DAwMDDAwAAAAAAAAAAADw8wMM/PAAAAAAAAAAAAAPz8DAzMzDAwAAAAAAAAAAAAAMDAPz8AAAAAAAAAAAAAAAAAAPz8AAAAAAAAAAAAAAMD8PAMDAAAAAAAAAAAAAAAAAAADAwwMAAAAAAAAAAAAAAAAD8/AAAAAAAAAAAAAAAAAADAwMDAAAAAAAAAAAAPD/DwAAAAAAAAAAAAAAAAMDAMDAAAAAAAAAAAAAAAAAMDPDwAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAAAAAAAwMDw8AAAAAAAAAAAAAAAAAMHDAwPDAwAAwcMDA8MDAAAgMDAwMDAAACAwMDAwMAAAQ8BBQUJAwABDwEFBQkDAELjBEsgIQYAQuMESyAhBgAM4iCgQIEGAAziIKBAgQYAAA8BIkKCAQAADwEiQoIBAADgAKAAAMAAAOAAoAAAwAAABwAAAAMMAAAHAAAAAwwAAsNES4BBJgACw0RLgEEmAADgKKdAgAAAAOAop0CAAAACAgLjAgICAAICAuMCAgIAAAAAgGAAAAAAAACAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==","nt":"AAEBAQEBAQEBAQECAQEBAQEBAQEBAQEBAwEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQQBAQEBAQEBAQEBAQEFAQEBAQEGAQEBAQcBAQEBAQEBAQEBAQEIAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEJAQEBAQEBAQoBAQEBAQEBAQEBAQYBAQEBBwEBAQEBCwwNDgEBAQgBAQEBAQoBAQEBAQIBAQEBAQEBAQEBAQ8QERITAQEBAQEBAQEBAQEBAQEUFRYBAQEBBAEBAQEBARcYGQEBAQUBAQEBAQEBAQEBGhscHR4fIAEBAQEBAQEBAQEBASEBAQEBAQEBAQEBASIjJCUmJygpAQEBAQEqAQEBAQEBAQEBAQEBKwEBAQEBLC0uLzAxMgEBAQEBAQEBAQEBMzQBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQQBAQE1Njc4OQEBAQEBAQEBAQEGAQEBAQcBAQEBAQEBAQEBOjs8PT4/QAEBAQEBAQECAQEBAQEBAQEBAQEBAwEBAQFBJycnJydCAQoBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQFDREVGR0gBAQEBAQoBAQEBAQIBAQEBAQEBAQEBAQEDAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBBAEBAQEBAQEBAQEBAQUBAQEBAQYBAQEBAQEBAQEBAQFJSgEBAQgBAQEBAQEBAQEBASsBAQEBAQEBAQEBAQEBAUtMAQEqAQEBAQEBAQEBAQEBAQEBAQEBAAEBAQFNAQFJTk5KAQEBAQEBMzQBAQEBAQEBAQEBIAEBAQEBAQEBT0tOTkxQAQEBAQEBAQEBAQFRAQEBAQEpAQEBAQEBAVJTTk5OTlRVAQEBAQEBAQEBAQEBAQEKAQEBAQECAQEBVldYTk5ZWlsBAwEBAQEBAQEBAQEBAQEBAQEBAQEBAQFcXV5fX11gYQEBAQEBAQEFAQEBAQEBAQEBAQEBAWIBAQEBAWMBAQEBAWIBAQEBAQEBAQEBAQEBAQEBAWRlZmdoaQEBamtsbWhpZmdoaQEBAQEBAQEBAQEBAQEBbm9wAAEBAQFwAHFyAQFwAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAXN0dXZ3eHl6e3x9fgEBAQEBMzQBAQEBUQEBAQEBIAEBAQEBAQEBAQEBASEBAQEBAQEBAQEBAQEBAQEBAQEpAQEBAQEqAQEBAQEBAQEBAQEBKwEBAQEBAAAAAAAQAAAAAAAARBUAAAAAAAAAAAAAAAAAAAAAAAAAAAAggAAAAAAAEKKoEAAAAAQFBQUFAQAAAAAAAAAAAA=="},"side":{"pal":[33,15,17,48,33,15,40,48,33,48,22,39,33,21,7,48],"chr":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAD//////////wAAAAAAAAAA/////8DA/PwAAAAAPz8DA/////8PD///AAAAAPDwAAD/////wMD//wAAAAA/PwAA////////Pz8AAAAAAADAwP///////8DAAAAAAAAAPz////////8PDwAAAAAAAPDw//////Pz8/MAAAAADAwMDP/////PzzMzAAAAADAwzMz///////8AAAAAAAAAAP//////////AwMAAAAAAAD8/P////////PzAAAAAAAADAz/////Pz8/PwAAAADAwMDA8/MAAPz88/MMDP//AwMMDP//AwP/////AAD8/AAAAADPzzAwDw///zAwz8/w8AAA//8PD/Pzz88AAPDwDAwwMDw8PDwzMw8Pw8PDw8zM8PDz8/Pz8/Pz8wwMDAwMDAwM8/PPz8/Pz88MDDAwMDAwMM/Pz8/z8/PzMDAwMAwMDAzz8/Dw8/Pz8wwMDw8MDAwM//8/P8PD//8AAMDAPDwAAD8/Pz8/Pz8/wMDAwMDAwMA/P8DA/////8DAPz8AAAAA8/Pz8/Pzz88MDAwMDAwwMD8/Pz8zMzMzwMDAwMzMzMz8/P///////wMDAAAAAAAADw/////////w8AAAAAAAAPDw////////Dw8AAAAAAAA/P////////8DAAAAAAAAA8/P///////8MDAAAAAAAAAAA//////////8AAAAAAAADA/////////z8AAAAAAAA//8AAAAAAAAAAAAAAAAAAP//AAAPP3//AAAAAA8/f////wAA/v///wAAAAD+//////8AAACAwOAAAAAAAIDA4P//BwcAAAAAAAAHBwAAAAD/////AAAAAAAA//8AAAAA//9/fwAAAAAAAH9/AAAAAP//8PAAAAAAAADw8AAAAAAAAAAAAAAAAQAAAAAAAAABAQMDAwM///8BAwMDAz/////////////////////////w+Pj4+P////D4+Pj4////AAAAAADg+PwAAAAAAOD4/AMHBwcHBwcHAwcHBwcHBwf/BwcHBwcHB/8HBwcHBwcH/v/////////+/////////wAAAAAAAAcHAAAAAAAAAAAAAAAAAADw8AAAAAAAAAAAAAEBAQ8PD38AAAAAAAAAAQf/////////AAAAADg4OPjw/////////wAAAAAAAAAAAMDAwPj4+P8AAAAAAAAAAH9/f39/f39/AQEBAQEAAAD///////////j4wMDAAAAAf39/Dw8PAQEAAAAAAAAAAP////j4+MDAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAA/z8/PwcHBwAAAAAAAAAAAP/+/v7w8PCAAAAAAAAAAADAAAAAAAAAAAAAAAAAAAAAAAAfHx8fHx8AAB8fHx8fHwAA+Pj4+Pj/AAD4+Pj4+P8AAAAAAAAAwAAAAAAAAADA//8AAAAAAAAAABwcHBwcHICAAAAAAAAAAAAAAAAAAAAfHx8fHx8fHx8fHx8fHx8fwMDAwP7+/v7AwMDA/v7+/gAAAAADAwMDAAAAAAAAAAAAAAAA/////wAAAAAAAAAAAAAAAMDAwMAAAAAAAAAAAP///////wAAAAAAAAAAAACAgICAgIAAAAAAAAAAAAAAAP////////8A/////////wP8/Pz8/P//AAMDAwMDAAD/AAAAAADg4AD//////x8f/wcHBwcHAAAA+Pj4+Pj//8D+/v7+/j8/AAAAAAAAwMAAAAAAAADw8AAAAAAAAPDwAAAAAwMDAwMAAAADAwMDAx8fH///////AAAA///////g4OD//////x8fHwAAAAAAAAAA//////////8AAAAAAD8/P///////wMDAAAAAAADw8PD///////Dw8P//////AAAA/Pz8/PwAAAD8/Pz8/AMDAwMDAAAAAwMDAwMAAAD//////x8fH///////AAAA///////w8PD///////Dw8Pz8/Pz8AAAA/Pz8/PwAAAD///7+/v7+wP///v7+/v7A//8AAAAAAAD//wAAAAAAAP//Dx8/f/////8PHz9////w//////////D/////////AIDg8Pj8/v4AgODw+Pz+/gAAAAAAAAAAwMDw8Pz8Pz8AAAAAAAAAAAAAAAAAAMDA//////j4+Pj/////+Pj4+MDAwMAAAAAAwMDAwAAAAAAAAw8fP39/fwADDx8/f39/////////8/P////////z8wDw/P7/////APD8/v////8AAAAAAICAgAAAAAAAgICAAAADAwAAAAADAz8/Pz8AAAAAAAAAAAAA//////////8AAAAAAAAAAAAA/Pz//8DAHwAAAAAAAAAfAAAAAAAAAPgAAAAAAAAA+AAAAAAAAAB/f39/AAAAAH9/f38AAAAA/////wAAAAD/////AAAAAPPz8/MAAAAA8/Pz8wAAAACAgICAAAAAAICAgIAAAAAAAAAAAAAAAAAPDwMDAAAAAAAAAAAAAAAA/Pzw8PDwMDAAAAAAAAAAAAAAAAAAAP//AAAAAPwAAAD//////////wAAAAAAAAMA//////////8AAAAAAADwAP//////////AAAAAAABAAD//////////wAAAAAA+AAA//////////8AAAAAAAAAB///////////AAAAAAAAAOD//////////wAfAAD8AADg//////////8AgAAAAAAAAP//////////AAAAfgAA8AD//////////w8AAAAAAAAA///////////AAAAAAAAAAP//////////AAA/AAD4AAD//////////wAAAAD//////////wAAAAAAHwAA//////////8AAAAAAIAAAP//////////AAAAAA8AAH7//////////wAAAADAAAAA//////////8AAAAA//////////8DBwwMDwwMAP//////////AIDAwMDAwAD//////////wEPAQUFCQMA//////////9C4wRLICEGAP//////////DOIgoECBBgD//////////wAPASJCggEA//////////8A4ACgAADAAP//////////AAcAAAADDAD//////////wLDREuAQSYA//////////8A4CinQIAAAP//////////AgIC4wICAgD//////////wAAAIBgAAAADwAAfgAA8AD///////////////8AAAAAAAAAAP//////////AAEAAAAAAAD//////////wD4AAAAAAAA//////////8AAAAHAAAAAP///////////AAA4AAAAAD/////AB8AAAAAAAD//////////w8AAH4AAAAA//////////8AAD8AAAAAAP//////////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==","nt":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQICAgICAgIDBAUGBwgCAgkKCQILDAICDQ4CAgICAgICAgICAgICAg8QERITFAICFRYXGBkUGhAbHAICAgICAgICAgICAgICHR4fIB0eAgIgISECIiMCAiAeAgICAgICAiQkJCQlJickJCQkJCQkJCQkKCkpJCopKyQkJCQkJCQkAAAsLS4uLzAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADEuLjIuMwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA0ATUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAANjcCODkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA6OwICAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwCAgI9AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj8CQEEAAAAAAAAAQkNEAAAAAAAAAAAAAAAAAAAAAAAAAEVGAAAAAAAAAABHLkgASUpKSwAAAAAAAAAAAAAAAAAATE0AAAAAAAAAAEcuM05PUFFSUwAAAAAAAAAAAAAAAAAAAAAAAAAAAABUVQIuLgJWV1hZWgAAAAAAAAAAAAAAAAAAAAAAAAAAAFtcAi4uAgICAl1eAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEcuX2BgYGBhYmMAAAAAAAAAAGRlAAAAAAAAAAAAAAAAR2ZnAAAAaC5pM2prAAAAAABsbW1uAAAAAAAAAAAAAABvcAAAAABxcnNycnQAAAAAAAB1dgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHd3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d3d3eG1tbW15em1tbW1tbW1tbW1te3xtbW1tfX5tbW1tbW1tbW1tfX+AbW1teYFtbW1tbW2Cg21tbXuEbW1tbW1tbW1tbW1tbYWFhYWGh4WFhYWFhYWFhYWFiImFbW17hG1tbXt8bW1tAgICAoqLjI2Oj5CRkpOUlQICAgJteZaDbW15loNtbW2Xl5eXl5eXmJmXl5eXmpuXl5eXl21tbW1tbZyAbW1tbZ2DbW1tbW1tbW1tbW2ebW1tbW1tbW1tbW1tAEBQUFBQEAAABAUFBQUBAAAAAAAAAP8zAACgAAAADwMIAgoAAPAwAAAAAAAADAAAAAAAAAAAAAAAAAAAAAAAAA=="},"rpg":{"pal":[15,42,33,54,15,54,22,40,15,48,48,48,15,40,42,48],"chr":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAD/4ODg4ODg4AAAAAAAAAAA/wAAAAAAAAAAAAAAAAAAAP8AAAAAAAAA/wAAAAAAAAD/BwcHBwcHBwAAAAAAAAAA4ODg4ODg4OAAAAAAAAAAAAAADAz//wwMAAAAAAAAAAAAAAAA/PwAAAAAAAAAAAAAAAAAAMDAwMAAAAAAAAAAAAAAAAAwMAwMAAAAAAAAAAAAAAAA//8AAAAAAAAAAAAAAADAwPz8wMAAAAAAAAAAAAAAAAA8PDAwAAAAAAAAAAAAAM/PwMDPzwAAAAAAAAAAAADMzMDA/PwAAAAAAAAAAAAAPz8AAD8/AAAAAAAAAAAAAPDwAADw8AAAAAAAAAAAAADAwM/PwMAAAAAAAAAAAAAAAwMDAwwMAAAAAAAAAAAHBwcHBwcHBwAAAAAAAAAAMzM8PAAADw8zMzw8AAAPD/DwDAwwMMDA8PAMDDAwwMDAwMDAzMwwMMDAwMDMzDAwDAwMDAAAAAAMDAwMAAAAAD8/wMAwMA8PPz/AwDAwDw8wMPDwAADAwDAw8PAAAMDAMDDDw8zMAwMwMMPDzMwDAzAw8PA8PPDwMDDw8Dw88PDAwM/P8PDPz8DAz8/w8M/PwMDAwPDwzMzAwMDA8PDMzMDAAAAAAA8PwMAAAAAADw8MDAwM8PAAAAwMDAzw8AAAwMDAwMDAAwPAwMDAwMADA8DAwMDAwAAAwMDAwMDAAAAPDzAwMDDAwA8PMDAwMMDAAADMzMzMMDAAAMzMzMwwMODg4P///wAAAAAAAAAAAAAAAAD///8AAAAAAAAAAAAABwcH////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8PDw8AAAAAAAAAAP//////////AAAAAAAAAAAAAAAA8PDw8AAAAAD//////////wAAAADw8PDw/////wAAAAAAAAAA//////////8AAAAAAAAAAA8PDw//////AAAAAAAAAAAPDw8PAAAAAAAAAAD//////////wAAAAAAAAAA//////Dw8PAAAAAAAAAAAP////8AAAAA8PDw8P////8PDw8PAAAAAA8PDw//////8PDw8AAAAAAAAAAAAAAAAAMDAwMAAAAAAAAAAAAAAAD/////AAAAAAAAAAAAAAAA/Pz8/PDw8PAAAAAADw8PDw8PDw8PDw8PAAAAAPDw8PDw8PDwAAAAAAAAAAADAwMDPz8/PwAAAAAAAAAA/Pz8/P////8AAAAAAAAAAAAAAADAwMDAAAAAAAAAAAADAwMDAwMDAz8/Pz8AAAAA///////////AwMDAAAAAAP/////8/Pz8AAAAAAAAAAD/////Pz8/PwAAAAAAAAAA/////8PDw8MAAAAAAAAAAPz8/Pz8/Pz8AAAAAAAAAAA/Pz8/Pz8/PwAAAAAAAAAAPz8/P/////8AAAAAAAAAAMPDw8P/////AAAAAAAAAADAwMDAwMDAwAAAAAAAAAAAPz8/PwMDAwMAAAAAAAAAAP/////8/Pz8AAAAAAAAAADAwMDAAAAAAP////8AAAAAAAAAAAAAAAAAAAAAAAAAAP////8AAAAAAwcMDA8MDAADBwwMDwwMAACAwMDAwMAAAIDAwMDAwAABDwEFBQkDAAEPAQUFCQMAQuMESyAhBgBC4wRLICEGAAziIKBAgQYADOIgoECBBgAADwEiQoIBAAAPASJCggEAAOAAoAAAwAAA4ACgAADAAAAHAAAAAwwAAAcAAAADDAACw0RLgEEmAALDREuAQSYAAOAop0CAAAAA4CinQIAAAAICAuMCAgIAAgIC4wICAgAAAACAYAAAAAAAAIBgAAAAAAAAAP////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==","nt":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAIDAwQEBAQEBAQEBAQEBAQEBAQEBAMDAwMFAAAAAAAABgAAAAcICQoLDAcNAAAODxAREgwTAAAAABQAAAAAAAAGAAAAFRYXGBkaGxwAAB0eHyAhIiMkAAAAFAAAAAAAAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAUAAAAAAAAJSYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJicAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAoKSkqAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACsrKysAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALC0tLgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACgvMDAxKgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMikpKSkzAAAAAAAANDU2AAAAAAAAAAAAAAAAAAAAAAA3KSkpKTgAAAAAADkpKSk6OwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA8PT4/QClBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEIpOkNEKSlFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAARikpKSkpR0gAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLUlJSUlKSkpKSkpKSkpKSkpJSUlJLS0tLS0tLS0tLS0tAAAAAEtMTU5PUFFSU1RVVgAAAAAtLS0tLS0tLS0tLS1XV1dXV1dXV1dXV1dXV1dXV1dXVy0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tiOr6+vr6qiKIpKWlpaWhIgAAAAAAAAAAAABAEAAAAAAAAFVVAAAAAAAAAAAAAAAAAADA8PAwAAAAAAAAAAAAAA=="},"puzzle":{"pal":[7,16,0,39,7,54,22,42,7,39,23,15,7,16,0,15],"chr":"AAAAAAAA//////////8AAAMDAwMDA////Pz8/Pz8AAAAAAAAAAAAAAAAAAAAAAAAAAD//////////////////wMD/////////Pz///////8AAP///////wAA////////////////////////////////////////x8fHx8fHx8f//////////x8fH+Pj4+Pj///////////////w8PD/////////////////AAAA/////////////////wAAAPz8//////////////9/f39/f///////////x8fHAAAAx8f//////////////+Dg4P/////////////+/v5+fn7+/v//////////Pz8/Pz8/Pz/////////////+/v7+/v7+///////////HPz8/Pz8/P///////////4+Pj4/z8/Pz///////////////9/f39////////////8/Pz8/Pz8/P//////////f39/f39/f3/////////////////+/v7x///////////HwMDABwcHx////////////wMDA/z8/Pz///////////7+/v5+fn5+/////////////////Pz84////////////////39/f/////////////7+8fHx//////////////8/P////////////////////Pz8/Pz//////////////39/cHBw/////////////////wAAAP///////////////PwAAAD//////////////39/f39////////////////x8f7+/v//////////////x8cHBwf///////////////z8AwMD//////////////9+fv//////////////////Pz/AwMD//////////////+PjHx8f//////////////////////8AAP///////wAA////////AAAAAAAAAAAAAAMDAwMDf39/AAAAAAAAAAD//////////wAAAAAAAAAAwMDAwMD+/v4AAAAAAAAAAAMDAwMDAwMDAAAAAAAfHx///////+Dg4AAAAAAA//////////8AAAAAAAAAAICAgPz8/Pz8fHx8AAAAAAAAAA8AAA8PDw8PAAAAAAAAAAD/f3///////wAAAAAAAAAA//////////8AAAAAAAAAAP/+/v//////AAAAAAAAAADwAADw8PDw8AAfHx8fHx8fH+Dg4ODg4ODg//8HBwcHB/gAAPj4+Pj4B/////////8/AAAAAAAAAMD//////////wAAAAAAAAAA///+/v7+/sEAAAEBAQEBPv//Dw8PDw//AADw8PDw8ACAgICAgICAgHx8fHx8fHx8Dw8PDw8PDw8AAAAAAAAAAPDw8PDw8PDwAAAAAAAAAAD4+Pj4/////wcHBwcAAAAAPz8/P8HBwcHAwMDAPj4+Pv/////4+Pj4AAAAAAcHBwfBwcHBPz8/Pz4+Pj7AwMDADw8PDw8PAAAAAAAAAAAAAP///////39/AAAAAAAAAAD////////+/gAAAAAAAAAA8PDw8PDwAAAAAAAAAAAAAMH+/v7+/v//PgEBAQEBAAD/Dw8PDw/w8ADw8PDw8A8P////////f38AAAAAAACAgP///////+DgAAAAAAAAHx/4BwcHBwf//wf4+Pj4+AAAP//////////AAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEAAAAAAAAAAAAAAP//////f39/AAAAAAAAAAD//////////wAAAAAAAAAA///////+/v4AAAAAAAAAAP//////AAAAAAAAAAAAAACAgICAgPDw8P//////Dw8PAAAAAAB/f3+AgICAgICAgH9/f39/4ODgHx8fHx8fHx/g4ODg4AAAAAAAPj4+Pz8/Pz8BAQEAAAAAAHx8fPz8/Pz8gICA///////w8PAAAAAAAA8PD4CAgICAf39/f39/f3+AgIAfHx8fH+Dg4ODg4ODgHx8fPj4+Pj4+PgABAQEBAQEBAXx8fHx8fHwAgICAgICAgIDw8A8PDw8P/w8P8PDw8PAAf3////////+AgAAAAAAAAODg////////Hx8AAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAA8PDw//////AAAAAAAAAAD//////////wAAAAAAAAAA4ODg4P////8AAAAAAAAAAAcHBwf/////AAAAAAAAAADw8PDw/////wAAAAAAAAAAAAAAAICAgIAAAAAA/////////PwAAAAAAAAAAODg4ODg4AAAAAAAAAAAAAAHBwcHBwcAAAAAAAAAAAAA////////Pz8AAAAAAAAAAPDw8PDw8P//AAAAAAAAPz8AAAAAAAD8/AAAAAAAAPz8AAAAAAAAPz8AAAAAAAA/PwAAAAAAAPz8AwMDAwMDAwP/Dw8PDw///wDw8PDw8AAADw8PAAAAAAAAAAAAAAAAAPz8/AAAAAAAAAAAAAAAAAA/Pz8MDAwwMAMDDAwMDDAw8PDwAAAAAADAwAAAAAAAAAMDAAAAAAAAAwMAAAAAAADAwDAwMDAMDMDAMDAwMAwMAwMMDAwMMDADAwwMDAwwMMDAAAAAAAAAwMAAAAAAAAADAwAAAAAAAAMDAwMDAwMD398/MDAwDAzg4PD//////4CAgAAAAAAAfHx8/Pz8/PwwMDAwMDAMDDAwMDAwMAwMDAwMDAwMMDAMDAwMDAwwMAwMAwMAAAAADAwDAwAAAAAAAMDAPz8AAAAAwMA/PwAAAAADA/z8AAAAAAMD/PwAADAwwMAAAAAAMDDAwAAAAAAAAAAA////////////////AwMDA//////8/Pz8/////////////////Pjz8/Dz8/////////////9/Pz8/Pz/////////////+8P76+vb8////////////vRz7tN/e+f////////////Md31+/fvn/////////////8P7dvX3+/////////////x//X///P//////////////4/////PP////////////9PLu0f77Z/////////////x/XWL9///////////////39/Rz9/f3///////////////9/n/////////8AAP//////////AAD/////AwP////////8/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==","nt":"AAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEBAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAABAgICAgICAgICAgICAgICAgICAgICAgICAgICAgABAQACAgICAgICAgICAgICAgICAgICAgICAgICAgICAQADBAUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUDBAYGBgYGBgYGBgcICQoLDAYGCQ0ODxAGBgYGBgYGBgYGBgYGBgYGBgYREhMUBhUWBgYXGBkaEBscBgYGBgYGBgYGBgYGBgYGBh0eHyAhIiMGBiQlJicoKQYGBgYGBgYGBioqKysrKysrKysrKysrKysrKysrKysrKysrKysrKyoqAQACAgICAgICAgICAgICAgICAgICAgICAgICAgICAQAAAQICAgICAgICAgICAgICAgICAgICAgICAgICAgIAAQEAAgICAgICAgICAgICAgICAgICAgICAgICAgICAgEAAAECAgICAgICAgICAgICAgICAgICAgICAgICAgICAAEBAAICAgICAgIsLS0uAgICAgIvMDExMTExMTExMgIBAAABAgICAgICMzQ1NTY3AgICAi84OToGBjs7PD0+AgABAQACAgICAgI/Ozs7O0ACAgICLzhBQgYGO0NEOz4CAQAAAQICAgICAkVGOztHSAICAgIvODtJSktMTU47PgIAAQEAAgICAgJPUFFSUlNQVAICAi84OztVVlc7Ozs+AgEAAAECAgICAlgtLS0tLS1ZAgICLzg7O1pbXDs7Oz4CAAEBAAICAgICXS0tLS0tLV4CAgIvODs8X2BhOTo7PgIBAAABAgICAgJiY2RlZmRnaAICAi84Q0QGBjtBQjs+AgABAQACAgICAgI/aWprbG1uAgJvcDhNTgYGOztJcT4CAQAAAQICAgICAnJzAgJ0dXZ3eHl6e1JSUlJSUlJSfAIAAQEAAgICAgICAgICAn0CAn59AgJ+AgICAgICAgICAgEAAAECAgICAgICAgICf4CBgn+AgYICAgICAgICAgICAAEBAAICAgICAgICAgICAgICAgICAgICAgICAgICAgIBAAABAAEAAYOEg4SDhIOEg4SDhIOEg4SDhIOEAAEAAQABAQABAAEABgYGBoWGh4iJiouMjY6PkAYGBgYBAAEAAQAAAQABAAGRkpGSkZKRkpGSkZKRkpGSkZKRkgABAAEAAQEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAAAAAAAAAACrqqqqqqqqrgsKCgoKCgoOAABVEYgqqiIARFVViKqqIgAEFVVZoqoiAMDw9fXwMAAADA8PDw8DAA=="},"fall":{"pal":[15,48,42,22,15,40,40,40,15,15,15,15,15,15,15,15],"chr":"AAAAAAAAAAAAAAAAAAAAAAAA//8AAAAAAAAAAAAAAADMzPz8DAwMDAAAAAAAAAAAAAD//8DAwMAAAAAAAAAAAAAA/PwMDAwMAAAAAAAAAAAAAAAAzMwzMwAAAAAAAAAAAAAAADAwMDAAAAAAAAAAAAwMDw8wMMDAAAAAAAAAAAAMDP//DAwPDwAAAAAAAAAAAAA8PAAA8PAAAAAAAAAAAAwMDAwMDA8PAAAAAAAAAAAAAAAA8PAAAAAAAAAAAAAAMDAwMDAwMDAAAAAAAAAAAAAAAwM8PAAAAAAAAAAAAAAwMMDAAAAAAAAAAAAAAAAAwMDAwP//AAAAAAAAAAAAAAwMDAz8/AAAAAAAAAAAAAAzMwAADw8AAAAAAAAAAAAAPDzMzDw8AAAAAAAAAAAAAAwMDAzw8AAAAAAAAAAAAAAwMMDAPz8AAAAAAAAAAAAAAAAAAPz8AAAAAAAAAAAAADAwMDAPDwAAAAAAAAAAAAAMDDAwwMAAAAAAAAAAAAAAAAA/PzAwMDD//8DAz8/PzwAAAAAAAAAA/Pz8/Pz8/PwAAAAAAAAAAP///////wAAAAAAAAAAAAD8/Pz8/PwAAP/////////////AwM/Pz8/8/Pz8/Pz8/Pz8/Pz8/Pz8////////AAD///////8AAPz8/Pz8/AAA/Pz8/Pz8AAD//8DAz8/PzwAAPz8wMDAw/Pz8/Pz8/PwAAAAAAAAAAP///////wAAAAAAAAAAAAD8/Pz8/PwAAAAAAAAAAAAA///AwM/Pz88AAD8/Pz8/P///AwPz8/PzAAD8/Pz8/PzPz8/PwMD//z8/Pz8/PwAA8/Pz8wMD///8/Pz8/PwAAAMHDAwPDAwAAAAAAAAAAAAAgMDAwMDAAAAAAAAAAAAAAQ8BBQUJAwAAAAAAAAAAAELjBEsgIQYAAAAAAAAAAAAM4iCgQIEGAAAAAAAAAAAAAA8BIkKCAQAAAAAAAAAAAADgAKAAAMAAAAAAAAAAAAAABwAAAAMMAAAAAAAAAAAAAsNES4BBJgAAAAAAAAAAAADgKKdAgAAAAAAAAAAAAAACAgLjAgICAAAAAAAAAAAAAAAAgGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==","nt":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQIDBAUGBwQAAAgJCgsMAAAAAAAAAAAAAAAAAAAAAAANDg8QEQ4NDgAAEhMUFRYXAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGBkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAaGwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABgZGBkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGhsaGwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYGQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABobAAAAAAAAAAAAAAAAAAAAAAAAAAAAABwdHB0AAAAAGBkAAAAAAAAAAAAAHB0AAAAAAAAAAAAAHh8eHwAAAAAaGwAAAAAAAAAAAAAeHwAAAAAAAAAAAAAAABwdAAAAABgZAAAAACAhICEgIRwdHB0AAAAAAAAAAAAAHh8AAAAAGhsAAAAAIiMiIyIjHh8eHwAAAAAkJSQlJCUkJSQlJCUkJSQlJCUkJSQlJCUkJSQlJCUkJSYnJicmJyYnJicmJyYnJicmJyYnJicmJyYnJicmJyYnAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACgpKissLS4vMDEyMwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFVVRFUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=="},"adv":{"pal":[15,25,42,56,15,56,48,40,15,48,25,48,15,56,56,56],"chr":"gAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAAAAAAACAAAAAAAAAABAAAAAAAAAAEAAAAAAAAAAAIAAAAAAAAAAgAAAEAAAAAAAAAAQAAAAAAAAAAAABAAAAAAAAAAEAAAAAAAAAAAAAAAQAAAAAAAAABAAAAIAAAAAAAAAAgAAAAAAAAAAAAABAAAAAAAAAAEAACAAAAAAAAAAIAAAAAAAAAAAAAAAgAAAAAAAAACAAAAAAAAAAAAAIAAAAAAAAAAgAAAEAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAgAAAAAAAAAAAAAAAAAAHBwcHBwc/PwAAAAAAAAAA4ODg4ODg/PwAAAABAAAAAAAAAAEAAAAAAAAAAAAAAAQAAAAAAAAABAgAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAD///8fAAAAAAAAAAAAAAAA/////wAAAAAAAAAAPz8/P/////8AAAAAAAAAAPz8/Pz/////AAAAAAAAAAAAAAAA////+AABAAAAAAAAAAEAAAAAAAAAAAAAAAAAAB8fAwMDAAAAAAAAAAAAAAD//////39/fwAAAAAAAAAA//////////8AAAAAAAAAAP///////v7+AAAAAAAAAAD4+MDAwAAAAAAAAAAAAAgAAAAAAAAACAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAPDw8PDw9/fwAAAAAAAAAA////////+PgAAAAAAAAAAP///////x8fAAAAAAAAAADw8PDw8PD+/gAAAAAAAAABAAAAAAAAAAAAAAAACAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAwMDAwAAAAAAAAAAf39/f/7+/vAAAAAAAAAAAPjAwMAAAAAAAAAAAAAAAAAfAwMDAAAAAAAAAAAAAAAA/v7+/n9/fw8AAAAAAAAAAAAAAADAwMDAAAAAAAAQAAAAAAAAAAAAAAIAAAAAAAAAAgAAAAAAAAAAAAAAAAACAAMDAwMDAAAAAAAAAAAAAADw8ICAgAAAAAAAAAAAAAAADw8BAQEAAAAAAAAAAAAAAMDAwMDAAAAAAEAAAAAAAAQAQAAAAAAABAAAABAAAAAAAAAAEAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAz88AAAAAAADPzwAAAAAAAPz8AAAAAAAA/PwAAAAAAAAwMAAAAAAAADAwAAAAAAAADAwAAAAAAAAMDAAAAAAAAAMDAAAAAAAAAwMAAAAAAAAzMwAAAAAAADMzAAAAAAAAwMAAAAAAAADAwMDAz8/AwM/PwMDPz8DAz8/AwPz8wMDAwMDA/PzAwMDAMDAwMDAwMDAwMDAwMDAwMD8/w8PDw8zMPz/Dw8PDzMzw8AwMDAwMDPDwDAwMDAwM//8MDA8PPDz//wwMDw88PDw8AADw8AwMPDwAAPDwDAz//wwMMzM8PP//DAwzMzw8/PwAAPDwDAz8/AAA8PAMDP//DAwwMDAw//8MDDAwMDAAAPz8AADAwAAA/PwAAMDA//8MDP//DAz//wwM//8MDPDwAADw8AwM8PAAAPDwDAw8PDAwMDAAADw8MDAwMAAA8PDPzwAAAADw8M/PAAAAAPDwzMwAAAAA8PDMzAAAAAAwMA8PAAAAADAwDw8AAAAAMDDAwAAAAAAwMMDAAAAAAPDwAwMAAAAA8PADAwAAAAAMDPDwAAAAAAwM8PAAAAAAzMw8PAAAAADMzDw8AAAAAAAADw8AAAAAAAAPDwAAAADDw8DAAAAAAMPDwMAAAAAAAAD8/AAAAAAAAPz8AAAAAAwMAwMAAAAADAwDAwAAAADAwAAAAAAAAMDAAAAAAAAAAAAAAAAAAEAAAAAAAAAAQAAAAAAAAAAAAAAAAAAADw8AAAAAAAAAAAAAAAAAAPDwAAAAAAMDAAA/P////////wAAAAAAAAAA/Pz///////8AAAAAAAD//z8/AwMDAwAAAAAAAAAA///8/MDAwMAAAP//////////AAAAAAAAAAD/////AAAAAAAAAAAAAAAAAAAAAAAAAAD/////AAAAAAMHDAwPDAwAAAAAAAAAAAAAgMDAwMDAAAAAAAAAAAAAAQ8BBQUJAwAAAAAAAAAAAELjBEsgIQYAAAAAAAAAAAAM4iCgQIEGAAAAAAAAAAAAAA8BIkKCAQAAAAAAAAAAAADgAKAAAMAAAAAAAAAAAAAABwAAAAMMAAAAAAAAAAAAAsNES4BBJgAAAAAAAAAAAADgKKdAgAAAAAAAAAAAAAACAgLjAgICAAAAAAAAAAAAAAAAgGAAAAAAAAAAAAAAAAAAAAD/////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==","nt":"AAEBAQEBAgEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAwEBAQEBAQEBAQEBAQQBAQEBAQEBAQEBAQUBAQEBAQEGAQEBAQEBBwEBAQEBAQEBAQEBCAEBAQEBAQEBAQEBAQEBAQEBAQEJAQEBAQEBAQEBAQEBCgEBAQEBAQsBAQEBAQEMAQEBAQEBAQEBAQENAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEOAQEBAQ8QAQEBAQERAQEBAQEBEgEBAQEBAQEBAQEBARMBARQVFhcVGAEBAQEBAQEBAQEBAwEBAQEBGQEBAQEBAQEBGhscHB0eAQEBAQEfAQEBAQEBAQEBAQEBAQEBAQEBASABISIjJCUBAQEBAQEBAQEBAQEBAQEBAQEBJgEBAQEBAScoKSorLC0BAQEBAQEBAQEBAS4BAQEBAQEBDgEBAQEBLzABATEyAQEBAQEBATMBAQEBAQE0AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE1AQEBAQEBAQEBAQEBAAEBAQEBAQEBAQEBAQEBAQE2NzgBAQEBATkBOQE5AQEBOgE7PAEBAQEBAQEBAQEBAT0+PzlAQQEBQkNERUZHAQFISUo/AQEBAQEBAQEBAQEBS0xNTk9QAQFRUFJOU1QBAVVQUlYBAQEBAQEBAQEBAVcBAQEBAQEBAQEBAQEBAQEBAQEMAQEBAQEBAQEBAQEBAQEBAQEBEQEBAQEBAQEBAQEBAQIBAQEBAQEBAQEBAQEBAQEBAQEBBQEBAQEBAQMBAQEBAQEBAQEBARNYWVhZWFlYWVhZWFlYWVhZWFlYWVhZWFlYWVhZWFlYWVpbWltaW1pbWltaW1pbWltaW1pbWltaW1pbWltaW1pbXF1cXVxdXF1cXVxdXF1cXVxdXF1cXVxdXF1cXVxdXF1eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl9fX19gYGBgYGBgYGBgYGBfX19fXl5eXl5eXl5eXl5eAQEBAWFiY2RlZmdoaWprbAEBAQFeXl5eXl5eXl5eXl5tbW1tbW1tbW1tbW1tbW1tbW1tbV5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eXl5eAAAAAAAAAAAAAABUUQAAAAAAAFVVAAAAAERRRFVEEQAAAAAAAAAAAAAAAAAAAAAAAACAoKAgAAAAAAAAAAAAAA=="}};
  // 見本の 一覧 (エディタの「新しく」で えらぶ)
  const samples = [
    { id: 'first', name: 'はじめて (ネコと コイン)', en: 'First steps (cat and coins)', make: () => Object.assign(uiTexts(sample()), { opening: SAMPLE_OP.first }) },
    { id: 'action', name: 'アクション (横スクロール)', en: 'Action (side scroll)', make: () => Object.assign(uiTexts(sampleAction()), { opening: SAMPLE_OP.action }) },
    { id: 'shooter', name: 'たてシューティング', en: 'Vertical shooter', make: () => Object.assign(uiTexts(sampleShooter()), { opening: SAMPLE_OP.shooter }) },
    { id: 'side', name: 'よこシューティング', en: 'Side shooter', make: () => Object.assign(uiTexts(sampleSideShooter()), { opening: SAMPLE_OP.side }) },
    { id: 'rpg', name: 'RPG (たたかい・なかま)', en: 'RPG (battles, party)', make: () => Object.assign(uiTexts(sampleRPG()), { opening: SAMPLE_OP.rpg }) },
    { id: 'puzzle', name: 'パズル (ハコ おし)', en: 'Puzzle (box pushing)', make: () => Object.assign(uiTexts(samplePuzzle()), { opening: SAMPLE_OP.puzzle }) },
    { id: 'fall', name: 'おちもの パズル', en: 'Falling blocks', make: () => Object.assign(uiTexts(sampleFall()), SAMPLE_OP.fall ? { opening: SAMPLE_OP.fall } : {}) },
    { id: 'adv', name: 'アドベンチャー (コマンド)', en: 'Adventure (commands)', make: () => Object.assign(uiTexts(sampleAdventure()), { opening: SAMPLE_OP.adv }) }];
  // オープニングの 絵は アドベンチャーの 見本だけ (ほかは ふつうの タイトル)
  samples.forEach(sm => { const mk = sm.make; sm.make = () => { const P = mk(); if (sm.id !== 'adv' && sm.id !== 'rpg') delete P.opening; opTitle(P);
    // RPG: 絵は 上から ゆっくり、オープニングの 曲
    if (sm.id === 'rpg' && P.scenes[0].op) Object.assign(P.scenes[0], { opSlide: 1, bgm: 'オープニング' });
    return P; }; });
  // 部品の ライブラリ: 見本の キャラと タイル (色つき) + いくつか。エディタの「＋」で えらぶ
  function library() {
    const syms = [], tiles = [], seen = new Set();
    const heart = g(["00000000","01100110","12211111","12111111","11111111","01111110","00111100","00011000"]);
    const key = g(["00111000","01000100","01000100","00111000","00010000","00011100","00010000","00011100"]);
    const gem = g(["00000000","00111100","01322110","13222211","01222210","00122100","00011000","00000000"]);
    const water = g(["11111111","12111211","11111111","11111111","11121112","11111111","11111111","11111111"]);
    const ladder = g(["10000001","11111111","10000001","10000001","10000001","11111111","10000001","10000001"]);
    samples.forEach(sm => { const P = sm.make();
      P.syms.forEach(o => { const k = o.frames[0]; if (seen.has(k)) return; seen.add(k);
        syms.push({ name: o.name, size: o.size, frames: o.frames.slice(), anim: o.anim | 0, loop: o.loop | 0, move: o.move | 0, speed: o.speed, jump: o.jump, cols: P.pal.spr[o.pal & 3].slice() }); });
      P.tiles.forEach(t => { if (seen.has(t.px)) return; seen.add(t.px); tiles.push({ name: t.name, px: t.px, size: t.size || 8, wall: !!t.wall, cols: P.pal.bg.slice() }); }); });
    syms.push({ name: 'ハート', size: 8, frames: [heart], anim: 0, cols: [0x21, 0x16, 0x30, 0x0F] }, { name: 'カギ', size: 8, frames: [key], anim: 0, cols: [0x21, 0x28, 0x18, 0x30] },
      { name: 'ほうせき', size: 8, frames: [gem], anim: 0, cols: [0x21, 0x0F, 0x2C, 0x30] });
    tiles.push({ name: 'みず', px: water, size: 8, wall: true, cols: [0x0F, 0x11, 0x21, 0x30] }, { name: 'はしご', px: ladder, size: 8, wall: false, cols: [0x21, 0x17, 0x27, 0x30] });
    for (const list of [syms, tiles]) { const n = {}; list.forEach(o => { n[o.name] = (n[o.name] || 0) + 1; if (n[o.name] > 1) o.name += n[o.name]; }); }
    return { syms, tiles };
  }

  // オープニングの 絵: 256×240 の RGBA を ゲーム機の 絵に する。
  // 色は 背景 1 色 + 3 色 × 4 くみ (16×16 ごとに くみを えらぶ)。8×8 の 絵は 256 まいまで (にて いる 絵は まとめる)
  // rgbHex: NES の 64 色 ('rrggbb')。かえすのは { pal: [16], chr: base64 (4096), nt: base64 (1024) }
  function makeOpening(rgba, rgbHex) {
    const W = 256, H = 240, cand = []; for (let i = 0; i < 64; i++) if ((i & 15) < 13 && i !== 0x20) cand.push(i); cand.push(0x0F);
    rgbHex = rgbHex.map(h => String(h).replace('#', '')); const rgb = rgbHex.map(h => [0, 2, 4].map(k => parseInt(h.substr(k, 2), 16)));
    const D = (a, b) => { const p = rgb[a], q = rgb[b], r = (p[0] + q[0]) / 2; return (2 + r / 256) * (p[0] - q[0]) ** 2 + 4 * (p[1] - q[1]) ** 2 + (2 + (255 - r) / 256) * (p[2] - q[2]) ** 2; };
    // 1. いちばん 近い 色に
    const near = new Map(), q = new Uint8Array(W * H);
    // ゲーム機の 色は くすんだ 色が 少ないので、あざやかに してから えらぶ (灰色に ならない ように)
    const sat = v => Math.max(0, Math.min(255, Math.round(v)));
    for (let i = 0; i < W * H; i++) { const r0 = rgba[i * 4], g0 = rgba[i * 4 + 1], b0 = rgba[i * 4 + 2], L = 0.3 * r0 + 0.59 * g0 + 0.11 * b0;
      const r = sat(L + (r0 - L) * 1.7), g = sat(L + (g0 - L) * 1.7), b = sat(L + (b0 - L) * 1.7), k = (r >> 2) << 12 | (g >> 2) << 6 | (b >> 2);
      let c = near.get(k); if (c === undefined) { let bd = 1e18; for (const j of cand) { const p = rgb[j], rr = (p[0] + r) / 2, d = (2 + rr / 256) * (p[0] - r) ** 2 + 4 * (p[1] - g) ** 2 + (2 + (255 - rr) / 256) * (p[2] - b) ** 2; if (d < bd) { bd = d; c = j; } } near.set(k, c); }
      q[i] = c; }
    // 2. 背景の 色 = いちばん 多い 色
    const cnt = new Array(64).fill(0); q.forEach(c => cnt[c]++); const bg = cnt.indexOf(Math.max(...cnt));
    // 3. 16×16 ごとの 色の 数
    const BW = 16, BH = 15, hist = [];
    for (let by = 0; by < BH; by++) for (let bx = 0; bx < BW; bx++) { const h = new Array(64).fill(0); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) h[q[(by * 16 + y) * W + bx * 16 + x]]++; hist.push(h); }
    const err = (h, pal) => { let e = 0; for (let c = 0; c < 64; c++) if (h[c]) { let m = D(c, bg); for (const p of pal) m = Math.min(m, D(c, p)); e += m * h[c]; } return e; };
    const pick3 = h => { const pal = []; for (let k = 0; k < 3; k++) { let best = -1, be = 1e30; for (let c = 0; c < 64; c++) if (h[c] && c !== bg && !pal.includes(c)) { const e = err(h, pal.concat(c)); if (e < be) { be = e; best = c; } } if (best < 0) best = pal[0] ?? bg; pal.push(best); } return pal; };
    // 4 くみの 色: 散らばった ブロックから はじめて、なおす (k-means)
    const tot = new Array(64).fill(0); hist.forEach(h => h.forEach((v, c) => tot[c] += v));
    // はじめ: いちばん 合わない ブロックの 色を 足して いく。何回か やりなおして いちばん よい もの
    const total = (ps, as) => hist.reduce((t, h, i) => t + err(h, ps[as[i]]), 0);
    let pals = [pick3(tot)]; while (pals.length < 4) { const sc = hist.map(h => Math.min(...pals.map(p => err(h, p)))); const ord = sc.map((e, i) => [e, i]).sort((a, b) => b[0] - a[0]);
      // 合わない ブロック 上位を まとめた 色から
      const h2 = new Array(64).fill(0); ord.slice(0, 20).forEach(([, i]) => hist[i].forEach((v, c) => h2[c] += v)); pals.push(pick3(h2)); }
    let asg = [];
    for (let it = 0; it < 10; it++) { asg = hist.map(h => { let b = 0, be = 1e30; pals.forEach((p, k) => { const e = err(h, p); if (e < be) { be = e; b = k; } }); return b; });
      pals = pals.map((p, k) => { const h = new Array(64).fill(0); hist.forEach((hh, i) => { if (asg[i] === k) hh.forEach((v, c) => h[c] += v); }); return h.some((v, c) => v && c !== bg) ? pick3(h) : p; }); }
    // 4. 0〜3 の 番号に
    const idx = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = q[y * W + x], cols = [bg].concat(pals[asg[(y >> 4) * BW + (x >> 4)]]); let b = 0, bd = 1e30; cols.forEach((cc, k) => { const d = D(c, cc); if (d < bd) { bd = d; b = k; } }); idx[y * W + x] = b; }
    // 5. 8×8 の 絵を 256 まいに
    const tiles = []; for (let ty = 0; ty < 30; ty++) for (let tx = 0; tx < 32; tx++) { const t = new Uint8Array(64); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) t[y * 8 + x] = idx[(ty * 8 + y) * W + tx * 8 + x]; tiles.push(t); }
    const key = t => t.join(''), uniq = new Map(); tiles.forEach(t => { const k = key(t); uniq.set(k, (uniq.get(k) || 0) + 1); });
    let cents = [...uniq.keys()].map(k => Uint8Array.from(k, c => +c)), map;
    const dist = (a, b) => { let d = 0; for (let i = 0; i < 64; i++) if (a[i] !== b[i]) d++; return d; };
    if (cents.length > 256) {
      // よく 出る 絵から、はなれた ものを えらぶ
      const ks = [...uniq.entries()].sort((a, b) => b[1] - a[1]).map(e => Uint8Array.from(e[0], c => +c)); cents = [ks[0]]; const md = ks.map(t => dist(t, ks[0]));
      while (cents.length < 256) { let w = 0; for (let i = 1; i < ks.length; i++) if (md[i] > md[w]) w = i; cents.push(ks[w]); for (let i = 0; i < ks.length; i++) md[i] = Math.min(md[i], dist(ks[i], ks[w])); }
      for (let it = 0; it < 4; it++) { map = tiles.map(t => { let b = 0, bd = 99; for (let k = 0; k < cents.length; k++) { const d = dist(t, cents[k]); if (d < bd) { bd = d; b = k; if (!d) break; } } return b; });
        cents = cents.map((c, k) => { const v = []; for (let i = 0; i < 64; i++) v.push([0, 0, 0, 0]); let n = 0; tiles.forEach((t, j) => { if (map[j] === k) { n++; for (let i = 0; i < 64; i++) v[i][t[i]]++; } }); if (!n) return c; return Uint8Array.from(v, a => a.indexOf(Math.max(...a))); }); }
    }
    map = tiles.map(t => { let b = 0, bd = 99; for (let k = 0; k < cents.length; k++) { const d = dist(t, cents[k]); if (d < bd) { bd = d; b = k; if (!d) break; } } return b; });
    const chr = new Uint8Array(4096); cents.forEach((t, k) => { for (let y = 0; y < 8; y++) { let lo = 0, hi = 0; for (let x = 0; x < 8; x++) { const v = t[y * 8 + x]; lo |= (v & 1) << (7 - x); hi |= (v >> 1) << (7 - x); } chr[k * 16 + y] = lo; chr[k * 16 + 8 + y] = hi; } });
    const nt = new Uint8Array(1024); map.forEach((v, i) => nt[i] = v);
    for (let ay = 0; ay < 8; ay++) for (let ax = 0; ax < 8; ax++) { let a = 0; for (let k = 0; k < 4; k++) { const bx = ax * 2 + (k & 1), by = ay * 2 + (k >> 1); const pk = by < BH ? asg[by * BW + bx] : 0; a |= pk << (k * 2); } nt[960 + ay * 8 + ax] = a; }
    const pal = []; pals.forEach(p => pal.push(bg, ...p));
    const b64 = a => { let t = ''; for (const v of a) t += String.fromCharCode(v); return typeof btoa === 'function' ? btoa(t) : Buffer.from(a).toString('base64'); };
    return { pal, chr: b64(chr), nt: b64(nt) };
  }
  const unb64 = s => { if (typeof atob === 'function') { const t = atob(s); return Uint8Array.from(t, c => c.charCodeAt(0)); } return new Uint8Array(Buffer.from(s, 'base64')); };
  // オープニングの 絵を キャンバスに かく (見本の 表示用)。rgbHex は NES の 64 色
  function drawOpening(op, ctx, rgbHex) {
    rgbHex = rgbHex.map(h => String(h).replace('#', '')); const chr = unb64(op.chr), nt = unb64(op.nt), img = ctx.createImageData(256, 240);
    for (let ty = 0; ty < 30; ty++) for (let tx = 0; tx < 32; tx++) { const t = nt[ty * 32 + tx], a = nt[960 + (ty >> 2) * 8 + (tx >> 2)], pk = (a >> ((((ty >> 1) & 1) * 2 + ((tx >> 1) & 1)) * 2)) & 3;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = ((chr[t * 16 + y] >> (7 - x)) & 1) | (((chr[t * 16 + 8 + y] >> (7 - x)) & 1) << 1), c = rgbHex[op.pal[v ? pk * 4 + v : 0]], o = ((ty * 8 + y) * 256 + tx * 8 + x) * 4;
        img.data[o] = parseInt(c.substr(0, 2), 16); img.data[o + 1] = parseInt(c.substr(2, 2), 16); img.data[o + 2] = parseInt(c.substr(4, 2), 16); img.data[o + 3] = 255; } }
    ctx.putImageData(img, 0, 0);
  }
  const NGE = { gen, where, handlers, sample: () => uiTexts(sample()), songMML, samples, library, makeOpening, drawOpening, unb64 };
  if (typeof module === 'object' && module.exports) module.exports = NGE; else root.NGE = NGE;
})(typeof self !== 'undefined' ? self : this);
