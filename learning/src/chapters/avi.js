import { head, sec, src, note, table, eq, tx, lab, chamber, procon, code, $, busy, esc } from '../lib/ui.js';
import { utf8, fromUtf8, bitsOf, readU16 } from '../lib/bytes.js';
import { payloadEncode, frameSeal, frameRead, sealedOpen, MAGIC_STEGO } from '../lib/alharis.js';
import { mse, psnr, ssim, ber } from '../lib/metrics.js';
import { buildAvi, aviFrames, frameToRgba, stride } from '../lib/avi.js';
import { wordTowerScene } from '../scenes/wordtower.js';

const FW = 30; // عرض غير مضاعف لـ 4 بايت عمدًا حتى يظهر التبطين: 30×3 = 90 ← 92
const FH = 20;
const NF = 8;

function makeFrames() {
  const frames = [];
  for (let f = 0; f < NF; f++) {
    const a = new Uint8ClampedArray(FW * FH * 4);
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      const i = (y * FW + x) * 4;
      const cx = 6 + f * 2.4;
      const ball = (x - cx) ** 2 + (y - 10) ** 2 < 16;
      a[i] = ball ? 240 : 20 + y * 6;
      a[i + 1] = ball ? 180 : 60 + x * 3;
      a[i + 2] = ball ? 60 : 120;
      a[i + 3] = 255;
    }
    frames.push(a);
  }
  return frames;
}

