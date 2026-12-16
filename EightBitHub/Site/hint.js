'use strict';
/* ---- 画面に「スタートで はじめる」「PRESS START」「A か タップで スタート」などが 出て いる 間、その ボタンを 光らせる (2026-12-12) ----
   ゲームの 中身は 見ない。出て いる 絵を 8×8 の ますに 切って 読む。
   1. かな・英数字: サイトの 字 (FONT8) と 同じ 形なら 字に する (サイトの ゲーム・日本語版)
   2. ほかの 字体の 英語: 同じ 字が どこに くり返し 出るか で 見分ける (PRESS START = 0 1 2 3 3 _ 3 4 5 1 4)。字の 形は 何でも よい
   3. 1・2 で 読めない ゲームは SPOT (ますの 場所と 絵の しるし) */
var RE8HINT = (() => {
  const W = 256, H = 240;
  // ますの 絵を「はじめに 出た 色から 0・1・2…」に 直した しるし。色が ちがっても 同じ 字なら 同じ。1 色だけ (空き) は ''
  const cell = (px, x, y) => { const c = []; let s = '';
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const v = px[(y + j) * W + x + i]; let k = c.indexOf(v); if (k < 0) { k = c.length; c.push(v); } s += k; }
    return c.length < 2 ? '' : s; };
  let font = null;
  const fontMap = () => { if (font) return font; font = new Map(); const F = typeof FONT8 !== 'undefined' ? FONT8 : {};
    for (const ch in F) { const px = []; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) px.push(F[ch][j] >> (7 - i) & 1);
      if (px.some(v => v !== px[0])) { const k = px.map(v => v === px[0] ? 0 : 1).join(''); if (!font.has(k)) font.set(k, ch); } }
    return font; };
  const ISO = [];
  const iso = (b, t, f) => { for (const q of new Set([t.toUpperCase(), t, t.replace(/\bstart\b/i, 'START')])) ISO.push([b, q, f]); };
  iso('START', 'Press Start', 1); iso('START', 'Press start', 1); iso('START', 'Push Start'); iso('START', 'Push start');
  for (const v of ['Press', 'Push']) for (const z of ['to start', 'to begin', 'to continue', 'to play', 'button']) iso('A', v + ' A ' + z);
  const same = (row, at, w) => { const m = new Map(), used = new Set();
    for (let i = 0; i < w.length; i++) { const k = row[at + i]; if (w[i] === ' ') { if (k !== '') return false; continue; } if (!k) return false;
      if (m.has(w[i])) { if (m.get(w[i]) !== k) return false; } else { if (used.has(k)) return false; m.set(w[i], k); used.add(k); } }
    return true; };
  const alone = (row, at, n) => row.every((k, i) => !k || (i >= at && i < at + n) || i < at - 3 && i < 3 || i > row.length - 4);   // その 行に ほかの 字が ない (画面の はしの わくは よい)
  // PRESS A と PRESS B は くり返しの 形が 同じ。字の 形が A と B の どちらに 近いかで きめる
  const aOrB = k => { const d = c => { const F = FONT8[c], bg = F[0] >> 7 & 1; let n = 0; for (let i = 0; i < 64; i++) n += (k[i] === '0' ? 0 : 1) ^ ((F[i >> 3] >> (7 - (i & 7)) & 1) ^ bg); return Math.min(n, 64 - n); }; return d('A') <= d('B') ? 'A' : 'B'; };
  const GO = '(スタート|はじめ|はじまる|もういちど|もう いちど|つづ|START|BEGIN|PLAY|AGAIN|RETRY|CONTINUE)';
  const RULES = [['START', /スタート(ボタン)?(で|を) *(はじめ|はじまる|おし|おす|もう|つづ|さいしょ|やりなお)/], ['START', /(PRESS|PUSH|HIT) +START/i],
    ['A', new RegExp('(^|[^A-Z])A *(ボタン)? *(か *タップ *)?で *' + GO)], ['A', /(^|[^A-Z])A *(ボタン)?を *おして(ね|$| |。|!|ください)/],
    ['A', new RegExp('(PRESS|PUSH|TAP|HIT) +A( +BUTTON)?( +OR +TAP)? +TO +' + GO, 'i')], ['A', new RegExp('(^|[^A-Z])A +(OR +TAP +)?TO +' + GO, 'i')],
    ['B', new RegExp('(^|[^A-Z])B *(ボタン)? *で *' + GO)], ['B', new RegExp('(^|[^A-Z])B +TO +' + GO, 'i')]];
  const SPOT = { protector: [['A', 240, 216, 2, 1848399301]], protector_ja: [['A', 240, 216, 2, 1848399301]],   /* お話の 右下の Ⓐ */
    vaadivasal: [['START', 72, 192, 6, 3238592901]], petris: [['A', 112, 120, 4, 2602370084]], snek: [['START', 104, 112, 5, 328162936]],
    voidlancer: [['START', 88, 144, 5, 524858808]], voidlancer_ja: [['START', 88, 144, 5, 524858808]],
    lawn_mower_ja: [['START', 112, 168, 4, 3511260932]] };   // [ボタン, x, y, ますの 数, しるし]
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h; };
  const spotKey = (px, x, y, n) => { let s = ''; for (let i = 0; i < n; i++) s += cell(px, x + i * 8, y) + '|'; return hash(s); };
  // 1 行 読む。押す ボタンの 名前 (なければ null)。ox・oy は 字の ますの ずれ (スクロール)
  const line = (px, ox, y) => { const F = fontMap(), row = []; let n = 0; for (let x = ox; x + 8 <= W; x += 8) { const k = cell(px, x, y); row.push(k); if (k) n++; }
    if (n < 4) return null;
    const t = row.map(k => k === '' ? ' ' : F.get(k) || '\u0000').join('').replace(/ +/g, ' '); for (const [b, r] of RULES) if (r.test(t)) return b;
    for (const [b, w, f] of ISO) for (let i = 0; i + w.length <= row.length; i++) if (row[i] && !(i && row[i - 1]) && same(row, i, w) && (f || alone(row, i, w.length))) return b === 'A' ? aOrB(row[i + w.search(/ A /i) + 1]) : b;
    return null; };
  const spot = (px, id) => { const sp = SPOT[id]; if (sp) for (const [b, x, y, n, h] of sp) if (spotKey(px, x, y, n) === h) return b; return null; };
  // 画面 全部を 読む 手順 (少しずつ 進められる ように 1 行ずつ 止まる)
  function* scan(px, id, sx, sy) { const s = spot(px, id); if (s) return s;
    const offs = [[0, 0]], ox = (8 - (sx || 0)) % 8, oy = (8 - (sy || 0)) % 8; if (ox || oy) offs.push([ox, oy]);
    for (const [x, o] of offs) for (let y = o; y + 8 <= H; y += 8) { const b = line(px, x, y); if (b) return b; yield; }
    return null; }
  const read = (px, id, sx, sy) => { const g = scan(px, id, sx, sy); let r; do r = g.next(); while (!r.done); return r.value; };
  // ページの ボタンに つなぐ。o: pad (ボタンの 箱)・px (絵)・nes()・id()・paused()・pausable()
  const drive = o => { let g = null, cur = null, seen = 0, nap = 0, was = null;
    const show = b => { if (b === cur) return; cur = b; o.pad.querySelectorAll('button[data-k]').forEach(e => e.classList.toggle('hintk', e.dataset.k === b)); };
    const down = (n, b) => { const c = n.controllers && n.controllers[1]; return !!c && c.state[jsnes.Controller['BUTTON_' + b]] === 0x41; };
    const tick = () => { requestAnimationFrame(tick); const n = o.nes(), now = performance.now();
      if (n !== was) { was = n; g = null; nap = 0; show(null); }
      if (!n) return;
      if (o.paused()) { g = null; seen = now; return show(o.pausable() ? 'START' : null); }
      if (cur && (down(n, cur) || cur === 'START' && o.pausable())) { g = null; nap = now + 1200; return show(null); }   // 押したら 消す
      if (now < nap) return;
      if (!g) g = scan(o.px, o.id(), n.ppu.fineX, n.ppu.vramTmpAddress >> 12 & 7);
      for (let i = 0; i < 3; i++) { const r = g.next(); if (!r.done) continue; g = null; const b = r.value === 'START' && o.pausable() ? null : r.value;   // スタートが 一時停止の ゲームでは スタートを すすめない
        if (b) { seen = now; show(b); } else if (now - seen > 1100) show(null); break; } };   // 文字が 点めつする ゲームでも 光り つづける
    requestAnimationFrame(tick); };
  return { drive, read, scan, spotKey, SPOT, cell };
})();
if (typeof module !== 'undefined') module.exports = RE8HINT;
