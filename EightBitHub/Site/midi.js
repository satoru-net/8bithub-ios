/* RE-8 の MIDI 音源 (仮想の 部品、2026-12-09)。BASIC-HUB の「♪ 音 MIDI」と 同じ 考え方:
   ゲーム機の 中の 音楽の しくみ (ROM) が 音の 部品 ($4000〜$400B) に 書く 内容を 横から 読んで、
   同じ 高さ・同じ 長さ・同じ 強さの 音を、楽器の 録音 (サウンドフォント) で 鳴らす。曲 (いつ、どの 高さで 鳴らすか) は ROM が 決めた まま。
   楽器の 録音: FluidR3_GM (Frank Wen ほか、MIT License)。WebAudioFont (surikov) が まとめた ものを BASIC-HUB の /sf/ に JSON で 置いて あり、それを 使う。
   鳴らす 部分 (この ファイル) は 自作。
   - パートは 3 つ: 0 = 矩形波 1、1 = 三角波、2 = 矩形波 2 (bgm の 引数の 順)
   - 効果音 (beep) は レトロの まま 鳴る。拡張音源と ノイズも レトロの まま
   - プログラムから: sound.midi(1) で MIDI、sound.midi(0) で レトロ。sound.inst(パート, GM の 番号 1〜128) で 楽器を えらぶ
   - ページの「♪ 音」ボタンでも 切りかえられる (保存は しない) */
