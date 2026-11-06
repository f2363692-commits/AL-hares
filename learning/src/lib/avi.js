// AVI غير مضغوط مصغّر: كاتب بسيط ومحلّل منقول من haris_core/src/stego/avi.rs (قطع RIFF بـ Little-Endian).
import { concat } from './bytes.js';

const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const le32 = (v) => Uint8Array.of(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
const le16 = (v) => Uint8Array.of(v & 0xff, (v >>> 8) & 0xff);
const rd32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

function chunk(id, data) {
  const pad = data.length & 1 ? Uint8Array.of(0) : new Uint8Array(0);
  return concat(ascii(id), le32(data.length), data, pad);
}
const list = (kind, ...parts) => chunk('LIST', concat(ascii(kind), ...parts));

export const stride = (w) => Math.ceil((w * 3) / 4) * 4;

/** frames: مصفوفات RGBA بحجم w×h. الناتج: AVI بإطارات 00db من 24-bit BGR صفوفها من الأسفل للأعلى. */
export function buildAvi(frames, w, h, fps = 10) {
  const st = stride(w);
  const size = st * h;
  const avih = concat(le32(Math.round(1e6 / fps)), le32(size * fps), le32(0), le32(0x10), le32(frames.length), le32(0), le32(1), le32(size), le32(w), le32(h), new Uint8Array(16));
  const strh = concat(ascii('vids'), ascii('DIB '), le32(0), le16(0), le16(0), le32(0), le32(1), le32(fps), le32(0), le32(frames.length), le32(size), le32(0xffffffff), le32(0), new Uint8Array(8));
  const strf = concat(le32(40), le32(w), le32(h), le16(1), le16(24), le32(0), le32(size), le32(0), le32(0), le32(0), le32(0));
  const movi = frames.map((rgba) => {
    const out = new Uint8Array(size);
    for (let y = 0; y < h; y++) {
      const row = h - 1 - y; // من الأسفل للأعلى
      for (let x = 0; x < w; x++) {
        const s = (y * w + x) * 4;
        const d = row * st + x * 3;
        out[d] = rgba[s + 2];
        out[d + 1] = rgba[s + 1];
        out[d + 2] = rgba[s];
      }
    }
    return chunk('00db', out);
  });
  const body = concat(ascii('AVI '), list('hdrl', chunk('avih', avih), list('strl', chunk('strh', strh), chunk('strf', strf))), list('movi', ...movi));
  return concat(ascii('RIFF'), le32(body.length), body);
}

/** محلّل مطابق لـ walk في avi.rs: يعيد مواقع بيانات 00db، ويرفض 00dc (مضغوط). */
export function aviFrames(bytes) {
  const tree = [];
  const frames = [];
  const walk = (start, end, inMovi, depth) => {
    let pos = start;
    while (pos + 8 <= end) {
      const id = String.fromCharCode(...bytes.subarray(pos, pos + 4));
      const size = rd32(bytes, pos + 4);
      const s = pos + 8;
      const e = s + size;
      if (e > end) throw new Error('ملف AVI غير صالح');
      if (id === 'LIST') {
        const kind = String.fromCharCode(...bytes.subarray(s, s + 4));
        tree.push({ depth, id: `LIST '${kind}'`, start: pos, size });
        if (kind === 'movi' || kind === 'hdrl' || kind === 'strl' || (inMovi && kind === 'rec ')) walk(s + 4, e, inMovi || kind === 'movi', depth + 1);
      } else {
        tree.push({ depth, id, start: pos, size });
        if (inMovi && id.slice(2) === 'db') frames.push([s, e]);
        if (inMovi && id.slice(2) === 'dc') throw new Error('AVI مضغوط غير مدعوم: الإخفاء يعمل على الإطارات غير المضغوطة فقط');
      }
      pos = e + (size & 1);
    }
  };
  walk(12, Math.min(bytes.length, rd32(bytes, 4) + 8), false, 0);
  return { frames, tree };
}

/** إطار BGR مبطّن ← RGBA للعرض وحساب SSIM. */
export function frameToRgba(bytes, [s], w, h) {
  const st = stride(w);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let row = 0; row < h; row++) {
    const y = h - 1 - row;
    for (let x = 0; x < w; x++) {
      const src = s + row * st + x * 3;
      const d = (y * w + x) * 4;
      out[d] = bytes[src + 2];
      out[d + 1] = bytes[src + 1];
      out[d + 2] = bytes[src];
      out[d + 3] = 255;
    }
  }
  return out;
}
