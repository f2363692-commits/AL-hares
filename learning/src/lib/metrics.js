// مقاييس جودة الإخفاء منقولة حرفيًا من haris_core/src/stego/metrics.rs (FR-20، Table 2-2).

export function mse(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return s / a.length;
}

// PSNR بالديسيبل؛ peak = 255 للصور 8-bit، و65535 للصوت 16-bit كما في النواة.
export const psnr = (m, peak) => (m === 0 ? Infinity : 10 * Math.log10((peak * peak) / m));

export function ber(original, extracted) {
  if (!original.length) return 0;
  const total = Math.max(original.length, extracted.length) * 8;
  let wrong = Math.abs(original.length - extracted.length) * 8;
  for (let i = 0; i < Math.min(original.length, extracted.length); i++) {
    let v = original[i] ^ extracted[i];
    while (v) {
      wrong += v & 1;
      v >>= 1;
    }
  }
  return wrong / total;
}

// الإضاءة Y (BT.601) من RGBA.
export function luma(rgba) {
  const out = new Float64Array(rgba.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = 0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2];
  return out;
}

// SSIM على الإضاءة بنوافذ 8×8 غير متداخلة وثوابت C1/C2 القياسية — مطابق لـ metrics::ssim.
export function ssim(rgbaA, rgbaB, w, h) {
  const C1 = (0.01 * 255) ** 2;
  const C2 = (0.03 * 255) ** 2;
  const ya = luma(rgbaA);
  const yb = luma(rgbaB);
  let total = 0;
  let windows = 0;
  for (let wy = 0; wy < h; wy += 8) {
    for (let wx = 0; wx < w; wx += 8) {
      const xe = Math.min(wx + 8, w);
      const ye = Math.min(wy + 8, h);
      const n = (xe - wx) * (ye - wy);
      let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
      for (let y = wy; y < ye; y++) {
        for (let x = wx; x < xe; x++) {
          const p = ya[y * w + x];
          const q = yb[y * w + x];
          sa += p;
          sb += q;
          saa += p * p;
          sbb += q * q;
          sab += p * q;
        }
      }
      const ma = sa / n;
      const mb = sb / n;
      const va = saa / n - ma * ma;
      const vb = sbb / n - mb * mb;
      const cov = sab / n - ma * mb;
      total += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2));
      windows++;
    }
  }
  return total / windows;
}

// قنوات R,G,B فقط (بلا alpha)، كما في image_metrics.
export function rgbChannels(rgba) {
  const out = new Float64Array((rgba.length / 4) * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4) {
    out[j++] = rgba[i];
    out[j++] = rgba[i + 1];
    out[j++] = rgba[i + 2];
  }
  return out;
}