export default {
  id: 'avi',
  title: 'الفيديو: LSB في AVI',
  en: 'Video LSB',
  group: 'stego',
  keywords: 'avi riff 00db 00dc video frame lsb bitmapinfoheader bgr stride ssim',
  html: () => `
  ${head('الإخفاء · الفصل 15', 'LSB في إطارات AVI غير المضغوطة', 'Video LSB on uncompressed AVI frames — FR-17 (Should)', 'الفيديو غير المضغوط سلسلة صور خام. الحارس يحلّل بنية RIFF يدويًا، ويكتب في البت الأدنى لبايتات الإطارات <code>00db</code> فقط، ويرفض أي فيديو مضغوط بشرح.', src('doc', '§2.1.3.3 (3), FR-17') + src('code', 'stego/avi.rs'))}

  ${sec('def', 'بنية الملف: RIFF', 1, `
    <p>AVI حاوية <b>RIFF</b>: سلسلة «قطع» <span class="en">chunks</span>، كل قطعة <code>id (4 أحرف) · size (u32 Little-Endian) · data</code> مبطّنة لطول زوجي. القوائم <code>LIST</code> تحوي قطعًا داخلها:</p>
    <pre class="code">RIFF 'AVI '
 ├─ LIST 'hdrl'
 │   ├─ avih                   ← الترويسة العامة
 │   └─ LIST 'strl'
 │       ├─ strh  'vids'       ← نوع المسار: فيديو
 │       └─ strf               ← BITMAPINFOHEADER: العرض، الارتفاع، biBitCount، biCompression
 └─ LIST 'movi'
     ├─ 00db  ← إطار 0 غير مضغوط (db = DIB bits)
     ├─ 00db  ← إطار 1
     └─ …     (00dc = إطار مضغوط: يُرفض)</pre>
    ${eq('C = \\sum_{f} |00db_f| \\text{ bits}, \\qquad |00db| = \\underbrace{\\lceil 3W / 4 \\rceil \\cdot 4}_{stride} \\times H', [['stride', 'طول الصف بالبايت مبطّنًا إلى مضاعف 4'], ['W, H', 'أبعاد الإطار'], ['3', 'بايت لكل بكسل BGR 24-bit']])}
    ${note('key', 'لماذا يُحلَّل الملف يدويًا؟', '<p>لا توجد مكتبة AVI ضمن المكتبات المعتمدة في CLAUDE.md، والصيغة بسيطة. التحليل اليدوي يعرف موقع كل بايت إطار بدقة، ويتحقق من الحدود في كل قطعة (أي حجم يتجاوز الملف ← «ملف AVI غير صالح»). ويُكتب في بايتات البيانات كلها، بما فيها بايتات التبطين في نهاية الصفوف ' + src('code', 'avi.rs: walk') + '.</p>')}`)}

  ${sec('scene', 'المشهد: أول 48 بايتًا من بيانات الإطار الأول', 2, `
    ${chamber('avi-scene', 'بايتات BGR في الإطار', { simplification: 'كل عمود بايت 8-bit؛ الترتيب B,G,R ثم البكسل التالي، والصف الأول في الملف هو أسفل الصورة' })}`)}

  ${sec('lab', 'المختبر: فيديو AVI مولّد بثمانية إطارات', 2, `
    ${lab('avi-lab', 'بناء AVI حقيقي وتحليله والإخفاء فيه', `
      <div class="row"><div class="field grow"><label>النص السري</label><input id="a-text" type="text" value="الإحداثيات 24.7136, 46.6753"></div><div class="field"><label>كلمة المرور</label><input id="a-pw" type="text" value="haris"></div><button class="btn" id="a-run">أخفِ</button></div>
      <div class="row" id="a-frames" style="gap:6px"></div>
      <div id="a-tree" class="out"></div>
      <div id="a-out" class="out"></div>
      <div class="row"><button class="btn ghost" id="a-ext">استخرج</button><a class="btn ghost" id="a-dl" download="stego.avi" hidden>نزّل AVI الناتج</a></div>
      <div id="a-ext-out" class="out"></div>`)}`)}

  ${sec('ssim', 'SSIM للفيديو', 3, `
    <p>الجدول 2-2 يجعل SSIM للصور «وإطارات الفيديو». الحارس يقرأ <code>strf</code> داخل <code>LIST hdrl/strl</code>: إن كان ${tx('biBitCount = 24')} و${tx('biCompression = 0')} (BI_RGB)، يحوّل كل إطار من BGR مبطّن من الأسفل للأعلى إلى صورة RGB، ويحسب SSIM لكل إطار، ويعرض المتوسط. لغير ذلك ${tx('\\mathrm{SSIM} = \\text{None}')} ويبقى MSE وPSNR على البايتات ${src('code', 'avi.rs: mean_ssim, PLAN 10.7')}.</p>
    ${eq('\\overline{\\mathrm{SSIM}} = \\frac{1}{F} \\sum_{f=1}^{F} \\mathrm{SSIM}(x_f, y_f)', [['F', 'عدد الإطارات']])}`)}

  ${sec('cmp', 'المميزات والعيوب', 2, `
    ${procon(['سعة ضخمة: دقيقة 640×480 بـ 25 إطارًا = 1500 × 921,600 بايت ≈ 1.38 GB من الإطارات ← ≈ 173 MB سعة', 'كل بايت إطار متاح', 'SSIM لكل إطار يقيس الجودة البصرية'], ['الفيديو غير المضغوط نادر وضخم، فوجوده بحد ذاته لافت', 'أي إعادة ترميز (H.264 في المنصات) تمحو البيانات كليًا', 'أولوية FR-17 «Should»، والحد العملي 200 MB للإخفاء في الذاكرة', 'لا يُعالج AVI المضغوط ولا MP4'])}
    <p>المراجع تتناول تحسين الإخفاء في الفيديو المضغوط (arXiv 2508.13710)، وهذا خارج نطاق النسخة الحالية ${src('doc', '§3.15.2')}.</p>`)}
  `,
  mount(root) {
    const scene = wordTowerScene(root.querySelector('#avi-scene'), { count: 48, bits: 8, title: 'بايتات إطار 00db' });
    const frames = makeFrames();
    const cover = buildAvi(frames, FW, FH);
    const { frames: ranges, tree } = aviFrames(cover);
    let stego = null;
    $(root, '#a-tree').innerHTML = `<b>تحليل RIFF للملف المولّد (${cover.length.toLocaleString('en-US')} بايت):</b><pre class="code" style="margin:6px 0 0">${tree.map((t) => `${'  '.repeat(t.depth)}${t.id.padEnd(12)} @${String(t.start).padStart(5)}  size=${t.size}`).join('\n')}</pre>
      <p style="margin:6px 0 0;font-size:14px">العرض ${FW} بكسل ← ${FW * 3} بايت للصف، والتبطين يجعله ${stride(FW)}. لكل إطار ${stride(FW) * FH} بايت، و${ranges.length} إطارات ← السعة ${((ranges.length * stride(FW) * FH) / 8).toLocaleString('en-US')} بايت.</p>`;
    const thumbs = $(root, '#a-frames');

    function showFrames(bytes) {
      thumbs.innerHTML = '';
      ranges.forEach((r) => {
        const c = document.createElement('canvas');
        c.width = FW;
        c.height = FH;
        c.style.cssText = 'width:90px;height:60px;image-rendering:pixelated;border-radius:4px';
        c.getContext('2d').putImageData(new ImageData(frameToRgba(bytes, r, FW, FH), FW, FH), 0, 0);
        thumbs.appendChild(c);
      });
    }
    showFrames(cover);
    scene?.load(Array.from(cover.subarray(ranges[0][0], ranges[0][0] + 48)), null);

    const positions = () => ranges.flatMap(([s, e]) => Array.from({ length: e - s }, (_, i) => s + i));
    async function embed() {
      const frame = await frameSeal(payloadEncode(1, '', utf8($(root, '#a-text').value)), { password: $(root, '#a-pw').value });
      const bits = bitsOf(frame);
      const pos = positions();
      if (bits.length > pos.length) {
        $(root, '#a-out').className = 'out bad';
        $(root, '#a-out').textContent = `السعة غير كافية: المطلوب ${frame.length} بايت والمتاح ${pos.length / 8} بايت.`;
        return;
      }
      stego = Uint8Array.from(cover);
      bits.forEach((b, i) => (stego[pos[i]] = (stego[pos[i]] & 0xfe) | b));
      const fb0 = pos.map((p) => cover[p]);
      const fb1 = pos.map((p) => stego[p]);
      const m = mse(fb0, fb1);
      const meanSsim = ranges.reduce((a, r) => a + ssim(frameToRgba(cover, r, FW, FH), frameToRgba(stego, r, FW, FH), FW, FH), 0) / ranges.length;
      const back = frameRead(pos.map((p) => stego[p] & 1), pos.length);
      $(root, '#a-out').className = 'out ok';
      $(root, '#a-out').innerHTML = `<div class="stats"><div class="stat">${frame.length} / ${pos.length / 8}<small>بايت الإطار / السعة</small></div>
        <div class="stat">${m.toFixed(4)}<small>MSE على بايتات الإطارات</small></div><div class="stat">${psnr(m, 255).toFixed(2)} dB<small>PSNR</small></div>
        <div class="stat">${meanSsim.toFixed(5)}<small>متوسط SSIM للإطارات (24-bit BI_RGB)</small></div><div class="stat">${ber(frame, back)}<small>BER</small></div></div>`;
      showFrames(stego);
      scene?.load(Array.from(cover.subarray(ranges[0][0], ranges[0][0] + 48)), Array.from(stego.subarray(ranges[0][0], ranges[0][0] + 48)));
      const a = $(root, '#a-dl');
      if (a.href) URL.revokeObjectURL(a.href);
      a.href = URL.createObjectURL(new Blob([stego], { type: 'video/avi' }));
      a.hidden = false;
    }
    $(root, '#a-run').addEventListener('click', (e) => busy(e.target, embed));
    $(root, '#a-ext').addEventListener('click', async () => {
      const out = $(root, '#a-ext-out');
      try {
        const { frames: r2 } = aviFrames(stego);
        const pos = r2.flatMap(([s, e]) => Array.from({ length: e - s }, (_, i) => s + i));
        const frame = frameRead(pos.map((p) => stego[p] & 1), pos.length);
        const plain = await sealedOpen(MAGIC_STEGO, frame.subarray(4), { password: $(root, '#a-pw').value });
        out.className = 'out ok';
        out.innerHTML = `أُعيد تحليل الملف واستُخرج: <b>${esc(fromUtf8(plain.subarray(3 + readU16(plain, 1))))}</b>`;
      } catch (e) {
        out.className = 'out bad';
        out.textContent = e.message;
      }
    });
    embed();
    return () => {
      const a = $(root, '#a-dl');
      if (a?.href) URL.revokeObjectURL(a.href);
      scene?.dispose();
    };
  },
};
