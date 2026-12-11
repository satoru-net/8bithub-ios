// 小さな 6502 アセンブラ (2 パス)。ラベル、NAME = 式、.org .byte .word .blob、式は 数・ラベル・+ - と 頭の < > (下位・上位)
(function (root) {
  'use strict';
  const OPS = {
    LDA: { imm: 0xA9, zp: 0xA5, zpx: 0xB5, abs: 0xAD, abx: 0xBD, aby: 0xB9, izx: 0xA1, izy: 0xB1 },
    LDX: { imm: 0xA2, zp: 0xA6, zpy: 0xB6, abs: 0xAE, aby: 0xBE },
    LDY: { imm: 0xA0, zp: 0xA4, zpx: 0xB4, abs: 0xAC, abx: 0xBC },
    STA: { zp: 0x85, zpx: 0x95, abs: 0x8D, abx: 0x9D, aby: 0x99, izx: 0x81, izy: 0x91 },
    STX: { zp: 0x86, zpy: 0x96, abs: 0x8E }, STY: { zp: 0x84, zpx: 0x94, abs: 0x8C },
    ADC: { imm: 0x69, zp: 0x65, zpx: 0x75, abs: 0x6D, abx: 0x7D, aby: 0x79, izy: 0x71 },
    SBC: { imm: 0xE9, zp: 0xE5, zpx: 0xF5, abs: 0xED, abx: 0xFD, aby: 0xF9, izy: 0xF1 },
    AND: { imm: 0x29, zp: 0x25, abs: 0x2D, abx: 0x3D, aby: 0x39 },
    ORA: { imm: 0x09, zp: 0x05, abs: 0x0D, abx: 0x1D, aby: 0x19 },
    EOR: { imm: 0x49, zp: 0x45, abs: 0x4D, abx: 0x5D, aby: 0x59 },
    CMP: { imm: 0xC9, zp: 0xC5, abs: 0xCD, abx: 0xDD, aby: 0xD9 },
    CPX: { imm: 0xE0, zp: 0xE4, abs: 0xEC }, CPY: { imm: 0xC0, zp: 0xC4, abs: 0xCC },
    INC: { zp: 0xE6, zpx: 0xF6, abs: 0xEE, abx: 0xFE }, DEC: { zp: 0xC6, zpx: 0xD6, abs: 0xCE, abx: 0xDE },
    ASL: { acc: 0x0A, zp: 0x06, abs: 0x0E }, LSR: { acc: 0x4A, zp: 0x46, abs: 0x4E },
    ROL: { acc: 0x2A, zp: 0x26, abs: 0x2E }, ROR: { acc: 0x6A, zp: 0x66, abs: 0x6E },
    BIT: { zp: 0x24, abs: 0x2C }, JMP: { abs: 0x4C, ind: 0x6C }, JSR: { abs: 0x20 },
    RTS: { imp: 0x60 }, RTI: { imp: 0x40 }, PHA: { imp: 0x48 }, PLA: { imp: 0x68 }, PHP: { imp: 0x08 }, PLP: { imp: 0x28 },
    TAX: { imp: 0xAA }, TXA: { imp: 0x8A }, TAY: { imp: 0xA8 }, TYA: { imp: 0x98 }, TSX: { imp: 0xBA }, TXS: { imp: 0x9A },
    INX: { imp: 0xE8 }, INY: { imp: 0xC8 }, DEX: { imp: 0xCA }, DEY: { imp: 0x88 },
    CLC: { imp: 0x18 }, SEC: { imp: 0x38 }, CLI: { imp: 0x58 }, SEI: { imp: 0x78 }, CLD: { imp: 0xD8 }, NOP: { imp: 0xEA },
    BPL: { rel: 0x10 }, BMI: { rel: 0x30 }, BVC: { rel: 0x50 }, BVS: { rel: 0x70 }, BCC: { rel: 0x90 }, BCS: { rel: 0xB0 }, BNE: { rel: 0xD0 }, BEQ: { rel: 0xF0 }
  };
  const SIZE = { imp: 1, acc: 1, imm: 2, zp: 2, zpx: 2, zpy: 2, izx: 2, izy: 2, rel: 2, abs: 3, abx: 3, aby: 3, ind: 3 };
  function assemble(text, blobs) {
    const sym = {}, lines = [];
    const ev = (e, strict) => {
      e = e.trim(); let pick = 0;
      if (e[0] === '<') { pick = 1; e = e.slice(1); } else if (e[0] === '>') { pick = 2; e = e.slice(1); }
      let v = 0, ok = true; const parts = e.match(/[+-]?[^+-]+/g) || [];
      for (let p of parts) {
        let sg = 1; p = p.trim(); if (p[0] === '+') p = p.slice(1).trim(); else if (p[0] === '-') { sg = -1; p = p.slice(1).trim(); }
        let n;
        if (/^\$[0-9A-Fa-f]+$/.test(p)) n = parseInt(p.slice(1), 16); else if (/^%[01]+$/.test(p)) n = parseInt(p.slice(1), 2); else if (/^\d+$/.test(p)) n = +p;
        else if (p in sym) n = sym[p]; else { ok = false; n = 0; if (strict) throw new Error('アセンブラ: ' + p + ' が ありません'); }
        v += sg * n;
      }
      if (!ok) return null;
      return pick === 1 ? v & 255 : pick === 2 ? (v >> 8) & 255 : v;
    };
    // パス 1: 大きさと 番地
    let pc = 0;
    for (const raw of text.split('\n')) {
      let l = raw.replace(/;.*$/, '').trim(); if (!l) continue;
      let m = /^([A-Za-z_][\w.]*)\s*=\s*(.+)$/.exec(l);
      if (m) { sym[m[1]] = ev(m[2], true); continue; }
      m = /^([A-Za-z_][\w.]*):\s*(.*)$/.exec(l);
      if (m) { sym[m[1]] = pc; l = m[2].trim(); if (!l) continue; }
      if (l.startsWith('.org')) { pc = ev(l.slice(4), true); lines.push({ k: 'org', pc }); continue; }
      if (l.startsWith('.byte')) { const a = l.slice(5).split(','); lines.push({ k: 'byte', a, pc }); pc += a.length; continue; }
      if (l.startsWith('.word')) { const a = l.slice(5).split(','); lines.push({ k: 'word', a, pc }); pc += a.length * 2; continue; }
      if (l.startsWith('.blob')) { const b = blobs[l.slice(5).trim()]; lines.push({ k: 'blob', b, pc }); pc += b.length; continue; }
      m = /^([A-Za-z]{3})\s*(.*)$/.exec(l); const op = m && OPS[m[1].toUpperCase()];
      if (!op) throw new Error('アセンブラ: 読めない 行 ' + raw);
      let a = m[2].trim(), mode, ex = '';
      if (a === '' || a.toUpperCase() === 'A') mode = op.acc !== undefined && (a !== '' || op.imp === undefined) ? 'acc' : 'imp';
      else if (a[0] === '#') { mode = 'imm'; ex = a.slice(1); }
      else if (/^\(.*\)\s*,\s*[Yy]$/.test(a)) { mode = 'izy'; ex = a.replace(/^\(|\)\s*,\s*[Yy]$/g, ''); }
      else if (/^\(.*,\s*[Xx]\)$/.test(a)) { mode = 'izx'; ex = a.replace(/^\(|,\s*[Xx]\)$/g, ''); }
      else if (/^\(.*\)$/.test(a)) { mode = 'ind'; ex = a.slice(1, -1); }
      else {
        const ix = /,\s*([XxYy])$/.exec(a); ex = ix ? a.slice(0, ix.index) : a; const r = ix ? ix[1].toLowerCase() : '';
        if (op.rel !== undefined) mode = 'rel';
        else { const v = ev(ex, false), z = 'zp' + r, ab = r ? 'ab' + r : 'abs'; mode = v !== null && v >= 0 && v < 256 && op[z] !== undefined ? z : ab; }
      }
      if (op[mode] === undefined) throw new Error('アセンブラ: ' + m[1] + ' に その 形は ありません: ' + raw);
      lines.push({ k: 'op', code: op[mode], mode, ex, pc, raw }); pc += SIZE[mode];
    }
    // パス 2
    const mem = new Uint8Array(0x10000), put = (a, v) => { mem[a & 0xFFFF] = v & 255; };
    for (const L of lines) {
      if (L.k === 'byte') L.a.forEach((e, i) => put(L.pc + i, ev(e, true)));
      else if (L.k === 'word') L.a.forEach((e, i) => { const v = ev(e, true); put(L.pc + i * 2, v); put(L.pc + i * 2 + 1, v >> 8); });
      else if (L.k === 'blob') mem.set(L.b, L.pc);
      else if (L.k === 'op') {
        put(L.pc, L.code); const n = SIZE[L.mode]; if (n === 1) continue;
        const v = ev(L.ex, true);
        if (L.mode === 'rel') { const d = v - (L.pc + 2); if (d < -128 || d > 127) throw new Error('アセンブラ: 分岐が 遠すぎます: ' + L.raw); put(L.pc + 1, d); }
        else { put(L.pc + 1, v); if (n === 3) put(L.pc + 2, v >> 8); }
      }
    }
    return { mem, sym, end: pc };
  }
  root.asm6502 = assemble;
  if (typeof module !== 'undefined') module.exports = assemble;
})(typeof self !== 'undefined' ? self : this);