(() => {
  'use strict';
  const M = window.RE8MIDI = { on: false, pref: false, onChange: null };   // pref = ページの「♪ 音」で えらんだ もの (ROM を 読むと これに もどる)
  const DEF = [1, 33, 1, 49, 49, 49, 49, 49, 49];   // はじめの 楽器: ピアノ・ウッドベース・ピアノ、拡張音源 (VRC7) の 6 パートは ストリングス
  let inst = DEF.slice(), getAc = () => null, table = null, tableWait = null, out = null;
  const b64 = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  const loadTable = () => tableWait || (tableWait = fetch('sf/voices.json?v=18').then(r => r.json()).then(j => { table = j; }).catch(() => { table = { gm: [] }; }));
  const nameOf = gm => (table && table.gm && table.gm[gm - 1]) || 'acoustic_grand_piano';
  // 楽器: 名前 → { ready, g, z: [{lo, hi, base, ls, le, buf}] }。使う ときに はじめて 読む (1 つ 0.1〜1.6MB)
  const insts = new Map();
  const loadInst = name => {
    let it = insts.get(name); if (it) return it;
    const ac = getAc(); it = { ready: false, g: 1, z: [] }; insts.set(name, it);
    if (!ac) { insts.delete(name); return it; }
    it.wait = fetch('sf/' + name + '.json?v=18').then(r => r.json()).then(async j => {
      it.g = j.g || 1;
      await Promise.all(j.z.map(async q => { try { it.z.push({ lo: q[0], hi: q[1], base: q[2], ls: q[3] / q[5], le: q[4] / q[5], buf: await ac.decodeAudioData(b64(q[6])) }); } catch (_) { /* その 音域は 使わない */ } }));
      it.z.sort((a, b) => a.lo - b.lo); it.ready = it.z.length > 0;
    }).catch(() => {});
    return it;
  };
  // 鳴らし方: のばす 楽器 [0, 立ち上がり, 消えるまで] / 消えて いく 楽器 [1, 消える 速さ (秒)]
  const STYLE = [[/string|cello|pad|choir/, [0, 0.06, 0.25]], [/brass|trumpet|trombone|horn|flute|piccolo|oboe|clarinet|ocarina|harmonica|shakuhachi|organ|lead/, [0, 0.02, 0.08]],
    [/piano|harpsichord|celesta|music_box|vibraphone|glockenspiel|tubular|harp|koto|sitar|guitar|shamisen|xylophone|steel|timpani|taiko/, [1, 5]], [/bass/, [1, 2.5]]];
  const styleOf = n => { for (const [re, s] of STYLE) if (re.test(n)) return s; return [0, 0.01, 0.08]; };

  // 出口: ひびき (短い ホール) と、重なった ときに おさえる
  const bus = () => {
    const ac = getAc(); if (!ac) return null; if (out && out.ac === ac) return out;
    const sum = ac.createGain(), lim = ac.createDynamicsCompressor(), conv = ac.createConvolver(), wet = ac.createGain();
    lim.threshold.value = -8; lim.ratio.value = 8; sum.gain.value = 0.55; wet.gain.value = 0.22;
    const sr = ac.sampleRate, len = Math.floor(sr * 1.8), ir = ac.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const x = i / len; lp += (0.7 - 0.5 * x) * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - x, 3); } }
    conv.buffer = ir; sum.connect(lim); sum.connect(conv); conv.connect(wet); wet.connect(lim); lim.connect(ac.destination);
    return (out = { ac, sum });
  };

  // パートごとの いま 鳴って いる 音
  const ch = Array.from({ length: 9 }, () => ({})).map(() => ({ src: null, g: null, vol: 10, lo: 0, hi: 0, beep: false, name: '' }));
  const stop = (c, t, fast) => {
    if (!c.src) return; const st = styleOf(c.name), rel = fast ? 0.03 : st[0] === 1 ? 0.25 : st[2];
    try { c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, rel / 3); c.src.stop(t + rel * 2 + 0.05); } catch (_) {}
    c.src = null;
  };
  const noteOn = (p, hz) => {
    const o = bus(); if (!o || hz <= 0) return; const ac = o.ac, c = ch[p], t = ac.currentTime + 0.03;
    stop(c, t, true);
    if (c.vol <= 0) return;
    const name = nameOf(inst[p]), it = loadInst(name); if (!it.ready) return;
    let midi = 69 + 12 * Math.log2(hz / 440); if (p === 1) midi -= 0;   // 三角波は 書いた 高さの まま
    const n = Math.round(midi); let z = it.z[0];
    for (const q of it.z) { if (n >= q.lo && n <= q.hi) { z = q; break; } if (Math.abs((q.lo + q.hi) / 2 - n) < Math.abs((z.lo + z.hi) / 2 - n)) z = q; }
    const s = ac.createBufferSource(), g = ac.createGain(), st = styleOf(name);
    s.buffer = z.buf; s.playbackRate.value = Math.pow(2, (100 * midi - z.base) / 1200);
    if (z.le > z.ls && z.ls > 0 && z.le <= z.buf.duration + 0.01) { s.loop = true; s.loopStart = z.ls; s.loopEnd = Math.min(z.le, z.buf.duration); }
    const v = it.g * Math.pow(c.vol / 15, 1.5) * (p === 1 ? 1.1 : p > 2 ? 0.7 : 0.9);
    g.gain.setValueAtTime(0, t);
    if (st[0] === 1) { g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.setTargetAtTime(0, t + 0.004, st[1] / 3); }
    else g.gain.linearRampToValueAtTime(v, t + st[1]);
    s.connect(g); g.connect(o.sum); s.start(t); if (!s.loop) s.stop(t + Math.min(z.buf.duration, 12));
    c.src = s; c.g = g; c.name = name;
  };
  // 音の 部品に 書いた ときに よぶ。MIDI の ときに 曲の 音なら 横取りして true を 返す (ゲーム機の 音は 鳴らさない)
  // 曲の しくみ (fcjs.js の MUSIC) は 矩形波に 音量 | $B0 / $70 を、高さの 上位に | 8 を 書く。効果音 (BEEP) は $98 と | $38 なので 見分けられる
  const P = { 0x4000: [0, 0], 0x4002: [0, 2], 0x4003: [0, 3], 0x4004: [2, 0], 0x4006: [2, 2], 0x4007: [2, 3], 0x4008: [1, 0], 0x400A: [1, 2], 0x400B: [1, 3] };
  M.write = (a, v) => {
    if (!M.on) return false; const q = P[a]; if (!q) return a === 0x4001 || a === 0x4005 ? !ch[a === 0x4001 ? 0 : 2].beep : false;
    const [p, r] = q, c = ch[p], ac = getAc(), t = ac ? ac.currentTime + 0.03 : 0;
    if (r === 0) {
      if (p === 1) { if (v === 0x80) stop(c, t); return true; }
      if ((v & 0xF0) === 0x90 || (v & 0xF0) === 0x80) { c.beep = true; return false; }   // 効果音: そのまま 通す
      c.beep = false; c.vol = v & 15; if (!c.vol) stop(c, t); return true;
    }
    if (c.beep) return false;
    if (r === 2) { c.lo = v; return true; }
    c.hi = v & 7; const per = c.hi << 8 | c.lo;
    noteOn(p, p === 1 ? 1789773 / (32 * (per + 1)) : 1789773 / (16 * (per + 1)));
    return true;
  };
  // 拡張音源 VRC7 (6 パート) も MIDI では 楽器の 録音で 鳴らす。パート 3〜8 に なる。
  // 曲の しくみは $20+c に 0 (はなす) → $10+c 高さ → $30+c 音色と 音量 → $20+c に キー (bit4) の 順に 書く
  const V7R = new Uint8Array(64);
  M.v7 = (a, v) => {
    if (!M.on || a > 0x3F) return false; V7R[a] = v;
    if (a >= 0x20 && a <= 0x25) {
      const c = a - 0x20, p = 3 + c, C = ch[p], ac = getAc(), t = ac ? ac.currentTime + 0.03 : 0;
      if (v & 0x10) { C.vol = 15 - (V7R[0x30 + c] & 15); const fn = V7R[0x10 + c] | (v & 1) << 8, b = v >> 1 & 7; noteOn(p, fn * 49716 / Math.pow(2, 19 - b)); }
      else stop(C, t);
    }
    return true;   // MIDI の ときは FM の 音は 鳴らさない
  };
  const silenceApu = nes => { try { const w = nes.mmap.__w0; if (w) { w(0x4000, 0x30); w(0x4004, 0x30); w(0x4008, 0x80); } } catch (_) {} };
  M.set = on => {
    on = !!on; if (on === M.on) return; M.on = on;
    if (on) { loadTable().then(() => inst.forEach(g => loadInst(nameOf(g)))); if (M.nes) silenceApu(M.nes); }
    else { const ac = getAc(); ch.forEach(c => { stop(c, ac ? ac.currentTime : 0); c.beep = false; }); }
    if (M.onChange) M.onChange(on);
  };
  M.inst = (p, g) => { if (p >= 0 && p < 9 && g >= 1 && g <= 128) { inst[p] = g; if (M.on) loadTable().then(() => loadInst(nameOf(g))); } };
  M.attach = (nes, ac) => { M.nes = nes; getAc = ac; };
  M.reset = () => { const ac = getAc(); ch.forEach(c => { stop(c, ac ? ac.currentTime : 0, true); c.beep = false; c.vol = 10; }); inst = DEF.slice(); M.set(M.pref); };
  M.preload = () => loadTable().then(() => inst.forEach(g => loadInst(nameOf(g))));
})();
